// @vitest-environment node
/**
 * Branch routing through the real engine on real Postgres.
 *
 * The unit tests pin the routing *rules* (`branch-plan.ts`); this file proves
 * the engine actually applies them: the matching branch runs, the other side is
 * recorded as skipped (with the reason), and a resumed run — which re-enters at
 * the parked node with a variables snapshot — reaches the same conclusion the
 * first pass did. The timeout case is included because that is the branch the
 * suspend/resume work exists for.
 *
 * Skipped (not failed) unless `E2E_PG_URL` is set. Owns its own database so it
 * can run in parallel with the other Postgres suites.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Pool, types } from "pg";
import type { WorkflowGraph } from "@/lib/workflows/types";
import { PgSnap } from "./support/pg-supabase";

const PG_URL = process.env.E2E_PG_URL;
const WAITS_MIGRATION =
  "supabase/migrations/20261128120000_workflow_suspend_resume_and_date_triggers.sql";

types.setTypeParser(1184, (value: string) => value);
types.setTypeParser(1114, (value: string) => value);
types.setTypeParser(1082, (value: string) => value);

const SECRET = "branches-secret-value-long-enough-000001";

/** trigger → if → (true) yes / (false) no */
function branchGraph(): WorkflowGraph {
  return {
    nodes: [
      { id: "n_start", type: "trigger.manual", position: { x: 0, y: 0 }, config: {} },
      {
        id: "if",
        type: "logic.if",
        position: { x: 1, y: 0 },
        config: { expression: "{{trigger.vip}}" },
      },
      {
        id: "yes",
        type: "logic.set_variable",
        position: { x: 2, y: -1 },
        config: { name: "path", value: "yes" },
      },
      {
        id: "no",
        type: "logic.set_variable",
        position: { x: 2, y: 1 },
        config: { name: "path", value: "no" },
      },
    ],
    edges: [
      { id: "e1", source: "n_start", target: "if" },
      { id: "e2", source: "if", target: "yes", branch: "true" },
      { id: "e3", source: "if", target: "no", branch: "false" },
    ],
  };
}

/** trigger → wait for reply → (replied) replied / (timeout) timeout */
function waitBranchGraph(): WorkflowGraph {
  return {
    nodes: [
      { id: "n_start", type: "trigger.manual", position: { x: 0, y: 0 }, config: {} },
      {
        id: "wait",
        type: "logic.wait_for_reply",
        position: { x: 1, y: 0 },
        config: { contact_id: "{{trigger.contact_id}}", timeout: 1, unit: "hours" },
      },
      {
        id: "replied",
        type: "logic.set_variable",
        position: { x: 2, y: -1 },
        config: { name: "outcome", value: "answered" },
      },
      {
        id: "timeout",
        type: "logic.set_variable",
        position: { x: 2, y: 1 },
        config: { name: "outcome", value: "chased" },
      },
    ],
    edges: [
      { id: "e1", source: "n_start", target: "wait" },
      { id: "e2", source: "wait", target: "replied", branch: "replied" },
      { id: "e3", source: "wait", target: "timeout", branch: "timeout" },
    ],
  };
}

