import { useState } from "react";
import { Layers, List } from "lucide-react";
import type { ActivityEntry, DirectoryGraph, GraphNode } from "../lib/graph";

// The right half of the workspace. Nodes appear as the session touches
// directory objects; the newest activity entry for a node is one click away.

const GROUPS: Array<{ title: string; kinds: GraphNode["kind"][] }> = [
  { title: "Domain controllers", kinds: ["controller"] },
  { title: "Groups and accounts", kinds: ["group", "account"] },
  { title: "Targets", kinds: ["object"] },
];

const clock = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });

export function GraphPane({
  graph,
  selectedId,
  onSelect,
}: {
  graph: DirectoryGraph;
  selectedId: number | null;
  onSelect: (id: number) => void;
}) {
  const [view, setView] = useState<"topology" | "list">("topology");
  const domain = graph.nodes.find((node) => node.kind === "domain") ?? null;
  const activity = [...graph.activity].reverse();
  const selected = activity.find((entry) => entry.id === selectedId) ?? activity[0];
  const affected = new Set(selected?.nodeIds ?? []);
  const latestByNode = new Map<string, ActivityEntry>();
  for (const entry of graph.activity) {
    for (const nodeId of entry.nodeIds) latestByNode.set(nodeId, entry);
  }
  const controllers = graph.nodes.filter((node) => node.kind === "controller").length;
  const objects = graph.nodes.filter((node) => node.kind !== "domain" && node.kind !== "controller").length;

  const nodeButton = (node: GraphNode) => {
    const entry = latestByNode.get(node.id);
    return (
      <button
        key={node.id}
        type="button"
        className={`graph-node${affected.has(node.id) ? " affected" : ""}`}
        title={node.label}
        disabled={!entry}
        onClick={() => entry && onSelect(entry.id)}
      >
        <span className="graph-node-label">{node.label}</span>
        {affected.has(node.id) && <span className="node-flag">In selected action</span>}
      </button>
    );
  };

  return (
    <section className="graph-pane" aria-labelledby="graph-title">
      <div className="graph-head">
        <div>
          <h2 className="graph-title" id="graph-title">Directory session</h2>
          <p className="graph-meta mono">
            {controllers} {controllers === 1 ? "controller" : "controllers"} · {objects} {objects === 1 ? "object" : "objects"}
          </p>
        </div>
        <div className="seg small" role="group" aria-label="Directory view">
          <button aria-pressed={view === "topology"} className={view === "topology" ? "seg-on" : ""} onClick={() => setView("topology")}>
            <Layers size={13} aria-hidden /> Topology
          </button>
          <button aria-pressed={view === "list"} className={view === "list" ? "seg-on" : ""} onClick={() => setView("list")}>
            <List size={13} aria-hidden /> List
          </button>
        </div>
      </div>

      <div className="graph-body">
        {!domain ? (
          <div className="graph-empty">
            <p className="graph-empty-title">Connect a session to begin</p>
            <p className="graph-empty-sub">The domain controller and run history appear here during the session.</p>
          </div>
        ) : view === "topology" ? (
          <div className="topology">
            <div className="topology-root">
              <span className="graph-node domain-node" title={domain.label}>
                <span className="graph-node-label">{domain.label}</span>
              </span>
              <span className="topology-domain">Domain</span>
            </div>
            <div className="topology-groups">
              {GROUPS.map((group) => {
                const nodes = graph.nodes.filter((node) => group.kinds.includes(node.kind));
                return (
                  <section className="topology-group" key={group.title}>
                    <h3 className="topology-group-title">
                      {group.title} <span className="topology-count mono">{nodes.length}</span>
                    </h3>
                    {nodes.length ? nodes.map(nodeButton) : <p className="topology-none">None yet</p>}
                  </section>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="graph-list">
            {graph.nodes.map((node) => {
              const entry = latestByNode.get(node.id);
              return (
                <button
                  key={node.id}
                  type="button"
                  className={`graph-row${affected.has(node.id) ? " affected" : ""}`}
                  disabled={!entry}
                  onClick={() => entry && onSelect(entry.id)}
                >
                  <span className="graph-row-kind mono">{node.kind}</span>
                  <span className="graph-row-label">
                    <span>{node.label}</span>
                    {affected.has(node.id) && <span className="node-flag">In selected action</span>}
                  </span>
                  <span className="graph-row-time mono">
                    {entry ? clock.format(new Date(entry.time)) : "No action"}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {domain && (
          <section className="graph-activity" aria-labelledby="activity-title">
            <h3 id="activity-title">Run history</h3>
            {activity.length === 0 && <p className="graph-hint">Completed runs appear here.</p>}
            {activity.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className="activity-row"
                aria-pressed={entry.id === selected?.id}
                onClick={() => onSelect(entry.id)}
              >
                <span className="activity-label">
                  <span className="mono">{entry.operation}</span>
                  {entry.target && <span className="graph-hint">{entry.target}</span>}
                </span>
                <span className={`activity-status ${entry.ok ? "complete" : "failed"}`}>
                  {entry.ok ? "Completed" : "Failed"}
                </span>
                <time className="graph-row-time mono" dateTime={entry.time}>{clock.format(new Date(entry.time))}</time>
              </button>
            ))}
          </section>
        )}
      </div>

      {selected && <div className="graph-foot" aria-live="polite">
        <span className="mono">
          {selected.operation} · {selected.rows} {selected.rows === 1 ? "result" : "results"}
        </span>
      </div>}
    </section>
  );
}
