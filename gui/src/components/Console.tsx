import { useState } from "react";
import { Play, Loader2, TerminalSquare, Info } from "lucide-react";
import type { StreamRow } from "../types";
import { Results } from "./Results";
import { API_BASE } from "../lib/backend";

// Power-user escape hatch: type the verb+args, see it run with structured output.
export function Console({ connected, mode }: { connected: boolean; mode: string }) {
  const [line, setLine] = useState("");
  const [rows, setRows] = useState<StreamRow[]>([]);
  const [state, setState] = useState<"idle" | "running" | "done" | "error">("idle");
  const [err, setErr] = useState<string | null>(null);

  const run = async () => {
    const trimmed = line.trim();
    if (!trimmed) return;
    const [verb, ...rest] = trimmed.split(/\s+/);
    const family = ["get", "add", "set", "remove"].includes(verb) ? verb : "get";
    const name = family === verb ? rest.shift() ?? "object" : verb;

    setState("running");
    setErr(null);
    setRows([{ type: "info", data: `> ${trimmed}` }]);

    try {
      const r = await fetch(`${API_BASE}/console`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ family, name, args: rest }),
      });
      if (!r.ok || !r.body) throw new Error("offline");
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const l of lines) {
          if (!l.trim()) continue;
          try {
            const msg = JSON.parse(l);
            setRows((p) => [...p, msg]);
          } catch {}
        }
      }
      setState("done");
    } catch {
      setErr(
        "The console needs the Python engine running. In demo mode, use the forms on the left instead."
      );
      const fam = { get: "Read", add: "Grant", set: "Change", remove: "Revoke" }[family];
      setRows((p) => [
        ...p,
        { type: "warn", data: `demo: would dispatch ${family} ${name} ${rest.join(" ")}` },
        { type: "result", data: `(${fam}) no directory contact in demo mode` },
      ]);
      setState("error");
    }
  };

  return (
    <div className="console">
      <header className="detail-head">
        <div className="detail-kicker">
          <span className="eyebrow">raw</span>
          <span className="kicker-slash">/</span>
          <span className="eyebrow">raw console</span>
        </div>
        <h1 className="detail-title">Console</h1>
        <p className="detail-summary">
          Anything not yet modeled by a form. Type the verb and its arguments; output is
          parsed and shown as structured rows, exactly like a form run.
        </p>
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
        <button className="btn primary" onClick={run} disabled={state === "running"}>
          {state === "running" ? <Loader2 size={14} className="spin" /> : <Play size={14} />}
        </button>
      </div>
      <p className="console-hint">
        <Info size={12} /> Connection options are inherited from the session band — type only
        the verb, action, and arguments.
      </p>

      {err && (
        <div className="error-banner" role="alert">
          <TerminalSquare size={15} />
          <span>{err}</span>
        </div>
      )}
      <Results rows={rows} state={state} title="console" />
    </div>
  );
}
