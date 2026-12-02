# Runs on windows-latest. Produces the portable ZIP and publishes it as a release.
param(
  [Parameter(Mandatory)] [string] $Version,
  [Parameter(Mandatory)] [string] $Out
)

$ErrorActionPreference = 'Stop'

$engine = 'build\engine'
New-Item -ItemType Directory -Force $engine | Out-Null

$embed = 'build\python-embed.zip'
Invoke-WebRequest 'https://www.python.org/ftp/python/3.12.10/python-3.12.10-embed-amd64.zip' -OutFile $embed
Expand-Archive $embed "$engine\python"
# The embeddable _pth disables site by default; enabling it is what adds
# Lib\site-packages to the import path.
(Get-Content "$engine\python\python312._pth") -replace '^#import site$', 'import site' |
  Set-Content "$engine\python\python312._pth" -Encoding ascii

python -m pip install --quiet --only-binary=:all: --target "$engine\python\Lib\site-packages" -r sidecar\requirements.txt
# The vendored package carries no metadata, so pip cannot install it; copy the tree.
Copy-Item -Recurse bloodyAD\bloodyAD "$engine\python\Lib\site-packages\bloodyAD"
Copy-Item bloodyAD\LICENSE "$engine\python\Lib\site-packages\bloodyAD-LICENSE.txt"

Copy-Item sidecar\bloodyad_sidecar.py "$engine\bloodyad_sidecar.py"

# Sanity check before zipping: the bundled interpreter must import the engine.
& "$engine\python\python.exe" -c "import bloodyAD, aiohttp, badldap"

python packaging\package.py `
  --exe gui\src-tauri\target\release\bloodyad.exe `
  --engine "$engine\bloodyad_sidecar.py" `
  --python "$engine\python" `
  --readme packaging\README-portable.txt `
  --version $Version `
  --out $Out
