import { useRef, useState } from "react";
import { Play, Loader2, TerminalSquare, Info } from "lucide-react";
import type { StreamRow } from "../types";
import { Results } from "./Results";
import { OutputPane } from "./OutputPane";
import { runConsole } from "../lib/backend";

// Power-user path: type the verb+args and read the same structured output.
export function Console({ connected }: { connected: boolean }) {
  const [line, setLine] = useState("");
  const [rows, setRows] = useState<StreamRow[]>([]);
  const [state, setState] = useState<"idle" | "running" | "done" | "error">("idle");
  const [err, setErr] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  const run = async () => {
    const trimmed = line.trim();
    if (!trimmed || state === "running") return;
    const [verb, ...rest] = trimmed.split(/\s+/);
    const family = ["get", "add", "set", "remove"].includes(verb) ? verb : "get";
    const name = family === verb ? rest.shift() ?? "object" : verb;

    setState("running");
    setErr(null);
    setRows([{ type: "info", data: `> ${trimmed}` }]);
    abort.current = new AbortController();
    await runConsole(
      family,
      name,
      rest,
      {
        onRow: (row) => setRows((prev) => [...prev, row]),
        onDone: () => setState((s) => (s === "error" ? s : "done")),
        onError: (message) => {
          setErr(message);
          setState("error");
        },
      },
      abort.current.signal
    );
  };

  return (
    <div className="console">
      <div className="console-workspace">
        <header className="detail-head">
          <h1 className="detail-title">Console</h1>
          <p className="detail-summary">Enter a command to display its output as structured rows.</p>
        </header>

        <div className="console-bar">
          <span className="prompt mono">bloodyAD&nbsp;›</span>
          <input
            className="console-input mono"
            value={line}
            onChange={(e) => setLine(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && run()}
            placeholder="get object casey.helpdesk --attr sAMAccountName,objectSid"
            spellCheck={false}
            autoComplete="off"
            aria-label="Command"
          />
          <button
            className="btn primary"
            onClick={run}
            disabled={state === "running" || !connected}
            aria-label="Run command"
          >
            {state === "running" ? <Loader2 size={14} className="spin" /> : <Play size={14} />}
          </button>
        </div>
        <p className="console-hint">
          <Info size={12} />
          {connected
            ? "The console uses the current session settings."
            : "Connect a session to run a command."}
        </p>
      </div>
      <OutputPane>
        {err && (
          <div className="error-banner" role="alert">
            <TerminalSquare size={15} />
            <span>{err}</span>
          </div>
        )}
        <Results rows={rows} state={state} title="console" />
      </OutputPane>
    </div>
  );
}
