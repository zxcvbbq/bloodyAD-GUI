# bloodyAD GUI

bloodyAD GUI is a Windows desktop interface for the [bloodyAD](https://github.com/CravateRouge/bloodyAD) project. The interface groups operations by family and includes labeled fields, an equivalent command preview, and an output panel.

## Download

Each release is a portable ZIP. Extract it anywhere and run `bloodyad.exe`; there is no installer and nothing is added to the system. The `engine` folder beside the executable holds the local Python engine and its runtime.

Windows uses the Microsoft Edge WebView2 runtime, which is present on recent Windows versions.

## Output panel

Drag the divider above the output panel or use its chevron buttons to adjust the height. With the divider focused, use Up and Down to change its height, and Home and End to select the smallest and largest sizes. Operation views and the console both include the panel.

## Source layout

- `gui/src/` contains the React interface and styles.
- `gui/src-tauri/` contains the Tauri desktop shell and packaging configuration.
- `sidecar/` contains the local Python engine.
- `bloodyAD/` contains the upstream source as a Git submodule.

## Building from source

Run `npm ci` and `npm run build` from `gui/` for the interface. The desktop executable builds with `npx tauri build` and is written to `gui/src-tauri/target/release/bloodyad.exe`.

A portable folder needs three things beside each other:

```
bloodyAD/
  bloodyad.exe                 built above
  engine/
    bloodyad_sidecar.py        copy of sidecar/bloodyad_sidecar.py
    python/                    a Python 3.10+ runtime (the embeddable build works)
      python.exe
      Lib/site-packages/       pip install -r sidecar/requirements.txt -t ...
  README.txt
```

The shell looks for `engine/python/python.exe` beside the executable, runs the sidecar with it, and passes its own port and launch token. It does not read `PATH`. The runtime needs `aiohttp` and the packages in `sidecar/requirements.txt`; `badldap` pulls in the `bloodyAD` package itself.
