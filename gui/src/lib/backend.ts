// Backend: talks to the Python sidecar when present, otherwise answers with
// synthetic data so the whole app is explorable without a domain controller.
import type { Command, Session, StreamRow } from "../types";
import * as demo from "./demoData";

export interface Health {
  ok: boolean;
  mode: "live" | "demo";
  reason?: string;
  version?: string;
}

// The packaged desktop app has no Vite proxy, so it calls the engine directly.
const isTauri =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in (window as object);
export const API_BASE = isTauri ? "http://127.0.0.1:8765/api" : "/api";
const BASE = API_BASE;

async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return await Promise.race([
    p,
    new Promise<T>((_, rej) => setTimeout(() => rej(new Error("timeout")), ms)),
  ]);
}

export async function health(): Promise<Health> {
  try {
    const r = await withTimeout(fetch(`${BASE}/health`), 1500);
    if (!r.ok) throw new Error(String(r.status));
    const j = await r.json();
    // The engine is up but the LDAP libraries under it are missing, so no
    // session could ever run: present the synthetic path instead of a dead
    // "live" state.
    if (j.badldap === false || j.loadError) {
      return {
        ok: true,
        mode: "demo",
        version: j.version ?? undefined,
        reason: `Engine ${j.version ?? ""} loaded but ${
          j.loadError ?? "the LDAP stack (badldap) is missing"
        }. Showing synthetic data; install the dependencies to run live.`,
      };
    }
    return { ok: true, mode: "live", ...j };
  } catch (e) {
    return {
      ok: false,
      mode: "demo",
      reason:
        "The Python engine is not running. Showing synthetic data so every screen is explorable. Start it with `python sidecar/bloodyad_sidecar.py`.",
    };
  }
}

export async function connect(
  s: Session
): Promise<{ ok: boolean; info?: string; error?: string }> {
  try {
    const r = await withTimeout(
      fetch(`${BASE}/connect`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(s),
      }),
      15000
    );
    return await r.json();
  } catch {
    // demo: pretend success
    await sleep(650);
    return {
      ok: true,
      info: `Demo session as ${s.username || demo.DEMO_USER} @ ${s.host || demo.DEMO_DC} (synthetic)`,
    };
  }
}

export interface RunHandlers {
  onRow: (row: StreamRow) => void;
  onDone: () => void;
  onError: (message: string) => void;
}

export async function runCommand(
  cmd: Command,
  values: Record<string, unknown>,
  h: RunHandlers,
  signal: AbortSignal,
  mode: "live" | "demo" | "offline" = "live"
): Promise<void> {
  // Demo mode never touches the engine: it may be up but unconnected, and a
  // "not connected" error would replace the synthetic answer.
  if (mode === "demo") {
    await demoRun(cmd, values, h, signal);
    return;
  }
  // Try the live engine first.
  try {
    const r = await withTimeout(
      fetch(`${BASE}/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: cmd.id, values }),
        signal,
      }),
      2000
    );
    if (!r.ok || !r.body) throw new Error("no stream");
    await readStream(r.body, h);
    return;
  } catch (e) {
    if ((e as Error).name === "AbortError") return;
    // demo fallback
  }
  await demoRun(cmd, values, h, signal);
}

async function readStream(
  body: ReadableStream<Uint8Array>,
  h: RunHandlers
): Promise<void> {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const msg = JSON.parse(line);
        if (msg.type === "done") h.onDone();
        else if (msg.type === "error") h.onError(msg.message);
        else h.onRow(msg as StreamRow);
      } catch {
        /* ignore malformed line */
      }
    }
  }
  h.onDone();
}

// ---- demo engine: plausible, labelled synthetic responses per command ----
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function emit(h: RunHandlers, rows: StreamRow[], step = 90) {
  for (const row of rows) {
    if (row.type === "row") {
      h.onRow(row);
      await sleep(step);
    } else {
      h.onRow(row);
      await sleep(40);
    }
  }
}

async function demoRun(
  cmd: Command,
  values: Record<string, unknown>,
  h: RunHandlers,
  signal: AbortSignal
): Promise<void> {
  const t = (s: unknown) => String(s ?? "").trim();
  const id = cmd.id;

  h.onRow({
    type: "info",
    data: `demo · ${id} ${Object.entries(values)
      .filter(([, v]) => v !== "" && v !== null && v !== undefined)
      .map(([k, v]) => `${k}=${Array.isArray(v) ? v.join(",") : v}`)
      .join(" ")}`,
  });
  await sleep(220);

  if (id === "get.membership") {
    const target = t(values.target) || "casey.helpdesk";
    const rows = demo.memberships.map((m) => ({ type: "row" as const, data: m }));
    h.onRow({ type: "info", data: `groups for ${target} (synthetic)` });
    await emit(h, rows);
  } else if (id === "get.object") {
    const target = t(values.target).toLowerCase();
    const obj =
      demo.objects[target as keyof typeof demo.objects] ??
      demo.objects["casey.helpdesk"];
    const row: Record<string, unknown> = {};
    for (const [k, v] of obj) row[k] = v;
    await emit(h, [{ type: "row", data: row }]);
  } else if (id === "get.search") {
    await emit(
      h,
      demo.searchRows.map((r) => ({ type: "row" as const, data: r }))
    );
  } else if (id === "get.children") {
    await emit(
      h,
      demo.childrenRows.map((r) => ({ type: "row" as const, data: r }))
    );
  } else if (id === "get.writable") {
    await emit(
      h,
      demo.writableRows.map((r) => ({ type: "row" as const, data: r }))
    );
  } else if (id === "get.trusts") {
    h.onRow({ type: "info", data: "corp.example (root)" });
    await emit(
      h,
      demo.trustRows.slice(1).map((r) => ({
        type: "row",
        data: { trust: `${r.direction}  ${r.domain}  (${r.note})` },
      }))
    );
  } else if (id === "get.dnsDump") {
    await emit(
      h,
      demo.dnsRows.map((r) => ({ type: "row" as const, data: r }))
    );
  } else if (id === "get.bloodhound") {
    const p = t(values.path) || "CurrentPath";
    h.onRow({ type: "info", data: `collecting synthetic graph → ${p}.zip` });
    await sleep(900);
    h.onRow({ type: "result", data: `Demo: graph.zip written (synthetic, 42 nodes)` });
  } else if (id.startsWith("add.") || id.startsWith("set.") || id.startsWith("remove.")) {
    const target = t(values.target || values.group || values.trustee || values.sAMAccountName);
    h.onRow({ type: "warn", data: "demo mode: no directory was modified" });
    await sleep(400);
    h.onRow({
      type: "result",
      data: `${id} would apply to ${target || "(target)"} — synthetic, nothing changed`,
    });
  } else {
    h.onRow({ type: "result", data: `Demo result for ${id} (synthetic)` });
  }

  if (!signal.aborted) h.onDone();
}
