# bloodyAD GUI

A Windows desktop interface for [bloodyAD](https://github.com/CravateRouge/bloodyAD), built with React, TypeScript, and Tauri.

## Output panels

The operation detail and console screens each have a resizable output panel. Drag the divider or use the chevrons to change its height. With the divider focused, use Up and Down to resize or Home and End to move to the minimum and maximum heights.

## Project layout

- `gui/src/` contains the UI, styles, and generated command catalog.
- `gui/src-tauri/` contains the native shell and window configuration.
- `sidecar/` contains the Python service.
- `bloodyAD/` is the upstream source submodule.
- `tools/` contains development scripts.

For UI development, run `npm ci` and `npm run dev` from `gui/`. Run `npm run build` to type-check and build the frontend.

## Credential handling

Use synthetic data when reviewing the UI. The current client does not authenticate the local engine before sending session details.
