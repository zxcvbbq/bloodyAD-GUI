// Backend: talks to the Python engine the desktop shell started. The UI learns
// the loopback port and launch token over Tauri IPC, verifies the engine holds
// the token, and only then sends a session.
import type { Command, Session, StreamRow } from "../types";
import type { EngineStatus } from "./engine";
import { engineProof, inTauri, invoke } from "./ipc";

export const API_BASE = "/api";

let base = API_BASE;
let token = "";

export interface RunHandlers {
  onRow: (row: StreamRow) => void;
  onDone: () => void;
  onError: (message: string) => void;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const headers = (): Record<string, string> =>
  token
    ? { "Content-Type": "application/json", "X-Engine-Token": token }
    : { "Content-Type": "application/json" };

async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return await Promise.race([
    p,
    new Promise<T>((_, rej) => setTimeout(() => rej(new Error("timeout")), ms)),
  ]);
}

// Called once at boot. Retries while the engine finishes importing.
export async function startEngine(): Promise<EngineStatus> {
  if (!inTauri) {
    const h = await health();
    return h.ready
      ? { state: "ready", version: h.version }
      : { state: "error", reason: "Start the engine: python sidecar/bloodyad_sidecar.py" };
  }

  let last = "engine did not start";
  for (let attempt = 0; attempt < 20; attempt++) {
    try {
      const port = await invoke<number | null>("engine_port");
      const secret = await invoke<string | null>("engine_token");
      if (port == null || !secret) {
        last = "engine is not running";
      } else {
        base = `http://127.0.0.1:${port}/api`;
        token = secret;
        const r = await withTimeout(fetch(`${base}/health`), 1500);
        if (r.ok) {
          const j = await r.json();
          const expected = await engineProof(secret);
          if (j.proof === expected) {
            if (j.badldap === false || j.loadError) {
              return { state: "error", reason: `Engine dependencies are missing: ${j.loadError ?? "badldap"}` };
            }
            return { state: "ready", version: j.version };
          }
          last = "engine token verification failed";
        }
      }
    } catch (e) {
      last = (e as Error).message;
    }
    await sleep(400);
  }
  token = "";
  return { state: "error", reason: `Engine unavailable: ${last}` };
}

export async function health(): Promise<{ ok: boolean; ready: boolean; version?: string; reason?: string }> {
  try {
    const r = await withTimeout(fetch(`${base}/health`), 1500);
    if (!r.ok) throw new Error(String(r.status));
    const j = await r.json();
    return { ok: true, ready: j.badldap !== false && !j.loadError, version: j.version ?? undefined };
  } catch {
    return { ok: false, ready: false, reason: "The engine is not running." };
  }
}

export async function connect(s: Session): Promise<{ ok: boolean; info?: string; error?: string }> {
  if (inTauri && !token) return { ok: false, error: "The engine is not ready." };
  try {
    const r = await withTimeout(
      fetch(`${base}/connect`, { method: "POST", headers: headers(), body: JSON.stringify(s) }),
      20000
    );
    return await r.json();
  } catch (e) {
    return { ok: false, error: `Engine unreachable: ${(e as Error).message}` };
  }
}

export async function disconnect(): Promise<void> {
  if (inTauri && !token) return;
  try {
    await fetch(`${base}/disconnect`, { method: "POST", headers: headers(), body: "{}" });
  } catch {
    // The shell stops the engine on window close; a failed call changes nothing.
  }
}

async function post(action: string, body: unknown, h: RunHandlers, signal: AbortSignal): Promise<void> {
  if (inTauri && !token) {
    h.onError("The engine is not ready.");
    h.onDone();
    return;
  }
  try {
    const r = await withTimeout(
      fetch(`${base}/${action}`, { method: "POST", headers: headers(), body: JSON.stringify(body), signal }),
      3000
    );
    if (!r.ok || !r.body) {
      const text = await r.text().catch(() => "");
      throw new Error(text || `engine returned ${r.status}`);
    }
    await readStream(r.body, h);
  } catch (e) {
    if ((e as Error).name === "AbortError") return;
    h.onError(`Run did not complete: ${(e as Error).message}`);
    h.onDone();
  }
}

export function runCommand(cmd: Command, values: Record<string, unknown>, h: RunHandlers, signal: AbortSignal) {
  return post("run", { id: cmd.id, values }, h, signal);
}

export function runConsole(family: string, name: string, args: string[], h: RunHandlers, signal: AbortSignal) {
  return post("console", { family, name, args }, h, signal);
}

async function readStream(body: ReadableStream<Uint8Array>, h: RunHandlers): Promise<void> {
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
        /* skip a malformed line */
      }
    }
  }
  h.onDone();
}
