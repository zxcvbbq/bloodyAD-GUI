# bloodyAD GUI

A Windows desktop app for [bloodyAD](https://github.com/CravateRouge/bloodyAD). Every `get`, `add`, `set`, and `remove` operation has a labeled form and shows the equivalent command before it runs. A raw console covers anything the forms do not.

## Requirements

- Windows 10 or later
- Microsoft Edge WebView2 Runtime

The portable release includes its own Python engine and runtime, so no separate Python install is needed.

## Getting started

1. Extract the whole ZIP to a folder. Keep `engine\` beside `bloodyad.exe`.
2. Start `bloodyad.exe`. The header shows the engine status.
3. Select **Connect**, enter the domain controller host and your session details, then connect.
4. Pick an operation from the command picker, fill in the fields, and select **Run**.

Use only against systems you are authorized to test.

## The workspace

The window is split into two halves.

**Left: commands and output.** The command picker opens on click and closes on Escape or a pick. It searches operation IDs, summaries, and parameter names, and includes the console. Below the picker is the active operation, which shows its fields, the equivalent command, and the Run and Reset controls. Destructive operations open a confirmation sheet that states the effect and requires an acknowledgment. The output panel sits under the operation and offers Table, JSON, and Stream views, an ACL view when the response contains access control entries, and copy and export controls.

**Right: the session map.** At connect, the pane shows the domain and the domain controller. Each completed or failed run is added to Run history with its operation, named targets, status, and time. A form run adds the objects it named to Groups and accounts or Targets, and selecting its history row marks those objects in the Topology and List views. Console runs appear in history without adding objects. Disconnecting clears the map and the history.

Drag the divider between the panes to change their widths, or focus it and use Left and Right. Drag the divider above the output panel, use its chevron buttons, or focus it and use Up and Down. Home and End select the smallest and largest sizes. The app remembers both settings.

## Source layout

- `gui/src/` contains the React interface and styles.
- `gui/src-tauri/` contains the Tauri desktop shell.
- `sidecar/` contains the local Python engine and its requirements.
- `bloodyAD/` contains the upstream source as a Git submodule.

## Building

Install the interface dependencies and build the frontend:

```
cd gui
npm ci
npm run build
```

The desktop executable needs the MSVC build tools. From a Developer Command Prompt, or after calling `vcvars64.bat`:

```
cd gui
npm run tauri -- build --no-bundle
```

The executable is written to `gui/src-tauri/target/release/bloodyad.exe`.

### Portable folder

A portable folder has this layout:

```
bloodyAD/
  bloodyad.exe                 built above
  engine/
    bloodyad_sidecar.py        copy of sidecar/bloodyad_sidecar.py
    python/                    Python 3.12 runtime, such as the embeddable distribution
      python.exe
      Lib/site-packages/       requirements from sidecar/requirements.txt and the bloodyAD package
  README.txt
```

The shell looks for `engine/python/python.exe` beside the executable and starts the sidecar with it. It does not read `PATH`. The runtime needs `aiohttp` and the packages in `sidecar/requirements.txt`. The sidecar imports `bloodyAD` from `site-packages`, or from a `bloodyAD` folder beside `engine/` when one is present.

### Releasing

The version in `gui/src-tauri/tauri.conf.json` must match the version in `gui/package.json`, `gui/package-lock.json`, and `gui/src-tauri/Cargo.toml`. Push a tag of that version:

```
git tag v0.1.4
git push origin v0.1.4
```

`.github/workflows/release.yml` builds the executable on a Windows runner, assembles the portable folder with `packaging/install.ps1`, and attaches `bloodyAD-GUI-<version>-win64.zip` to a new GitHub release. The workflow stops if the tag does not match the configured version. To rebuild the same ZIP locally, run `packaging/build-local.ps1` after building the executable.

## Engine and session

The shell starts the engine on a random loopback port, writes a launch token to the app data folder, and passes both to the interface. The engine binds `127.0.0.1` only, and the shell stops it when the window closes. Session details stay between the interface and the local engine. The session map and run history live in the window and are cleared on disconnect.
