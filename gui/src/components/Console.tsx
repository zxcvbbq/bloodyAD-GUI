import { useState } from "react";
import { Play, Loader2, Info } from "lucide-react";
import type { StreamRow } from "../types";
import { runConsole } from "../lib/backend";

// Power-user path: type the verb+args and read the same structured output in
// the shared transcript below.
export function Console({
  connected,
  running,
  onRun,
}: {
  connected: boolean;
  running: boolean;
  onRun: (rows: StreamRow[], state: "running" | "done" | "error", error: string | null) => void;
}) {
  const [line, setLine] = useState("");

  const run = async () => {
    const trimmed = line.trim();
    if (!trimmed || !connected || running) return;
    const [verb, ...rest] = trimmed.split(/\s+/);
    const family = ["get", "add", "set", "remove"].includes(verb) ? verb : "get";
    const name = family === verb ? rest.shift() ?? "object" : verb;

    const rows: StreamRow[] = [{ type: "info", data: "> Console command" }];
    onRun([...rows], "running", null);
    let failure: string | null = null;
    try {
      await runConsole(
        family,
        name,
        rest,
        {
          onRow: (row) => {
            rows.push(row);
            onRun([...rows], "running", null);
          },
          onDone: () => undefined,
          onError: (message) => {
            failure = message;
          },
        },
        new AbortController().signal
      );
    } catch (error) {
      failure = (error as Error).message;
    }
    onRun(rows, failure === null ? "done" : "error", failure);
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
            disabled={running || !connected || !line.trim()}
            aria-label="Run command"
          >
            {running ? <Loader2 size={14} className="spin" /> : <Play size={14} />}
          </button>
        </div>
        <p className="console-hint">
          <Info size={12} />
          {connected
            ? "The console uses the current session settings."
            : "Connect a session to run a command."}
        </p>
      </div>
    </div>
  );
}
