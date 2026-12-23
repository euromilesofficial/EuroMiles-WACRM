// @vitest-environment node
/**
 * Cross-tenant RLS matrix, on real Postgres.
 *
 * The CI gate for this (`npm run test:rls`) has pointed at `tests/rls/**` since
 * the workflow was written, and that directory has never existed in this
 * repository: with the secrets provisioned the job would go red on "no test
 * files found", not on a security regression. So the property is tested where it
 * can be tested today — against a production-shaped schema with RLS enabled, a
 * non-superuser application role, and a JWT subject set the way PostgREST sets
 * it.
 *
 * The matrix is the same one a live-Supabase run would assert: for every tenant
 * table, a member of workspace A reads only A, a member of B reads only B, a
 * user in no workspace reads nothing, and cross-tenant write attempts are
 * refused rather than silently filtered.
 *
 * Skipped (not failed) unless `E2E_PG_URL` is set. Owns its own database.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Client, Pool } from "pg";

const PG_URL = process.env.E2E_PG_URL;
const DB_NAME = "rls_cross_tenant_matrix_test";
const SCHEMA = "tests/integration/support/crm-real-schema.sql";

const MEMBER_A = "aaaaaaaa-0000-0000-0000-000000000001";
const MEMBER_B = "bbbbbbbb-0000-0000-0000-000000000002";
const OUTSIDER = "cccccccc-0000-0000-0000-000000000003";

type TableCase = {
  table: string;
  /** Minimal insert that satisfies the fixture's NOT NULLs and FKs. */
  values: (workspaceId: string, automationId?: string) => Record<string, unknown>;
  /** Column a cross-tenant UPDATE would touch. */
  touch: Record<string, unknown>;
  /** Needs a parent automation row, so the harness creates one per workspace. */
  needsAutomation?: boolean;
};

const TABLES: TableCase[] = [
  { table: "contacts", values: (ws) => ({ workspace_id: ws, name: "Contact" }), touch: { name: "hijacked" } },
  { table: "leads", values: (ws) => ({ workspace_id: ws }), touch: { status: "qualified" } },
  { table: "deals", values: (ws) => ({ workspace_id: ws, title: "Deal" }), touch: { title: "hijacked" } },
  { table: "tasks", values: (ws) => ({ workspace_id: ws, title: "Task" }), touch: { title: "hijacked" } },
  {
    table: "conversations",
    values: (ws) => ({ workspace_id: ws, channel: "whatsapp" }),
    touch: { channel: "messenger" },
  },
  {
    table: "automations",
    values: (ws) => ({ workspace_id: ws, name: "Automation", trigger_type: "trigger.manual" }),
    touch: { name: "hijacked" },
  },
  {
    table: "workflow_queue",
    values: (ws, automationId) => ({
      workspace_id: ws,
      automation_id: automationId,
      event_type: "trigger.manual",
    }),
    touch: { status: "running" },
    needsAutomation: true,
  },
];

