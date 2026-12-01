/**
 * Does the engine actually stamp provenance?
 *
 * The schema half of run attribution (columns, trigger, views) is proven on real
 * Postgres in `tests/integration/workflow-run-attribution.postgres.test.ts`. That
 * test would keep passing even if the engine never wrote `automation_run_id` — the
 * chain it builds by hand would still work. Attribution is worthless unless the
 * *engine* writes it, so this file proves the engine side, with a recording fake
 * standing in for PostgREST.
 *
 * Three rules, each of which can silently break attribution:
 *   1. a write made by a run carries that run's id;
 *   2. a dry run stamps nothing, because it writes nothing;
 *   3. without a run id (a script, a backfill) nothing is stamped — better a NULL
 *      than a wrong run id pointing at someone else's execution.
 */
import { describe, expect, it } from "vitest";
import { executeNode, runParentRunId } from "@/lib/workflows/engine.server";

const RUN_ID = "9f1c1a2e-1111-4a2b-8c3d-4e5f60718293";

type Write = { table: string; op: "insert" | "update"; payload: Record<string, unknown> };

/**
 * Minimal Supabase-shaped client: records every insert/update and answers reads
 * from `rows`. Only the fluent methods the engine uses exist, so a change in the
 * engine that starts relying on another one fails here instead of passing quietly.
 */
function recordingDb(rows: Record<string, Record<string, unknown> | null> = {}) {
  const writes: Write[] = [];

  const node = (table: string, recorded?: Write): Record<string, unknown> => {
    const self: Record<string, unknown> = {
      select: () => node(table, recorded),
      eq: () => node(table, recorded),
      is: () => node(table, recorded),
      in: () => node(table, recorded),
      order: () => node(table, recorded),
      limit: () => node(table, recorded),
      insert: (payload: Record<string, unknown>) => {
        const write = { table, op: "insert" as const, payload };
        writes.push(write);
        return node(table, write);
      },
      update: (payload: Record<string, unknown>) => {
        const write = { table, op: "update" as const, payload };
        writes.push(write);
        return node(table, write);
      },
      single: async () => ({ data: { id: RUN_ID, ...(rows[table] ?? {}) }, error: null }),
      maybeSingle: async () => ({ data: rows[table] ?? null, error: null }),
    };
    return self;
  };

  return {
    writes,
    client: { from: (table: string) => node(table) },
  };
}

const ctx = (runId: string | undefined, dryRun = false) => ({
  supabase: { from: () => ({}) } as never,
  workspaceId: "11111111-1111-4111-8111-111111111111",
  workflowId: "22222222-2222-4222-8222-222222222222",
  runId,
  dryRun,
});

const run = async (
  type: string,
  config: Record<string, unknown>,
  runId: string | undefined,
  readRows: Record<string, Record<string, unknown> | null> = {},
  dryRun = false,
) => {
  const db = recordingDb(readRows);
  await executeNode({ id: "n1", type, config }, {}, { ...ctx(runId, dryRun), supabase: db.client as never });
  return db.writes;
};

const stampOf = (writes: Write[], table: string) =>
  writes.filter((w) => w.table === table).map((w) => w.payload.automation_run_id);

describe("the engine stamps the run that made the write", () => {
  it("task.create", async () => {
    const writes = await run("action.task.create", { title: "Call back" }, RUN_ID);
    expect(stampOf(writes, "tasks")).toEqual([RUN_ID]);
  });

  it("deal.create", async () => {
    const writes = await run(
      "action.deal.create",
      { name: "Big one", pipeline_id: "p1", stage_id: "s1" },
      RUN_ID,
    );
    expect(stampOf(writes, "deals")).toEqual([RUN_ID]);
  });

  it("deal.update", async () => {
    const writes = await run(
      "action.deal.update",
      { deal_id: "d1", stage_id: "s2" },
      RUN_ID,
      { deals: { custom_fields: {} } },
    );
    expect(stampOf(writes, "deals")).toEqual([RUN_ID]);
  });

  it("contact.create", async () => {
    const writes = await run("action.contact.create", { name: "Arjun" }, RUN_ID);
    expect(stampOf(writes, "contacts")).toEqual([RUN_ID]);
  });

  it("contact.update", async () => {
    const writes = await run(
      "action.contact.update",
      { contact_id: "c1", fields: { lifecycle_stage: "customer" } },
      RUN_ID,
      { contacts: { custom_fields: {} } },
    );
    expect(stampOf(writes, "contacts")).toEqual([RUN_ID]);
  });

  it("contact.add_tag", async () => {
    const writes = await run(
      "action.contact.add_tag",
      { contact_id: "c1", tag: "vip" },
      RUN_ID,
      { contacts: { id: "c1", tags: ["new"] } },
    );
    expect(stampOf(writes, "contacts")).toEqual([RUN_ID]);
  });

  it("lead.create", async () => {
    const writes = await run("action.lead.create", { name: "Priya" }, RUN_ID);
    expect(stampOf(writes, "leads")).toEqual([RUN_ID]);
  });

  it("whatsapp.resolve/archive stamps the conversation it resolves", async () => {
    const writes = await run(
      "action.whatsapp.archive_conversation",
      { conversation_id: "cv1", also_resolve: true },
      RUN_ID,
      { conversations: { id: "cv1", metadata: {} } },
    );
    expect(stampOf(writes, "conversations")).toEqual([RUN_ID]);
  });
});

describe("it stamps nothing when it should not", () => {
  it("a dry run writes nothing at all", async () => {
    const writes = await run("action.task.create", { title: "Call back" }, RUN_ID, {}, true);
    expect(writes).toHaveLength(0);
  });

  it("a write outside a run (no run id) carries no provenance", async () => {
    const writes = await run("action.task.create", { title: "Call back" }, undefined);
    expect(writes).toHaveLength(1);
    expect(writes[0].payload).not.toHaveProperty("automation_run_id");
  });
});

describe("runParentRunId", () => {
  it("reads the parent the lifecycle trigger wrote into the payload", () => {
    expect(runParentRunId({ __meta: { parent_run_id: RUN_ID } })).toBe(RUN_ID);
  });

  it("returns null when there is no parent to read", () => {
    expect(runParentRunId({})).toBeNull();
    expect(runParentRunId({ __meta: {} })).toBeNull();
    expect(runParentRunId(undefined)).toBeNull();
    expect(runParentRunId({ __meta: { parent_run_id: null } })).toBeNull();
  });

  it("rejects anything that is not a uuid instead of passing it to the database", () => {
    // A payload is attacker-influenced data; the FK would reject these, but a
    // dropped id is a cleaner failure than a failed run insert.
    expect(runParentRunId({ __meta: { parent_run_id: "not-a-uuid" } })).toBeNull();
    expect(runParentRunId({ __meta: { parent_run_id: "1 OR 1=1" } })).toBeNull();
    expect(runParentRunId({ __meta: { parent_run_id: `${RUN_ID}0` } })).toBeNull();
  });
});
