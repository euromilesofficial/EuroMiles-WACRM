/**
 * action.slack.notify: registered in NODE_REGISTRY but had no engine case —
 * any run would hit executeNode's `default:` and throw "not supported yet".
 * Found by diffing the registry's node types against engine.server.ts's
 * switch cases.
 *
 * The other 4 types this diff originally covered (action.whatsapp
 * .archive_conversation, action.crm.handoff, action.lead.create,
 * action.database.update) were implemented independently and more
 * thoroughly elsewhere (routing-engine-backed handoff, dedup-aware lead
 * creation, planDatabaseUpdate); their engine cases were adopted from that
 * work during the merge, so the matching tests here were retired in favor
 * of that work's own coverage (tests/unit/database-update-plan.test.ts,
 * tests/unit/omnichannel-plan.test.ts, tests/integration
 * /workflow-crm-actions.postgres.test.ts).
 *
 * Still unimplemented: action.call.initiate (no telephony provider
 * integration exists to place a real call), action.omnichannel.cascade
 * (a multi-step wait-between-tries state machine — engine/schema design
 * work, not a single handler).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { executeNode } from "@/lib/workflows/engine.server";

type Row = Record<string, unknown>;

function fakeSupabase(seed: Record<string, Row[]> = {}) {
  const store = new Map<string, Row[]>(Object.entries(seed).map(([k, v]) => [k, v.map((r) => ({ ...r }))]));

  class Query implements PromiseLike<{ data: unknown; error: { message: string } | null }> {
    private filters: Array<[string, unknown]> = [];
    private op: "select" | "update" | "insert" | null = null;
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
      const matched = this.rows().filter((r) => this.matches(r));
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
  };
}

const workspaceId = "ws-1";

function ctxFor(supabase: ReturnType<typeof fakeSupabase>) {
  return { supabase: supabase as never, workspaceId, workflowId: "wf-1", dryRun: false };
}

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
