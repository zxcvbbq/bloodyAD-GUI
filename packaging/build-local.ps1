# Reproduces the portable layout locally (Windows). CI runs install.ps1 instead.
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent (Split-Path -Parent $PSCommandPath)
$version = (Get-Content "$root\gui\src-tauri\tauri.conf.json" -Raw | ConvertFrom-Json).version
$engine = "$root\build\engine"

if (Test-Path "$root\build") { Remove-Item -Recurse -Force "$root\build" }
New-Item -ItemType Directory -Force "$engine" | Out-Null

# Python 3.12 embeddable: it already resolves Lib\site-packages through the
# shipped python312._pth, so no sitecustomize is needed.
$url = 'https://www.python.org/ftp/python/3.12.10/python-3.12.10-embed-amd64.zip'
Invoke-WebRequest $url -OutFile "$env:TEMP\py-embed.zip"
Expand-Archive "$env:TEMP\py-embed.zip" "$engine\python"
# The embeddable _pth disables site by default; enabling it is what adds
# Lib\site-packages to the import path.
(Get-Content "$engine\python\python312._pth") -replace '^#import site$', 'import site' |
  Set-Content "$engine\python\python312._pth" -Encoding ascii

python -m pip install --quiet --only-binary=:all: --target "$engine\python\Lib\site-packages" -r "$root\sidecar\requirements.txt"
# The vendored package carries no metadata, so pip cannot install it; copy the tree.
Copy-Item -Recurse "$root\bloodyAD\bloodyAD" "$engine\python\Lib\site-packages\bloodyAD"
Copy-Item "$root\bloodyAD\LICENSE" "$engine\python\Lib\site-packages\bloodyAD-LICENSE.txt"

Copy-Item "$root\sidecar\bloodyad_sidecar.py" "$engine\bloodyad_sidecar.py"

if (-not (Test-Path "$root\gui\src-tauri\target\release\bloodyad.exe")) {
  throw 'Build the exe first: npm run tauri -- build --no-bundle (from gui/).'
}

python "$root\packaging\package.py" `
  --exe "$root\gui\src-tauri\target\release\bloodyad.exe" `
  --engine "$engine\bloodyad_sidecar.py" `
  --python "$engine\python" `
  --readme "$root\packaging\README-portable.txt" `
  --version $version `
  --out "$root\bloodyAD-GUI-$version-win64.zip"
