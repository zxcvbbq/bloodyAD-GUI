import { useMemo, useRef, useState } from "react";
import {
  Plug,
  ShieldCheck,
  ShieldOff,
  Globe,
  KeyRound,
  Fingerprint,
  FileKey2,
  ChevronDown,
  X,
} from "lucide-react";
import type { AuthMethod, Session, BackendMode } from "../types";
import { health } from "../lib/backend";

const AUTH_LABEL: Record<AuthMethod, string> = {
  password: "Password",
  nthash: "NT hash",
  kerberos: "Kerberos",
  certificate: "Certificate",
  integrated: "Windows (SSPI)",
};

export function blankSession(): Session {
  return {
    host: "",
    domain: "",
    username: "",
    auth: "password",
    password: "",
    nthash: "",
    kerberosValue: "",
    kerberosType: "ccache",
    certificate: "",
    secure: 1,
    gc: false,
    dcIp: "",
    dns: "",
    timeout: null,
    verbose: "INFO",
  };
}

interface Props {
  session: Session;
  onChange: (s: Session) => void;
  connected: boolean;
  mode: BackendMode;
  onMode: (m: BackendMode) => void;
  onConnect: () => Promise<void>;
  onDisconnect: () => void;
  busy: boolean;
  info: string;
  open: boolean;
  setOpen: (o: boolean) => void;
}

export function SessionBand({
  session,
  onChange,
  connected,
  mode,
  onMode,
  onConnect,
  onDisconnect,
  busy,
  info,
  open,
  setOpen,
}: Props) {
  const [err, setErr] = useState<string | null>(null);
  const set = (patch: Partial<Session>) => onChange({ ...session, ...patch });

  const secureLabel =
    session.secure === 1
      ? "LDAPS"
      : session.secure === 2
      ? "LDAPS (simple)"
      : session.secure === 3
      ? "LDAPS (no signing)"
      : "LDAP (plaintext)";

  const host = session.host || "no target";
  const who = session.username || "anonymous";

  return (
    <header className="band">
      <div className="band-left">
        <span className={`lamp ${connected ? "on" : ""}`} aria-hidden />
        <div className="band-title">
          <span className="brand">
            bloody<span className="brand-ad">AD</span>
          </span>
          {connected ? (
            <>
              <span className="band-sep">/</span>
              <span className="mono band-domain">{session.domain || "domain"}</span>
              <span className="band-sep">/</span>
              <span className="mono band-host">{host}</span>
            </>
          ) : (
            <span className="band-sep">/ not connected</span>
          )}
        </div>
      </div>

      <div className="band-right">
        {connected ? (
          <>
            <span className="chip">
              <Fingerprint size={13} /> {who}
            </span>
            <span className="chip" title={secureLabel}>
              {session.secure > 0 ? <ShieldCheck size={13} /> : <ShieldOff size={13} />}
              {secureLabel}
            </span>
            <span className="chip">
              <KeyRound size={13} /> {AUTH_LABEL[session.auth]}
            </span>
            <button className="btn ghost" onClick={onDisconnect}>
              Disconnect
            </button>
          </>
        ) : (
          <button className="btn ghost" onClick={() => setOpen(true)}>
            <Plug size={14} /> Connect <ChevronDown size={14} />
          </button>
        )}
      </div>

      {open && (
        <SessionDrawer
          session={session}
          set={set}
          onClose={() => setOpen(false)}
          onConnect={async () => {
            setErr(null);
            try {
              await onConnect();
              setOpen(false);
            } catch (e) {
              setErr((e as Error).message || "connection failed");
            }
          }}
          busy={busy}
          err={err}
          mode={mode}
          onMode={onMode}
          info={info}
        />
      )}
    </header>
  );
}

