import { useMemo, useState } from "react";
import { Search, ChevronDown, ChevronRight } from "lucide-react";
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
}: {
  active: string | null;
  onSelect: (id: string) => void;
}) {
  const [q, setQ] = useState("");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [showConsole, setShowConsole] = useState(false);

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
    <nav className="rail" aria-label="Commands">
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
            <section className="rail-group" key={fam}>
              <button
                className="rail-group-head"
                onClick={() => setCollapsed((c) => ({ ...c, [fam]: !c[fam] }))}
                aria-expanded={!isCollapsed}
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
                        onClick={() => onSelect(c.id)}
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
          className={`rail-item console-item ${showConsole ? "active" : ""}`}
          onClick={() => onSelect("__console__")}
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
