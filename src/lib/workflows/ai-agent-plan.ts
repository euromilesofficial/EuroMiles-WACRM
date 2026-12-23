/**
 * AI Agent node — the decision layer.
 *
 * An agent node differs from the other `ai.*` nodes in one way that matters:
 * those ask a model for text, this one lets a model *choose actions* and then
 * runs them. Everything that can go wrong with that is a decision about whether
 * a proposed call is allowed — which is the part worth building and testing
 * first, before any provider plumbing, because it is the part that cannot be
 * retrofitted after something has already sent an email.
 *
 * So this module is pure: no network, no database. It answers one question —
 * given the agent's configuration, what it has done so far, and what the model
 * proposes next, what should happen?
 *
 *   call | needs_approval | refuse | stop | finish
 *
 * The module is not yet wired to an engine handler (the registry entry says
 * `implemented: false`, so the palette does not offer it). See
 * docs/ai-agent-node-design.md for the phases and for what is deliberately still
 * missing.
 */

/** Anything matching these is refused even if the builder allows it. */
export const AGENT_FORBIDDEN_TOOLS: readonly string[] = [
  "database.delete",
  "billing.add_payment",
  "billing.update_subscription",
  "integration.secret.create",
  "integration.secret.update",
  "action.bulk_send",
];

/**
 * Prefixes that are refused regardless of registration — a tool the registry has
 * not seen yet must not slip through because someone named it `database.remove`.
 */
const FORBIDDEN_PREFIXES = ["database.delete", "billing.", "integration.secret."];

export const DEFAULT_AGENT_MAX_STEPS = 6;
export const DEFAULT_AGENT_MAX_TOOL_CALLS = 3;
export const DEFAULT_AGENT_BUDGET_TOKENS = 20_000;

export type AgentConfig = {
  providerId: string | null;
  model: string | null;
  system: string | null;
  /** Model turns before the agent must stop and report. */
  maxSteps: number;
  /** Tool calls allowed per turn. */
  maxToolCallsPerTurn: number;
  /** Hard ceiling on tokens for the whole run. */
  budgetTokens: number;
  /** Tools the model may choose. Empty means "any tool that is not forbidden". */
  allowedTools: string[];
  /** Tools that may be called only after a human approves this run. */
  requireApproval: string[];
};

export type AgentState = {
  stepsTaken: number;
  tokensUsed: number;
  /** Tool calls already made, in order, as `tool:argsHash`. */
  history: string[];
};

export type AgentProposal =
  | { kind: "final"; text: string }
  | { kind: "refuse"; reason: string }
  | { kind: "tool_call"; tool: string; args: Record<string, unknown> };

export type AgentDecision =
  | { action: "finish"; text: string }
  | { action: "stop"; reason: string }
  | { action: "refuse"; tool: string; reason: string }
  | { action: "needs_approval"; tool: string; reason: string }
  | { action: "call"; tool: string; args: Record<string, unknown> };

const num = (value: unknown, fallback: number, min: number): number => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.floor(parsed));
};

/** Read an agent node's config, clamping anything that would disable a guard. */
export function parseAgentConfig(input: Record<string, unknown> | null | undefined): AgentConfig {
  const raw = input ?? {};
  const list = (value: unknown): string[] =>
    (Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : [])
      .map((v) => String(v).trim())
      .filter((v) => v.length > 0);

  return {
    providerId: (raw.provider_id as string | null) || null,
    model: (raw.model as string | null) || null,
    system: (raw.system as string | null) || null,
    // A zero/blank step or token budget is a foot-gun, not a feature: it would
    // make the agent stop before it can do anything. Clamp to at least 1 step.
    maxSteps: num(raw.max_steps, DEFAULT_AGENT_MAX_STEPS, 1),
    maxToolCallsPerTurn: num(raw.max_tool_calls, DEFAULT_AGENT_MAX_TOOL_CALLS, 1),
    budgetTokens: num(raw.budget_tokens, DEFAULT_AGENT_BUDGET_TOKENS, 1),
    allowedTools: list(raw.allowed_tools),
    requireApproval: list(raw.approval_required_tools),
  };
}

export function isForbiddenTool(tool: string): boolean {
  if (AGENT_FORBIDDEN_TOOLS.includes(tool)) return true;
  return FORBIDDEN_PREFIXES.some((prefix) => tool.startsWith(prefix));
}

/**
 * Problems with the configuration itself, reported when the graph is validated
 * rather than at run time.
 */
