import type { AiConnection } from "./aiProviders";
/* Pure graph edits. The canvas, the AI proposal and templates all use these, so the rules live in one place. */
import { NODE_H, NODE_W, uid, type GEdge, type Graph, type GNode, type NodeKind } from "./model";
import { defaultAgent, validateAgent, enabledTools, type AgentConfig } from "./agent";
import { missingRequired, needsApprovalOff } from "./nodeSchema";

export interface NodeSpec { kind: NodeKind; title: string; sub: string; config?: GNode["config"]; agent?: AgentConfig }

const COL = 230;
const ROW = 110;

export function nextPos(g: Graph, after: GNode | null): { x: number; y: number } {
  if (!after) {
    if (g.nodes.length === 0) return { x: 60, y: 150 };
    const last = g.nodes.reduce((a, b) => (b.x > a.x ? b : a));
    return { x: last.x + COL, y: last.y };
  }
  let x = after.x + COL, y = after.y;
  for (let i = 0; i < 12; i++) {
    const clash = g.nodes.some((n) => Math.abs(n.x - x) < NODE_W / 2 && Math.abs(n.y - y) < NODE_H);
    if (!clash) break;
    y += ROW;
  }
  return { x, y };
}

/* Adds a node. When `after` is given it is connected from `after`. Triggers never get an incoming edge. */
export function addNode(g: Graph, after: GNode | null, spec: NodeSpec): { graph: Graph; id: string } {
  const id = uid("n");
  const pos = nextPos(g, after);
  const node: GNode = { id, kind: spec.kind, title: spec.title, sub: spec.sub, x: pos.x, y: pos.y, config: spec.config ?? {}, agent: spec.kind === "ai" ? spec.agent ?? defaultAgent(spec.title) : undefined };
  const edges: GEdge[] = [...g.edges];
  if (after && spec.kind !== "trigger") edges.push({ id: uid("e"), from: after.id, to: id });
  return { graph: { nodes: [...g.nodes, node], edges }, id };
}

export function removeNode(g: Graph, id: string): Graph {
  return { nodes: g.nodes.filter((n) => n.id !== id), edges: g.edges.filter((e) => e.from !== id && e.to !== id) };
}

export function removeEdge(g: Graph, id: string): Graph {
  return { ...g, edges: g.edges.filter((e) => e.id !== id) };
}

export function setNode(g: Graph, id: string, patch: Partial<Omit<GNode, "id">>): Graph {
  return { ...g, nodes: g.nodes.map((n) => (n.id === id ? { ...n, ...patch, config: patch.config ? { ...n.config, ...patch.config } : n.config } : n)) };
}

export function duplicateNode(g: Graph, id: string): { graph: Graph; id: string | null } {
  const src = g.nodes.find((n) => n.id === id);
  if (!src || src.kind === "trigger") return { graph: g, id: null };
  const nid = uid("n");
  return { graph: { ...g, nodes: [...g.nodes, { ...src, id: nid, x: src.x + 30, y: src.y + 40 }] }, id: nid };
}

/* Preflight: what must be true before a workflow can be published. */
export interface Check { level: "pass" | "warn" | "block"; text: string }
export function preflight(g: Graph, conns: AiConnection[] = []): Check[] {
  const out: Check[] = [];
  const triggers = g.nodes.filter((n) => n.kind === "trigger");
  if (g.nodes.length === 0) out.push({ level: "block", text: "Add a trigger and at least one action." });
  else if (triggers.length === 0) out.push({ level: "block", text: "Add a trigger. Nothing can start this workflow without one." });
  else out.push({ level: "pass", text: `Trigger configured: ${triggers[0].title}` });

  const incoming = new Set(g.edges.map((e) => e.to));
  const orphans = g.nodes.filter((n) => n.kind !== "trigger" && !incoming.has(n.id));
  if (orphans.length) out.push({ level: "block", text: `Not connected: ${orphans.map((n) => n.title).join(", ")}` });
  else if (g.nodes.length > 1) out.push({ level: "pass", text: "Every step is reachable from the trigger" });

  for (const n of g.nodes.filter((x) => x.kind !== "ai")) {
    const miss = missingRequired(n.kind, n.config);
    if (miss.length) out.push({ level: "block", text: `${n.title}: ${miss.join(", ")} required` });
    if (needsApprovalOff(n.kind, n.config)) out.push({ level: "warn", text: `${n.title}: approval is off for a step that sends or writes` });
  }
  for (const n of g.nodes.filter((x) => x.kind === "ai")) {
    const issues = n.agent ? validateAgent(n.agent, conns) : [{ level: "block" as const, text: `${n.title}: agent is not configured` }];
    if (issues.length === 0) out.push({ level: "pass", text: `${n.title}: ${enabledTools(n.agent!).length} tools allow-listed, limits set` });
    for (const i of issues) out.push({ level: i.level, text: i.text });
  }
  if (g.nodes.some((n) => n.kind === "cond") && g.edges.filter((e) => g.nodes.find((x) => x.id === e.from)?.kind === "cond").length < 2) {
    out.push({ level: "warn", text: "A condition has only one branch. Add a Yes and a No path." });
  }
  return out;
}

export function bounds(g: Graph): { minX: number; minY: number; maxX: number; maxY: number } {
  if (g.nodes.length === 0) return { minX: 0, minY: 0, maxX: 600, maxY: 300 };
  return {
    minX: Math.min(...g.nodes.map((n) => n.x)),
    minY: Math.min(...g.nodes.map((n) => n.y)),
    maxX: Math.max(...g.nodes.map((n) => n.x + NODE_W)),
    maxY: Math.max(...g.nodes.map((n) => n.y + NODE_H))
  };
}

/* Diff of two graphs for the version compare view. */
export function diffGraphs(from: Graph, to: Graph): { added: number; removed: number; changed: number } {
  const a = new Map(from.nodes.map((n) => [n.title + "|" + n.sub, n]));
  const b = new Map(to.nodes.map((n) => [n.title + "|" + n.sub, n]));
  let added = 0, removed = 0, changed = 0;
  b.forEach((_, k) => { if (!a.has(k)) added++; });
  a.forEach((_, k) => { if (!b.has(k)) removed++; });
  a.forEach((n, k) => { const m = b.get(k); if (m && JSON.stringify(m.config) !== JSON.stringify(n.config)) changed++; });
  if (from.edges.length !== to.edges.length) changed += Math.abs(from.edges.length - to.edges.length) > 0 ? 1 : 0;
  return { added, removed, changed };
}
