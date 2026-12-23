// @vitest-environment node
/**
 * Re-entry cap, end to end through the real fan-out, on real Postgres.
 *
 * The cap lives on the trigger node (`reentry_limit`, `reentry_window_minutes`)
 * and is enforced in `enqueueEventRuns` against `workflow_queue`. Testing it here
 * rather than against a fake matters because the enforcement is a JSON-path
 * filter (`input->>contact_id`) plus a `created_at` window, and both are the kind
 * of thing that type-checks and then returns nothing.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import { PgSnap } from "./support/pg-supabase";
import { enqueueEventRuns } from "@/lib/workflows/fanout.server";
import { contactOfPayload, parseReentryPolicy } from "@/lib/workflows/reentry.server";

const PG_URL = process.env.E2E_PG_URL;
const DB_NAME = "workflow_reentry_test";

describe.skipIf(!PG_URL)("re-entry cap", () => {
  let pool: Pool | undefined;
  let db: PgSnap;
  let workspaceId: string;
  const contactA = "aaaaaaaa-0000-0000-0000-00000000000a";
  const contactB = "bbbbbbbb-0000-0000-0000-00000000000b";

  const makeAutomation = async (triggerConfig: Record<string, unknown>, type = "trigger.message.received") =>
    (
      await pool!.query(
        `INSERT INTO public.automations (workspace_id, name, status, trigger_type, trigger_config)
         VALUES ($1, 'Re-entry', 'active', $2, $3) RETURNING id`,
        [workspaceId, type, JSON.stringify(triggerConfig)],
      )
    ).rows[0].id as string;

  const fire = (contactId: string) =>
    enqueueEventRuns(db as never, {
      workspaceId,
      eventType: "trigger.message.received",
      payload: { contact_id: contactId, text: "hi", channel: "whatsapp" },
      idempotencyKey: `inbound:${contactId}:${Math.random()}`,
    });

  const queuedFor = async (automationId: string) =>
    Number(
      (
        await pool!.query(`SELECT count(*) AS n FROM public.workflow_queue WHERE automation_id = $1`, [
          automationId,
        ])
      ).rows[0].n,
    );

  // Every test activates exactly the automation it is about: the fan-out answers
  // for all active automations, so a leftover from the previous test would be
  // counted in `enqueued` and make the assertions meaningless.
  beforeEach(async () => {
    if (!pool) return;
    await pool.query(`UPDATE public.automations SET status = 'draft' WHERE workspace_id = $1`, [
      workspaceId,
    ]);
  });

  beforeAll(async () => {
    if (!PG_URL) return;
    const admin = new Pool({ connectionString: PG_URL, max: 1 });
    try {
      await admin.query(`DROP DATABASE IF EXISTS ${DB_NAME} WITH (FORCE)`);
      await admin.query(`CREATE DATABASE ${DB_NAME}`);
    } finally {
      await admin.end();
    }
    const scoped = new URL(PG_URL);
    scoped.pathname = `/${DB_NAME}`;
    pool = new Pool({ connectionString: scoped.toString(), max: 4 });
    db = new PgSnap(pool);
    await pool.query(readFileSync(path.resolve("tests/integration/support/schema.sql"), "utf8"));
    workspaceId = (
      await pool.query(`INSERT INTO public.workspaces (name) VALUES ('reentry') RETURNING id`)
    ).rows[0].id as string;
  });

  afterAll(async () => {
    if (pool) await pool.end();
  });

  it("blocks a second run for the same contact inside the window", async () => {
    const automationId = await makeAutomation({ reentry_limit: 1, reentry_window_minutes: 1440 });

    const first = await fire(contactA);
    expect(first.enqueued).toBe(1);
    expect(first.reentryBlocked).toBe(0);

    const second = await fire(contactA);
    expect(second.enqueued).toBe(0);
    expect(second.reentryBlocked).toBe(1);
    expect(await queuedFor(automationId)).toBe(1);
  });

  it("still lets a different contact into the same automation", async () => {
    const automationId = await makeAutomation({ reentry_limit: 1, reentry_window_minutes: 1440 });
    await fire(contactA);
    const other = await fire(contactB);
    expect(other.enqueued).toBe(1);
    expect(await queuedFor(automationId)).toBe(2);
  });

  it("honours a higher limit", async () => {
    const automationId = await makeAutomation({ reentry_limit: 2, reentry_window_minutes: 1440 });
    expect((await fire(contactA)).enqueued).toBe(1);
    expect((await fire(contactA)).enqueued).toBe(1);
    const third = await fire(contactA);
    expect(third.enqueued).toBe(0);
    expect(await queuedFor(automationId)).toBe(2);
  });

  it("leaves an automation without a limit unlimited", async () => {
    const automationId = await makeAutomation({});
    for (let i = 0; i < 3; i++) expect((await fire(contactA)).enqueued).toBe(1);
    expect(await queuedFor(automationId)).toBe(3);
  });

  it("forgets entries older than the window", async () => {
    const automationId = await makeAutomation({ reentry_limit: 1, reentry_window_minutes: 60 });
    await fire(contactA);
    expect((await fire(contactA)).enqueued).toBe(0);

    // Age the existing row past the window; the cap must no longer see it.
    await pool!.query(
      `UPDATE public.workflow_queue SET created_at = now() - interval '2 hours' WHERE automation_id = $1`,
      [automationId],
    );
    expect((await fire(contactA)).enqueued).toBe(1);
  });

  it("does not block an event payload that names no contact", async () => {
    await makeAutomation({ reentry_limit: 1, reentry_window_minutes: 1440 });
    const result = await enqueueEventRuns(db as never, {
      workspaceId,
      eventType: "trigger.message.received",
      payload: { event: "trigger.message.received" },
      idempotencyKey: `no-contact:${Math.random()}`,
    });
    expect(result.enqueued).toBeGreaterThanOrEqual(1);
    expect(result.reentryBlocked).toBe(0);
  });
});

describe("reentry policy parsing", () => {
  it("treats an empty or zero limit as unlimited", () => {
    expect(parseReentryPolicy({}).limit).toBeNull();
    expect(parseReentryPolicy({ reentry_limit: 0 }).limit).toBeNull();
    expect(parseReentryPolicy({ reentry_limit: "" }).limit).toBeNull();
  });

  it("defaults the window to a day and reads numbers from strings", () => {
    const policy = parseReentryPolicy({ reentry_limit: "2" });
    expect(policy.limit).toBe(2);
    expect(policy.windowMinutes).toBe(1440);
    expect(parseReentryPolicy({ reentry_limit: 1, reentry_window_minutes: "60" }).windowMinutes).toBe(60);
  });

  it("finds the contact in the payload or in the CRM record", () => {
    expect(contactOfPayload({ contact_id: "c1" })).toBe("c1");
    expect(contactOfPayload({ record: { contact_id: "c2" } })).toBe("c2");
    expect(contactOfPayload({ text: "hello" })).toBeNull();
  });
});