describe.skipIf(!PG_URL)("cross-tenant RLS matrix", () => {
  let pool: Pool | undefined;
  const workspaceA = "aaaaaaaa-1111-1111-1111-111111111111";
  const workspaceB = "bbbbbbbb-2222-2222-2222-222222222222";

  /** Run as the application role with a PostgREST-shaped JWT subject. */
  const asUser = async <T>(sub: string, fn: (c: Client) => Promise<T>): Promise<T> => {
    const client = await pool!.connect();
    try {
      await client.query("BEGIN");
      await client.query(`SELECT set_config('request.jwt.claim.sub', $1, true)`, [sub]);
      await client.query("SET LOCAL ROLE app_user");
      return await fn(client);
    } finally {
      // Every statement here is read-or-attempt only; nothing under test depends
      // on a commit, so rolling back keeps the seed rows pristine.
      await client.query("ROLLBACK").catch(() => {});
      client.release();
    }
  };

  const owner = async (text: string, values: unknown[] = []) =>
    (await pool!.query(text, values)).rows as Array<Record<string, unknown>>;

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
    await owner(
      `INSERT INTO public.workspaces (id, name) VALUES ($1, 'A'), ($2, 'B')`,
      [workspaceA, workspaceB],
    );
    await owner(
      `INSERT INTO public.workspace_members (workspace_id, user_id)
       VALUES ($1, $3), ($2, $4)`,
      [workspaceA, workspaceB, MEMBER_A, MEMBER_B],
    );

    // One automation per workspace so workflow_queue has a legal parent.
    for (const ws of [workspaceA, workspaceB]) {
      await owner(
        `INSERT INTO public.automations (workspace_id, name, trigger_type)
         VALUES ($1, 'Parent', 'trigger.manual')`,
        [ws],
      );
    }
  });

  afterAll(async () => {
    if (pool) await pool.end();
  });

  it("has RLS enabled on every tenant table it covers", async () => {
    const rows = await owner(
      `SELECT c.relname, c.relrowsecurity
         FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relname = ANY($1)`,
      [TABLES.map((t) => t.table)],
    );
    expect(rows).toHaveLength(TABLES.length);
    for (const row of rows) expect(row.relrowsecurity, `${row.relname} RLS`).toBe(true);
  });

  it.each(TABLES.map((t) => [t.table, t] as const))(
    "%s: a member reads their own workspace and nothing else",
    async (_name, tc) => {
      const automationId =
        tc.needsAutomation === true
          ? ((await owner(`SELECT id FROM public.automations WHERE workspace_id = $1`, [workspaceA]))[0]
              .id as string)
          : undefined;
      const values = tc.values(workspaceA, automationId);
      const columns = Object.keys(values);
      const placeholders = columns.map((_, i) => `$${i + 1}`).join(", ");
      const rowA = (
        await owner(
          `INSERT INTO public.${tc.table} (${columns.join(", ")}) VALUES (${placeholders}) RETURNING id`,
          Object.values(values),
        )
      )[0].id as string;

      const seenBy = async (sub: string) =>
        (await asUser(sub, async (c) => {
          const res = await c.query(
            `SELECT id, workspace_id FROM public.${tc.table} WHERE workspace_id = ANY($1)`,
            [[workspaceA, workspaceB]],
          );
          return res.rows as Array<{ id: string; workspace_id: string }>;
        })) ?? [];

      const asMemberA = await seenBy(MEMBER_A);
      expect(asMemberA.map((r) => r.id)).toContain(rowA);
      expect(asMemberA.every((r) => r.workspace_id === workspaceA)).toBe(true);

      const asMemberB = await seenBy(MEMBER_B);
      expect(asMemberB.map((r) => r.id)).not.toContain(rowA);
      expect(asMemberB.every((r) => r.workspace_id === workspaceB)).toBe(true);

      expect(await seenBy(OUTSIDER)).toEqual([]);
    },
  );

  it.each(TABLES.map((t) => [t.table, t] as const))(
    "%s: a member cannot write into another workspace",
    async (_name, tc) => {
      const automationId =
        tc.needsAutomation === true
          ? ((await owner(`SELECT id FROM public.automations WHERE workspace_id = $1`, [workspaceB]))[0]
              .id as string)
          : undefined;
      const values = { ...tc.values(workspaceB, automationId) };
      const columns = Object.keys(values);

      // INSERT into B as a member of A must be refused by the WITH CHECK policy.
      const insertError = await asUser(MEMBER_A, async (c) => {
        try {
          await c.query(
            `INSERT INTO public.${tc.table} (${columns.join(", ")}) VALUES (${columns
              .map((_, i) => `$${i + 1}`)
              .join(", ")})`,
            Object.values(values),
          );
          return null;
        } catch (err) {
          return err as Error;
        }
      });
      expect(insertError, `${tc.table} cross-tenant insert`).toBeTruthy();
      expect(String(insertError?.message)).toMatch(/row-level security|violates/i);

      // UPDATE / DELETE aimed at B's rows must affect zero rows, not error.
      // The row is created as the owner so this test does not depend on what
      // another test left behind.
      const bValues = tc.values(workspaceB, automationId);
      const bColumns = Object.keys(bValues);
      const existing = (
        await owner(
          `INSERT INTO public.${tc.table} (${bColumns.join(", ")}) VALUES (${bColumns
            .map((_, i) => `$${i + 1}`)
            .join(", ")}) RETURNING id`,
          Object.values(bValues),
        )
      )[0].id as string;

      const touchColumn = Object.keys(tc.touch)[0];
      const updateCount = await asUser(MEMBER_A, async (c) => {
        const res = await c.query(
          `UPDATE public.${tc.table} SET ${touchColumn} = $1 WHERE id = $2`,
          [Object.values(tc.touch)[0], existing],
        );
        return res.rowCount ?? 0;
      });
      expect(updateCount, `${tc.table} cross-tenant update`).toBe(0);

      const deleteCount = await asUser(MEMBER_A, async (c) => {
        const res = await c.query(`DELETE FROM public.${tc.table} WHERE id = $1`, [existing]);
        return res.rowCount ?? 0;
      });
      expect(deleteCount, `${tc.table} cross-tenant delete`).toBe(0);

      // And the row is still there afterwards.
      const survivors = await owner(`SELECT id FROM public.${tc.table} WHERE id = $1`, [existing]);
      expect(survivors).toHaveLength(1);
    },
  );

  it("an anonymous request (no JWT subject) reads nothing", async () => {
    const rows = await asUser("", async (c) => {
      // set_config with '' leaves auth_uid() NULL, which is what PostgREST does
      // for an unauthenticated request.
      const res = await c.query(
        `SELECT (SELECT count(*) FROM public.contacts) AS contacts,
                (SELECT count(*) FROM public.automations) AS automations`,
      );
      return res.rows[0] as { contacts: string; automations: string };
    });
    expect(Number(rows.contacts)).toBe(0);
    expect(Number(rows.automations)).toBe(0);
  });

  it("lets a member write inside their own workspace — the policies are not over-tight", async () => {
    const inserted = await asUser(MEMBER_A, async (c) => {
      const res = await c.query(
        `INSERT INTO public.contacts (workspace_id, name) VALUES ($1, 'Own tenant') RETURNING id`,
        [workspaceA],
      );
      return res.rows[0].id as string;
    });
    expect(inserted).toEqual(expect.any(String));
  });
});
