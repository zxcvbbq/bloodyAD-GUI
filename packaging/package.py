"""Assemble the portable bloodyAD GUI release ZIP.

Layout inside the archive:

    bloodyAD/bloodyad.exe
    bloodyAD/engine/bloodyad_sidecar.py
    bloodyAD/engine/python/...
    bloodyAD/README.txt
"""

from __future__ import annotations

import argparse
import sys
import zipfile
from pathlib import Path

FIXED_TIME = (2024, 1, 1, 0, 0, 0)


def add_tree(archive: zipfile.ZipFile, root: Path, prefix: str) -> None:
    for path in sorted(root.rglob("*")):
        if path.is_dir() or "__pycache__" in path.parts or path.suffix == ".pyc":
            continue
        info = zipfile.ZipInfo(f"{prefix}/{path.relative_to(root).as_posix()}", FIXED_TIME)
        info.compress_type = zipfile.ZIP_DEFLATED
        info.external_attr = 0o644 << 16
        archive.writestr(info, path.read_bytes())


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--exe", type=Path, required=True)
    parser.add_argument("--engine", type=Path, required=True)
    parser.add_argument("--python", type=Path, required=True, help="Python runtime directory")
    parser.add_argument("--readme", type=Path, required=True)
    parser.add_argument("--version", required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args(argv)

    for name in ("exe", "engine", "python", "readme"):
        if not getattr(args, name).exists():
            parser.error(f"--{name} does not exist: {getattr(args, name)}")
    if not (args.python / "python.exe").exists():
        parser.error(f"--python has no python.exe: {args.python}")

    args.out.unlink(missing_ok=True)
    with zipfile.ZipFile(args.out, "x", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
        archive.write(args.exe, "bloodyAD/bloodyad.exe")
        archive.write(args.engine, "bloodyAD/engine/bloodyad_sidecar.py")
        add_tree(archive, args.python, "bloodyAD/engine/python")
        readme = args.readme.read_text(encoding="utf-8").replace("{{VERSION}}", args.version)
        archive.writestr("bloodyAD/README.txt", readme)

    with zipfile.ZipFile(args.out) as archive:
        bad = archive.testzip()
        if bad:
            print(f"bad CRC: {bad}", file=sys.stderr)
            return 1
        if archive.read("bloodyAD/bloodyad.exe") != args.exe.read_bytes():
            print("executable in archive differs from build output", file=sys.stderr)
            return 1
        if "bloodyAD/engine/python/python.exe" not in archive.namelist():
            print("runtime missing from archive", file=sys.stderr)
            return 1

    print(f"{args.out.name} | {args.out.stat().st_size:,} bytes | {len(archive.namelist())} entries")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
