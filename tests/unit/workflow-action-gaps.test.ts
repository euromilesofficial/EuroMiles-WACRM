/**
 * Tests for the 5 action node types that were registered in NODE_REGISTRY
 * (draggable onto the canvas, visible in the palette) but had no engine
 * case — any run would hit executeNode's `default:` and throw
 * "not supported yet". Found by diffing the registry's node types against
 * engine.server.ts's switch cases.
 *
 * Covers: action.whatsapp.archive_conversation, action.crm.handoff,
 * action.lead.create, action.database.update, action.slack.notify.
 *
 * Deliberately NOT built here (and still unimplemented): action.call.initiate
 * (no telephony provider integration exists to place a real call),
 * action.omnichannel.send ("preferred channel" is not a concept any other
 * code reads or writes — building "smart" routing would be guessing, not
 * integrating), action.omnichannel.cascade (a multi-step wait-between-tries
 * state machine, which is engine/schema design work, not a single handler).
 * Same judgment call this codebase already made once, correctly, for
 * trigger.link.clicked before the tracking tables existed for it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { executeNode } from "@/lib/workflows/engine.server";

type Row = Record<string, unknown>;

/**
 * Minimal in-memory stand-in for a Supabase query builder: enough chained
 * `.from().select()/.update()/.insert().eq()...maybeSingle()/.single()` to
 * exercise the real handler code, without touching a database. Awaiting the
 * builder directly (no terminal call) resolves it too, matching how the
 * handlers use it (e.g. `await ...update(...).eq(...).eq(...)` with no
 * trailing select).
 */
function fakeSupabase(seed: Record<string, Row[]> = {}) {
  const store = new Map<string, Row[]>(Object.entries(seed).map(([k, v]) => [k, v.map((r) => ({ ...r }))]));
  let idCounter = 0;

  class Query implements PromiseLike<{ data: unknown; error: { message: string } | null }> {
    private filters: Array<[string, unknown]> = [];
    private op: "select" | "update" | "insert" | null = null;
    private payload: Row | null = null;
    private mode: "maybe" | "single" | "many" = "many";

    constructor(private table: string) {}

    select(_cols?: string) {
      if (!this.op) this.op = "select";
      return this;
    }
    eq(k: string, v: unknown) {
      this.filters.push([k, v]);
      return this;
    }
    update(payload: Row) {
      this.op = "update";
      this.payload = payload;
      return this;
    }
    insert(payload: Row) {
      this.op = "insert";
      this.payload = payload;
      return this;
    }
    maybeSingle() {
      this.mode = "maybe";
      return this.run();
    }
    single() {
      this.mode = "single";
      return this.run();
    }

    private rows() {
      return store.get(this.table) ?? [];
    }
    private matches(row: Row) {
      return this.filters.every(([k, v]) => row[k] === v);
    }

    private run(): Promise<{ data: unknown; error: { message: string } | null }> {
      const rows = this.rows();
      if (this.op === "insert") {
        const row = { id: `gen-${++idCounter}`, ...this.payload };
        rows.push(row);
        store.set(this.table, rows);
        if (this.mode === "single" || this.mode === "maybe") return Promise.resolve({ data: row, error: null });
        return Promise.resolve({ data: [row], error: null });
      }
      const matched = rows.filter((r) => this.matches(r));
      if (this.op === "update") {
        matched.forEach((r) => Object.assign(r, this.payload));
        if (this.mode === "maybe") return Promise.resolve({ data: matched[0] ?? null, error: null });
        if (this.mode === "single") {
          return matched[0]
            ? Promise.resolve({ data: matched[0], error: null })
            : Promise.resolve({ data: null, error: { message: "not found" } });
        }
        return Promise.resolve({ data: matched, error: null });
      }
      // select
      if (this.mode === "maybe") return Promise.resolve({ data: matched[0] ?? null, error: null });
      if (this.mode === "single") {
        return matched[0]
          ? Promise.resolve({ data: matched[0], error: null })
          : Promise.resolve({ data: null, error: { message: "not found" } });
      }
      return Promise.resolve({ data: matched, error: null });
    }

    then<TResult1 = { data: unknown; error: { message: string } | null }, TResult2 = never>(
      onfulfilled?: ((value: { data: unknown; error: { message: string } | null }) => TResult1 | PromiseLike<TResult1>) | null,
      onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
    ): PromiseLike<TResult1 | TResult2> {
      return this.run().then(onfulfilled, onrejected);
    }
  }

  return {
    from: (table: string) => new Query(table),
    _dump: (table: string) => store.get(table) ?? [],
  };
}

