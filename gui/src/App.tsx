import { useEffect, useMemo, useState } from "react";
import { Compass, ShieldAlert, Search as SearchIcon, ArrowRight } from "lucide-react";
import { SessionBand, blankSession } from "./components/SessionBand";
import { Rail, CMDS, FAMILIES, FAMILY_DESC } from "./components/Rail";
import { CommandDetail } from "./components/CommandDetail";
import { Console } from "./components/Console";
import { connect as apiConnect, health } from "./lib/backend";
import type { BackendMode, Command, Session } from "./types";

export function App() {
  const [session, setSession] = useState<Session>(blankSession);
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState("");
  const [mode, setMode] = useState<BackendMode>("demo");
  const [active, setActive] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    health().then((h) => {
      setMode(h.mode);
      setInfo(h.reason ?? "");
    });
  }, []);

  const onConnect = async () => {
    setBusy(true);
    try {
      const r = await apiConnect(session);
      if (!r.ok) throw new Error(r.error || "Connection failed");
      setConnected(true);
      setInfo(r.info ?? "");
      setMode(mode === "live" ? "live" : "demo");
    } finally {
      setBusy(false);
    }
  };

  const onDisconnect = () => {
    setConnected(false);
    setInfo("");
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
        mode={mode}
        onMode={setMode}
        onConnect={onConnect}
        onDisconnect={onDisconnect}
        busy={busy}
        info={info}
        open={drawerOpen}
        setOpen={setDrawerOpen}
      />

      <div className="body">
        <Rail active={active} onSelect={setActive} />

        <main className="stage" id="main">
          {!active && (
            <Overview
              mode={mode}
              connected={connected}
              onPick={setActive}
              onConnect={() => setDrawerOpen(true)}
            />
          )}
          {active === "__console__" && <Console connected={connected} mode={mode} />}
          {activeCmd && (
            <CommandDetail
              key={activeCmd.id}
              cmd={activeCmd}
              connected={connected}
              mode={mode}
            />
          )}
        </main>
      </div>
    </div>
  );
}

function Overview({
  mode,
  connected,
  onPick,
  onConnect,
}: {
  mode: BackendMode;
  connected: boolean;
  onPick: (id: string) => void;
  onConnect: () => void;
}) {
  const picks = [
    { id: "get.membership", label: "Who belongs where", sub: "Resolve a principal's groups" },
    { id: "get.object", label: "Read an object", sub: "Attributes or a resolved DACL" },
    { id: "get.writable", label: "What you can write", sub: "Your effective rights" },
    { id: "add.shadowCredentials", label: "Shadow credentials", sub: "Add key credential material" },
  ];

  return (
    <div className="overview">
      <div className="overview-head">
        <div className="overview-mark" aria-hidden>
          <Compass size={26} strokeWidth={1.1} />
        </div>
        <div>
          <div className="eyebrow">The cabinet</div>
          <h1 className="overview-title">
            Every bloodyAD operation,<br />
            set in movable type.
          </h1>
          <p className="overview-lede">
            Pick a family, fill the fields, read the result. The command line is still here —
            underneath, generated from the same code — but you never have to type it.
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
                <button key={f} className="fam-card" onClick={() => onPick(items[0].id)}>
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
        <span>
          {mode === "demo"
            ? "Demo mode: all data below is synthetic. Connect the Python engine to run against a real DC."
            : "Live engine connected. Destructive operations require confirmation."}
        </span>
      </div>
    </div>
  );
}
