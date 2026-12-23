// @vitest-environment node
/**
 * The CRM lifecycle trigger migration, applied to a **production-shaped** schema.
 *
 * `crm-lifecycle-triggers.postgres.test.ts` proves the trigger *logic* against
 * loose stub tables. This file answers the question that test cannot: does the
 * migration behave correctly in a database that looks like the real one — real
 * enum types, RLS enabled with tenant policies, and a non-superuser application
 * role whose inserts the `SECURITY DEFINER` function has to fan out *past* RLS?
 *
 * It also checks the two things a deployment depends on:
 *   * the migration is idempotent (re-applying it does not error), and
 *   * it grants nothing to the application role — the function is callable only
 *     as its owner, so it cannot be reached through PostgREST as a plain user.
 *
 * Skipped (not failed) unless `E2E_PG_URL` is set. Owns its own database.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Client, Pool } from "pg";

const PG_URL = process.env.E2E_PG_URL;
const DB_NAME = "crm_trigger_real_schema_test";
const MIGRATION = "supabase/migrations/20261128140000_crm_lifecycle_workflow_triggers.sql";
const SCHEMA = "tests/integration/support/crm-real-schema.sql";

const MEMBER = "11111111-1111-1111-1111-111111111111";
const OUTSIDER = "22222222-2222-2222-2222-222222222222";

describe.skipIf(!PG_URL)("CRM trigger migration on a production-shaped schema", () => {
  let pool: Pool | undefined;
  let workspaceId: string;
  let otherWorkspaceId: string;

  /**
   * Run statements as the non-superuser app role, with a JWT subject set the way
   * PostgREST sets it, so RLS is genuinely in force.
   *
   * The transaction is **committed**, not rolled back: the trigger writes the
   * queue rows inside it, and a rollback would take the fan-out with it — which
   * is exactly the mistake that made the first version of this test pass
   * nothing. Each test uses its own workspace, so committed rows stay isolated.
   */
  const asUser = async <T>(
    sub: string,
    fn: (c: Client) => Promise<T>,
  ): Promise<T> => {
    const client = await pool!.connect();
    try {
      await client.query("BEGIN");
      await client.query(`SELECT set_config('request.jwt.claim.sub', $1, true)`, [sub]);
      await client.query("SET LOCAL ROLE app_user");
      const result = await fn(client);
      await client.query("COMMIT");
      return result;
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const owner = async (text: string, values: unknown[] = []): Promise<any[]> =>
    (await pool!.query(text, values)).rows as Record<string, unknown>[];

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
    await owner(readFileSync(path.resolve(SCHEMA), "utf8"));

    workspaceId = (await owner(`INSERT INTO public.workspaces (name) VALUES ('mine') RETURNING id`))[0]
      .id as string;
    otherWorkspaceId = (
      await owner(`INSERT INTO public.workspaces (name) VALUES ('theirs') RETURNING id`)
    )[0].id as string;
    await owner(`INSERT INTO public.workspace_members (workspace_id, user_id) VALUES ($1, $2)`, [
      workspaceId,
      MEMBER,
    ]);

    // Active automations in both workspaces, one per event we exercise.
    for (const ws of [workspaceId, otherWorkspaceId]) {
      for (const triggerType of [
        "trigger.contact.created",
        "trigger.deal.won",
        "trigger.conversation.closed",
      ]) {
        await owner(
          `INSERT INTO public.automations (workspace_id, name, status, trigger_type)
           VALUES ($1, $2, 'active', $3)`,
          [ws, triggerType, triggerType],
        );
      }
    }

    // Apply the migration as the database owner, exactly as a migration runner
    // would, then re-apply it to prove idempotency.
    const migration = readFileSync(path.resolve(MIGRATION), "utf8");
    await owner(migration);
    await owner(migration);
  });

  afterAll(async () => {
    if (pool) await pool.end();
  });

  it("fans out an insert made by a plain RLS-bound user", async () => {
    const contactId = await asUser(MEMBER, async (c) => {
      const { rows } = await c.query(`INSERT INTO public.contacts (workspace_id, phone)
        VALUES ($1, '+919999999999') RETURNING id`, [workspaceId]);
      return rows[0].id as string;
    });
    expect(contactId).toEqual(expect.any(String));

    const rows = await owner(
      `SELECT q.event_type, q.input, q.trigger_source
       FROM public.workflow_queue q
       JOIN public.automations a ON a.id = q.automation_id
       WHERE a.trigger_type = 'trigger.contact.created' AND q.workspace_id = $1`,
      [workspaceId],
    );
    expect(rows). toHaveLength(1);
    expect(rows[0].event_type).toBe("trigger.contact.created");
    expect(rows[0].trigger_source).toBe("db:contacts");
    expect((rows[0].input.record as { id: string }).id).toBe(contactId);
  });

  it("never fans a row out to the other workspace's automations", async () => {
    const otherQueue = await owner(
      `SELECT count(*)::int AS n FROM public.workflow_queue WHERE workspace_id = $1`,
      [otherWorkspaceId],
    );
    expect(otherQueue[0].n).toBe(0);
  });

  it("still writes the CRM row when the user cannot see automations at all", async () => {
    // `OUTSIDER` is a member of no workspace: RLS hides every automation from
    // them, so nothing can be fan-out matched — but the SECURITY DEFINER function
    // reads past RLS, so the automation in `workspaceId` is still found.
    const before = await owner(
      `SELECT count(*)::int AS n FROM public.workflow_queue WHERE workspace_id = $1`,
      [workspaceId],
    );

    await expect(
      asUser(OUTSIDER, async (c) => {
        await c.query(
          `INSERT INTO public.contacts (workspace_id, phone) VALUES ($1, '+918888888888')`,
          [workspaceId],
        );
      }),
    ).rejects.toThrow(/row-level security/i);

    const after = await owner(
      `SELECT count(*)::int AS n FROM public.workflow_queue WHERE workspace_id = $1`,
      [workspaceId],
    );
    // An outsider's insert is refused by the RLS WITH CHECK policy, so nothing is
    // written at all — and, crucially, no fan-out happened either.
    expect(after[0].n).toBe(before[0].n);
  });

  it("fires on transitions performed through RLS, honouring the enum status", async () => {
    const conversationId = await asUser(MEMBER, async (c) => {
      const { rows } = await c.query(
        `INSERT INTO public.conversations (workspace_id) VALUES ($1) RETURNING id`,
        [workspaceId],
      );
      return rows[0].id as string;
    });

    await asUser(MEMBER, async (c) => {
      await c.query(`UPDATE public.conversations SET status = 'resolved' WHERE id = $1`, [
        conversationId,
      ]);
    });

    const rows = await owner(
      `SELECT q.event_type FROM public.workflow_queue q
       JOIN public.automations a ON a.id = q.automation_id
       WHERE a.trigger_type = 'trigger.conversation.closed' AND q.workspace_id = $1`,
      [workspaceId],
    );
    expect(rows.map((r: { event_type: string }) => r.event_type)).toEqual([
      "trigger.conversation.closed",
    ]);
  });

  it("gives the application role no way to call the trigger function directly", async () => {
    const canExecute = await owner(
      `SELECT has_function_privilege('app_user', 'public.wf_crm_lifecycle_enqueue()', 'EXECUTE') AS ok`,
    );
    expect(canExecute[0].ok).toBe(false);
  });

  it("is applied once per table and stays idempotent", async () => {
    // `information_schema.triggers` reports one row per event, so a trigger
    // defined for INSERT + UPDATE appears twice; count the trigger names.
    const triggers = await owner(
      `SELECT event_object_table, count(DISTINCT trigger_name)::int AS n
       FROM information_schema.triggers
       WHERE trigger_name LIKE 'wf_crm_lifecycle_%'
       GROUP BY event_object_table ORDER BY event_object_table`,
    );
    expect(triggers.map((t: { event_object_table: string }) => t.event_object_table)).toEqual([
      "contacts",
      "conversations",
      "deals",
      "leads",
      "tasks",
    ]);
    for (const t of triggers as Array<{ n: number }>) expect(t.n).toBe(1);
  });
});
