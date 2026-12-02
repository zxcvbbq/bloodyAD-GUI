#!/usr/bin/env python3
"""bloodyAD engine.

A tiny local HTTP server that imports the real bloodyAD package and streams
structured results as newline-delimited JSON. The Tauri window talks to it
over 127.0.0.1 only.

Endpoints
    GET  /api/health        -> {ok, version, badldap}
    POST /api/connect       -> bind a session (validated lazily)
    POST /api/run           -> {id, values}   stream rows
    POST /api/console       -> {family, name, args}  stream rows
    POST /api/disconnect

Run:  python sidecar/bloodyad_sidecar.py [--port 8765]
"""
from __future__ import annotations

import argparse
import asyncio
import hashlib
import hmac
import importlib
import inspect
import json
import logging
import os
import secrets
import sys
import traceback
import types
from pathlib import Path

# --- locate the vendored bloodyAD package -------------------------------
HERE = Path(__file__).resolve().parent
REPO = HERE.parent
PKG_ROOT = REPO / "bloodyAD"
if str(PKG_ROOT) not in sys.path:
    sys.path.insert(0, str(PKG_ROOT))

STATE = {
    "version": None,
    "badldap": False,
    "mods": {},
    "conn": None,
    "token": None,
    "lock": asyncio.Lock(),
}


def _load():
    """Import the command modules without starting the CLI."""
    try:
        import bloodyAD  # noqa: F401
        from bloodyAD.network.config import Config, ConnectionHandler

        for name in ("get", "add", "set", "remove"):
            STATE["mods"][name] = importlib.import_module(f"bloodyAD.cli_modules.{name}")
        STATE["Config"] = Config
        STATE["ConnectionHandler"] = ConnectionHandler
        try:
            from importlib.metadata import version

            STATE["version"] = version("bloodyAD")
        except Exception:
            STATE["version"] = "local"
    except Exception as e:
        STATE["load_error"] = f"{type(e).__name__}: {e}"


def _make_config(s: dict):
    """Translate the GUI session blob into a bloodyAD Config (mirrors main.py)."""
    auth = ""
    scheme = "ldap"
    secure = int(s.get("secure") or 0)
    if s.get("gc"):
        scheme = "gc"
    elif secure >= 1:
        scheme = "ldaps"
        if secure >= 2:
            auth = "simple"

    krb_args = None
    if s.get("auth") == "kerberos":
        ktype = s.get("kerberosType") or "ccache"
        krb_args = [f"{ktype}={s.get('kerberosValue')}"] if s.get("kerberosValue") else []
        if s.get("kerberosValue") and "=" in str(s["kerberosValue"]):
            # allow raw "kdc=..." style already
            krb_args = [str(s["kerberosValue"])]

    password = ""
    if s.get("auth") == "password":
        password = s.get("password") or ""
    elif s.get("auth") == "nthash":
        password = s.get("nthash") or ""

    cert = ""
    if s.get("auth") == "certificate":
        cert = s.get("certificate") or ""

    timeout = s.get("timeout") or None
    conf = STATE["Config"](
        scheme=scheme,
        host=s.get("host") or "",
        domain=s.get("domain") or "",
        username=s.get("username") or "",
        password=password,
        kerberos=s.get("auth") == "kerberos",
        certificate=cert,
        dcip=s.get("dcIp") or "",
        krb_args=krb_args,
        dns=s.get("dns") or "",
        timeout=timeout or 0,
        auth=auth,
        debug=secure,
    )
    return conf


def _serialize(value, depth=0):
    """Turn bloodyAD values into JSON-safe structures."""
    if depth > 8:
        return str(value)
    if value is None or isinstance(value, (bool, int, float, str)):
        return value
    if isinstance(value, (bytes, bytearray)):
        try:
            return value.decode("utf-8", "replace")
        except Exception:
            return value.hex()
    if isinstance(value, dict):
        return {str(k): _serialize(v, depth + 1) for k, v in value.items()}
    if isinstance(value, (list, tuple, set)):
        return [_serialize(v, depth + 1) for v in value]
    if isinstance(value, types.GeneratorType):
        return _serialize(list(value), depth + 1)
    # objects with __dict__
    if hasattr(value, "toDict"):
        try:
            return _serialize(value.toDict(), depth + 1)
        except Exception:
            pass
    if hasattr(value, "__dict__"):
        try:
            return {k: _serialize(v, depth + 1) for k, v in vars(value).items() if not k.startswith("_")}
        except Exception:
            pass
    return str(value)


