import { useEffect, useMemo, useState } from "react";
import { Compass, ShieldAlert, Search as SearchIcon, ArrowRight, ArrowLeft } from "lucide-react";
import { SessionBand, blankSession } from "./components/SessionBand";
import { Rail, CMDS, FAMILIES, FAMILY_DESC } from "./components/Rail";
import { CommandDetail } from "./components/CommandDetail";
import { Console } from "./components/Console";
import { connect as apiConnect, disconnect as apiDisconnect, startEngine } from "./lib/backend";
import { EngineStatus } from "./lib/engine";
import type { Command, Session } from "./types";

export function App() {
  const [session, setSession] = useState<Session>(blankSession);
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState("");
  const [engine, setEngine] = useState<EngineStatus>({ state: "starting" });
  const [active, setActive] = useState<string | null>(null);
  const [family, setFamily] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [railOpen, setRailOpen] = useState(false);

  const goHome = () => {
    setActive(null);
    setFamily(null);
  };

  const goFamily = (f: string | null) => {
    setActive(null);
    setFamily(f);
  };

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
      setConnected(true);
      setInfo(r.info ?? "");
    } finally {
      setBusy(false);
    }
  };

  const onDisconnect = () => {
    setConnected(false);
    setInfo("");
    void apiDisconnect();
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

      <div className="body">
        <Rail
          active={active}
          onSelect={setActive}
          family={family}
          onFamily={goFamily}
          open={railOpen}
          setOpen={setRailOpen}
        />

        <main className="stage" id="main">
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
          {active === "__console__" && <Console connected={connected} />}
          {activeCmd && (
            <CommandDetail key={activeCmd.id} cmd={activeCmd} connected={connected} onBack={goHome} />
          )}
        </main>
      </div>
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
              One DC, one identity, reused by every operation.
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
  return "Engine ready. Connect a session to begin.";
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
