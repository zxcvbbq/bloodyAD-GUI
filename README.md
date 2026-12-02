# bloodyAD GUI

bloodyAD is a Windows desktop interface for the [bloodyAD](https://github.com/CravateRouge/bloodyAD) project. The interface groups operations by family and includes labeled fields, an equivalent command preview, and an output panel.

## Output panel

Drag the divider above the output panel or use its chevron buttons to adjust the height. With the divider focused, use Up and Down to change its height. Home and End set the smallest and largest sizes. The divider is available in operation views and in the console.

## Source layout

- `gui/src/` contains the React interface and styles.
- `gui/src-tauri/` contains the Tauri desktop shell and packaging configuration.
- `sidecar/` contains the local Python engine.
- `bloodyAD/` contains the upstream source as a Git submodule.
