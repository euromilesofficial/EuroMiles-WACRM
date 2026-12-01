/**
 * Funnel view model.
 *
 * `funnel.server.ts` produces numbers; this turns them into the rows a panel
 * draws, and keeps the arithmetic (percentages, "where did runs stop") out of the
 * component so it can be tested without rendering anything.
 */
/**
 * Structural shape of what `funnel.server.ts` returns. Declared here rather than
 * imported so the arithmetic stays testable without dragging the server module
 * (and its Supabase types) into every test and every typecheck.
 */
export type FunnelNodeData = {
  nodeId: string;
  nodeType: string;
  reached: number;
  completed: number;
  failed: number;
  pending: number;
  avgDurationMs: number | null;
  p95DurationMs: number | null;
  lastSeenAt: string | null;
  dropOff: number;
};

export type FunnelData = {
  automationId: string;
  totals: { reachedTrigger: number; completed: number; failed: number };
  nodes: FunnelNodeData[];
};

export type FunnelRow = FunnelNodeData & {
  label: string;
  /** Share of the runs that reached the trigger, 0–100. */
  pctOfTrigger: number;
  /** How to read the drop-off for a human. */
  dropOffLabel: string;
  /** True when no run ever reached this node. */
  unreached: boolean;
};

export type FunnelView = {
  rows: FunnelRow[];
  headline: {
    runs: number;
    /** Furthest node any run reached. */
    deepestReachedLabel: string;
    failedNodes: number;
    /** Runs lost between the trigger and the deepest node. */
    lost: number;
  };
  /** True when the automation has never run, so the panel shows an empty state. */
  empty: boolean;
};

const pct = (value: number, total: number): number =>
  total <= 0 ? 0 : Math.round((value / total) * 1000) / 10;

export function buildFunnelView(
  funnel: FunnelData,
  labels: Record<string, string> = {},
): FunnelView {
  const runs = funnel.nodes[0]?.reached ?? 0;

  const rows: FunnelRow[] = funnel.nodes.map((node) => ({
    ...node,
    label: labels[node.nodeId] ?? node.nodeType,
    pctOfTrigger: pct(node.reached, runs),
    dropOffLabel:
      node.dropOff === 0
        ? "no drop-off"
        : `${node.dropOff} ${node.dropOff === 1 ? "run" : "runs"} stopped before this step`,
    unreached: node.reached === 0,
  }));

  const deepest = [...rows].reverse().find((row) => row.reached > 0);
  const failedNodes = rows.filter((row) => row.failed > 0).length;

  return {
    rows,
    headline: {
      runs,
      deepestReachedLabel: deepest?.label ?? "none",
      failedNodes,
      lost: Math.max(0, runs - (deepest?.reached ?? 0)),
    },
    empty: runs === 0,
  };
}

/** Short label for a node id, from the graph the panel is opened over. */
export function nodeLabels(graph: { nodes: Array<{ id: string; type: string }> } | null | undefined) {
  const out: Record<string, string> = {};
  for (const node of graph?.nodes ?? []) out[node.id] = node.type;
  return out;
}