const workspaceId = "ws-1";

function ctxFor(supabase: ReturnType<typeof fakeSupabase>) {
  return { supabase: supabase as never, workspaceId, workflowId: "wf-1", dryRun: false };
}

describe("action.whatsapp.archive_conversation", () => {
  it("archives a conversation in this workspace and merges the reason into metadata", async () => {
    const sb = fakeSupabase({
      conversations: [{ id: "c1", workspace_id: workspaceId, is_archived: false, metadata: { foo: "bar" } }],
    });
    const out = await executeNode(
      { id: "n1", type: "action.whatsapp.archive_conversation", config: { conversation_id: "c1", reason: "resolved by bot" } },
      {},
      ctxFor(sb),
    );
    expect(out).toEqual({ conversation_id: "c1", archived: true });
    const row = sb._dump("conversations")[0];
    expect(row.is_archived).toBe(true);
    expect(row.metadata).toMatchObject({ foo: "bar", archived_reason: "resolved by bot" });
  });

  it("refuses a conversation id from another workspace", async () => {
    const sb = fakeSupabase({ conversations: [{ id: "c1", workspace_id: "other-ws", is_archived: false, metadata: {} }] });
    await expect(
      executeNode({ id: "n1", type: "action.whatsapp.archive_conversation", config: { conversation_id: "c1" } }, {}, ctxFor(sb)),
    ).rejects.toThrow(/not found in this workspace/);
  });

  it("requires a conversation id", async () => {
    const sb = fakeSupabase();
    await expect(
      executeNode({ id: "n1", type: "action.whatsapp.archive_conversation", config: {} }, {}, ctxFor(sb)),
    ).rejects.toThrow(/Choose a conversation/);
  });
});

describe("action.crm.handoff", () => {
  it("assigns to an active workspace member and pauses the bot", async () => {
    const sb = fakeSupabase({
      conversations: [{ id: "c1", workspace_id: workspaceId, ai_enabled: true, handoff_state: "ai", priority: "normal" }],
      workspace_members: [{ workspace_id: workspaceId, user_id: "u1", status: "active" }],
      handoff_events: [],
    });
    const out = await executeNode(
      { id: "n1", type: "action.crm.handoff", config: { conversation_id: "c1", assignee_id: "u1", priority: "high" } },
      {},
      ctxFor(sb),
    );
    expect(out).toMatchObject({ conversation_id: "c1", assigned_to: "u1" });
    const row = sb._dump("conversations")[0];
    expect(row).toMatchObject({ ai_enabled: false, handoff_state: "human", priority: "high", assigned_to: "u1" });
    expect(sb._dump("handoff_events")).toHaveLength(1);
    expect(sb._dump("handoff_events")[0]).toMatchObject({ kind: "transfer_agent", to_user_id: "u1" });
  });

  it("queues the conversation (no handoff_events kind exists for a team-only handoff) when only a team is given", async () => {
    const sb = fakeSupabase({
      conversations: [{ id: "c1", workspace_id: workspaceId, ai_enabled: true, handoff_state: "ai" }],
      handoff_events: [],
    });
    const out = await executeNode(
      { id: "n1", type: "action.crm.handoff", config: { conversation_id: "c1", team_id: "team-1" } },
      {},
      ctxFor(sb),
    );
    expect(out).toMatchObject({ assigned_team_id: "team-1" });
    const row = sb._dump("conversations")[0];
    expect(row).toMatchObject({ handoff_state: "human", assigned_team_id: "team-1" });
  });

  it("queues with no assignee or team when neither is given", async () => {
    const sb = fakeSupabase({ conversations: [{ id: "c1", workspace_id: workspaceId, ai_enabled: true }], handoff_events: [] });
    await executeNode({ id: "n1", type: "action.crm.handoff", config: { conversation_id: "c1" } }, {}, ctxFor(sb));
    expect(sb._dump("conversations")[0].handoff_state).toBe("queued");
    expect(sb._dump("handoff_events")[0]).toMatchObject({ kind: "queue_enter" });
  });

  it("rejects an assignee who is not an active member of this workspace", async () => {
    const sb = fakeSupabase({
      conversations: [{ id: "c1", workspace_id: workspaceId }],
      workspace_members: [{ workspace_id: workspaceId, user_id: "u1", status: "suspended" }],
    });
    await expect(
      executeNode({ id: "n1", type: "action.crm.handoff", config: { conversation_id: "c1", assignee_id: "u1" } }, {}, ctxFor(sb)),
    ).rejects.toThrow(/not an active member/);
  });

  it("rejects an invalid priority value", async () => {
    const sb = fakeSupabase({ conversations: [{ id: "c1", workspace_id: workspaceId }] });
    await expect(
      executeNode(
        { id: "n1", type: "action.crm.handoff", config: { conversation_id: "c1", priority: "urgentissimo" } },
        {},
        ctxFor(sb),
      ),
    ).rejects.toThrow(/not a valid priority/);
  });
});