async def _invoke(func, conn, params, sink):
    """Call a bloodyAD command and stream whatever it returns."""
    result = func(conn, **params)

    async def drain_agen(agen):
        async for entry in agen:
            await sink({"type": "row", "data": _serialize(entry)})

    if hasattr(result, "__aiter__"):
        await drain_agen(result)
        return
    out = await result if inspect.isawaitable(result) else result
    if out is None or isinstance(out, bool):
        return
    if isinstance(out, types.AsyncGeneratorType):
        await drain_agen(out)
        return
    if isinstance(out, types.GeneratorType):
        for entry in out:
            await sink({"type": "row", "data": _serialize(entry)})
        return
    if isinstance(out, (list, tuple)):
        for entry in out:
            await sink({"type": "row", "data": _serialize(entry)})
        return
    if isinstance(out, dict):
        await sink({"type": "row", "data": _serialize(out)})
        return
    await sink({"type": "result", "data": _serialize(out)})


def _resolve_command(cid):
    family, _, name = cid.partition(".")
    mod = STATE["mods"].get(family)
    if not mod:
        raise KeyError(f"unknown family {family!r}")
    fn = getattr(mod, name, None)
    if fn is None:
        raise KeyError(f"unknown command {cid!r}")
    return fn


async def _ensure_conn(session):
    if STATE["conn"] is not None:
        return STATE["conn"]
    conf = _make_config(session)
    STATE["conn"] = STATE["ConnectionHandler"](config=conf)
    return STATE["conn"]


# ----------------------------- HTTP ------------------------------------
def _handler(send, action):
    """Returns an aiohttp handler that streams JSON lines for one action."""

    async def handler(request):
        body = await request.json()
        response = request.app["aiohttp"].StreamResponse(
            headers={
                "Content-Type": "application/x-ndjson",
                "Cache-Control": "no-store",
                "X-Accel-Buffering": "no",
            }
        )
        started = False
        pending = []

        async def sink(msg):
            nonlocal started
            if not started:
                pending.append(msg)
                return
            await response.write((json.dumps(msg, default=str) + "\n").encode())

        try:
            async with STATE["lock"]:
                if action == "connect":
                    prev = STATE["conn"]
                    STATE["conn"] = None
                    if prev is not None:
                        try:
                            await prev.closeLdap()
                        except Exception:
                            pass
                    username = str(body.get("username", ""))
                    try:
                        conf = _make_config(body)
                        conn = STATE["ConnectionHandler"](config=conf)
                        ldap = await conn.getLdap()
                        STATE["conn"] = conn
                    finally:
                        body = None
                    out = {
                        "ok": True,
                        "info": f"Connected to {getattr(ldap,'domainname','')} as {username}",
                    }
                    return request.app["aiohttp"].json_response(out)

                if action == "run":
                    if STATE["conn"] is None:
                        raise RuntimeError("No active session. Connect from the session panel first.")
                    fn = _resolve_command(body["id"])
                    await response.prepare(request)
                    started = True
                    for m in pending:
                        await response.write((json.dumps(m, default=str) + "\n").encode())
                    await _invoke(fn, STATE["conn"], body.get("values", {}), sink)
                    await response.write(b'{"type":"done"}\n')
                    await response.write_eof()
                    return response

                if action == "console":
                    if STATE["conn"] is None:
                        raise RuntimeError("Not connected.")
                    family = body.get("family", "get")
                    name = body.get("name", "object")
                    args = body.get("args", [])
                    fn = getattr(STATE["mods"][family], name)
                    sig = inspect.signature(fn)
                    names = [p for p in sig.parameters if p != "conn"]
                    kw = {}
                    i = 0
                    while i < len(args):
                        a = args[i]
                        if a.startswith("--"):
                            key = a[2:].replace("-", "_")
                            if key in names:
                                typ = sig.parameters[key].annotation
                                if sig.parameters[key].default is False:
                                    kw[key] = True
                                    i += 1
                                    continue
                                val = args[i + 1] if i + 1 < len(args) else ""
                                kw[key] = _coerce(typ, val)
                                i += 2
                                continue
                        i += 1
                    await response.prepare(request)
                    started = True
                    for m in pending:
                        await response.write((json.dumps(m, default=str) + "\n").encode())
                    await _invoke(fn, STATE["conn"], kw, sink)
                    await response.write(b'{"type":"done"}\n')
                    await response.write_eof()
                    return response

                if action == "disconnect":
                    conn, STATE["conn"] = STATE["conn"], None
                    if conn is not None:
                        try:
                            await conn.closeLdap()
                        except Exception:
                            pass
                    return request.app["aiohttp"].json_response({"ok": True})

            return request.app["aiohttp"].json_response({"ok": False, "error": "unknown action"}, status=404)
        except Exception as e:  # surface real errors to the UI
            tb = traceback.format_exc()
            logging.getLogger("sidecar").error(tb)
            if not started:
                # Nothing streamed yet: a JSON error keeps connect/run parsable.
                return request.app["aiohttp"].json_response(
                    {"ok": False, "error": f"{type(e).__name__}: {e}"}, status=500
                )
            try:
                await response.write(
                    (json.dumps({"type": "error", "message": f"{type(e).__name__}: {e}"}) + "\n").encode()
                )
                await response.write(b'{"type":"done"}\n')
                await response.write_eof()
                return response
            except Exception:
                return request.app["aiohttp"].json_response(
                    {"ok": False, "error": str(e)}, status=500
                )

    return handler


