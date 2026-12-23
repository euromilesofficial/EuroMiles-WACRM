import { describe, expect, it } from "vitest";
import { executeNode } from "@/lib/workflows/engine.server";
import { NODE_REGISTRY, NODE_REGISTRY_BY_TYPE } from "@/lib/workflows/node-registry";
import {
  compileAnswerPattern,
  defaultRetryMessage,
  parseOptions,
  validateAnswer,
} from "@/lib/workflows/answer-validation";

const ctx = { supabase: {} as never, workspaceId: "ws-1", workflowId: "wf-1", dryRun: true };

describe("logic.loop cap", () => {
  const run = (config: Record<string, unknown>) =>
    executeNode({ id: "loop-1", type: "logic.loop", config }, {}, ctx) as Promise<{
      count: number;
      total: number;
      truncated: boolean;
      max_iterations: number;
      iterations: Array<{ index: number; item: unknown }>;
    }>;

  it("iterates every item when under the cap", async () => {
    const out = await run({ items: [1, 2, 3], max_iterations: 10 });
    expect(out.count).toBe(3);
    expect(out.truncated).toBe(false);
    expect(out.iterations).toEqual([
      { index: 0, item: 1 },
      { index: 1, item: 2 },
      { index: 2, item: 3 },
    ]);
  });

  it("truncates at max_iterations and flags it", async () => {
    const out = await run({ items: ["a", "b", "c", "d", "e"], max_iterations: 2 });
    expect(out.count).toBe(2);
    expect(out.total).toBe(5);
    expect(out.truncated).toBe(true);
    expect(out.max_iterations).toBe(2);
  });

  it("defaults to 1000 and clamps absurd values", async () => {
    const [dflt, clamped] = await Promise.all([
      run({ items: [1] }),
      run({ items: [1], max_iterations: 999_999 }),
    ]);
    expect(dflt.max_iterations).toBe(1000);
    expect(clamped.max_iterations).toBe(10_000);
  });

  it("accepts JSON arrays, comma strings and single values", async () => {
    expect((await run({ items: '["x","y"]' })).count).toBe(2);
    expect((await run({ items: "x, y" })).count).toBe(2);
    expect((await run({ items: "solo" })).count).toBe(1);
    expect((await run({ items: "" })).count).toBe(0);
  });
});

describe("ask_question answer validation", () => {
  it("not_empty rejects blanks", () => {
    expect(validateAnswer("  ", { validation: "not_empty" }).valid).toBe(false);
    expect(validateAnswer(" hi ", { validation: "not_empty" })).toMatchObject({
      valid: true,
      value: "hi",
    });
  });

  it("one_of is case-insensitive against the option list", () => {
    expect(parseOptions("yes, No\nmaybe")).toEqual(["yes", "No", "maybe"]);
    expect(validateAnswer("YES", { validation: "one_of", options: "yes,no" }).valid).toBe(true);
    expect(validateAnswer("sure", { validation: "one_of", options: "yes,no" })).toMatchObject({
      valid: false,
      reason: "not_in_options",
    });
  });

  it("regex accepts bare bodies and /slashed/flags", () => {
    expect(validateAnswer("ORD-123456", { validation: "regex", pattern: "^ORD-\\d{6}$" }).valid).toBe(true);
    expect(validateAnswer("ord-123456", { validation: "regex", pattern: "/^ORD-\\d{6}$/i" }).valid).toBe(true);
    expect(validateAnswer("nope", { validation: "regex", pattern: "^ORD-\\d{6}$" })).toMatchObject({
      valid: false,
      reason: "pattern_mismatch",
    });
    expect(validateAnswer("x", { validation: "regex", pattern: "([unclosed" })).toMatchObject({
      valid: false,
      reason: "invalid_pattern",
    });
    expect(compileAnswerPattern("([unclosed")).toBeNull();
  });

  it("number normalises decimal commas and rejects junk", () => {
    expect(validateAnswer("1,5", { validation: "number" })).toMatchObject({ valid: true, value: "1.5" });
    expect(validateAnswer("-3", { validation: "number" }).valid).toBe(true);
    expect(validateAnswer("12abc", { validation: "number" })).toMatchObject({
      valid: false,
      reason: "not_a_number",
    });
  });

  it("date accepts ISO and free text, normalising to YYYY-MM-DD", () => {
    expect(validateAnswer("2026-08-01", { validation: "date" })).toMatchObject({
      valid: true,
      value: "2026-08-01",
    });
    expect(validateAnswer("August 1, 2026", { validation: "date" })).toMatchObject({
      valid: true,
      value: "2026-08-01",
    });
    expect(validateAnswer("soon", { validation: "date" })).toMatchObject({
      valid: false,
      reason: "not_a_date",
    });
  });

  it("any accepts everything, including empty", () => {
    expect(validateAnswer("", { validation: "any" }).valid).toBe(true);
  });

  it("default retry copy is actionable per failure reason", () => {
    expect(defaultRetryMessage("not_in_options", ["yes", "no"])).toContain("yes, no");
    expect(defaultRetryMessage("not_a_date", [])).toContain("date");
    expect(defaultRetryMessage(null, [])).toBeTruthy();
  });
});

