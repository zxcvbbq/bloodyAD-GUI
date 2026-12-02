// Thin wrapper over Tauri IPC. The shell holds the engine port and token, so
// the UI can only reach the engine instance the shell started.
type Internals = {
  invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
};

export const inTauri =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in (window as object);

export async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const internals = (window as unknown as { __TAURI_INTERNALS__?: Internals }).__TAURI_INTERNALS__;
  if (!internals) throw new Error("Open this window from the bloodyAD desktop app.");
  return (await internals.invoke(cmd, args)) as T;
}

const enc = new TextEncoder();

// The engine proves it holds the launch token by returning an HMAC over a fixed
// label. A listener that does not know the token cannot produce it, so the UI
// never sends credentials to a stale or impostor port.
export async function engineProof(token: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(token),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode("healthy"));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}
