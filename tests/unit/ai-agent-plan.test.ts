/**
 * The AI Agent node's decision layer.
 *
 * These are the rules that have to be right *before* a model is allowed to act:
 * a tool it was not given, a tool nobody should call unattended, a run that has
 * spent its budget, a model looping on the same call. All of it is pure, so it is
 * cheap to pin — and once the node is wired to a provider, the same functions are
 * what the engine consults, so the tests keep protecting the real path.
 */
import { describe, expect, it } from "vitest";
import {
  AGENT_FORBIDDEN_TOOLS,
  DEFAULT_AGENT_BUDGET_TOKENS,
  advanceAgentState,
  isForbiddenTool,
  parseAgentConfig,
  planAgentStep,
  toolCallKey,
  validateAgentConfig,
  type AgentConfig,
  type AgentState,
} from "@/lib/workflows/ai-agent-plan";
import { NODE_REGISTRY_BY_TYPE } from "@/lib/workflows/node-registry";
import { isNodeImplemented } from "@/lib/workflows/node-availability";

const known = (tool: string) => Object.hasOwn(NODE_REGISTRY_BY_TYPE, tool);

const config = (overrides: Partial<AgentConfig> = {}): AgentConfig => ({
  ...parseAgentConfig({}),
  allowedTools: ["action.task.create", "action.notify.internal"],
  requireApproval: [],
  ...overrides,
});

const state = (overrides: Partial<AgentState> = {}): AgentState => ({
  stepsTaken: 0,
  tokensUsed: 0,
  history: [],
  ...overrides,
});

const call = (tool: string, args: Record<string, unknown> = {}) =>
  ({ kind: "tool_call", tool, args }) as const;

describe("parseAgentConfig", () => {
  it("clamps guards instead of letting a blank value disable them", () => {
    const parsed = parseAgentConfig({ max_steps: 0, budget_tokens: -5, max_tool_calls: "" });
    expect(parsed.maxSteps).toBe(1);
    expect(parsed.budgetTokens).toBe(1);
    expect(parsed.maxToolCallsPerTurn).toBe(1);
  });

  it("defaults to a bounded agent", () => {
    const parsed = parseAgentConfig(null);
    expect(parsed.maxSteps).toBeGreaterThan(0);
    expect(parsed.budgetTokens).toBe(DEFAULT_AGENT_BUDGET_TOKENS);
    expect(parsed.allowedTools).toEqual([]);
  });

  it("accepts comma-separated tool lists from the inspector", () => {
    const parsed = parseAgentConfig({ allowed_tools: "action.task.create, action.notify.internal" });
    expect(parsed.allowedTools).toEqual(["action.task.create", "action.notify.internal"]);
  });
});

describe("validateAgentConfig", () => {
  it("rejects tools that are not registered node types", () => {
    const problems = validateAgentConfig(config({ allowedTools: ["action.does_not_exist"] }), known);
    expect(problems.join(" ")).toMatch(/not a registered node type/);
  });

  it("rejects an attempt to allow a policy-forbidden tool", () => {
    const problems = validateAgentConfig(config({ allowedTools: [AGENT_FORBIDDEN_TOOLS[0]] }), known);
    expect(problems.join(" ")).toMatch(/refused by policy/);
  });

  it("rejects approval rules for tools the agent cannot call anyway", () => {
    const problems = validateAgentConfig(
      config({ allowedTools: [], requireApproval: ["action.whatsapp.send_message"] }),
      known,
    );
    expect(problems.join(" ")).toMatch(/requires approval but is not in the agent's allowed tools/);
  });

  it("warns rather than erroring when no tools are allowed", () => {
    const problems = validateAgentConfig(config({ allowedTools: [] }), known);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/only answer, not act/);
  });

  it("accepts a sane configuration", () => {
    expect(validateAgentConfig(config(), known)).toEqual([]);
  });
});

describe("planAgentStep — allowances", () => {
  it("finishes when the model answers in words", () => {
    expect(planAgentStep(config(), state(), { kind: "final", text: "Done." }, known)).toEqual({
      action: "finish",
      text: "Done.",
    });
  });

  it("calls an allowed, known, non-sensitive tool", () => {
    const decision = planAgentStep(config(), state(), call("action.task.create", { title: "x" }), known);
    expect(decision).toEqual({
      action: "call",
      tool: "action.task.create",
      args: { title: "x" },
    });
  });

  it("treats an empty allow-list as 'any known tool that is not forbidden'", () => {
    const decision = planAgentStep(
      config({ allowedTools: [] }),
      state(),
      call("action.whatsapp.send_message", { body: "hi" }),
      known,
    );
    expect(decision.action).toBe("call");
  });
});

