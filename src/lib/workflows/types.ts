/**
 * Shared workflow graph types. Used by the visual builder, the execution
 * engine, and versioning snapshots.
 */

export type WorkflowNode = {
  id: string;
  type: string; // registry key, e.g. "action.whatsapp.send_message"
  position: { x: number; y: number };
  config: Record<string, unknown>;
  label?: string;
};

export type WorkflowEdge = {
  id: string;
  source: string; // node id
  target: string; // node id
  /** Optional branch label for logic nodes ("true", "false", "case-a", ) */
  branch?: string;
};

export type WorkflowGraph = {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
};

/**
 * `waiting` is a first-class run state: the engine has suspended mid-graph and
 * persisted its position, waiting for an external event (a reply, an API call
 * back, or a timed-out sweep) to resume it. See `wait.server.ts`.
 */
export type WorkflowRunStatus = "pending" | "running" | "waiting" | "success" | "failed" | "cancelled";
export type StepStatus = "pending" | "running" | "waiting" | "success" | "failed" | "skipped";

/** What a suspended run is waiting for. */
export type WaitKind = "reply" | "api_call" | "question";

/** Everything needed to re-enter a run at the node that suspended it. */
export type ResumeState = {
  runId: string;
  /** Index into `orderNodes(graph)` to resume from (the waiting node itself). */
  fromIndex: number;
  /** Variables snapshot as persisted on the run row at suspend time. */
  variables: Record<string, unknown>;
  /** The step row that was parked, reused instead of inserting a duplicate. */
  stepId?: string | null;
  /** Wait metadata persisted at suspend time (attempts, config, …). */
  waitMeta?: Record<string, unknown>;
};

export type RunContext = {
  runId: string;
  workspaceId: string;
  automationId: string;
  version: number;
  triggerSource: string;
  /** Variables produced by upstream nodes, keyed by node id. */
  variables: Record<string, unknown>;
};

export const EMPTY_GRAPH: WorkflowGraph = { nodes: [], edges: [] };
