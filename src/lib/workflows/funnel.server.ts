/**
 * Reading the per-node funnel.
 *
 * The SQL view (`20261128200000_workflow_node_funnel.sql`) aggregates what
 * `workflow_run_steps` recorded. This module turns that into the shape a person
 * actually looks at: one row per node **in the order the graph runs them**, with
 * how many runs reached it and how many fell away at the step before it.
 *
 * Two deliberate choices:
 *
 *   * Nodes that never ran are returned with zeros, not omitted. A node that was
 *     never reached is the most interesting row in a funnel; dropping it hides
 *     the break.
 *   * Drop-off is computed against the previous node in run order, not against
 *     the total, so a branch that only some runs take does not look like a
 *     collapse. Branches share a predecessor, so their drop-off values are each
 *     relative to that node and must not be summed.
 */
import { sbAny } from "@/lib/supabase/untyped";
import type { SupabaseLike } from "./engine.server";
import type { WorkflowGraph } from "./types";

export type FunnelNode = {
  nodeId: string;
  nodeType: string;
  /** Distinct runs that executed this node. */
  reached: number;
  completed: number;
  failed: number;
  pending: number;
  avgDurationMs: number | null;
  p95DurationMs: number | null;
  lastSeenAt: string | null;
  /** `reached` of the previous node in run order minus this one. Never negative. */
  dropOff: number;
};

export type AutomationFunnel = {
  automationId: string;
  totals: { reachedTrigger: number; completed: number; failed: number };
  nodes: FunnelNode[];
};

type Row = {
  node_id: string;
  node_type: string;
  runs_reached: number | string;
  steps_completed: number | string;
  steps_failed: number | string;
  steps_pending: number | string;
  avg_duration_ms: number | null;
  p95_duration_ms: number | null;
  last_seen_at: string | null;
};

/**
 * Run order: breadth-first from the trigger, following edges. Nodes the walk
 * cannot reach from a trigger (orphans, or a graph that is still being built) are
 * appended in canvas order so they still get a zero row.
 */
export function funnelOrder(graph: WorkflowGraph | null | undefined): string[] {
  const nodes = graph?.nodes ?? [];
  const edges = graph?.edges ?? [];
  if (nodes.length === 0) return [];

  const bySource = new Map<string, string[]>();
  for (const edge of edges) {
    const list = bySource.get(edge.source) ?? [];
    list.push(edge.target);
    bySource.set(edge.source, list);
  }

  const triggers = nodes.filter((n) => n.type.startsWith("trigger.")).map((n) => n.id);
  const seeds = triggers.length > 0 ? triggers : nodes.slice(0, 1).map((n) => n.id);

  const order: string[] = [];
  const seen = new Set<string>();
  const queue = [...seeds];
  while (queue.length > 0) {
    const id = queue.shift() as string;
    if (seen.has(id)) continue;
    seen.add(id);
    order.push(id);
    for (const next of bySource.get(id) ?? []) if (!seen.has(next)) queue.push(next);
  }
  for (const node of nodes) if (!seen.has(node.id)) order.push(node.id);

  return order;
}

export async function getAutomationFunnel(
  supabase: SupabaseLike,
  params: {
    workspaceId: string;
    automationId: string;
    graph?: WorkflowGraph | null;
    /** Optional window; the view itself is unwindowed so a caller can widen it. */
    since?: Date;
  },
): Promise<AutomationFunnel> {
  const db = sbAny(supabase);
  const { data, error } = await db
    .from("workflow_node_funnel")
    .select(
      "node_id, node_type, runs_reached, steps_completed, steps_failed, steps_pending, avg_duration_ms, p95_duration_ms, last_seen_at",
    )
    .eq("workspace_id", params.workspaceId)
    .eq("automation_id", params.automationId);

  if (error) throw new Error(`Funnel query failed: ${error.message}`);

  const rows = ((data ?? []) as Row[]).filter(
    (row) => !params.since || !row.last_seen_at || new Date(row.last_seen_at) >= params.since,
  );
  const byNode = new Map<string, Row>(rows.map((row) => [row.node_id, row]));

  const order = funnelOrder(params.graph);
  const nodeIds = order.length > 0 ? order : Array.from(byNode.keys());
  const typeOf = new Map<string, string>(
    (params.graph?.nodes ?? []).map((n) => [n.id, n.type] as const),
  );

  const nodes: FunnelNode[] = [];
  let previousReached: number | null = null;
  for (const nodeId of nodeIds) {
    const row = byNode.get(nodeId);
    const reached = Number(row?.runs_reached ?? 0);
    nodes.push({
      nodeId,
      nodeType: typeOf.get(nodeId) ?? row?.node_type ?? "unknown",
      reached,
      completed: Number(row?.steps_completed ?? 0),
      failed: Number(row?.steps_failed ?? 0),
      pending: Number(row?.steps_pending ?? 0),
      avgDurationMs: row?.avg_duration_ms == null ? null : Number(row.avg_duration_ms),
      p95DurationMs: row?.p95_duration_ms == null ? null : Number(row.p95_duration_ms),
      lastSeenAt: row?.last_seen_at ?? null,
      dropOff: previousReached == null ? 0 : Math.max(0, previousReached - reached),
    });
    previousReached = reached;
  }

  const triggerRow = nodes[0];
  return {
    automationId: params.automationId,
    totals: {
      reachedTrigger: triggerRow?.reached ?? 0,
      completed: nodes.filter((n) => n.failed === 0 && n.reached > 0).length,
      failed: nodes.filter((n) => n.failed > 0).length,
    },
    nodes,
  };
}