describe("planAgentStep — refusals", () => {
  it("refuses a tool outside the allow-list", () => {
    const decision = planAgentStep(config(), state(), call("action.whatsapp.send_message"), known);
    expect(decision).toMatchObject({ action: "refuse", tool: "action.whatsapp.send_message" });
  });

  it("refuses a forbidden tool even when the allow-list names it", () => {
    const decision = planAgentStep(
      config({ allowedTools: ["database.delete"] }),
      state(),
      call("database.delete", { id: "x" }),
      known,
    );
    expect(decision).toMatchObject({ action: "refuse" });
    expect(isForbiddenTool("database.delete")).toBe(true);
    expect(isForbiddenTool("billing.add_payment")).toBe(true);
    expect(isForbiddenTool("integration.secret.create")).toBe(true);
    expect(isForbiddenTool("action.task.create")).toBe(false);
  });

  it("refuses an unknown tool rather than throwing", () => {
    const decision = planAgentStep(
      config({ allowedTools: ["action.made_up"] }),
      state(),
      call("action.made_up"),
      known,
    );
    expect(decision).toMatchObject({ action: "refuse" });
  });

  it("stops the agent when it repeats one identical call", () => {
    const key = toolCallKey("action.task.create", { title: "x" });
    const decision = planAgentStep(
      config(),
      state({ stepsTaken: 2, history: [key, key] }),
      call("action.task.create", { title: "x" }),
      known,
    );
    expect(decision).toMatchObject({ action: "stop" });
    expect(decision.action === "stop" && decision.reason).toMatch(/repeated the same call/);
  });

  it("does not treat the same tool with different arguments as a repeat", () => {
    const key = toolCallKey("action.task.create", { title: "x" });
    const decision = planAgentStep(
      config(),
      state({ stepsTaken: 1, history: [key, key] }),
      call("action.task.create", { title: "y" }),
      known,
    );
    expect(decision.action).toBe("call");
  });

  it("keeps argument order irrelevant when detecting repeats", () => {
    expect(toolCallKey("t", { a: 1, b: 2 })).toBe(toolCallKey("t", { b: 2, a: 1 }));
  });
});

describe("planAgentStep — limits", () => {
  it("stops at the step limit before considering the tool", () => {
    const decision = planAgentStep(
      config({ maxSteps: 2 }),
      state({ stepsTaken: 2 }),
      call("action.task.create"),
      known,
    );
    expect(decision).toMatchObject({ action: "stop" });
    expect(decision.action === "stop" && decision.reason).toMatch(/2-step limit/);
  });

  it("stops at the token budget", () => {
    const decision = planAgentStep(
      config({ budgetTokens: 100 }),
      state({ tokensUsed: 101 }),
      call("action.task.create"),
      known,
    );
    expect(decision).toMatchObject({ action: "stop" });
  });

  it("checks the budget before a forbidden tool, so a denial cannot extend a run", () => {
    const decision = planAgentStep(
      config({ budgetTokens: 10 }),
      state({ tokensUsed: 10 }),
      call("database.delete"),
      known,
    );
    expect(decision.action).toBe("stop");
  });

  it("asks for approval instead of calling when the tool is gated", () => {
    const decision = planAgentStep(
      config({ requireApproval: ["action.notify.internal"] }),
      state(),
      call("action.notify.internal", { title: "x" }),
      known,
    );
    expect(decision).toMatchObject({ action: "needs_approval", tool: "action.notify.internal" });
  });
});

describe("advanceAgentState", () => {
  it("counts steps, tokens and history only for real calls", () => {
    const afterCall = advanceAgentState(state(), { action: "call", tool: "action.task.create", args: {} }, 42);
    expect(afterCall.stepsTaken).toBe(1);
    expect(afterCall.tokensUsed).toBe(42);
    expect(afterCall.history).toHaveLength(1);

    const afterFinish = advanceAgentState(afterCall, { action: "finish", text: "ok" }, 8);
    expect(afterFinish.stepsTaken).toBe(1);
    expect(afterFinish.tokensUsed).toBe(50);
    expect(afterFinish.history).toHaveLength(1);
  });

  it("never mutates the state it was given", () => {
    const before = state();
    advanceAgentState(before, { action: "call", tool: "action.task.create", args: {} }, 10);
    expect(before.stepsTaken).toBe(0);
    expect(before.history).toEqual([]);
  });
});

describe("registry entry", () => {
  it("registers ai.agent but does not offer it — the palette must not ship a node that cannot run", () => {
    const def = NODE_REGISTRY_BY_TYPE["ai.agent"];
    expect(def, "ai.agent is registered so saved graphs render").toBeTruthy();
    expect(isNodeImplemented(def)).toBe(false);
  });
});
