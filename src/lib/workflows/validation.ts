import type { WorkflowGraph } from "./types";
import { NODE_REGISTRY_BY_TYPE } from "./node-registry";
import { isReservedVariableKey } from "./node-outputs";
import { branchesForNode, normaliseBranchId } from "./branches";
import { UNAVAILABLE_NODE_MESSAGE, isNodeImplemented } from "./node-availability";

export type ValidationIssue = {
  level: "error" | "warning";
  nodeId?: string;
  message: string;
};

export function validateGraph(graph: WorkflowGraph): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const { nodes, edges } = graph;

  if (nodes.length === 0) {
    issues.push({ level: "warning", message: "Workflow is empty." });
    return issues;
  }

  const triggers = nodes.filter((n) => NODE_REGISTRY_BY_TYPE[n.type]?.kind === "trigger");
  if (triggers.length === 0) issues.push({ level: "error", message: "Workflow needs at least one trigger." });
  if (triggers.length > 1) issues.push({ level: "warning", message: "Multiple triggers detected — only the first will fire." });

  // Duplicate ids make the engine's variable bag ambiguous and the step log
  // unreadable, so they are an error rather than a warning.
  const seenIds = new Map<string, number>();
  for (const n of nodes) seenIds.set(n.id, (seenIds.get(n.id) ?? 0) + 1);
  for (const [id, count] of seenIds) {
    if (count > 1) {
      issues.push({ level: "error", nodeId: id, message: `Duplicate node id "${id}" (${count} nodes).` });
    }
  }

  // A node id that matches an engine namespace cannot own the flat variable
  // key: the engine stores its output under `nodes.<id>` instead, so any
  // `{{id.field}}` reference in the graph reads engine state, not the node.
  // Warn (not error): the run is correct either way, but the graph's
  // references are probably wrong.
  for (const n of nodes) {
    if (isReservedVariableKey(n.id)) {
      issues.push({
        level: "warning",
        nodeId: n.id,
        message: `Node id "${n.id}" collides with a reserved variable name; its output is only reachable as {{nodes.${n.id}.…}}. Rename the node.`,
      });
    }
  }

  const nodeIds = new Set(nodes.map((n) => n.id));
  for (const e of edges) {
    if (!nodeIds.has(e.source) || !nodeIds.has(e.target)) {
      const missing = !nodeIds.has(e.source) ? e.source : e.target;
      issues.push({
        level: "error",
        message: `Edge ${e.id} points at a node that no longer exists (${missing}).`,
      });
    }
  }

  const incoming = new Map<string, number>();
  edges.forEach((e) => incoming.set(e.target, (incoming.get(e.target) ?? 0) + 1));

  // Reachability is structural: every edge counts, whatever its branch, because
  // which branch fires is only known at run time. A node that no trigger can
  // ever reach is dead weight the engine silently drops (its `orderNodes` walk
  // starts at the trigger), so it is an error rather than a note.
  const reachable = new Set<string>();
  const queue: string[] = triggers.map((t) => t.id);
  for (const id of queue) reachable.add(id);
  while (queue.length) {
    const id = queue.shift()!;
    for (const e of edges) {
      if (e.source !== id || reachable.has(e.target)) continue;
      reachable.add(e.target);
      queue.push(e.target);
    }
  }

  // A trigger with nothing downstream starts a run that can never do anything.
  for (const t of triggers) {
    if (!edges.some((e) => e.source === t.id)) {
      issues.push({
        level: "error",
        nodeId: t.id,
        message: `Trigger "${NODE_REGISTRY_BY_TYPE[t.type]?.label ?? t.type}" has no outgoing connection.`,
      });
    }
  }

  for (const n of nodes) {
    const def = NODE_REGISTRY_BY_TYPE[n.type];
    if (!def) {
      issues.push({ level: "error", nodeId: n.id, message: `Unknown node type: ${n.type}` });
      continue;
    }
    // Registered but not wired into `executeNode`: the run fails at this step,
    // so it blocks publish rather than being discovered in production.
    if (!isNodeImplemented(def)) {
      issues.push({
        level: "error",
        nodeId: n.id,
        message: `"${def.label}": ${UNAVAILABLE_NODE_MESSAGE}`,
      });
      continue;
    }

    if (def.kind !== "trigger" && !reachable.has(n.id)) {
      issues.push({
        level: "error",
        nodeId: n.id,
        message: !incoming.get(n.id)
          ? `"${def.label}" has no incoming connection, so it can never run.`
          : `"${def.label}" is not reachable from the trigger.`,
      });
    }
    // Required fields
    for (const field of def.inputs ?? []) {
      if (field.required) {
        const v = (n.config ?? {})[field.key];
        if (v === undefined || v === null || v === "") {
          issues.push({ level: "error", nodeId: n.id, message: `${def.label}: "${field.label}" is required.` });
        }
      }
    }
  }

  // Branch routing. An edge label is a routing claim: the engine only follows a
  // labelled edge when the source's output carried that exact branch, so a
  // label the source can never emit is dead, and two edges claiming the same
  // branch make the path ambiguous.
  const labelledBySource = new Map<string, number>();
  for (const e of edges) {
    if (normaliseBranchId(e.branch)) {
      labelledBySource.set(e.source, (labelledBySource.get(e.source) ?? 0) + 1);
    }
  }

  const branchesBySource = new Map<string, Set<string>>();
  for (const n of nodes) {
    branchesBySource.set(n.id, new Set(branchesForNode(n.type, n.config).map((b) => b.id)));
  }

  const claimed = new Map<string, Set<string>>();
  for (const e of edges) {
    const source = nodes.find((n) => n.id === e.source);
    if (!source) continue;
    const label = normaliseBranchId(e.branch);
    const declared = branchesBySource.get(source.id) ?? new Set<string>();
    const sourceLabel = NODE_REGISTRY_BY_TYPE[source.type]?.label ?? source.type;

    if (!label) {
      // An unlabelled edge from a node that routes by branch can never be
      // taken: the engine excludes it. Worth saying out loud rather than
      // showing an edge on the canvas that will never fire.
      if ((labelledBySource.get(source.id) ?? 0) > 0) {
        issues.push({
          level: "warning",
          nodeId: source.id,
          message: `"${sourceLabel}" has an outgoing connection with no branch; it will never run because the node routes by branch.`,
        });
      }
      continue;
    }

    if (declared.size === 0) {
      issues.push({
        level: "error",
        nodeId: source.id,
        message: `"${sourceLabel}" does not branch, so the "${label}" branch on its outgoing connection will never match.`,
      });
      continue;
    }
    if (!declared.has(label)) {
      issues.push({
        level: "error",
        nodeId: source.id,
        message: `"${sourceLabel}" has no "${label}" branch. Available: ${[...declared].join(", ")}.`,
      });
      continue;
    }
    const already = claimed.get(source.id) ?? new Set<string>();
    if (already.has(label)) {
      issues.push({
        level: "error",
        nodeId: source.id,
        message: `Branch "${label}" of "${sourceLabel}" is connected twice — the path is ambiguous.`,
      });
    }
    already.add(label);
    claimed.set(source.id, already);
  }

  // A declared branch with no edge is fine to run, but the author probably
  // meant to handle it.
  for (const n of nodes) {
    const declared = branchesForNode(n.type, n.config);
    if (declared.length === 0) continue;
    const used = claimed.get(n.id) ?? new Set<string>();
    const missing = declared.filter((b) => !used.has(b.id));
    if (missing.length > 0) {
      const sourceLabel = NODE_REGISTRY_BY_TYPE[n.type]?.label ?? n.type;
      issues.push({
        level: "warning",
        nodeId: n.id,
        message: `"${sourceLabel}" has no connection for: ${missing.map((b) => b.label).join(", ")}. That path ends the run.`,
      });
    }
  }

  // Cycle detection (excluding intentional loop nodes)
  const adj = new Map<string, string[]>();
  edges.forEach((e) => {
    const list = adj.get(e.source) ?? [];
    list.push(e.target);
    adj.set(e.source, list);
  });
  const WHITE = 0, GRAY = 1, BLACK = 2;
  const color = new Map<string, number>();
  nodes.forEach((n) => color.set(n.id, WHITE));
  const dfs = (id: string): boolean => {
    color.set(id, GRAY);
    for (const nx of adj.get(id) ?? []) {
      const c = color.get(nx) ?? WHITE;
      if (c === GRAY) return true;
      if (c === WHITE && dfs(nx)) return true;
    }
    color.set(id, BLACK);
    return false;
  };
  for (const n of nodes) {
    if (color.get(n.id) === WHITE && dfs(n.id)) {
      issues.push({ level: "error", message: "Workflow contains a cycle." });
      break;
    }
  }

  return issues;
}
