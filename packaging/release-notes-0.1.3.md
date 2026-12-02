A Windows desktop app for [bloodyAD](https://github.com/CravateRouge/bloodyAD). Every
`get` / `add` / `set` / `remove` operation has a form with labels, types, and descriptions,
so an operation runs without typing a full command line. The form shows the equivalent
command, writes take a confirmation step, and a raw console covers the rest.

### Download

- **`bloodyAD-GUI-0.1.3-win64.zip`** is the portable build. Extract it anywhere and run
  `bloodyad.exe`.

The `engine` folder beside the executable holds the local Python engine and its runtime.
Windows uses the Microsoft Edge WebView2 runtime.

### Changed in this release

- The window is split into two halves. The left half holds the command picker, the active
  operation, and its output. The right half is a session map that starts from the connected
  domain and controller and adds the objects each completed run names. Selecting a run
  highlights those objects.
- The command picker opens on click. It searches operation IDs, summaries, and parameter
  names, and includes the console.
- Run history records each run with its operation, targets, status, and time. Failed runs
  stay in history without adding objects.
- Disconnecting clears the session map and the history. A response that arrives after a
  reconnect is ignored.
- The divider between the panes and the divider above the output are draggable and
  keyboard accessible, and both sizes persist across restarts.
- The portable ZIP now builds from the Python embeddable runtime and the pinned engine
  requirements rather than reusing a previous archive.

### Notes

- The app starts its own engine on a random `127.0.0.1` port and stops it when the window
  closes. Only that loopback port is reachable.
- Windows x64.
