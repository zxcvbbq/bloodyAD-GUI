import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Search, TerminalSquare } from "lucide-react";
import { CMDS, FAMILIES, FAMILY_DESC } from "./Rail";
import type { Command } from "../types";

const CONSOLE_ID = "__console__";

export function CommandPicker({
  active,
  family,
  onSelect,
  onFamily,
}: {
  active: string | null;
  family: string | null;
  onSelect: (id: string) => void;
  onFamily: (family: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  const label =
    active !== null
      ? active === CONSOLE_ID ? "console" : active
      : family !== null ? family
      : "Overview";

  const groups = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return FAMILIES.map((name) => ({
      name,
      cmds: CMDS.filter(
        (cmd) =>
          cmd.family === name &&
          (!needle ||
            cmd.id.toLowerCase().includes(needle) ||
            cmd.summary.toLowerCase().includes(needle) ||
            cmd.params.some((p) => p.name.toLowerCase().includes(needle)))
      ),
    })).filter((group) => group.cmds.length > 0);
  }, [query]);

  const showConsole = !query.trim() || "console".includes(query.trim().toLowerCase());

  const openPanel = () => {
    setQuery("");
    setOpen(true);
  };
  const closePanel = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  const pick = (id: string) => {
    onSelect(id);
    closePanel();
  };
  const pickFamily = (name: string | null) => {
    onFamily(name);
    closePanel();
  };

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  return (
    <div
      className="picker"
      ref={root}
      onPointerEnter={(event) => event.pointerType === "mouse" && !open && openPanel()}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse" && !root.current?.contains(document.activeElement)) setOpen(false);
      }}
      onBlur={(event) => {
        if (!root.current?.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        event.stopPropagation();
        closePanel();
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="picker-trigger"
        aria-label={`Commands, current view ${label}`}
        aria-controls="command-picker"
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : openPanel())}
      >
        <span className="picker-trigger-label mono">{label}</span>
        <ChevronDown size={13} aria-hidden />
      </button>

      <div id="command-picker" className="picker-panel" aria-label="Command picker" hidden={!open}>
        <div className="picker-search">
          <Search size={13} aria-hidden />
          <input
            className="picker-input"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Find a command"
            aria-label="Find a command"
            spellCheck={false}
            autoComplete="off"
          />
        </div>

        <div className="picker-scroll">
          {!query.trim() && label !== "Overview" && (
            <button type="button" className="picker-cmd" onClick={() => pickFamily(null)}>
              Overview
            </button>
          )}
          {showConsole && (
            <button type="button" className="picker-cmd picker-console" onClick={() => pick(CONSOLE_ID)}>
              <TerminalSquare size={12} aria-hidden />
              <span className="mono">console</span>
            </button>
          )}

          <div className="picker-groups">
            {groups.map((group) => (
              <section className="picker-section" key={group.name}>
                <button type="button" className="picker-family" onClick={() => pickFamily(group.name)}>
                  <span className="picker-family-name mono">{group.name}</span>
                  <span className="picker-family-desc">{FAMILY_DESC[group.name]}</span>
                  <span className="picker-family-count mono">{group.cmds.length}</span>
                </button>
                {group.cmds.map((cmd: Command) => (
                  <button
                    key={cmd.id}
                    type="button"
                    className="picker-cmd"
                    title={cmd.summary}
                    onClick={() => pick(cmd.id)}
                  >
                    {cmd.destructive && <span className="dot danger-dot" aria-hidden />}
                    <span className="picker-cmd-name mono">{cmd.id}</span>
                    <span className="picker-cmd-summary">{cmd.summary}</span>
                  </button>
                ))}
              </section>
            ))}
          </div>

          {!showConsole && groups.length === 0 && (
            <p className="picker-empty">No command matches this search.</p>
          )}
        </div>
      </div>
    </div>
  );
}
