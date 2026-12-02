# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Tauri 2 desktop app (Rust shell + native WebView2 window) with a React + TypeScript UI, and a Python sidecar process that imports the existing `bloodyAD` package directly and streams structured JSON over localhost. Toolchain verified on this machine: Rust 1.98, Node 24, WebView2 158, Python 3.12. User decision: "a app launch, not web app" — it ships and opens as a desktop application.

## Users

A solo offensive-security operator working a CRTO-style lab or a client AD engagement, at a workstation, in long sessions, often in a dark room. They already know Active Directory attack paths and the bloodyAD vocabulary (ACLs, delegation, shadow credentials, dcsync, gMSA, DNS). They are fluent in the CLI and are not the audience for an "intro". What they lack is speed and recall: the CLI demands memorising 31 verb/parameter combinations, exact DN/SID syntax, and quoting rules, and it makes every action a separate shell invocation with no state.

## Product Purpose

A desktop application that makes every bloodyAD operation reachable through buttons, typed fields, and labelled descriptions instead of hand-typed commands — full parity with the `get` / `add` / `set` / `remove` / `msldap` command families plus a raw console for anything not yet modeled. It holds one persistent authenticated session, shows what each action will change before it runs, and turns command output into readable, filterable, exportable evidence. Success: an operator completes an enumeration-to-action workflow without opening a terminal or consulting the wiki for syntax.

## Positioning

Not a wrapper that shells out to the CLI and scrapes stdout. It imports the bloodyAD package in-process, so results stay structured (LDAP entries as objects, security descriptors as parsed ACLs, streams as live rows), each action is a typed form generated from the real command signatures, and the session, credentials, and target stay live across actions. The CLI stays the reference implementation; the GUI is a first-class client of the same code.

## Operating Context

- Persistent session: one DC/host, one auth method (NTLM password, NT hash pass-the-hash, Kerberos ccache/keytab/kirbi, certificate/PKINIT, or integrated Windows auth), reused across every action, closable and re-targetable without restarting.
- Works against a lab DC or a client DC over LDAPS, possibly through a SOCKS proxy. Trust boundaries apply: credentials are sensitive, LDAPS is the recommended transport, output may contain secrets (gMSA passwords, shadow-credential PFX, dcsync hashes).
- Read workflows dominate: `get object/search/children/membership/trusts/dnsDump/writable/bloodhound`. Write workflows are deliberate, destructive, and irreversible in some cases (set password, dcsync, shadowCredentials, object delete, AddKeyCredentialLink) — these need confirmation and a visible statement of what changes.
- Evidence handling: results must be readable as tables, expandable to raw values, copyable, filterable, and exportable as JSON. Security descriptors must be rendered as resolved ACEs, not opaque base64.
- Offline proof: the GUI is verifiable without a live DC via a synthetic-data demo mode, because the local environment has no domain controller.

## Capabilities and Constraints

- 31 commands across 4 families (`get` 8, `add` 11, `set` 4, `remove` 8), plus a raw console for anything not yet formed, all exposed as forms with the exact parameter names, types, defaults, literal choices, and docstrings from the source. Boolean flags are toggles, `list` params are repeatable value rows, `Literal[...]` params are selects.
- Connection options are global and precede the verb in the CLI (`-d -u -p -H -s -k -c -i --dns -t --gc -v --json -f`); the GUI makes them session settings. Command params follow the verb.
- `get` returns async-generator streams; `add`/`set`/`remove` return lists of dicts or log lines. The sidecar must stream both incrementally.
- Requires `badldap` and the other dependencies installed; the sidecar must surface a clear error when they are missing, and the GUI must still be explorable (demo mode) when the backend is unavailable.
- No native/binary assets exist in the repo. All demo data is synthetic and must be labelled as such.
- Terminology is the tool's own; do not rename commands (e.g. keep `add dcsync`, `add shadowCredentials`).

## Evidence on Hand

- Source at `bloodyAD/bloodyAD/`: `main.py` (global args, dynamic parser generation), `cli_modules/{get,add,set,remove}.py` (command signatures + docstrings), `network/config.py` (Config/ConnectionHandler/auth), `network/ldap.py`, `formatters/` (ACL/security-descriptor rendering, `createACE`). Local version 2.5.7.
- `BLOODYAD-GUIDE.md`: a CRTO study guide describing the command families, their real semantics, and the evidence each does/doesn't prove.
- No design system, no screenshots, no product website. The tool's own visual identity is the README's red-on-black logo.

## Product Principles

1. Every action is a form with its real fields and its real description — no syntax to remember, no quoting to get wrong.
2. The session is the spine: connect once, act many times, see the target and identity at all times.
3. Show the change before the change: destructive actions state exactly what they will modify, and confirm.
4. Output is evidence: structured, readable, filterable, copyable, exportable — parsed, never raw stdout.
5. The CLI is the source of truth for capability; the GUI never hides a command or invents a parameter.

## Accessibility & Inclusion

Keyboard-first: reachable and operable without a mouse (this audience lives on keyboards). Visible focus states, semantic labels on every field and icon-only control, reduced-motion respected, and text contrast meeting 4.5:1 against the dark surfaces. No reliance on neon or colour alone to convey state — destructive and success states carry icon and text.