def _make_cors(web):
    """Handle the preflight. Response headers are added in on_response_prepare,
    which also covers responses the streaming handlers send before returning."""

    @web.middleware
    async def middleware(request, handler):
        if request.method == "OPTIONS":
            return web.Response(status=204)
        return await handler(request)

    return middleware


def _add_cors(request, response):
    origin = request.headers.get("Origin", "")
    if origin in ALLOWED_ORIGINS:
        response.headers["Access-Control-Allow-Origin"] = origin
        response.headers["Access-Control-Allow-Headers"] = "Content-Type, X-Engine-Token"
        response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
        response.headers["Vary"] = "Origin"


async def _on_response_prepare(request, response):
    _add_cors(request, response)


def _make_guard(web):
    @web.middleware
    async def token_guard(request, handler):
        if request.method == "POST" and not hmac.compare_digest(
            request.headers.get("X-Engine-Token", ""), STATE["token"] or ""
        ):
            return web.json_response({"ok": False, "error": "invalid engine token"}, status=403)
        return await handler(request)

    return token_guard


ALLOWED_ORIGINS = (
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    # Tauri 2 serves the packaged UI from this origin on Windows.
    "http://tauri.localhost",
    "https://tauri.localhost",
    "tauri://localhost",
)


def _coerce(typ, val):
    try:
        name = getattr(typ, "__name__", str(typ))
        if name == "int":
            return int(val)
        if name == "bool":
            return val.lower() in ("1", "true", "yes")
    except Exception:
        pass
    return val


async def main(port: int, parent_pid: int = 0, token_file: str = ""):
    from aiohttp import web

    if parent_pid and sys.platform == "win32":
        # Exit with the desktop shell; an orphan would keep the session and port alive.
        import ctypes
        import threading

        def reap():
            k32 = ctypes.windll.kernel32
            h = k32.OpenProcess(0x00100000, False, parent_pid)  # SYNCHRONIZE
            if not h:
                os._exit(0)
            k32.WaitForSingleObject(h, 0xFFFFFFFF)
            os._exit(0)

        threading.Thread(target=reap, daemon=True).start()

    _load()
    try:
        import badldap  # noqa: F401

        STATE["badldap"] = True
    except Exception:
        STATE["badldap"] = False
    if STATE.get("load_error"):
        print(f"  engine unavailable: {STATE['load_error']}", flush=True)

    STATE["token"] = secrets.token_urlsafe(32)
    if token_file:
        # The shell passes a path only it knows; the UI reads the token from the shell.
        Path(token_file).write_text(STATE["token"], encoding="utf-8")

    app = web.Application(middlewares=[_make_cors(web), _make_guard(web)])
    app["aiohttp"] = web
    app.on_response_prepare.append(_on_response_prepare)
    app.router.add_get("/api/health", lambda r: web.json_response(
        {
            "ok": True,
            "version": STATE["version"],
            "badldap": STATE["badldap"],
            "loadError": STATE.get("load_error"),
            # Proof that this listener holds the launch token. The UI checks it
            # before sending a session, so a stale process cannot collect one.
            "proof": hmac.new(
                STATE["token"].encode(), b"healthy", hashlib.sha256
            ).hexdigest(),
        }
    ))
    for action in ("connect", "run", "console", "disconnect"):
        app.router.add_post(f"/api/{action}", _handler(web, action))

    runner = web.AppRunner(app)
    await runner.setup()
    site = web.TCPSite(runner, "127.0.0.1", port)
    await site.start()
    print(f"bloodyAD engine listening on http://127.0.0.1:{port}", flush=True)
    print(f"  version: {STATE['version']}  badldap: {STATE['badldap']}", flush=True)
    await asyncio.Event().wait()


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--parent-pid", type=int, default=0)
    ap.add_argument("--token-file", default="")
    args = ap.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    try:
        asyncio.run(main(args.port, args.parent_pid, args.token_file))
    except KeyboardInterrupt:
        pass
