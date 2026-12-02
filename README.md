# bloodyAD Studio

A desktop console for [bloodyAD](https://github.com/CravateRouge/bloodyAD). Every `get` / `add` /
`set` / `remove` operation is a described form — labels, types, defaults, docstrings, repeatable list
rows, literal selects, boolean switches — so you never type a full command line. A proof sheet gates
every destructive write, and a raw console stays available for anything not yet formed.

## Install

Windows x64 installers are attached to the [latest release](https://github.com/zxcvbbq/bloodyAD-GUI/releases/latest)
(`bloodyAD-Studio-…-x64-setup.exe` or `.msi`). The app starts its own Python engine and stops it when
the window closes. Live mode needs Python 3.10+ on `PATH`; demo mode needs nothing.

## Run it

Prerequisites: Node 18+, Python 3.10+, Rust (`rustup`), and the Visual Studio C++ build tools (MSVC
linker) for the desktop shell.

```powershell
# once — the upstream engine source is a submodule
git submodule update --init --recursive
cd gui
npm install

# desktop app, hot-reloaded UI   (Vite + the Tauri window)
npm run tauri dev

# or build the installer / portable binary
npm run tauri build
```

The packaged app starts the Python engine itself (`sidecar/bloodyad_sidecar.py`) on
`127.0.0.1:8765` and kills it when the window closes. Closing the window ends the session.

To run against a real domain, install the engine's Python dependencies (it needs `bloodyAD`'s
`badldap` stack): `pip install -r sidecar/requirements.txt` from the `bloodyAD` source tree, then
connect from the session drawer. Without them the app runs in **demo mode** — every screen is
explorable against synthetic data, and every synthetic row is labelled.

## Layout

```
gui/                 React + TypeScript UI (Vite)
  src/               App, components, styles (Ink Cabinet), generated command catalog
  src-tauri/         Tauri 2 shell (Rust): window, engine lifecycle, bundle config
bloodyAD/            upstream engine source (git submodule, CravateRouge/bloodyAD)
sidecar/             Python aiohttp engine: imports bloodyAD in-process, streams NDJSON
tools/               extract_catalog.py (AST → commands.json), make_icon.py, shoot.mjs
DESIGN.md            The Ink Cabinet design system (tokens + rules)
PRODUCT.md           Product truth: users, purpose, capabilities, principles
```

## How it works

- `tools/extract_catalog.py` reads the real `bloodyAD` command modules with `ast` and emits
  `gui/src/data/commands.json` (31 operations) — exact parameter names, kinds, defaults, and
  docstrings, with no runtime import of the LDAP stack.
- The UI builds `{id, values}` and POSTs to the engine, which imports the real command and streams
  rows as newline-delimited JSON.
- Demo mode is a first-class path, not a mock bolted on: the same components render synthetic AD
  data when the engine or its dependencies are absent.

## Safety

- Destructive operations (`set password`, `dcsync`, `shadowCredentials`, `AddKeyCredentialLink`,
  object delete) open a proof sheet showing the exact fragment; the run button stays disabled until
  the acknowledgement is checked.
- Credentials live in the session drawer only for the life of the process; LDAPS is the default
  transport in the drawer.
- The engine binds `127.0.0.1` only and accepts CORS from local origins only.