function SessionDrawer({
  session,
  set,
  onClose,
  onConnect,
  busy,
  err,
  mode,
  onMode,
  info,
}: {
  session: Session;
  set: (p: Partial<Session>) => void;
  onClose: () => void;
  onConnect: () => Promise<void>;
  busy: boolean;
  err: string | null;
  mode: BackendMode;
  onMode: (m: BackendMode) => void;
  info: string;
}) {
  const hostRef = useRef<HTMLInputElement>(null);
  const canConnect = session.host.trim().length > 0;

  return (
    <div className="drawer-wrap" role="dialog" aria-label="Connection settings">
      <button className="drawer-scrim" aria-label="Close" onClick={onClose} />
      <div className="drawer">
        <div className="drawer-head">
          <div>
            <div className="eyebrow">Session</div>
            <h2>Connect to a domain controller</h2>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="engine-row">
          <span className="eyebrow">Engine</span>
          <div className="seg">
            <button
              className={mode === "live" ? "seg-on" : ""}
              onClick={() => onMode("live")}
            >
              Live engine
            </button>
            <button
              className={mode === "demo" ? "seg-on" : ""}
              onClick={() => onMode("demo")}
            >
              Demo (synthetic)
            </button>
          </div>
        </div>
        {info && <p className="hint">{info}</p>}

        <div className="form-grid">
          <Field label="Host" required hint="Hostname or IP of the DC">
            <input
              ref={hostRef}
              className="input mono"
              placeholder="dc01.corp.example"
              value={session.host}
              onChange={(e) => set({ host: e.target.value })}
              autoFocus
            />
          </Field>
          <Field label="Domain" hint="NTLM domain / Kerberos realm">
            <input
              className="input mono"
              placeholder="corp.example"
              value={session.domain}
              onChange={(e) => set({ domain: e.target.value })}
            />
          </Field>
          <Field label="Username" hint="Principal name">
            <input
              className="input mono"
              placeholder="audit-reader"
              value={session.username}
              onChange={(e) => set({ username: e.target.value })}
            />
          </Field>
          <Field label="DC IP" hint="Only if the host doesn't resolve">
            <input
              className="input mono"
              placeholder="10.10.20.5"
              value={session.dcIp}
              onChange={(e) => set({ dcIp: e.target.value })}
            />
          </Field>
        </div>

        <div className="rail-label">
          <span className="eyebrow">Authentication</span>
          <div className="seg wrap">
            {(Object.keys(AUTH_LABEL) as AuthMethod[]).map((m) => (
              <button
                key={m}
                className={session.auth === m ? "seg-on" : ""}
                onClick={() => set({ auth: m })}
              >
                {AUTH_LABEL[m]}
              </button>
            ))}
          </div>
        </div>

        <div className="form-grid">
          {session.auth === "password" && (
            <Field label="Password" wide hint="Cleartext password">
              <input
                className="input mono"
                type="password"
                placeholder="••••••••"
                value={session.password}
                onChange={(e) => set({ password: e.target.value })}
              />
            </Field>
          )}
          {session.auth === "nthash" && (
            <Field label="NT hash" wide hint="LMHASH:NTHASH or NTHASH (pass-the-hash)">
              <input
                className="input mono"
                placeholder=":70016778cb0524c799ac25b439bd6a31"
                value={session.nthash}
                onChange={(e) => set({ nthash: e.target.value })}
              />
            </Field>
          )}
          {session.auth === "kerberos" && (
            <>
              <Field label="Key file type">
                <select
                  className="input mono"
                  value={session.kerberosType}
                  onChange={(e) =>
                    set({ kerberosType: e.target.value as Session["kerberosType"] })
                  }
                >
                  <option value="ccache">ccache</option>
                  <option value="kirbi">kirbi</option>
                  <option value="keytab">keytab</option>
                </select>
              </Field>
              <Field label="Key file" hint="Path to the ticket/key file">
                <input
                  className="input mono"
                  placeholder="/home/op/admin.ccache"
                  value={session.kerberosValue}
                  onChange={(e) => set({ kerberosValue: e.target.value })}
                />
              </Field>
            </>
          )}
          {session.auth === "certificate" && (
            <Field label="Certificate" wide hint="path/to/key:path/to/cert (PFX or PEM)">
              <input
                className="input mono"
                placeholder="/home/op/admin.key:/home/op/admin.crt"
                value={session.certificate}
                onChange={(e) => set({ certificate: e.target.value })}
              />
            </Field>
          )}
          {session.auth === "integrated" && (
            <p className="hint" style={{ gridColumn: "1 / -1" }}>
              Uses the current Windows logon (SSPI). Only available when the engine
              runs on a domain-joined Windows host.
            </p>
          )}
        </div>

        <div className="form-grid">
          <Field label="Transport" hint="Prefer LDAPS">
            <select
              className="input"
              value={session.secure}
              onChange={(e) => set({ secure: Number(e.target.value) as Session["secure"] })}
            >
              <option value={0}>LDAP — plaintext</option>
              <option value={1}>LDAPS — TLS</option>
              <option value={2}>LDAPS — simple bind</option>
              <option value={3}>LDAPS — no signing (debug)</option>
            </select>
          </Field>
          <Field label="Verbosity">
            <select
              className="input"
              value={session.verbose}
              onChange={(e) => set({ verbose: e.target.value as Session["verbose"] })}
            >
              <option>QUIET</option>
              <option>INFO</option>
              <option>DEBUG</option>
              <option>TRACE</option>
            </select>
          </Field>
          <Field label="DNS server" hint="For inter-domain lookups">
            <input
              className="input mono"
              placeholder="10.10.20.5"
              value={session.dns}
              onChange={(e) => set({ dns: e.target.value })}
            />
          </Field>
          <Field label="Timeout (s)">
            <input
              className="input mono"
              type="number"
              min={0}
              placeholder="30"
              value={session.timeout ?? ""}
              onChange={(e) =>
                set({ timeout: e.target.value ? Number(e.target.value) : null })
              }
            />
          </Field>
        </div>

        <div className="toggles">
          <label className="switch">
            <input
              type="checkbox"
              checked={session.gc}
              onChange={(e) => set({ gc: e.target.checked })}
            />
            <span>Global Catalog (GC)</span>
          </label>
        </div>

        {err && (
          <p className="field-error" role="alert">
            {err}
          </p>
        )}

        <div className="drawer-foot">
          <span className="eyebrow">
            <Globe size={12} /> {secureLabel(session.secure)}
          </span>
          <div className="row-gap">
            <button className="btn ghost" onClick={onClose}>
              Cancel
            </button>
            <button
              className="btn primary"
              disabled={!canConnect || busy}
              onClick={onConnect}
            >
              {busy ? "Connecting…" : "Connect"}
              {session.auth === "kerberos" ? <FileKey2 size={14} /> : <Plug size={14} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function secureLabel(n: number) {
  return n > 0 ? "TLS" : "plaintext";
}

export function Field({
  label,
  children,
  hint,
  wide,
  required,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
  wide?: boolean;
  required?: boolean;
}) {
  return (
    <label className={`field ${wide ? "wide" : ""}`}>
      <span className="field-label">
        {label}
        {required && <span className="req"> *</span>}
      </span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

// probe whether the engine is live; used at boot
export function useEngineProbe() {
  const [h, setH] = useState<{ live: boolean; reason?: string }>({ live: false });
  useMemo(() => {
    health().then((r) => setH({ live: r.ok, reason: r.reason }));
  }, []);
  return h;
}
