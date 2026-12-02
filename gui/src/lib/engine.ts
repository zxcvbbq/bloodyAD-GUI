// Engine readiness as the shell and UI surface it. "starting" covers the
// seconds while the Python engine imports; "error" carries the reason.
export type EngineStatus =
  | { state: "starting" }
  | { state: "ready"; version?: string }
  | { state: "error"; reason: string };