describe.skipIf(!PG_URL)("workflow branch routing (postgres)", () => {
  let pool: Pool;
  let db: PgSnap;
  let sql: (text: string, values?: unknown[]) => Promise<Record<string, unknown>[]>;

  let workspaceId: string;
  let contactId: string;
  let channelAccountId: string;

  const makeAutomation = async (graph: WorkflowGraph, name: string) => {
    const [row] = await sql(
      `INSERT INTO public.automations (workspace_id, name, status, trigger_type, graph, version)
       VALUES ($1, $2, 'active', 'trigger.manual', $3::jsonb, 1) RETURNING id`,
      [workspaceId, name, JSON.stringify(graph)],
    );
    return row.id as string;
  };

  const run = async (automationId: string, graph: WorkflowGraph, input: Record<string, unknown>) => {
    const { executeAutomation } = await import("@/lib/workflows/engine.server");
    return executeAutomation({
      supabase: db as never,
      automation: { id: automationId, workspace_id: workspaceId, version: 1, graph, runs_count: 0 },
      triggerSource: "test",
      input: { contact_id: contactId, conversation_id: null, ...input },
    });
  };

  const steps = async (runId: string) => {
    const rows = await sql(
      `SELECT node_id, status, output FROM public.workflow_run_steps
       WHERE run_id = $1 ORDER BY sort_order`,
      [runId],
    );
    return rows.map((r) => ({
      node: r.node_id as string,
      status: r.status as string,
      output: r.output as Record<string, unknown> | null,
    }));
  };

  const byNode = (rows: Awaited<ReturnType<typeof steps>>, id: string) =>
    rows.find((r) => r.node === id);

  beforeAll(async () => {
    if (!PG_URL) return;
    process.env.WORKFLOW_RESUME_HMAC_SECRET = SECRET;

    const admin = new Pool({ connectionString: PG_URL, max: 1 });
    try {
      await admin.query(`DROP DATABASE IF EXISTS workflow_branches_test WITH (FORCE)`);
      await admin.query(`CREATE DATABASE workflow_branches_test`);
    } finally {
      await admin.end();
    }
    const scoped = new URL(PG_URL);
    scoped.pathname = "/workflow_branches_test";

    pool = new Pool({ connectionString: scoped.toString(), max: 4 });
    db = new PgSnap(pool);
    sql = async (text, values = []) => (await pool.query(text, values)).rows as Record<string, unknown>[];

    await sql(readFileSync(path.resolve("tests/integration/support/schema.sql"), "utf8"));
    await sql(readFileSync(path.resolve(WAITS_MIGRATION), "utf8"));

    const [org] = await sql(
      `INSERT INTO public.organizations (name, timezone) VALUES ('EuroMiles', 'Asia/Kolkata') RETURNING id`,
    );
    const [ws] = await sql(
      `INSERT INTO public.workspaces (organization_id, name) VALUES ($1, 'Main') RETURNING id`,
      [org.id],
    );
    workspaceId = ws.id as string;
    const [contact] = await sql(
      `INSERT INTO public.contacts (workspace_id, display_name, phone, whatsapp)
       VALUES ($1, 'Priya', '+919000000020', '+919000000020') RETURNING id`,
      [workspaceId],
    );
    contactId = contact.id as string;
    const [account] = await sql(
      `INSERT INTO public.channel_accounts (workspace_id, provider, status)
       VALUES ($1, 'whatsapp_cloud', 'connected') RETURNING id`,
      [workspaceId],
    );
    channelAccountId = account.id as string;
  }, 60_000);

  afterAll(async () => {
    await pool?.end();
  });

  it("runs the true branch and skips the false branch, with the reason recorded", async () => {
    const graph = branchGraph();
    const id = await makeAutomation(graph, "True branch");
    const result = await run(id, graph, { vip: true });
    expect(result.status).toBe("success");

    const rows = await steps(result.runId);
    expect(byNode(rows, "if")).toMatchObject({ status: "success", output: { branch: "true" } });
    expect(byNode(rows, "yes")?.status).toBe("success");
    expect(byNode(rows, "no")).toMatchObject({
      status: "skipped",
      output: { skipped: true, reason: "branch", taken_branch: "true", decided_by: "if" },
    });
  });

  it("runs the other branch when the condition is false", async () => {
    const graph = branchGraph();
    const id = await makeAutomation(graph, "False branch");
    const result = await run(id, graph, { vip: false });
    const rows = await steps(result.runId);
    expect(byNode(rows, "no")?.status).toBe("success");
    expect(byNode(rows, "yes")).toMatchObject({
      status: "skipped",
      output: { taken_branch: "false" },
    });

    // `logic.set_variable` returns {name, value} as its output rather than
    // writing the bag, so the branch taken is read off the step that ran.
    expect(byNode(rows, "no")?.output).toMatchObject({ name: "path", value: "no" });
  });

  it("keeps old behaviour when the outgoing edges carry no branches", async () => {
    const graph = branchGraph();
    // Strip the labels: this is what the builder produced before branch handles,
    // and those graphs must keep running both sides rather than go silent.
    const legacy: WorkflowGraph = {
      ...graph,
      edges: graph.edges.map((e) => ({ id: e.id, source: e.source, target: e.target })),
    };
    const id = await makeAutomation(legacy, "Unlabelled");
    const result = await run(id, legacy, { vip: true });
    const rows = await steps(result.runId);
    expect(byNode(rows, "yes")?.status).toBe("success");
    expect(byNode(rows, "no")?.status).toBe("success");
  });

  it("routes down the replied branch when the contact answers", async () => {
    const graph = waitBranchGraph();
    const id = await makeAutomation(graph, "Reply branch");
    const first = await run(id, graph, {});
    expect(first.status).toBe("waiting");

    const { resumeParkedRunForMessage } = await import("@/lib/workflows/resume.server");
    const resumed = await resumeParkedRunForMessage(db as never, {
      workspaceId,
      contactId,
      conversationId: null,
      text: "yes please",
    });
    expect(resumed).toMatchObject({ resumed: true, status: "success" });

    const rows = await steps(first.runId);
    expect(byNode(rows, "wait")).toMatchObject({
      status: "success",
      output: { branch: "replied", replied: true },
    });
    expect(byNode(rows, "replied")?.status).toBe("success");
    expect(byNode(rows, "timeout")).toMatchObject({
      status: "skipped",
      output: { taken_branch: "replied" },
    });
  });

  it("routes down the timeout branch when the wait expires", async () => {
    const graph = waitBranchGraph();
    const id = await makeAutomation(graph, "Timeout branch");
    const first = await run(id, graph, {});
    expect(first.status).toBe("waiting");

    // Expire the wait and let the sweeper resume it, exactly as the cron does.
    await sql(
      `UPDATE public.workflow_runs SET wait_expires_at = now() - interval '1 minute' WHERE id = $1`,
      [first.runId],
    );
    const { sweepExpiredWaits } = await import("@/lib/workflows/resume.server");
    const swept = await sweepExpiredWaits(db as never);
    expect(swept.resumed).toBe(1);

    const rows = await steps(first.runId);
    expect(byNode(rows, "wait")).toMatchObject({
      status: "success",
      output: { branch: "timeout", timed_out: true },
    });
    expect(byNode(rows, "timeout")?.status).toBe("success");
    expect(byNode(rows, "replied")).toMatchObject({
      status: "skipped",
      output: { taken_branch: "timeout" },
    });

    const runRow = (await sql(`SELECT status FROM public.workflow_runs WHERE id = $1`, [first.runId]))[0];
    expect(runRow.status).toBe("success");
    expect(byNode(rows, "timeout")?.output).toMatchObject({ name: "outcome", value: "chased" });
  });

  it("skips the whole subtree below an unselected branch", async () => {
    const graph: WorkflowGraph = {
      nodes: [
        { id: "n_start", type: "trigger.manual", position: { x: 0, y: 0 }, config: {} },
        { id: "if", type: "logic.if", position: { x: 1, y: 0 }, config: { expression: "{{trigger.vip}}" } },
        { id: "a1", type: "logic.set_variable", position: { x: 2, y: -1 }, config: { name: "a1", value: "1" } },
        { id: "a2", type: "logic.set_variable", position: { x: 3, y: -1 }, config: { name: "a2", value: "2" } },
        { id: "b1", type: "logic.set_variable", position: { x: 2, y: 1 }, config: { name: "b1", value: "1" } },
        { id: "b2", type: "logic.set_variable", position: { x: 3, y: 1 }, config: { name: "b2", value: "2" } },
      ],
      edges: [
        { id: "e1", source: "n_start", target: "if" },
        { id: "e2", source: "if", target: "a1", branch: "true" },
        { id: "e3", source: "if", target: "b1", branch: "false" },
        { id: "e4", source: "a1", target: "a2" },
        { id: "e5", source: "b1", target: "b2" },
      ],
    };
    const id = await makeAutomation(graph, "Subtree");
    const result = await run(id, graph, { vip: false });
    const rows = await steps(result.runId);
    expect(byNode(rows, "a1")?.status).toBe("skipped");
    expect(byNode(rows, "a2")?.status).toBe("skipped");
    expect(byNode(rows, "b1")?.status).toBe("success");
    expect(byNode(rows, "b2")?.status).toBe("success");

    // The skipped half leaves the variable bag untouched; the live half ran.
    const runRow = (await sql(`SELECT output FROM public.workflow_runs WHERE id = $1`, [result.runId]))[0];
    const output = runRow.output as Record<string, unknown>;
    // A skipped node never writes its output into the variable bag: the run
    // must not look like the dead branch produced a value.
    expect(output.a1).toBeUndefined();
    expect(output.a2).toBeUndefined();
    expect(output.b1).toMatchObject({ name: "b1", value: "1" });
    expect(output.b2).toMatchObject({ name: "b2", value: "2" });
  });
});