export function validateAgentConfig(
  config: AgentConfig,
  knownTools: (tool: string) => boolean,
): string[] {
  const problems: string[] = [];

  for (const tool of config.allowedTools) {
    // Policy first: "refused by policy" is the answer that explains itself, and a
    // forbidden tool may well be unregistered too — saying "unknown node" there
    // would invite someone to register it.
    if (isForbiddenTool(tool)) {
      problems.push(`Agent tool "${tool}" is refused by policy and cannot be allowed.`);
    } else if (!knownTools(tool)) {
      problems.push(`Agent tool "${tool}" is not a registered node type.`);
    }
  }

  for (const tool of config.requireApproval) {
    if (!config.allowedTools.includes(tool)) {
      problems.push(`"${tool}" requires approval but is not in the agent's allowed tools.`);
    }
  }

  if (config.allowedTools.length === 0) {
    // Not an error — an agent that can only answer is a legitimate, cheap node —
    // but it is almost never what someone meant when they dragged this on.
    problems.push("Agent has no allowed tools; it can only answer, not act.");
  }

  return problems;
}

/** Stable key for "the model asked for exactly this again". */
export function toolCallKey(tool: string, args: Record<string, unknown>): string {
  const stable = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(stable);
    if (value && typeof value === "object") {
      return Object.fromEntries(
        Object.entries(value as Record<string, unknown>)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([k, v]) => [k, stable(v)]),
      );
    }
    return value;
  };
  return `${tool}:${JSON.stringify(stable(args))}`;
}

/** Times the same call may be attempted before the agent is stopped. */
export const MAX_REPEATS = 2;

/**
 * Decide what to do with one proposal from the model.
 *
 * Order matters: budget and step limits are checked before the tool is examined,
 * so a denied tool cannot be used to extend a run past its ceiling, and the
 * approval requirement is checked before the call is executed.
 */
export function planAgentStep(
  config: AgentConfig,
  state: AgentState,
  proposal: AgentProposal,
  knownTools: (tool: string) => boolean,
): AgentDecision {
  if (proposal.kind === "final") {
    return { action: "finish", text: proposal.text };
  }
  if (proposal.kind === "refuse") {
    return { action: "stop", reason: proposal.reason };
  }

  if (state.stepsTaken >= config.maxSteps) {
    return { action: "stop", reason: `Agent reached its ${config.maxSteps}-step limit.` };
  }
  if (state.tokensUsed >= config.budgetTokens) {
    return { action: "stop", reason: `Agent reached its token budget (${config.budgetTokens}).` };
  }

  const { tool, args } = proposal;

  if (isForbiddenTool(tool)) {
    return { action: "refuse", tool, reason: `"${tool}" is refused by policy.` };
  }
  if (config.allowedTools.length > 0 && !config.allowedTools.includes(tool)) {
    return { action: "refuse", tool, reason: `"${tool}" is not in this agent's allowed tools.` };
  }
  if (!knownTools(tool)) {
    return { action: "refuse", tool, reason: `"${tool}" is not a node the engine can run.` };
  }

  const key = toolCallKey(tool, args);
  const repeats = state.history.filter((h) => h === key).length;
  if (repeats >= MAX_REPEATS) {
    // A model that asks for the identical call a third time is looping: the same
    // arguments will not produce a different result, and each attempt costs
    // tokens and side effects.
    return {
      action: "stop",
      reason: `Agent repeated the same call (${tool}) with identical arguments ${repeats + 1} times.`,
    };
  }

  const perTurn = state.history.length;
  if (perTurn >= config.maxSteps * config.maxToolCallsPerTurn) {
    return { action: "stop", reason: "Agent reached its tool-call ceiling." };
  }

  if (config.requireApproval.includes(tool)) {
    return {
      action: "needs_approval",
      tool,
      reason: `"${tool}" needs a human to approve this run.`,
    };
  }

  return { action: "call", tool, args };
}

/** Apply a decision to the running state, so the caller cannot forget to. */
export function advanceAgentState(
  state: AgentState,
  decision: AgentDecision,
  tokensUsed = 0,
): AgentState {
  const next: AgentState = {
    stepsTaken: state.stepsTaken + (decision.action === "call" ? 1 : 0),
    tokensUsed: state.tokensUsed + Math.max(0, tokensUsed),
    history: [...state.history],
  };
  if (decision.action === "call") {
    next.history.push(toolCallKey(decision.tool, decision.args));
  }
  return next;
}
