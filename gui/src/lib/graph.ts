import type { Command, Session, StreamRow } from "../types";

// The directory view grows from use: connect seeds the domain and the DC,
// each run adds the objects the operation named and an activity entry.

export type NodeKind = "domain" | "controller" | "group" | "account" | "object";
export interface GraphNode {
  id: string;
  label: string;
  kind: NodeKind;
}
export interface ActivityEntry {
  id: number;
  time: string;
  operation: string;
  target: string;
  rows: number;
  ok: boolean;
  nodeIds: string[];
}
export interface DirectoryGraph {
  nodes: GraphNode[];
  activity: ActivityEntry[];
}

export const EMPTY_GRAPH: DirectoryGraph = { nodes: [], activity: [] };

type TargetKind = "group" | "account" | "object";

// Parameters that name a directory object. Values are the labels used as nodes.
const TARGET_NAMES = new Set(["target", "group", "member", "trustee", "principal", "identity"]);
const ACCOUNT_NAMES = new Set(["member", "trustee", "principal"]);
const MAX_NODES = 300;
const MAX_ACTIVITY = 200;

function targetKind(name: string): TargetKind {
  if (name === "group") return "group";
  return ACCOUNT_NAMES.has(name) ? "account" : "object";
}

function stringValues(value: unknown): string[] {
  if (typeof value === "string") {
    const text = value.trim();
    return text ? [text] : [];
  }
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function seed(session: Session): DirectoryGraph {
  const host = session.host.trim();
  return {
    nodes: [
      { id: "domain", label: session.domain.trim() || "Directory session", kind: "domain" },
      { id: "controller", label: host, kind: "controller" },
    ],
    activity: [],
  };
}

export function record(
  graph: DirectoryGraph,
  cmd: Command | null,
  values: Record<string, unknown>,
  rows: StreamRow[],
  ok: boolean,
  time: string
): DirectoryGraph {
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const targets = new Map<string, GraphNode>();
  for (const param of cmd?.params ?? []) {
    if (!TARGET_NAMES.has(param.name)) continue;
    const kind = targetKind(param.name);
    for (const label of stringValues(values[param.name])) {
      const id = `${kind}:${label.toLowerCase()}`;
      if (!targets.has(id)) targets.set(id, { id, label, kind });
    }
  }

  if (ok) {
    for (const target of targets.values()) {
      if (nodes.size >= MAX_NODES) break;
      if (!nodes.has(target.id)) nodes.set(target.id, target);
    }
  }

  const entry: ActivityEntry = {
    id: (graph.activity[graph.activity.length - 1]?.id ?? 0) + 1,
    time,
    operation: cmd?.id ?? "Console",
    target: Array.from(targets.values(), (target) => target.label).join(", "),
    rows: rows.filter((row) => row.type === "row" || row.type === "result").length,
    ok,
    nodeIds: Array.from(targets.keys()).filter((id) => nodes.has(id)),
  };

  return { nodes: Array.from(nodes.values()), activity: [...graph.activity, entry].slice(-MAX_ACTIVITY) };
}
