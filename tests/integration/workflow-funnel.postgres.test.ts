// @vitest-environment node
/**
 * Per-node funnel, on real Postgres.
 *
 * The view is new, so what is worth testing is what a first version gets wrong:
 * counting runs instead of step rows (a retried node has more than one row per
 * run), counting nodes two different automations share, leaking across
 * workspaces now that the view exists, and reporting a node nobody reached as if
 * it did not exist.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import { PgSnap } from "./support/pg-supabase";
import { getAutomationFunnel, funnelOrder } from "@/lib/workflows/funnel.server";
import type { WorkflowGraph } from "@/lib/workflows/types";

const PG_URL = process.env.E2E_PG_URL;
const DB_NAME = "workflow_funnel_test";
const SCHEMA = "tests/integration/support/crm-real-schema.sql";
const VIEW = "supabase/migrations/20261128200000_workflow_node_funnel.sql";

const GRAPH: WorkflowGraph = {
  nodes: [
    { id: "trigger", type: "trigger.deal.won", position: { x: 0, y: 0 }, config: {} },
    { id: "notify", type: "action.notify.internal", position: { x: 200, y: 0 }, config: {} },
    { id: "task", type: "action.task.create", position: { x: 400, y: 0 }, config: {} },
    { id: "orphan", type: "action.whatsapp.send_message", position: { x: 400, y: 200 }, config: {} },
  ],
  edges: [
    { id: "e1", source: "trigger", target: "notify" },
    { id: "e2", source: "notify", target: "task" },
  ],
} as WorkflowGraph;

describe.skipIf(!PG_URL)("workflow node funnel", () => {
  let pool: Pool | undefined;
  let db: PgSnap;
  let workspaceId: string;
  let otherWorkspaceId: string;
  let automationId: string;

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

    await pool.query(readFileSync(path.resolve(SCHEMA), "utf8"));
    // The run-log tables as production defines them (20260717160252).
    await pool.query(`
      CREATE TABLE IF NOT EXISTS public.workflow_runs (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        workspace_id uuid NOT NULL,
        automation_id uuid NOT NULL,
        status text NOT NULL DEFAULT 'pending',
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS public.workflow_run_steps (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        run_id uuid NOT NULL REFERENCES public.workflow_runs(id) ON DELETE CASCADE,
        workspace_id uuid NOT NULL,
        node_id text NOT NULL,
        node_type text NOT NULL,
        status text NOT NULL DEFAULT 'pending',
        duration_ms integer,
        started_at timestamptz NOT NULL DEFAULT now(),
        finished_at timestamptz,
        sort_order integer NOT NULL DEFAULT 0
      );
    `);
    await pool.query(readFileSync(path.resolve(VIEW), "utf8"));

    workspaceId = (await pool.query(`INSERT INTO public.workspaces (name) VALUES ('funnel') RETURNING id`))
      .rows[0].id as string;
    otherWorkspaceId = (
      await pool.query(`INSERT INTO public.workspaces (name) VALUES ('other') RETURNING id`)
    ).rows[0].id as string;
    automationId = (
      await pool.query(
        `INSERT INTO public.automations (workspace_id, name, trigger_type) VALUES ($1, 'Funnel', 'trigger.deal.won') RETURNING id`,
        [workspaceId],
      )
    ).rows[0].id as string;

    // Three runs: trigger always, notify always, task for two, and one run whose
    // notify step ran twice (a retry — one run, two step rows).
    const runIds: string[] = [];
    for (let i = 0; i < 3; i++) {
      runIds.push(
        (
          await pool.query(
            `INSERT INTO public.workflow_runs (workspace_id, automation_id, status) VALUES ($1, $2, 'completed') RETURNING id`,
            [workspaceId, automationId],
          )
        ).rows[0].id as string,
      );
    }
    const step = (runId: string, nodeId: string, type: string, status: string, ms: number) =>
      pool!.query(
        `INSERT INTO public.workflow_run_steps (run_id, workspace_id, node_id, node_type, status, duration_ms, finished_at)
         VALUES ($1, $2, $3, $4, $5, $6, now())`,
        [runId, workspaceId, nodeId, type, status, ms],
      );

    for (const runId of runIds) {
      await step(runId, "trigger", "trigger.deal.won", "completed", 5);
      await step(runId, "notify", "action.notify.internal", "completed", 20);
    }
    await step(runIds[0], "notify", "action.notify.internal", "failed", 40);
    await step(runIds[0], "task", "action.task.create", "completed", 100);
    await step(runIds[1], "task", "action.task.create", "completed", 300);

    // Another workspace with steps for the same node ids: the view must not mix
    // them, and neither must the query helper.
    const otherRun = (
      await pool.query(
        `INSERT INTO public.workflow_runs (workspace_id, automation_id, status) VALUES ($1, gen_random_uuid(), 'completed') RETURNING id`,
        [otherWorkspaceId],
      )
    ).rows[0].id as string;
    await pool.query(
      `INSERT INTO public.workflow_run_steps (run_id, workspace_id, node_id, node_type, status, duration_ms, finished_at)
       VALUES ($1, $2, 'trigger', 'trigger.deal.won', 'completed', 9, now())`,
      [otherRun, otherWorkspaceId],
    );
  });

  afterAll(async () => {
    if (pool) await pool.end();
  });

  it("counts distinct runs per node, not step rows", async () => {
    const funnel = await getAutomationFunnel(db as never, {
      workspaceId,
      automationId,
      graph: GRAPH,
    });
    const notify = funnel.nodes.find((n) => n.nodeId === "notify");
    // Three runs reached it; the retry is a failure on an existing run.
    expect(notify?.reached).toBe(3);
    expect(notify?.completed).toBe(3);
    expect(notify?.failed).toBe(1);
  });

  it("orders nodes the way the graph runs them and reports drop-off", async () => {
    const funnel = await getAutomationFunnel(db as never, {
      workspaceId,
      automationId,
      graph: GRAPH,
    });
    expect(funnel.nodes.map((n) => n.nodeId)).toEqual(["trigger", "notify", "task", "orphan"]);

    const task = funnel.nodes.find((n) => n.nodeId === "task");
    expect(task?.reached).toBe(2);
    expect(task?.dropOff).toBe(1); // three runs reached notify, two reached task

    // A node nobody reached is a row of zeros, not a missing row.
    const orphan = funnel.nodes.find((n) => n.nodeId === "orphan");
    expect(orphan?.reached).toBe(0);
    expect(orphan?.lastSeenAt).toBeNull();
  });

  it("reports durations from the recorded steps", async () => {
    const funnel = await getAutomationFunnel(db as never, {
      workspaceId,
      automationId,
      graph: GRAPH,
    });
    const task = funnel.nodes.find((n) => n.nodeId === "task");
    expect(task?.avgDurationMs).toBe(200); // (100 + 300) / 2
    expect(task?.p95DurationMs).not.toBeNull();
    expect(funnel.nodes.find((n) => n.nodeId === "trigger")?.avgDurationMs).toBe(5);
  });

  it("never mixes workspaces", async () => {
    const funnel = await getAutomationFunnel(db as never, {
      workspaceId,
      automationId,
      graph: GRAPH,
    });
    // The other workspace recorded 9 ms on the same node id; 5 ms is ours only.
    expect(funnel.nodes.find((n) => n.nodeId === "trigger")?.avgDurationMs).toBe(5);
    expect(funnel.totals.reachedTrigger).toBe(3);
  });

  it("survives an automation with no runs at all", async () => {
    const fresh = (
      await pool!.query(
        `INSERT INTO public.automations (workspace_id, name, trigger_type) VALUES ($1, 'Empty', 'trigger.deal.won') RETURNING id`,
        [workspaceId],
      )
    ).rows[0].id as string;
    const funnel = await getAutomationFunnel(db as never, {
      workspaceId,
      automationId: fresh,
      graph: GRAPH,
    });
    expect(funnel.nodes).toHaveLength(4);
    expect(funnel.nodes.every((n) => n.reached === 0)).toBe(true);
    expect(funnel.totals.reachedTrigger).toBe(0);
  });
});

describe("funnelOrder", () => {
  it("walks from the trigger, breadth first, then appends unreachable nodes", () => {
    expect(funnelOrder(GRAPH)).toEqual(["trigger", "notify", "task", "orphan"]);
  });

  it("handles an empty graph without throwing", () => {
    expect(funnelOrder({ nodes: [], edges: [] } as WorkflowGraph)).toEqual([]);
  });
});
