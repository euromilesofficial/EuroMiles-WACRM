/**
 * Which outgoing paths a node type can route to.
 *
 * The engine hands a node's output to the next step, and several node types
 * produce a `branch` in that output (`evalIf` returns `"true"`/`"false"`,
 * `evalSwitch` returns a case's branch, the reply/API waits know whether they
 * timed out). An edge can carry a `branch` label to say "only take this path
 * when the branch matched".
 *
 * This module is the single place that answers "what branches can this node
 * have?", so the builder's handles, the validator and the docs cannot disagree:
 *
 *   - static branches (`logic.if` → true/false) are declared here;
 *   - dynamic branches (`logic.switch`, `logic.decision_tree`) come from the
 *     node's own config, because the user defines the cases;
 *   - everything else returns `[]` and keeps a single unlabelled output handle.
 *
 * Pure and dependency-free so the client (handles) and the server (validation)
 * share it, and it can be unit-tested without a canvas.
 */

export type BranchTone = "positive" | "negative" | "neutral";

export type BranchSpec = {
  /** Value matched against the node output's `branch` and stored on the edge. */
  id: string;
  /** Human label for the handle / edge. */
  label: string;
  /** Colour hint: true/false, replied/timeout, otherwise neutral. */
  tone: BranchTone;
};

/** Longest branch id we accept, so a pasted case value cannot bloat a graph. */
export const MAX_BRANCH_ID_LENGTH = 64;
/** Safety valve: a switch with 200 cases is a config smell, not a canvas. */
export const MAX_BRANCHES = 12;

/** Trims and clips a branch id; returns "" when nothing usable remains. */
export function normaliseBranchId(value: unknown): string {
  return String(value ?? "").trim().slice(0, MAX_BRANCH_ID_LENGTH);
}

function spec(id: unknown, label?: string, tone: BranchTone = "neutral"): BranchSpec | null {
  const clean = normaliseBranchId(id);
  if (!clean) return null;
  return { id: clean, label: label ?? clean, tone };
}

/** Reads `config.cases` (switch) or `config.rules` (decision tree) defensively. */
function listFrom(value: unknown): Array<Record<string, unknown>> {
  return Array.isArray(value)
    ? (value.filter((v) => v && typeof v === "object") as Array<Record<string, unknown>>)
    : [];
}

function dedupe(specs: Array<BranchSpec | null>): BranchSpec[] {
  const out: BranchSpec[] = [];
  const seen = new Set<string>();
  for (const s of specs) {
    if (!s || seen.has(s.id)) continue;
    seen.add(s.id);
    out.push(s);
    if (out.length >= MAX_BRANCHES) break;
  }
  return out;
}

/**
 * The branches `type` can route to, given its current config.
 *
 * `[]` means "one plain output": the node may still have a single unlabelled
 * outgoing edge, and an edge labelled with a branch from such a node is an
 * error (nothing would ever match it).
 */
export function branchesForNode(
  type: string,
  config?: Record<string, unknown> | null,
): BranchSpec[] {
  const cfg = config ?? {};

  switch (type) {
    case "logic.if":
      return [
        { id: "true", label: "True", tone: "positive" },
        { id: "false", label: "False", tone: "negative" },
      ];

    case "logic.switch": {
      const cases = listFrom(cfg.cases);
      const specs = cases.map((c) =>
        // `evalSwitch` matches on `value` and falls back to it as the branch
        // name, so the builder must offer exactly what the engine will emit.
        spec(c.branch ?? c.value, String(c.branch ?? c.value ?? "")),
      );
      specs.push(spec(cfg.default_branch ?? "else", "Else"));
      return dedupe(specs);
    }

    case "logic.decision_tree": {
      const rules = listFrom(cfg.rules);
      const specs = rules.map((r) => spec(r.branch ?? "match", String(r.branch ?? "Match")));
      specs.push(spec(cfg.default_branch ?? "else", "Else"));
      return dedupe(specs);
    }

    // Waiting nodes resume with either an answer or a timeout; both produce a
    // `branch` in the node output, so a graph can react to "nobody replied".
    case "logic.wait_for_reply":
    case "control.wait_for_reply":
      return [
        { id: "replied", label: "Replied", tone: "positive" },
        { id: "timeout", label: "Timed out", tone: "negative" },
      ];

    // A cascade ends in exactly one of two ways, and the follow-ups differ: a
    // reply hands back to normal flow, a silence needs an owner.
    case "action.omnichannel.cascade":
      return [
        { id: "replied", label: "Contact replied", tone: "positive" },
        { id: "exhausted", label: "No reply", tone: "negative" },
      ];

    // Deliberately distinct outcomes: "an agent took it" and "nobody was free"
    // want different follow-ups (the second one usually needs a message to the
    // customer), so the node routes.
    case "action.crm.handoff":
      return [
        { id: "assigned", label: "Agent assigned", tone: "positive" },
        { id: "queued", label: "Queued", tone: "neutral" },
        { id: "unassigned", label: "Nobody available", tone: "negative" },
      ];

    case "control.wait_for_api_call":
    case "control.resume_from_api":
      return [
        { id: "received", label: "Received", tone: "positive" },
        { id: "timeout", label: "Timed out", tone: "negative" },
      ];

    default:
      return [];
  }
}

/** Convenience: the branch ids only. */
export function branchIdsForNode(
  type: string,
  config?: Record<string, unknown> | null,
): string[] {
  return branchesForNode(type, config).map((b) => b.id);
}

/** True when an edge label refers to a branch the source can actually emit. */
export function isDeclaredBranch(
  type: string,
  config: Record<string, unknown> | null | undefined,
  branch: string | undefined | null,
): boolean {
  const id = normaliseBranchId(branch);
  if (!id) return true; // unlabelled edges are not a branch claim
  return branchIdsForNode(type, config).includes(id);
}
