import { useEffect, useMemo, useRef, useState } from "react";
import { Search, ChevronDown, ChevronRight, X } from "lucide-react";
import type { Command } from "../types";
import commands from "../data/commands.json";

const CMDS = commands as unknown as Command[];
const FAMILIES = ["get", "add", "set", "remove"] as const;
const FAMILY_DESC: Record<string, string> = {
  get: "Read the directory",
  add: "Grant and create",
  set: "Change a value",
  remove: "Revoke and delete",
};

export function Rail({
  active,
  onSelect,
  family,
  onFamily,
  open,
  setOpen,
}: {
  active: string | null;
  onSelect: (id: string) => void;
  family: string | null;
  onFamily: (f: string | null) => void;
  open: boolean;
  setOpen: (o: boolean) => void;
}) {
  const [q, setQ] = useState("");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const toggle = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => closeButton.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const closeRail = () => {
    if (!open) return;
    setOpen(false);
    toggle.current?.focus();
  };

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return CMDS;
    return CMDS.filter(
      (c) =>
        c.id.toLowerCase().includes(needle) ||
        c.summary.toLowerCase().includes(needle) ||
        c.params.some((p) => p.name.toLowerCase().includes(needle))
    );
  }, [q]);

  return (
    <>
      <button
        className="rail-toggle"
        ref={toggle}
        aria-controls="command-navigation"
        aria-expanded={open}
        onClick={() => open ? closeRail() : setOpen(true)}
      >
        <MenuIcon /> Commands
      </button>
      <nav
        id="command-navigation"
        className={`rail ${open ? "rail-open" : ""}`}
        aria-label="Commands"
        onKeyDown={(event) => {
          if (open && event.key === "Escape") {
            event.stopPropagation();
            closeRail();
          }
        }}
      >
      <button className="rail-close icon-btn" ref={closeButton} onClick={closeRail} aria-label="Close commands">
        <X size={16} />
      </button>
      <button
        className={`rail-item home-item ${active === null && family === null ? "active" : ""}`}
        onClick={() => {
          onFamily(null);
          closeRail();
        }}
      >
        <HomeIcon />
        <span className="rail-item-name">Overview</span>
      </button>

      <div className="rail-search">
        <Search size={14} className="rail-search-icon" />
        <input
          className="rail-input"
          placeholder="Find a command…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          spellCheck={false}
          aria-label="Find a command"
        />
      </div>

      <div className="rail-scroll">
        {FAMILIES.map((fam) => {
          const items = filtered.filter((c) => c.family === fam);
          if (!items.length) return null;
          const isCollapsed = collapsed[fam];
          return (
            <section className={`rail-group ${family === fam ? "fam-focus" : ""}`} key={fam}>
              <button
                className="rail-group-head"
                onClick={() => {
                  if (active !== null || family === fam) {
                    setCollapsed((c) => ({ ...c, [fam]: !c[fam] }));
                  } else {
                    onFamily(fam);
                    setCollapsed((c) => ({ ...c, [fam]: false }));
                    closeRail();
                  }
                }}
                aria-expanded={!isCollapsed}
                aria-pressed={family === fam}
              >
                {isCollapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                <span className="rail-group-name">{fam}</span>
                <span className="rail-group-count mono">{items.length}</span>
              </button>
              {!isCollapsed && (
                <ul className="rail-list">
                  {items.map((c) => (
                    <li key={c.id}>
                      <button
                        className={`rail-item ${active === c.id ? "active" : ""}`}
                        onClick={() => {
                          onSelect(c.id);
                          closeRail();
                        }}
                        title={c.summary}
                      >
                        <span className="rail-item-name mono">{c.name}</span>
                        {c.destructive && (
                          <span className="dot danger-dot" aria-hidden="true" />
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}

        <button
          className={`rail-item console-item ${active === "__console__" ? "active" : ""}`}
          onClick={() => {
            onSelect("__console__");
            closeRail();
          }}
        >
          <TerminalIcon />
          <span className="rail-item-name mono">console</span>
        </button>
      </div>

      <div className="rail-foot">
        <span className="eyebrow">{CMDS.length} operations</span>
        <span className="eyebrow">v2.5.7</span>
      </div>
    </nav>
    </>
  );
}

function MenuIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <line x1="4" y1="7" x2="20" y2="7" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="4" y1="17" x2="20" y2="17" />
    </svg>
  );
}

function HomeIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V21h14V9.5" />
    </svg>
  );
}

function TerminalIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <polyline points="4 17 10 11 4 5" />
      <line x1="12" y1="19" x2="20" y2="19" />
    </svg>
  );
}

export { CMDS, FAMILIES, FAMILY_DESC };
