import { useMemo, useState } from "react";
import {
  Copy,
  Check,
  Download,
  Braces,
  Table2,
  ShieldHalf,
  ScrollText,
  ChevronRight,
  ChevronDown,
} from "lucide-react";
import type { StreamRow } from "../types";

type View = "table" | "acl" | "json" | "raw";

const ACL_KEYS = [
  "ACE",
  "trustee",
  "right",
  "permission",
  "scope",
  "type",
  "inherited",
  "principal",
];

export function Results({
  rows,
  state,
  title,
}: {
  rows: StreamRow[];
  state: "idle" | "running" | "done" | "error";
  title: string;
}) {
  const [selectedView, setView] = useState<View>("table");
  const [copied, setCopied] = useState(false);

  const dataRows = rows.filter((r) => r.type === "row");
  const logs = rows.filter((r) => r.type !== "row");
  const table = useMemo(() => toTable(dataRows.map((r) => r.data)), [dataRows]);
  const looksAcl = useMemo(() => isAcl(table), [table]);

  const hasAcl = looksAcl && table.columns.length > 1;
  const view = selectedView === "acl" && !hasAcl ? "table" : selectedView;

  const copy = async () => {
    await navigator.clipboard.writeText(JSON.stringify(dataRows.map((r) => r.data), null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  const download = () => {
    const blob = new Blob(
      [JSON.stringify(dataRows.map((r) => r.data), null, 2)],
      { type: "application/json" }
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${title.replace(/[^a-z0-9.]+/gi, "_")}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  if (state === "idle") {
    return (
      <div className="results empty">
        <div className="empty-mark" aria-hidden>
          <ScrollText size={30} strokeWidth={1.2} />
        </div>
        <p className="empty-title">Output</p>
        <p className="empty-sub">
          Results appear here in Table, JSON, and Stream views, with an ACL view when available.
        </p>
      </div>
    );
  }

  return (
    <div className="results">
      <div className="results-head">
        <div className="seg small wrap" role="group" aria-label="Output view">
          <button aria-pressed={view === "table"} className={view === "table" ? "seg-on" : ""} onClick={() => setView("table")}>
            <Table2 size={13} /> Table
          </button>
          {hasAcl && (
            <button aria-pressed={view === "acl"} className={view === "acl" ? "seg-on" : ""} onClick={() => setView("acl")}>
              <ShieldHalf size={13} /> ACL
            </button>
          )}
          <button aria-pressed={view === "json"} className={view === "json" ? "seg-on" : ""} onClick={() => setView("json")}>
            <Braces size={13} /> JSON
          </button>
          <button aria-pressed={view === "raw"} className={view === "raw" ? "seg-on" : ""} onClick={() => setView("raw")}>
            <ScrollText size={13} /> Stream
          </button>
        </div>
        <div className="results-count mono">
          {dataRows.length} {dataRows.length === 1 ? "entry" : "entries"}
          {state === "running" && <span className="live"> · streaming…</span>}
        </div>
        <div className="row-gap">
          <button className="icon-btn" onClick={copy} aria-label="Copy JSON" title="Copy JSON">
            {copied ? <Check size={15} /> : <Copy size={15} />}
          </button>
          <button className="icon-btn" onClick={download} aria-label="Export JSON" title="Export JSON">
            <Download size={15} />
          </button>
        </div>
      </div>

      <div className="results-body">
        {view === "table" && <DataTable table={table} />}
        {view === "acl" && <AclLedger table={table} />}
        {view === "json" && <JsonView rows={dataRows} />}
        {view === "raw" && <StreamView logs={logs} />}
      </div>
    </div>
  );
}

// ---------- table model ----------
interface TableModel {
  columns: string[];
  rows: Record<string, unknown>[];
}

function toTable(objs: unknown[]): TableModel {
  const rows = objs.filter((o) => o && typeof o === "object") as Record<string, unknown>[];
  const cols: string[] = [];
  for (const r of rows) {
    for (const k of Object.keys(r)) if (!cols.includes(k)) cols.push(k);
  }
  // order: dn first, then alphabetical
  cols.sort((a, b) => {
    const da = a === "distinguishedName" || a === "dn" ? -1 : 0;
    const db = b === "distinguishedName" || b === "dn" ? -1 : 0;
    return da - db || a.localeCompare(b);
  });
  return { columns: cols, rows };
}

function isAcl(t: TableModel): boolean {
  if (!t.columns.length) return false;
  const hits = t.columns.filter((c) => ACL_KEYS.includes(c)).length;
  return hits >= 2;
}

function fmt(v: unknown): string {
  if (v === null || v === undefined) return "(missing)";
  if (Array.isArray(v)) return v.map(fmt).join(", ");
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

function DataTable({ table }: { table: TableModel }) {
  const [sort, setSort] = useState<{ col: string; dir: 1 | -1 } | null>(null);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());

  if (!table.columns.length) {
    return <p className="muted-note">The operation returned no entries.</p>;
  }

  const rows = [...table.rows];
  if (sort) {
    rows.sort((a, b) => {
      const av = fmt(a[sort.col]);
      const bv = fmt(b[sort.col]);
      return av.localeCompare(bv) * sort.dir;
    });
  }

  const toggle = (i: number) => {
    const n = new Set(expanded);
    n.has(i) ? n.delete(i) : n.add(i);
    setExpanded(n);
  };

  return (
    <div className="table-scroll">
      <table className="data-table">
        <thead>
          <tr>
            <th className="gutter" aria-label="expand" />
            {table.columns.map((c) => (
              <th
                key={c}
                className={sort?.col === c ? "sorted" : ""}
                aria-sort={sort?.col === c ? (sort.dir === 1 ? "ascending" : "descending") : undefined}
              >
                <button
                  type="button"
                  className="column-sort"
                  onClick={() => setSort((s) => ({ col: c, dir: s?.col === c && s.dir === 1 ? -1 : 1 }))}
                >
                  {c}
                  {sort?.col === c && <span className="sort-arrow" aria-hidden>{sort.dir === 1 ? "↑" : "↓"}</span>}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <RowSet key={i} row={r} cols={table.columns} open={expanded.has(i)} toggle={() => toggle(i)} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RowSet({
  row,
  cols,
  open,
  toggle,
}: {
  row: Record<string, unknown>;
  cols: string[];
  open: boolean;
  toggle: () => void;
}) {
  const primary = cols.find((c) => c === "distinguishedName" || c === "dn");
  return (
    <>
      <tr className={open ? "open" : ""} onClick={toggle}>
        <td className="gutter">
          <button className="chev" aria-label={open ? "Collapse" : "Expand"}>
            {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          </button>
        </td>
        {cols.map((c) => (
          <td key={c} className={c === primary ? "mono strong" : "mono"} title={fmt(row[c])}>
            {truncate(fmt(row[c]))}
          </td>
        ))}
      </tr>
      {open && (
        <tr className="detail-row">
          <td className="gutter" />
          <td colSpan={cols.length}>
            <div className="detail-grid">
              {Object.entries(row).map(([k, v]) => (
                <div className="detail-pair" key={k}>
                  <span className="detail-key mono">{k}</span>
                  <span className="detail-val mono">{fmt(v)}</span>
                </div>
              ))}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

function truncate(s: string, n = 90) {
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}

// ---------- ACL ledger ----------
function AclLedger({ table }: { table: TableModel }) {
  if (!table.columns.length) return <p className="muted-note">The operation returned an empty ledger.</p>;
  const cols = table.columns.filter((c) => c !== "distinguishedName" && c !== "dn");
  const dn = table.columns.find((c) => c === "distinguishedName" || c === "dn");
  return (
    <div className="ledger">
      <div className="ledger-head">
        <span className="eyebrow">Ledger</span>
        <span className="eyebrow">{table.rows.length} entries</span>
      </div>
      {table.rows.map((r, i) => (
        <div className="ledger-entry" key={i}>
          {dn && <div className="ledger-dn mono">{fmt(r[dn])}</div>}
          <div className="ledger-pairs">
            {cols.map((c) => (
              <div className="ledger-pair" key={c}>
                <span className="ledger-key mono">{c}</span>
                <span className={`ledger-val mono ${c === "right" || c === "permission" ? "emph" : ""}`}>
                  {fmt(r[c])}
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// ---------- JSON ----------
function JsonView({ rows }: { rows: StreamRow[] }) {
  const text = JSON.stringify(rows.map((r) => r.data), null, 2);
  return <pre className="json-view mono">{text || "[]"}</pre>;
}

// ---------- stream ----------
function StreamView({ logs }: { logs: StreamRow[] }) {
  if (!logs.length) return <p className="muted-note">Log output appears here.</p>;
  return (
    <div className="stream mono">
      {logs.map((l, i) => (
        <div className={`stream-line ${l.type}`} key={i}>
          <span className="stream-tag">{l.type === "result" ? "ok" : l.type}</span>
          <span>{fmt(l.data)}</span>
        </div>
      ))}
    </div>
  );
}
