import type { WorkflowEdge, WorkflowGraph, WorkflowNode } from "./types";
import { NODE_REGISTRY_BY_TYPE } from "./node-registry";

export type BranchPort = {
  id: string;
  label: string;
  tone: "emerald" | "rose" | "amber" | "sky" | "neutral";
};

const BOOLEAN_BRANCH_NODES = new Set([
  "logic.if",
  "logic.boolean",
  "logic.not",
  "logic.and",
  "logic.or",
  "logic.compare_text",
  "logic.compare_number",
  "logic.compare_date",
  "logic.contains",
  "logic.starts_with",
  "logic.ends_with",
  "logic.regex",
  "logic.marketing.check_consent",
]);

function safeParseArray(raw: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(raw)) {
    return raw.filter((r): r is Record<string, unknown> => Boolean(r && typeof r === "object"));
  }
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((r): r is Record<string, unknown> =>
          Boolean(r && typeof r === "object"),
        );
      }
    } catch {
      return [];
    }
  }
  return [];
}

/**
 * Output handles exposed by a node on the canvas. Linear nodes return `[]`
 * (single default handle); conditional/router nodes expose explicit branch ports.
 */
export function getNodeOutputBranches(
  type: string,
  config: Record<string, unknown> = {},
): BranchPort[] {
  if (type === "logic.wait_for_reply") {
    return [
      { id: "true", label: "Replied", tone: "emerald" },
      { id: "false", label: "Timeout", tone: "amber" },
    ];
  }
  if (BOOLEAN_BRANCH_NODES.has(type)) {
    return [
      { id: "true", label: "True", tone: "emerald" },
      { id: "false", label: "False", tone: "rose" },
    ];
  }
  if (type === "logic.switch") {
    const cases = safeParseArray(config.cases);
    const seen = new Set<string>();
    const out: BranchPort[] = [];
    for (const c of cases) {
      const branch = String(c.branch ?? c.value ?? "").trim();
      if (!branch || seen.has(branch)) continue;
      seen.add(branch);
      out.push({ id: branch, label: branch, tone: "sky" });
    }
    const fallback = String(config.default_branch ?? "else").trim() || "else";
    if (!seen.has(fallback)) out.push({ id: fallback, label: fallback, tone: "neutral" });
    return out;
  }
  if (type === "logic.decision_tree") {
    const rules = safeParseArray(config.rules);
    const seen = new Set<string>();
    const out: BranchPort[] = [];
    for (const r of rules) {
      const branch = String(r.branch ?? "").trim();
      if (!branch || seen.has(branch)) continue;
      seen.add(branch);
      out.push({ id: branch, label: branch, tone: "sky" });
    }
    const fallback = String(config.default_branch ?? "else").trim() || "else";
    if (!seen.has(fallback)) out.push({ id: fallback, label: fallback, tone: "neutral" });
    return out;
  }
  return [];
}

/**
 * Extracts primary trigger metadata from a visual workflow graph so saving
 * keeps `automations.trigger_type` and `trigger_config` in sync with the canvas.
 */
export function extractWorkflowTrigger(graph: WorkflowGraph): {
  triggerType: string | null;
  triggerConfig: Record<string, unknown>;
} {
  const triggerNode = graph.nodes.find(
    (n) => NODE_REGISTRY_BY_TYPE[n.type]?.kind === "trigger" || n.type.startsWith("trigger."),
  );
  if (!triggerNode) return { triggerType: null, triggerConfig: {} };
  return {
    triggerType: triggerNode.type,
    triggerConfig: triggerNode.config ?? {},
  };
}

/**
 * Clean left-to-right layered DAG layout so disconnected or messy node clusters
 * align into readable horizontal columns without overlapping cards.
 */
