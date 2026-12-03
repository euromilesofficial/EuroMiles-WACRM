/**
 * Branch routing: deciding which nodes a run actually reaches.
 *
 * The engine used to walk **every** edge out of a node, in BFS order, and never
 * look at `edge.branch`. So a `logic.if` wired true→"send offer" and
 * false→"send reminder" sent *both* messages, and the branch labels that the
 * templates and the builder write were decorative. This module is the fix,
 * kept pure so the routing rules are unit-testable without a database.
 *
 * Semantics (deliberately conservative, so existing graphs keep working):
 *
 *   - A node runs when it is a trigger, or when at least one incoming edge is
 *     live. A node with no live incoming edge is skipped.
 *   - An edge is live when its source ran **and** the branch matched.
 *   - A source only routes by branch if it has at least one labelled outgoing
 *     edge *and* its output actually carries a `branch` string. Otherwise all
 *     of its edges are live — that is exactly the old behaviour, so a graph
 *     built before branch handles existed (unlabelled edges, or a logic node
 *     whose output has no branch) runs unchanged.
 *   - When a source does route by branch, an **unlabelled** edge from it is not
 *     live. It could never be chosen, so silently running it would be worse;
 *     `validateGraph` warns about it so the author can see it.
 *
 * Order matters: callers visit nodes in `orderNodes(graph)` order, which is a
 * BFS from the trigger, so every source is visited before its targets and one
 * forward pass is enough. Cycles (deliberate loops) are fine: a node is decided
 * once, on first visit.
 */

import type { WorkflowEdge, WorkflowNode } from "./types";
import { normaliseBranchId } from "./branches";

export type RunDecision = {
  /** Whether the node is reached. */
  run: boolean;
  /** For a skipped node: the source whose branch excluded it, if any. */
  skippedBy?: string | null;
  /** For a skipped node: the branch value that was taken instead. */
  takenBranch?: string | null;
};

/** The `branch` a node's output carries, or null when it does not route. */
export function branchOf(output: unknown): string | null {
  if (!output || typeof output !== "object" || Array.isArray(output)) return null;
  const value = normaliseBranchId((output as Record<string, unknown>).branch);
  return value || null;
}

/**
 * Whether `edge` may be followed out of a node that produced `output`.
 *
 * Exported because it is the one rule both the engine and the tests care about.
 */
export function edgeIsLive(params: {
  edge: WorkflowEdge;
  output: unknown;
  /** True when the source has at least one labelled outgoing edge. */
  sourceHasBranches: boolean;
}): boolean {
  const { edge, output, sourceHasBranches } = params;
  if (!sourceHasBranches) return true;
  const produced = branchOf(output);
  // No branch in the output (older node, dry run, a node that failed to route):
  // fall back to running every edge rather than silently dropping work.
  if (produced === null) return true;
  return normaliseBranchId(edge.branch) === produced;
}

export type BranchTracker = {
  /** Decides a node and remembers the verdict. Call once per node, in order. */
  visit: (node: WorkflowNode) => RunDecision;
  /** Verdicts so far, by node id. */
  decisions: ReadonlyMap<string, RunDecision>;
  /** Whether a given node ran (unknown nodes count as not run). */
  ran: (nodeId: string) => boolean;
};

/**
 * Creates a tracker for one run.
 *
 * `outputOf` is read lazily at visit time, so a caller can pass a function over
 * live variables — including, on resume, over the snapshot persisted at park
 * time, which is what lets a resumed run agree with the decisions the first
 * pass made.
 */
export function createBranchTracker(args: {
  edges: WorkflowEdge[];
  isTrigger: (node: WorkflowNode) => boolean;
  outputOf: (nodeId: string) => unknown;
}): BranchTracker {
  const { edges, isTrigger, outputOf } = args;
  const decisions = new Map<string, RunDecision>();
  const branchedSources = new Set<string>();
  for (const e of edges) {
    if (normaliseBranchId(e.branch)) branchedSources.add(e.source);
  }
  const incoming = new Map<string, WorkflowEdge[]>();
  for (const e of edges) {
    const list = incoming.get(e.target) ?? [];
    list.push(e);
    incoming.set(e.target, list);
  }

  const ran = (nodeId: string) => decisions.get(nodeId)?.run === true;

  const visit = (node: WorkflowNode): RunDecision => {
    const existing = decisions.get(node.id);
    if (existing) return existing;

    if (isTrigger(node)) {
      const decision: RunDecision = { run: true };
      decisions.set(node.id, decision);
      return decision;
    }

    let skippedBy: string | null = null;
    let takenBranch: string | null = null;

    for (const edge of incoming.get(node.id) ?? []) {
      if (!ran(edge.source)) continue;
      const output = outputOf(edge.source);
      if (
        edgeIsLive({
          edge,
          output,
          sourceHasBranches: branchedSources.has(edge.source),
        })
      ) {
        const decision: RunDecision = { run: true };
        decisions.set(node.id, decision);
        return decision;
      }
      skippedBy = edge.source;
      takenBranch = branchOf(output);
    }

    const decision: RunDecision = { run: false, skippedBy, takenBranch };
    decisions.set(node.id, decision);
    return decision;
  };

  return { visit, decisions, ran };
}
