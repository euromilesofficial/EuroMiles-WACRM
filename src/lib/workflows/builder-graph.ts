/**
 * Canvas ↔ `WorkflowGraph` serialisation.
 *
 * The builder must produce exactly the shape `executeAutomation` reads, so this
 * mapping lives in one pure module instead of inside a 1,100-line component:
 * it can be unit-tested (round-trips, branch handles, labels) without mounting
 * a canvas, and the component only deals with interaction.
 *
 * The one non-obvious part is **branches**. React Flow gives every edge a
 * `sourceHandle`; the engine reads `edge.branch`. So:
 *
 *   graph.edges[].branch  ⟷  edge.sourceHandle  (and edge.label, for display)
 *
 * An edge without a branch keeps `sourceHandle: null` and one plain output
 * handle. A node that declares branches (`branchesForNode`) renders one handle
 * per branch id, so a connection dragged from "False" *is* a `false` edge.
 */
import type { Edge, Node } from "reactflow";
import type { WorkflowEdge, WorkflowGraph, WorkflowNode } from "./types";
import { normaliseBranchId } from "./branches";

/** React Flow node type key; there is exactly one custom renderer. */
export const WF_NODE_TYPE = "wf";

/** What the last test run did at this node, as the canvas shows it. */
export type WFNodeRunStatus = "success" | "failed" | "skipped" | "running";

export type WFNodeData = {
  type: string;
  label?: string;
  config: Record<string, unknown>;
  hasError?: boolean;
  /** Set after a test run, so the result shows on the node itself. */
  runStatus?: WFNodeRunStatus;
};

export type FlowNode = Node<WFNodeData>;
export type FlowEdge = Edge;

/** React Flow's handle id for a branch, and the inverse. */
export function handleIdForBranch(branch?: string | null): string | null {
  const id = normaliseBranchId(branch);
  return id || null;
}

export function branchForHandle(handleId?: string | null): string | undefined {
  const id = normaliseBranchId(handleId);
  return id || undefined;
}

/** Converts a stored graph into canvas state. */
export function toFlowGraph(
  graph: WorkflowGraph,
  invalidIds: ReadonlySet<string> = new Set(),
  runStatuses: Readonly<Record<string, WFNodeRunStatus>> = {},
): { nodes: FlowNode[]; edges: FlowEdge[] } {
  return {
    nodes: (graph.nodes ?? []).map((n) => ({
      id: n.id,
      type: WF_NODE_TYPE,
      position: n.position ?? { x: 0, y: 0 },
      data: {
        type: n.type,
        label: n.label,
        config: n.config ?? {},
        hasError: invalidIds.has(n.id),
        ...(runStatuses[n.id] ? { runStatus: runStatuses[n.id] } : {}),
      },
    })),
    edges: (graph.edges ?? []).map((e) => {
      const branch = normaliseBranchId(e.branch) || null;
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: branch,
        // The label is presentation only; `branch` is the source of truth and
        // is what gets written back.
        label: branch ?? undefined,
      } as FlowEdge;
    }),
  };
}

/**
 * Converts canvas state back into the exact `WorkflowGraph` shape.
 *
 * Positions are dropped for nodes React Flow has not measured yet (`undefined`)
 * but preserved otherwise, and the branch is taken from the handle first, then
 * from an explicit `data.branch`, so edges created by an older version of the
 * canvas (label-only) still round-trip.
 */
export function fromFlowGraph(nodes: FlowNode[], edges: FlowEdge[]): WorkflowGraph {
  const graphNodes: WorkflowNode[] = nodes.map((n) => ({
    id: n.id,
    type: n.data.type,
    position: { x: Math.round(n.position?.x ?? 0), y: Math.round(n.position?.y ?? 0) },
    config: (n.data.config ?? {}) as Record<string, unknown>,
    ...(n.data.label ? { label: n.data.label } : {}),
  }));

  const graphEdges: WorkflowEdge[] = edges.map((e) => {
    const fromData = (e.data as { branch?: unknown } | undefined)?.branch;
    const branch = branchForHandle(e.sourceHandle) ?? (normaliseBranchId(fromData) || undefined);
    return {
      id: e.id,
      source: e.source,
      target: e.target,
      ...(branch ? { branch } : {}),
    };
  });

  return { nodes: graphNodes, edges: graphEdges };
}

/** Normalises a stored step status into what the canvas renders. */
export function normaliseRunStatus(status: unknown): WFNodeRunStatus | undefined {
  switch (String(status ?? "")) {
    case "success":
      return "success";
    case "failed":
      return "failed";
    case "skipped":
      return "skipped";
    case "running":
    case "pending":
      return "running";
    default:
      return undefined;
  }
}

/**
 * Collapses a test run's steps into one status per node.
 *
 * A node can appear more than once (retries, a loop); the last row wins, which
 * is what the run ended with.
 */
export function runStatusMap(
  steps: ReadonlyArray<{ node_id?: unknown; status?: unknown }> | null | undefined,
): Record<string, WFNodeRunStatus> {
  const out: Record<string, WFNodeRunStatus> = {};
  for (const step of steps ?? []) {
    const id = String(step?.node_id ?? "");
    const status = normaliseRunStatus(step?.status);
    if (id && status) out[id] = status;
  }
  return out;
}

/** Deterministic id for a new edge; stable enough for React Flow keys. */
export function newEdgeId(source: string, target: string, branch?: string | null): string {
  const suffix = normaliseBranchId(branch);
  return `e_${source}_${suffix ? `${suffix}_` : ""}${target}`;
}