export function computeTidyLayout(graph: WorkflowGraph): WorkflowGraph {
  if (graph.nodes.length === 0) return graph;

  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  const indegree = new Map<string, number>();
  const outgoing = new Map<string, WorkflowEdge[]>();

  for (const n of graph.nodes) {
    indegree.set(n.id, 0);
    outgoing.set(n.id, []);
  }
  for (const e of graph.edges) {
    if (!nodeMap.has(e.source) || !nodeMap.has(e.target)) continue;
    indegree.set(e.target, (indegree.get(e.target) ?? 0) + 1);
    outgoing.get(e.source)!.push(e);
  }

  const level = new Map<string, number>();
  const queue: string[] = [];

  // Prefer triggers first, then any zero-indegree roots sorted by vertical Y.
  const roots = graph.nodes
    .filter((n) => (indegree.get(n.id) ?? 0) === 0)
    .sort((a, b) => {
      const aTrig = NODE_REGISTRY_BY_TYPE[a.type]?.kind === "trigger" ? 0 : 1;
      const bTrig = NODE_REGISTRY_BY_TYPE[b.type]?.kind === "trigger" ? 0 : 1;
      if (aTrig !== bTrig) return aTrig - bTrig;
      return a.position.y - b.position.y || a.position.x - b.position.x;
    });

  for (const r of roots) {
    level.set(r.id, 0);
    queue.push(r.id);
  }

  while (queue.length > 0) {
    const id = queue.shift()!;
    const curLvl = level.get(id) ?? 0;
    const edges = (outgoing.get(id) ?? []).slice().sort((a, b) => {
      if (a.branch === "true" && b.branch === "false") return -1;
      if (a.branch === "false" && b.branch === "true") return 1;
      return (nodeMap.get(a.target)?.position.y ?? 0) - (nodeMap.get(b.target)?.position.y ?? 0);
    });
    for (const e of edges) {
      const nextLvl = curLvl + 1;
      if (nextLvl > (level.get(e.target) ?? -1) && nextLvl <= graph.nodes.length) {
        level.set(e.target, nextLvl);
        queue.push(e.target);
      }
    }
  }

  // Fallback for cyclic/unreached fragments
  for (const n of graph.nodes) {
    if (!level.has(n.id)) level.set(n.id, 0);
  }

  const columns = new Map<number, WorkflowNode[]>();
  for (const n of graph.nodes) {
    const col = level.get(n.id) ?? 0;
    const list = columns.get(col) ?? [];
    list.push(n);
    columns.set(col, list);
  }

  const COL_GAP = 330;
  const ROW_GAP = 165;
  const START_X = 64;
  const BASE_Y = 96;

  // Estimate vertical centers by parent averages column by column.
  const yCenter = new Map<string, number>();
  const incomingByTarget = new Map<string, WorkflowEdge[]>();
  for (const e of graph.edges) {
    const list = incomingByTarget.get(e.target) ?? [];
    list.push(e);
    incomingByTarget.set(e.target, list);
  }

  const maxCol = Math.max(...Array.from(columns.keys()));
  const nextPositions = new Map<string, { x: number; y: number }>();

  for (let c = 0; c <= maxCol; c++) {
    const colNodes = columns.get(c) ?? [];
    colNodes.sort((a, b) => {
      const aParents = incomingByTarget.get(a.id) ?? [];
      const bParents = incomingByTarget.get(b.id) ?? [];
      const avg = (list: WorkflowEdge[], fallback: number) => {
        if (list.length === 0) return fallback;
        return (
          list.reduce((acc, e) => {
            const py = yCenter.get(e.source) ?? nodeMap.get(e.source)?.position.y ?? fallback;
            const offset = e.branch === "false" ? 60 : e.branch === "true" ? -60 : 0;
            return acc + py + offset;
          }, 0) / list.length
        );
      };
      return avg(aParents, a.position.y) - avg(bParents, b.position.y);
    });

    colNodes.forEach((n, idx) => {
      const y = BASE_Y + idx * ROW_GAP;
      const x = START_X + c * COL_GAP;
      nextPositions.set(n.id, { x, y });
      yCenter.set(n.id, y);
    });
  }

  return {
    ...graph,
    nodes: graph.nodes.map((n) => ({
      ...n,
      position: nextPositions.get(n.id) ?? n.position,
    })),
  };
}