describe("action.lead.create", () => {
  it("seeds a new lead from an existing contact in this workspace", async () => {
    const sb = fakeSupabase({
      contacts: [{ id: "ct1", workspace_id: workspaceId, first_name: "Ada", last_name: "Lovelace", email: "ada@example.com", phone: "+1555" }],
      leads: [],
    });
    const out = await executeNode(
      { id: "n1", type: "action.lead.create", config: { contact_id: "ct1", source: "whatsapp", score: 80 } },
      {},
      ctxFor(sb),
    ) as { lead_id: string };
    expect(out.lead_id).toBeTruthy();
    const row = sb._dump("leads")[0];
    expect(row).toMatchObject({
      workspace_id: workspaceId,
      first_name: "Ada",
      last_name: "Lovelace",
      full_name: "Ada Lovelace",
      email: "ada@example.com",
      source: "whatsapp",
      score: 80,
    });
  });

  it("lets explicit fields override the contact's own values", async () => {
    const sb = fakeSupabase({
      contacts: [{ id: "ct1", workspace_id: workspaceId, first_name: "Ada", last_name: "Lovelace", email: "ada@example.com", phone: null }],
      leads: [],
    });
    await executeNode(
      { id: "n1", type: "action.lead.create", config: { contact_id: "ct1", fields: { email: "override@example.com", custom_thing: 42 } } },
      {},
      ctxFor(sb),
    );
    const row = sb._dump("leads")[0];
    expect(row.email).toBe("override@example.com");
    expect(row.custom_fields).toEqual({ custom_thing: 42 });
  });

  it("creates a lead with no contact at all, from fields alone", async () => {
    const sb = fakeSupabase({ leads: [] });
    const out = await executeNode(
      { id: "n1", type: "action.lead.create", config: { fields: { full_name: "Walk In", email: "w@example.com" }, source: "manual" } },
      {},
      ctxFor(sb),
    ) as { lead_id: string };
    expect(out.lead_id).toBeTruthy();
    expect(sb._dump("leads")[0]).toMatchObject({ full_name: "Walk In", email: "w@example.com", source: "manual" });
  });

  it("rejects a contact id from another workspace", async () => {
    const sb = fakeSupabase({ contacts: [{ id: "ct1", workspace_id: "other-ws" }] });
    await expect(
      executeNode({ id: "n1", type: "action.lead.create", config: { contact_id: "ct1" } }, {}, ctxFor(sb)),
    ).rejects.toThrow(/not found in this workspace/);
  });

  it("rejects a non-numeric score", async () => {
    const sb = fakeSupabase({ leads: [] });
    await expect(
      executeNode({ id: "n1", type: "action.lead.create", config: { score: "a lot" } }, {}, ctxFor(sb)),
    ).rejects.toThrow(/Lead score must be a number/);
  });
});

