import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { AlertTriangle, Compass, ShieldAlert, Search as SearchIcon, ArrowRight, ArrowLeft } from "lucide-react";
import { SessionBand, blankSession } from "./components/SessionBand";
import { CMDS, FAMILIES, FAMILY_DESC } from "./components/Rail";
import { CommandPicker } from "./components/CommandPicker";
import { CommandDetail } from "./components/CommandDetail";
import { Console } from "./components/Console";
import { GraphPane } from "./components/GraphPane";
import { OutputPane } from "./components/OutputPane";
import { Results } from "./components/Results";
import { connect as apiConnect, disconnect as apiDisconnect, startEngine } from "./lib/backend";
import { EngineStatus } from "./lib/engine";
import { EMPTY_GRAPH, record, seed, type DirectoryGraph } from "./lib/graph";
import type { Command, Session, StreamRow } from "./types";


export function App() {
  const [session, setSession] = useState<Session>(blankSession);
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState("");
  const [engine, setEngine] = useState<EngineStatus>({ state: "starting" });
  const [active, setActive] = useState<string | null>(null);
  const [family, setFamily] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [graph, setGraph] = useState<DirectoryGraph>(EMPTY_GRAPH);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [run, setRun] = useState<RunView>(blankRun);
  const sessionGeneration = useRef(0);
  const generation = sessionGeneration.current;
  const running = run.state === "running";

  const onRun = (
    cmd: Command | null,
    rows: StreamRow[],
    state: RunView["state"],
    error: string | null,
    values: Record<string, unknown> = {},
  ) => {
    if (generation !== sessionGeneration.current) return;
    if (state === "idle") {
      if (run.title === cmd?.id) setRun(blankRun);
      return;
    }
    setRun({ title: cmd?.id ?? "Console", rows, state, error });
    if (state === "done" || state === "error") {
      const time = new Date().toISOString();
      setGraph((current) => record(current, cmd, values, rows, state === "done", time));
      setSelectedId(null);
    }
  };

  const goFamily = (next: string | null) => {
    setActive(null);
    setFamily(next);
  };
  const goHome = () => goFamily(null);

  useEffect(() => {
    let live = true;
    startEngine().then((s) => live && setEngine(s));
    return () => {
      live = false;
    };
  }, []);

  const onConnect = async () => {
    setBusy(true);
    try {
      const r = await apiConnect(session);
      if (!r.ok) throw new Error(r.error || "The session could not be established.");
      sessionGeneration.current += 1;
      setSession(session);
      setConnected(true);
      setInfo(r.info ?? "");
      setGraph(seed(session));
      setSelectedId(null);
      setRun(blankRun);
    } finally {
      setBusy(false);
    }
  };

  const onDisconnect = async () => {
    sessionGeneration.current += 1;
    setConnected(false);
    setInfo("");
    setGraph(EMPTY_GRAPH);
    setSelectedId(null);
    setRun(blankRun);
    setBusy(true);
    try {
      await apiDisconnect();
    } finally {
      setBusy(false);
    }
  };

  const activeCmd = useMemo(
    () => (active && active !== "__console__" ? CMDS.find((c) => c.id === active) ?? null : null),
    [active]
  );

  return (
    <div className="app">
      <SessionBand
        session={session}
        onChange={setSession}
        connected={connected}
        engine={engine}
        onConnect={onConnect}
        onDisconnect={onDisconnect}
        busy={busy}
        info={info}
        open={drawerOpen}
        setOpen={setDrawerOpen}
      />

      <SplitWorkspace
        picker={
          <CommandPicker
            active={active}
            family={family}
            onSelect={setActive}
            onFamily={goFamily}
          />
        }
        graph={<GraphPane graph={graph} selectedId={selectedId} onSelect={setSelectedId} />}
        run={run}
      >
        {!active && family && <FamilyView family={family} onPick={setActive} onBack={goHome} />}
        {!active && !family && (
          <Overview
            environment={engine}
            connected={connected}
            onPick={setActive}
            onFamily={goFamily}
            onConnect={() => setDrawerOpen(true)}
          />
        )}
        {active === "__console__" && (
          <Console connected={connected} running={running} onRun={(rows, state, error) => onRun(null, rows, state, error)} />
        )}
        {activeCmd && (
          <CommandDetail
            key={activeCmd.id}
            cmd={activeCmd}
            connected={connected}
            running={running}
            onBack={goHome}
            onRun={(rows, state, error, values) => onRun(activeCmd, rows, state, error, values)}
          />
        )}
      </SplitWorkspace>
    </div>
  );
}

