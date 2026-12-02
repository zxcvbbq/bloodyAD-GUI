import { useMemo, useRef, useState } from "react";
import {
  Play,
  Loader2,
  ShieldAlert,
  AlertTriangle,
  RotateCcw,
  TerminalSquare,
} from "lucide-react";
import type { Command, StreamRow } from "../types";
import { CommandForm, initialValues, buildPayload, useValidation, type Values } from "./CommandForm";
import { Results } from "./Results";
import { OutputPane } from "./OutputPane";
import { runCommand } from "../lib/backend";

interface Props {
  cmd: Command;
  connected: boolean;
  mode: "live" | "demo" | "offline";
}

export function CommandDetail({ cmd, connected, mode }: Props) {
  const [values, setValues] = useState<Values>(() => initialValues(cmd));
  const [rows, setRows] = useState<StreamRow[]>([]);
  const [state, setState] = useState<"idle" | "running" | "done" | "error">("idle");
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const errs = useValidation(cmd, values);

  const payload = useMemo(() => buildPayload(cmd, values), [cmd, values]);

  // build the exact CLI line the operation maps to (mirrors main.py)
  const cliPreview = useMemo(() => {
    const parts = ["bloodyAD", "--host <HOST>"];
    for (const p of cmd.params) {
      const v = values[p.name];
      if (p.kind === "bool") {
        if (v) parts.push(`--${p.name.replace(/_/g, "-")}`);
      } else if (p.kind === "list") {
        (Array.isArray(v) ? v : []).forEach((x) => {
          if (String(x).trim()) parts.push(`--${p.name.replace(/_/g, "-")} ${x}`);
        });
      } else if (v !== "" && v !== null && v !== undefined) {
        parts.push(`--${p.name.replace(/_/g, "-")} ${v}`);
      }
    }
    return `${parts[0]} ${parts[1]} ${cmd.family} ${cmd.name} \\\n    ${parts.slice(2).join(" \\\n    ")}`;
  }, [cmd, values]);

  const run = async () => {
    setError(null);
    setRows([]);
    setState("running");
    abort.current = new AbortController();
    try {
      await runCommand(
        cmd,
        payload,
        {
          onRow: (r) => setRows((prev) => [...prev, r]),
          onDone: () => setState((s) => (s === "error" ? s : "done")),
          onError: (m) => {
            setError(m);
            setState("error");
          },
        },
        abort.current.signal,
        mode
      );
    } catch (e) {
      setError((e as Error).message);
      setState("error");
    }
  };

  const requestRun = () => {
    if (cmd.destructive) setConfirm(true);
    else run();
  };

  const reset = () => {
    abort.current?.abort();
    setValues(initialValues(cmd));
    setRows([]);
    setState("idle");
    setError(null);
  };

  return (
    <div className="detail">
      <div className="detail-scroll">
        <header className="detail-head">
          <div className="detail-kicker">
            <span className="eyebrow">{cmd.family}</span>
            <span className="kicker-slash">/</span>
            <span className="eyebrow">{mode === "demo" ? "synthetic preview" : "live"}</span>
          </div>
          <h1 className="detail-title">{cmd.name}</h1>
          <p className="detail-summary">{cmd.summary}</p>
          {cmd.destructive && (
            <div className="danger-banner" role="note">
              <ShieldAlert size={15} />
              <span>
                This operation <strong>changes directory state</strong> and cannot be undone
                from here. Review the fields, then confirm.
              </span>
            </div>
          )}
        </header>

        <section className="register">
          <div className="register-head">
            <span className="eyebrow">Fields</span>
            <span className="eyebrow">{cmd.params.length} parameters</span>
          </div>
          <CommandForm cmd={cmd} values={values} onChange={setValues} disabled={state === "running"} />
        </section>

        <section className="cli-preview">
          <div className="register-head">
            <span className="eyebrow">
              <TerminalSquare size={12} /> Equivalent command
            </span>
            <span className="eyebrow">read-only</span>
          </div>
          <pre className="cli-code mono">{cliPreview}</pre>
        </section>
      </div>

      <footer className="run-bar">
        <div className="run-left">
          {errs.length > 0 ? (
            <span className="run-hint warn">{errs[0]}</span>
          ) : !connected && mode === "live" ? (
            <span className="run-hint">Connect a session to run against a DC.</span>
          ) : (
            <span className="run-hint">
              {mode === "demo" ? "Runs against synthetic data" : "Runs against the connected DC"}
            </span>
          )}
        </div>
        <div className="row-gap">
          <button className="btn ghost" onClick={reset} disabled={state === "running"}>
            <RotateCcw size={14} /> Reset
          </button>
          <button
            className="btn primary"
            onClick={requestRun}
            disabled={state === "running" || errs.length > 0 || (!connected && mode === "live")}
            aria-busy={state === "running"}
          >
            {state === "running" ? (
              <>
                <Loader2 size={14} className="spin" /> Running
              </>
            ) : (
              <>
                <Play size={14} /> {cmd.destructive ? "Review & run" : "Run"}
              </>
            )}
          </button>
        </div>
      </footer>

      <OutputPane>
        {error && (
          <div className="error-banner" role="alert">
            <AlertTriangle size={15} />
            <span>{error}</span>
          </div>
        )}
        <Results rows={rows} state={state} title={cmd.id} />
      </OutputPane>

      {confirm && (
        <ProofSheet
          cmd={cmd}
          payload={payload}
          cli={cliPreview}
          onCancel={() => setConfirm(false)}
          onConfirm={() => {
            setConfirm(false);
            run();
          }}
        />
      )}
    </div>
  );
}

function ProofSheet({
  cmd,
  payload,
  cli,
  onCancel,
  onConfirm,
}: {
  cmd: Command;
  payload: Values;
  cli: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const [ack, setAck] = useState(false);
  return (
    <div className="modal-wrap" role="dialog" aria-modal="true" aria-label="Confirm operation">
      <button className="drawer-scrim" aria-label="Cancel" onClick={onCancel} />
      <div className="proof">
        <div className="proof-stamp" aria-hidden>
          <AlertTriangle size={20} />
          <span className="eyebrow">Before → after</span>
        </div>
        <h2 className="proof-title">
          Run <span className="mono">{cmd.family} {cmd.name}</span>?
        </h2>
        <p className="proof-sub">
          This writes to the connected directory. The engine will perform exactly the
          operation below — no dry run.
        </p>

        <div className="proof-grid">
          <span className="proof-key">Operation</span>
          <span className="proof-val mono">{cmd.id}</span>
          {Object.entries(payload).map(([k, v]) => (
            <FragmentPair key={k} k={k} v={v} />
          ))}
        </div>

        <details className="proof-cli">
          <summary className="eyebrow">Equivalent command</summary>
          <pre className="cli-code mono">{cli}</pre>
        </details>

        <div className="proof-foot">
          <label className="switch">
            <input
              id="proof-ack"
              type="checkbox"
              checked={ack}
              onChange={(e) => setAck(e.target.checked)}
            />
            <span>I understand this modifies the directory</span>
          </label>
          <div className="row-gap">
            <button className="btn ghost" onClick={onCancel} autoFocus>
              Cancel
            </button>
            <button className="btn danger" disabled={!ack} onClick={onConfirm}>
              <ShieldAlert size={14} /> Run operation
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function FragmentPair({ k, v }: { k: string; v: unknown }) {
  return (
    <>
      <span className="proof-key mono">{k}</span>
      <span className="proof-val mono">
        {Array.isArray(v) ? v.join(", ") : typeof v === "boolean" ? (v ? "yes" : "no") : String(v)}
      </span>
    </>
  );
}