describe("action.database.update", () => {
  it("updates matching rows scoped to this workspace", async () => {
    const sb = fakeSupabase({
      contacts: [
        { id: "ct1", workspace_id: workspaceId, lifecycle_stage: "lead" },
        { id: "ct2", workspace_id: workspaceId, lifecycle_stage: "lead" },
        { id: "ct3", workspace_id: "other-ws", lifecycle_stage: "lead" },
      ],
    });
    const out = await executeNode(
      {
        id: "n1",
        type: "action.database.update",
        config: { table: "contacts", match: { lifecycle_stage: "lead" }, values: { lifecycle_stage: "customer" } },
      },
      {},
      ctxFor(sb),
    );
    expect(out).toMatchObject({ rows_affected: 2 });
    expect(sb._dump("contacts").filter((r) => r.lifecycle_stage === "customer")).toHaveLength(2);
    // The other workspace's row must be untouched.
    expect(sb._dump("contacts").find((r) => r.id === "ct3")?.lifecycle_stage).toBe("lead");
  });

  it("rejects a table not on the allowlist", async () => {
    const sb = fakeSupabase();
    await expect(
      executeNode(
        { id: "n1", type: "action.database.update", config: { table: "auth.users", match: { id: "x" }, values: { email: "x" } } },
        {},
        ctxFor(sb),
      ),
    ).rejects.toThrow(/is not a table this step may update/);
  });

  it("rejects an empty match object (would touch every row)", async () => {
    const sb = fakeSupabase({ contacts: [] });
    await expect(
      executeNode({ id: "n1", type: "action.database.update", config: { table: "contacts", match: {}, values: { a: 1 } } }, {}, ctxFor(sb)),
    ).rejects.toThrow(/at least one field/);
  });

  it("strips workspace_id and id out of values and match, even if supplied", async () => {
    const sb = fakeSupabase({ contacts: [{ id: "ct1", workspace_id: workspaceId, lifecycle_stage: "lead" }] });
    await executeNode(
      {
        id: "n1",
        type: "action.database.update",
        config: {
          table: "contacts",
          match: { id: "ct1", workspace_id: "other-ws" },
          values: { lifecycle_stage: "customer", workspace_id: "other-ws", id: "hacked" },
        },
      },
      {},
      ctxFor(sb),
    );
    const row = sb._dump("contacts")[0];
    expect(row.workspace_id).toBe(workspaceId);
    expect(row.id).toBe("ct1");
    expect(row.lifecycle_stage).toBe("customer");
  });

  it("upsert inserts a new row when nothing matches, updates when something does", async () => {
    const sb = fakeSupabase({ contacts: [] });
    const first = await executeNode(
      { id: "n1", type: "action.database.update", config: { table: "contacts", match: { email: "new@example.com" }, values: { first_name: "New" }, upsert: true } },
      {},
      ctxFor(sb),
    );
    expect(first).toMatchObject({ mode: "inserted", rows_affected: 1 });
    const second = await executeNode(
      { id: "n1", type: "action.database.update", config: { table: "contacts", match: { email: "new@example.com" }, values: { first_name: "Updated" }, upsert: true } },
      {},
      ctxFor(sb),
    );
    expect(second).toMatchObject({ mode: "updated", rows_affected: 1 });
    expect(sb._dump("contacts")).toHaveLength(1);
    expect(sb._dump("contacts")[0].first_name).toBe("Updated");
  });
});

describe("action.slack.notify", () => {
  const originalFetch = globalThis.fetch;
  beforeEach(() => {
    globalThis.fetch = vi.fn(async () => new Response("ok", { status: 200 })) as unknown as typeof fetch;
  });
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("posts to a real Slack incoming-webhook URL", async () => {
    const sb = fakeSupabase();
    const out = await executeNode(
      {
        id: "n1",
        type: "action.slack.notify",
        config: { webhook_url: "https://hooks.slack.com/services/T0/B0/XXXX", channel: "#sales", text: "New lead!" },
      },
      {},
      ctxFor(sb),
    );
    expect(out).toEqual({ delivered: true });
    expect(globalThis.fetch).toHaveBeenCalledWith(
      "https://hooks.slack.com/services/T0/B0/XXXX",
      expect.objectContaining({ method: "POST" }),
    );
    const call = (globalThis.fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(JSON.parse(call[1].body)).toMatchObject({ text: "New lead!", channel: "#sales" });
  });

  it("refuses a webhook URL that is not hooks.slack.com (SSRF guard)", async () => {
    const sb = fakeSupabase();
    await expect(
      executeNode(
        { id: "n1", type: "action.slack.notify", config: { webhook_url: "https://evil.example.com/steal", text: "hi" } },
        {},
        ctxFor(sb),
      ),
    ).rejects.toThrow(/hooks\.slack\.com/);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("refuses a non-https hooks.slack.com URL", async () => {
    const sb = fakeSupabase();
    await expect(
      executeNode(
        { id: "n1", type: "action.slack.notify", config: { webhook_url: "http://hooks.slack.com/services/x", text: "hi" } },
        {},
        ctxFor(sb),
      ),
    ).rejects.toThrow(/hooks\.slack\.com/);
  });

  it("requires message text", async () => {
    const sb = fakeSupabase();
    await expect(
      executeNode(
        { id: "n1", type: "action.slack.notify", config: { webhook_url: "https://hooks.slack.com/services/x" } },
        {},
        ctxFor(sb),
      ),
    ).rejects.toThrow(/Message is required/);
  });

  it("throws when Slack responds with a non-2xx status", async () => {
    globalThis.fetch = vi.fn(async () => new Response("invalid_payload", { status: 400 })) as unknown as typeof fetch;
    const sb = fakeSupabase();
    await expect(
      executeNode(
        { id: "n1", type: "action.slack.notify", config: { webhook_url: "https://hooks.slack.com/services/x", text: "hi" } },
        {},
        ctxFor(sb),
      ),
    ).rejects.toThrow(/responded 400/);
  });
});