function Overview({
  environment,
  connected,
  onPick,
  onFamily,
  onConnect,
}: {
  environment: EngineStatus;
  connected: boolean;
  onPick: (id: string) => void;
  onFamily: (f: string) => void;
  onConnect: () => void;
}) {
  const picks = [
    { id: "get.membership", label: "Group membership" },
    { id: "get.object", label: "Object details" },
    { id: "get.writable", label: "Write permissions" },
    { id: "add.shadowCredentials", label: "Shadow credentials" },
  ];

  return (
    <div className="overview">
      <div className="overview-head">
        <div className="overview-mark" aria-hidden>
          <Compass size={26} strokeWidth={1.1} />
        </div>
        <div>
          <h1 className="overview-title">Operations overview</h1>
          <p className="overview-lede">
            Choose an operation, fill in its fields, and view the output. The form shows the equivalent command.
          </p>
        </div>
      </div>

      {!connected && (
        <button className="cta" onClick={onConnect}>
          <span>
            <span className="cta-title">Connect a session</span>
            <span className="cta-sub">
              Domain controller and authentication settings
            </span>
          </span>
          <ArrowRight size={18} />
        </button>
      )}

      <div className="overview-grid">
        <section className="ov-panel">
          <div className="register-head">
            <span className="eyebrow">Families</span>
            <span className="eyebrow">{CMDS.length} operations</span>
          </div>
          <div className="fam-grid">
            {FAMILIES.map((f) => {
              const items = CMDS.filter((c) => c.family === f);
              return (
                <button key={f} className="fam-card" onClick={() => onFamily(f)}>
                  <span className="fam-name">{f}</span>
                  <span className="fam-desc">{FAMILY_DESC[f]}</span>
                  <span className="fam-count mono">{items.length}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="ov-panel">
          <div className="register-head">
            <span className="eyebrow">
              <SearchIcon size={12} /> Common starts
            </span>
          </div>
          <div className="pick-list">
            {picks.map((p) => (
              <button key={p.id} className="pick-row" onClick={() => onPick(p.id)}>
                <span>
                  <span className="pick-label">{p.label}</span>
                  <span className="pick-sub mono">{p.id}</span>
                </span>
                <ArrowRight size={15} />
              </button>
            ))}
          </div>
        </section>
      </div>

      <div className="overview-note">
        <ShieldAlert size={14} />
        <span>{statusLine(environment, connected)}</span>
      </div>
    </div>
  );
}

function statusLine(environment: EngineStatus, connected: boolean) {
  if (environment.state === "starting") return "Starting the engine.";
  if (environment.state === "error") return environment.reason;
  if (connected) return "Session connected. Directory changes require confirmation.";
  return "Engine available.";
}

function FamilyView({
  family,
  onPick,
  onBack,
}: {
  family: string;
  onPick: (id: string) => void;
  onBack: () => void;
}) {
  const items = CMDS.filter((c) => c.family === family);
  return (
    <div className="overview">
      <button className="back-link" onClick={onBack}>
        <ArrowLeft size={14} /> Overview
      </button>
      <div className="overview-head">
        <div>
          <h1 className="overview-title">{family}</h1>
          <p className="overview-lede">
            {FAMILY_DESC[family]}. Choose from {items.length} operations.
          </p>
        </div>
      </div>
      <div className="ov-panel">
        <div className="pick-list">
          {items.map((c) => (
            <button key={c.id} className="pick-row" onClick={() => onPick(c.id)}>
              <span>
                <span className="pick-label">
                  {cmdTitle(c)} {c.destructive && <span className="dot danger-dot" aria-hidden />}
                </span>
                <span className="pick-sub mono">{c.id}</span>
              </span>
              <ArrowRight size={15} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function cmdTitle(c: Command) {
  return c.name.replace(/([a-z])([A-Z])/g, "$1 $2");
}

// Havoc-style workspace: the command picker and the activity transcript on the
// left, the directory map on the right, one draggable divider between them.
const WIDTH_KEY = "bloodyad.split-width";
const WIDTH_MIN = 36;
const WIDTH_MAX = 64;

function readWidth() {
  try {
    const n = Number(localStorage.getItem(WIDTH_KEY));
    return Number.isFinite(n) && n >= WIDTH_MIN && n <= WIDTH_MAX ? n : 50;
  } catch {
    return 50;
  }
}

type RunView = { title: string; rows: StreamRow[]; state: "idle" | "running" | "done" | "error"; error: string | null };
const blankRun: RunView = { title: "", rows: [], state: "idle", error: null };

function SplitWorkspace({
  picker,
  graph,
  run,
  children,
}: {
  picker: ReactNode;
  graph: ReactNode;
  run: RunView;
  children: ReactNode;
}) {
  const [width, setWidth] = useState(readWidth);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; width: number; total: number } | null>(null);

  const resize = (next: number) => {
    const rounded = Math.round(Math.max(WIDTH_MIN, Math.min(WIDTH_MAX, next)));
    setWidth(rounded);
    try {
      localStorage.setItem(WIDTH_KEY, String(rounded));
    } catch {
      // The split still moves for this session.
    }
  };

  return (
    <div className="stage-split" ref={stage} style={{ "--left-width": `calc(${width}% - ${width * 0.09}px)` } as CSSProperties}>
      <div className="stage-left">
        <div className="stage-tools">{picker}</div>
        <div className="stage-column">
          <main className="stage" id="main">
            {children}
          </main>
          <OutputPane>
            {run.error && (
              <div className="error-banner" role="alert">
                <AlertTriangle size={15} />
                <span>{run.error}</span>
              </div>
            )}
            <Results key={run.title} rows={run.rows} state={run.state} title={run.title} />
          </OutputPane>
        </div>
      </div>

      <div
        className="split-handle"
        role="separator"
        tabIndex={0}
        aria-label="Resize directory view"
        aria-orientation="vertical"
        aria-controls="graph-pane"
        aria-valuemin={WIDTH_MIN}
        aria-valuemax={WIDTH_MAX}
        aria-valuenow={width}
        aria-valuetext={`${width}% command panel`}
        onPointerDown={(event) => {
          const total = stage.current?.getBoundingClientRect().width ?? 0;
          if (!event.isPrimary || event.button !== 0 || !total) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX, width, total: total - 9 };
        }}
        onPointerMove={(event) => {
          const start = drag.current;
          if (!start || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
          resize(start.width + ((event.clientX - start.x) / start.total) * 100);
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
        onKeyDown={(event) => {
          switch (event.key) {
            case "ArrowRight": resize(width + 4); break;
            case "ArrowLeft": resize(width - 4); break;
            case "Home": resize(WIDTH_MIN); break;
            case "End": resize(WIDTH_MAX); break;
            default: return;
          }
          event.preventDefault();
        }}
      />

      <div className="stage-right" id="graph-pane">{graph}</div>
    </div>
  );
}
