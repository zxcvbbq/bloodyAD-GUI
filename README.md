# bloodyAD GUI

bloodyAD GUI is a Windows desktop interface for the [bloodyAD](https://github.com/CravateRouge/bloodyAD) project. The interface groups operations by family and includes labeled fields, an equivalent command preview, and an output panel.

## Workspace

Use **Connect** to start a session. The left pane holds the command picker, the active operation or console, and the latest output. The right pane shows the domain controller and this session’s run history. Select a run to highlight its named objects in Topology or List view. Disconnecting clears the session history.

Drag the divider between the panes to adjust their widths, or focus it and use Left and Right. Drag the divider above the output panel, use its chevrons, or focus it and use Up and Down to adjust the output height. Home and End select the smallest and largest sizes. The app remembers both settings.

## Source layout

- `gui/src/` contains the React interface and styles.
- `gui/src-tauri/` contains the Tauri desktop shell and packaging configuration.
- `sidecar/` contains the local Python engine.
- `bloodyAD/` contains the upstream source as a Git submodule.

## Building from source

Run `npm ci` and `npm run build` from `gui/` for the interface. The desktop executable builds with `npx tauri build` and is written to `gui/src-tauri/target/release/bloodyad.exe`.

A portable folder needs these beside each other:

```
bloodyAD/
  bloodyad.exe                 built above
  bloodyAD/                    upstream source: bloodyAD/bloodyAD from the submodule
  engine/
    bloodyad_sidecar.py        copy of sidecar/bloodyad_sidecar.py
    python/                    Python 3.10+ runtime, such as the embeddable distribution
      python.exe
      Lib/site-packages/       packages from sidecar/requirements.txt
  README.txt
```

The shell looks for `engine/python/python.exe` beside the executable, runs the sidecar with it, and passes its own port and launch token. It does not read `PATH`. The runtime needs `aiohttp` and the packages in `sidecar/requirements.txt`. `badldap` does not include `bloodyAD` itself: the sidecar adds a `bloodyAD` folder beside `engine/` to `sys.path`, so that folder holds the upstream source with its own `bloodyAD` package inside.