describe("registry entries for the new node types", () => {
  const expectNode = (type: string, kind: string) => {
    const def = NODE_REGISTRY_BY_TYPE[type];
    expect(def, `${type} must be registered`).toBeTruthy();
    expect(def.kind).toBe(kind);
    return def;
  };

  it("registers the suspend/resume nodes as async logic nodes", () => {
    for (const type of [
      "control.ask_question",
      "control.wait_for_api_call",
      "control.resume_from_api",
      "logic.wait_for_reply",
    ]) {
      expect(expectNode(type, "logic").async).toBe(true);
    }
  });

  it("declares the ask_question contract", () => {
    const def = expectNode("control.ask_question", "logic");
    const keys = (def.inputs ?? []).map((i) => i.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "message",
        "validation",
        "options",
        "pattern",
        "max_retries",
        "retry_message",
        "timeout",
        "timeout_unit",
        "output_variable",
      ]),
    );
    expect(def.outputSchema).toMatchObject({ answer: "string", attempts: "number", gave_up: "boolean" });
  });

  it("declares the loop max_iterations cap", () => {
    const def = expectNode("logic.loop", "logic");
    const cap = (def.inputs ?? []).find((i) => i.key === "max_iterations");
    expect(cap).toBeTruthy();
    expect(cap?.type).toBe("number");
  });

  it("declares the date-field trigger contract", () => {
    const def = expectNode("trigger.contact.date_field", "trigger");
    expect(def.category).toBe("CRM");
    const keys = (def.inputs ?? []).map((i) => i.key);
    expect(keys).toEqual(expect.arrayContaining(["date_field", "when", "offset", "time_of_day"]));
    expect(def.outputSchema).toMatchObject({
      contact: "object",
      date_value: "string",
      occurrence_year: "number",
    });
  });

  it("declares the message-failed trigger contract", () => {
    const def = expectNode("trigger.message.failed", "trigger");
    expect(def.category).toBe("WhatsApp");
    const keys = (def.inputs ?? []).map((i) => i.key);
    expect(keys).toEqual(expect.arrayContaining(["channel_id", "failure_reason"]));
    expect(def.outputSchema).toMatchObject({
      message: "object",
      contact: "object",
      failure_reason: "string",
    });
  });

  it("registers a link-click trigger now that click tracking exists", () => {
    // Click tracking was built for real (link_clicks table + signed tokens +
    // /api/public/links/click/:token), so the trigger is no longer a stub.
    const trigger = NODE_REGISTRY.find((n) => n.type === "trigger.link.clicked");
    expect(trigger).toBeTruthy();
    expect(trigger?.kind).toBe("trigger");
    expect((trigger?.inputs ?? []).map((i) => i.key)).toEqual(["link_label", "url_contains"]);
    expect(trigger?.outputSchema).toMatchObject({ url: "string", clicked_at: "string" });
  });

  it("has no duplicate registry types", () => {
    // The two pre-existing duplicates (`ai.summarize`,
    // `action.livechat.send_message`) were removed: each pair had one definition
    // whose inputs the single engine handler ignored, which is how
    // `send_message` lost `conversation_id`.
    const seen = new Map<string, number>();
    for (const { type } of NODE_REGISTRY) seen.set(type, (seen.get(type) ?? 0) + 1);
    const duplicates = [...seen.entries()].filter(([, n]) => n > 1).map(([t]) => t);
    expect(duplicates).toEqual([]);
  });

  it("keeps one ai.summarize definition that accepts both conversation and plain text", () => {
    const def = NODE_REGISTRY_BY_TYPE["ai.summarize"];
    expect(def).toBeTruthy();
    expect((def.inputs ?? []).map((i) => i.key)).toEqual(
      expect.arrayContaining(["conversation", "text"]),
    );
  });

  it("keeps the livechat send_message definition the handler actually implements", () => {
    // `runLivechatAction` reads `body`/`sender` and targets the trigger's
    // visitor — it never reads `conversation_id`, so offering that field was a
    // lie about what the node does.
    const def = NODE_REGISTRY_BY_TYPE["action.livechat.send_message"];
    expect(def).toBeTruthy();
    expect((def.inputs ?? []).map((i) => i.key)).not.toContain("conversation_id");
    expect((def.inputs ?? []).map((i) => i.key)).toEqual(expect.arrayContaining(["body"]));
  });
});
