// @vitest-environment node
/**
 * The three CRM/WhatsApp action nodes that until now existed only in the
 * registry: `action.crm.handoff`, `action.whatsapp.archive_conversation` and
 * `action.lead.create`.
 *
 * These all write to real tables with real constraints, so the unit tests can
 * only prove the *shape* of the handler. What has to be proven here, on real
 * Postgres, is what the node does to the database:
 *
 *   * handoff actually reaches the workspace routing engine (agent assigned →
 *     `assigned`, nobody online → queued in `handoff_queue`) and the branch key
 *     it returns matches the branch list in `branches.ts`;
 *   * archive flips `is_archived`, optionally resolves, and records the reason;
 *   * create-lead fills blanks from the contact, respects the `status` CHECK,
 *     and reuses an existing lead for the same email instead of duplicating.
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
const DB_NAME = "workflow_crm_actions_test";

/** Migrations applied verbatim: the handoff tables the router writes to, plus
 *  its settings table. Everything else the node touches is stubbed by
 *  `support/schema.sql` + `support/crm-actions-schema.sql`. */
const MIGRATIONS = [
  "supabase/migrations/20260718175621_28dd5dd1-ce54-4878-8da2-9bbec030526f.sql",
  "supabase/migrations/20260730171727_7439773b-2742-4c7d-b9a7-a670e8bea451.sql",
  // The enum values the routing engine writes (see the migration's header).
  "supabase/migrations/20261128130000_handoff_event_kind_requested_assigned.sql",
];

types.setTypeParser(1184, (value: string) => value);
types.setTypeParser(1114, (value: string) => value);
types.setTypeParser(1082, (value: string) => value);

const SECRET = "crm-actions-secret-value-long-enough-01";

/** trigger → <node>, so a single node is the whole graph. */
function oneNode(node: WorkflowGraph["nodes"][number]): WorkflowGraph {
  return {
    nodes: [{ id: "n_start", type: "trigger.manual", position: { x: 0, y: 0 }, config: {} }, node],
    edges: [{ id: "e1", source: "n_start", target: node.id }],
  };
}

describe.skipIf(!PG_URL)("CRM / WhatsApp action nodes (real Postgres)", () => {
  let pool: Pool | undefined;
  let db: PgSnap;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let sql: (text: string, values?: unknown[]) => Promise<any[]>;

  let workspaceId: string;
  let contactId: string;
  let conversationId: string;
  const agentId = "11111111-1111-4111-8111-111111111111";

  const makeAutomation = async (graph: WorkflowGraph, name: string) => {
    const [row] = await sql(
      `INSERT INTO public.automations (workspace_id, name, status, trigger_type, graph, version)
       VALUES ($1, $2, 'active', 'trigger.manual', $3::jsonb, 1) RETURNING id`,
      [workspaceId, name, JSON.stringify(graph)],
    );
    return row.id as string;
  };

  const run = async (graph: WorkflowGraph, name: string) => {
    const automationId = await makeAutomation(graph, name);
    const { executeAutomation } = await import("@/lib/workflows/engine.server");
    return executeAutomation({
      supabase: db as never,
      automation: { id: automationId, workspace_id: workspaceId, version: 1, graph, runs_count: 0 },
      triggerSource: "test",
      input: { contact_id: contactId, conversation_id: conversationId },
    });
  };

  /** Output of the node with the given id in the newest run. */
  const stepOutput = async (runId: string, nodeId: string) => {
    const rows = await sql(
      `SELECT status, output FROM public.workflow_run_steps
       WHERE run_id = $1 AND node_id = $2`,
      [runId, nodeId],
    );
    expect(rows).toHaveLength(1);
    return { status: rows[0].status as string, output: (rows[0].output ?? {}) as Record<string, unknown> };
  };

  const conversationRow = async () => {
    const [row] = await sql(
      `SELECT assigned_to, handoff_state, metadata, is_archived, status, resolved_at, priority
       FROM public.conversations WHERE id = $1`,
      [conversationId],
    );
    return row as Record<string, unknown>;
  };

  beforeAll(async () => {
    if (!PG_URL) return;
    process.env.WORKFLOW_RESUME_HMAC_SECRET = SECRET;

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
    sql = async (text, values = []) => (await pool!.query(text, values)).rows as Record<string, unknown>[];

    // Order matters: the stub core schema, then the Supabase-shaped bits the
    // real migrations assume, then the migrations themselves, then the extra
    // columns/tables only this suite needs.
    await sql(readFileSync(path.resolve("tests/integration/support/schema.sql"), "utf8"));
    await sql(readFileSync(path.resolve("tests/integration/support/crm-actions-bootstrap.sql"), "utf8"));
    for (const file of MIGRATIONS) {
      await sql(readFileSync(path.resolve(file), "utf8"));
    }
    await sql(readFileSync(path.resolve("tests/integration/support/crm-actions-schema.sql"), "utf8"));

    const [org] = await sql(
      `INSERT INTO public.organizations (name, timezone) VALUES ('EuroMiles', 'Asia/Kolkata') RETURNING id`,
    );
    const [ws] = await sql(
      `INSERT INTO public.workspaces (organization_id, name) VALUES ($1, 'Main') RETURNING id`,
      [org.id],
    );
    workspaceId = ws.id as string;

    const [contact] = await sql(
      `INSERT INTO public.contacts (workspace_id, name, display_name, phone, whatsapp, email)
       VALUES ($1, 'Priya Sharma', 'Priya Sharma', '+919000000021', '+919000000021', 'priya@example.com') RETURNING id`,
      [workspaceId],
    );
    contactId = contact.id as string;

    const [convo] = await sql(
      `INSERT INTO public.conversations (workspace_id, contact_id, status, metadata)
       VALUES ($1, $2, 'open', '{}'::jsonb) RETURNING id`,
      [workspaceId, contactId],
    );
    conversationId = convo.id as string;
  }, 120_000);

  afterAll(async () => {
    await pool?.end();
  });

  describe("action.crm.handoff", () => {
    it("assigns to a named agent, pauses the bot and reports the `assigned` branch", async () => {
      await sql(
        `INSERT INTO public.agent_availability (workspace_id, user_id, presence)
         VALUES ($1, $2, 'online')
         ON CONFLICT (workspace_id, user_id) DO UPDATE SET presence = 'online'`,
        [workspaceId, agentId],
      );

      const graph = oneNode({
        id: "h",
        type: "action.crm.handoff",
        position: { x: 1, y: 0 },
        config: { mode: "agent", assignee_id: agentId, reason: "Customer asked for a human" },
      });
      const result = await run(graph, "Handoff to agent");
      const { status, output } = await stepOutput(result.runId as string, "h");

      expect(status).toBe("success");
      expect(output.branch).toBe("assigned");
      expect(output.handoff_state).toBe("assigned");
      expect(output.assignee_id).toBe(agentId);

      const convo = await conversationRow();
      expect(convo.assigned_to).toBe(agentId);
      expect(convo.handoff_state).toBe("assigned");
      expect((convo.metadata as Record<string, unknown>).wa_bot_paused).toBe(true);

      const assignments = await sql(
        `SELECT assigned_to, is_current FROM public.conversation_assignments WHERE conversation_id = $1`,
        [conversationId],
      );
      expect(assignments.length).toBeGreaterThan(0);
      expect(assignments.at(-1)?.assigned_to).toBe(agentId);

      const events = await sql(
        `SELECT kind FROM public.handoff_events WHERE conversation_id = $1 ORDER BY created_at`,
        [conversationId],
      );
      expect(events.length).toBeGreaterThan(0);
    }, 60_000);

    it("queues when nobody is online, and the queue row is real", async () => {
      // Take the only agent offline so the router has nothing to pick.
      await sql(
        `UPDATE public.agent_availability SET presence = 'offline' WHERE workspace_id = $1`,
        [workspaceId],
      );
      // The router ignores a conversation that was handed off moments ago
      // (cooldown); this second scenario is a separate handoff, so relax it.
      await sql(
        `INSERT INTO public.wa_handoff_settings (workspace_id, conversation_cooldown_seconds, agent_cooldown_seconds)
         VALUES ($1, 0, 0)
         ON CONFLICT (workspace_id) DO UPDATE SET conversation_cooldown_seconds = 0, agent_cooldown_seconds = 0`,
        [workspaceId],
      );
      await sql(
        `UPDATE public.conversations SET assigned_to = NULL, handoff_state = 'ai', metadata = '{}'::jsonb WHERE id = $1`,
        [conversationId],
      );

      const graph = oneNode({
        id: "h2",
        type: "action.crm.handoff",
        position: { x: 1, y: 0 },
        config: { mode: "auto", reason: "Nobody online" },
      });
      const result = await run(graph, "Handoff to queue");
      const { status, output } = await stepOutput(result.runId as string, "h2");

      expect(status).toBe("success");
      expect(output.branch).toBe("queued");
      expect(output.handoff_state).toBe("queued");

      const queue = await sql(
        `SELECT status, reason FROM public.handoff_queue WHERE conversation_id = $1`,
        [conversationId],
      );
      expect(queue).toHaveLength(1);
      expect(queue[0].status).toBe("waiting");
      expect(String(queue[0].reason)).toContain("Nobody online");

      const convo = await conversationRow();
      expect(convo.handoff_state).toBe("queued");
    }, 60_000);

    it("routes the run down the branch it actually produced", async () => {
      // Still nobody online from the previous scenario, so this handoff queues.
      const graph: WorkflowGraph = {
        nodes: [
          { id: "n_start", type: "trigger.manual", position: { x: 0, y: 0 }, config: {} },
          {
            id: "h4",
            type: "action.crm.handoff",
            position: { x: 1, y: 0 },
            config: { mode: "auto", reason: "Branch routing check" },
          },
          {
            id: "on_queued",
            type: "logic.set_variable",
            position: { x: 2, y: -1 },
            config: { name: "path", value: "queued" },
          },
          {
            id: "on_assigned",
            type: "logic.set_variable",
            position: { x: 2, y: 1 },
            config: { name: "path", value: "assigned" },
          },
        ],
        edges: [
          { id: "e1", source: "n_start", target: "h4" },
          { id: "e2", source: "h4", target: "on_queued", branch: "queued" },
          { id: "e3", source: "h4", target: "on_assigned", branch: "assigned" },
        ],
      };
      const result = await run(graph, "Handoff branching");
      const queued = await stepOutput(result.runId as string, "on_queued");
      const assigned = await stepOutput(result.runId as string, "on_assigned");

      expect(queued.status).toBe("success");
      expect(assigned.status).toBe("skipped");
      expect(assigned.output).toMatchObject({ skipped: true, reason: "branch", taken_branch: "queued" });
    }, 60_000);

    it("refuses a conversation that belongs to another workspace", async () => {
      const [otherOrg] = await sql(
        `INSERT INTO public.organizations (name, timezone) VALUES ('Other', 'UTC') RETURNING id`,
      );
      const [otherWs] = await sql(
        `INSERT INTO public.workspaces (organization_id, name) VALUES ($1, 'Other') RETURNING id`,
        [otherOrg.id],
      );
      const [foreignContact] = await sql(
        `INSERT INTO public.contacts (workspace_id, display_name, phone)
         VALUES ($1, 'Someone else', '+919000000099') RETURNING id`,
        [otherWs.id],
      );
      const [foreignConvo] = await sql(
        `INSERT INTO public.conversations (workspace_id, contact_id, status)
         VALUES ($1, $2, 'open') RETURNING id`,
        [otherWs.id, foreignContact.id],
      );

      const graph = oneNode({
        id: "h3",
        type: "action.crm.handoff",
        position: { x: 1, y: 0 },
        config: { mode: "queue", conversation_id: foreignConvo.id },
      });
      const result = await run(graph, "Handoff cross-tenant");
      const { status } = await stepOutput(result.runId as string, "h3");

      // The run itself fails the step; the important part is that nothing was
      // written to the other tenant's conversation.
      expect(status).toBe("failed");
      const [row] = await sql(
        `SELECT handoff_state, metadata FROM public.conversations WHERE id = $1`,
        [foreignConvo.id],
      );
      expect(row.handoff_state).toBe("ai");
      expect(row.metadata).toEqual({});
    }, 60_000);

    it("keeps the branch keys in step with the node's declared branches", async () => {
      const { branchesForNode } = await import("@/lib/workflows/branches");
      const keys = branchesForNode("action.crm.handoff", {}).map((b) => b.id);
      expect(keys).toEqual(["assigned", "queued", "unassigned"]);
    });
  });

  describe("action.whatsapp.archive_conversation", () => {
    it("archives with a recorded reason but leaves the status alone", async () => {
      const graph = oneNode({
        id: "a",
        type: "action.whatsapp.archive_conversation",
        position: { x: 1, y: 0 },
        config: { reason: "Spam" },
      });
      const result = await run(graph, "Archive");
      const { status, output } = await stepOutput(result.runId as string, "a");

      expect(status).toBe("success");
      expect(output.archived).toBe(true);
      expect(output.resolved).toBe(false);

      const convo = await conversationRow();
      expect(convo.is_archived).toBe(true);
      expect(convo.status).toBe("open");
      expect((convo.metadata as Record<string, unknown>).wa_archive_reason).toBe("Spam");
    }, 60_000);

    it("resolves as well when asked, stamping resolved_at", async () => {
      const graph = oneNode({
        id: "a2",
        type: "action.whatsapp.archive_conversation",
        position: { x: 1, y: 0 },
        config: { also_resolve: true },
      });
      const result = await run(graph, "Archive and resolve");
      const { status, output } = await stepOutput(result.runId as string, "a2");

      expect(status).toBe("success");
      expect(output.resolved).toBe(true);

      const convo = await conversationRow();
      expect(convo.status).toBe("resolved");
      expect(convo.resolved_at).toBeTruthy();
    }, 60_000);
  });

  describe("action.database.update", () => {
    it("updates the matched row in this workspace and nothing else", async () => {
      const [otherOrg] = await sql(
        `INSERT INTO public.organizations (name, timezone) VALUES ('Other 2', 'UTC') RETURNING id`,
      );
      const [otherWs] = await sql(
        `INSERT INTO public.workspaces (organization_id, name) VALUES ($1, 'Other 2') RETURNING id`,
        [otherOrg.id],
      );
      const [otherLead] = await sql(
        `INSERT INTO public.leads (workspace_id, full_name, email, status)
         VALUES ($1, 'Theirs', 'theirs@example.com', 'new') RETURNING id`,
        [otherWs.id],
      );

      // Its own row, so this suite's order does not matter.
      await sql(
        `INSERT INTO public.leads (workspace_id, full_name, email, status)
         VALUES ($1, 'Update me', 'update-me@example.com', 'new') RETURNING id`,
        [workspaceId],
      );

      const graph = oneNode({
        id: "d",
        type: "action.database.update",
        position: { x: 1, y: 0 },
        config: {
          table: "leads",
          match: { email: "update-me@example.com" },
          values: { status: "qualified" },
        },
      });
      const result = await run(graph, "Database update");
      const { status, output } = await stepOutput(result.runId as string, "d");

      expect(status).toBe("success");
      expect(output.rows_affected).toBe(1);
      expect(output.created).toBe(false);

      const [mine] = await sql(
        `SELECT status FROM public.leads WHERE workspace_id = $1 AND email = 'update-me@example.com'`,
        [workspaceId],
      );
      expect(mine.status).toBe("qualified");

      // The other tenant's lead is untouched, even though the graph's match
      // condition would have selected nothing to begin with.
      const [theirs] = await sql(`SELECT status FROM public.leads WHERE id = $1`, [otherLead.id]);
      expect(theirs.status).toBe("new");
    }, 60_000);

    it("refuses to write the whole table when the match is empty", async () => {
      const graph = oneNode({
        id: "d2",
        type: "action.database.update",
        position: { x: 1, y: 0 },
        config: { table: "leads", match: {}, values: { status: "converted" } },
      });
      const result = await run(graph, "Database update, no match");
      const { status } = await stepOutput(result.runId as string, "d2");
      expect(status).toBe("failed");

      const [row] = await sql(
        `SELECT status FROM public.leads WHERE workspace_id = $1 AND email = 'update-me@example.com'`,
        [workspaceId],
      );
      expect(row.status).toBe("qualified");
    }, 60_000);

    it("says so when nothing matches, and creates the row only when asked", async () => {
      const noMatch = oneNode({
        id: "d3",
        type: "action.database.update",
        position: { x: 1, y: 0 },
        config: { table: "leads", match: { email: "ghost@example.com" }, values: { score: 5 } },
      });
      const first = await run(noMatch, "Database update, no rows");
      expect((await stepOutput(first.runId as string, "d3")).status).toBe("failed");

      const withUpsert = oneNode({
        id: "d4",
        type: "action.database.update",
        position: { x: 1, y: 0 },
        config: {
          table: "leads",
          match: { email: "ghost@example.com" },
          values: { full_name: "Ghost", score: 5 },
          upsert: true,
        },
      });
      const second = await run(withUpsert, "Database update, upsert");
      const { status, output } = await stepOutput(second.runId as string, "d4");
      expect(status).toBe("success");
      expect(output.created).toBe(true);

      const [created] = await sql(
        `SELECT full_name, score FROM public.leads WHERE workspace_id = $1 AND email = 'ghost@example.com'`,
        [workspaceId],
      );
      expect(created.full_name).toBe("Ghost");
      expect(created.score).toBe(5);
    }, 60_000);
  });

  describe("action.omnichannel.send", () => {
    it("reports every channel it refused in one go, rather than failing on the last one", async () => {
      // No WhatsApp template, no email subject, no Twilio account: every
      // candidate is either infeasible (planning) or refused (delegated node).
      const graph = oneNode({
        id: "o",
        type: "action.omnichannel.send",
        position: { x: 1, y: 0 },
        config: { contact_id: "{{trigger.contact_id}}", body: "Hello", preferred_channel: "email" },
      });
      const result = await run(graph, "Omnichannel, nothing configured");
      const [step] = await sql(
        `SELECT status, error FROM public.workflow_run_steps WHERE run_id = $1 AND node_id = 'o'`,
        [result.runId],
      );
      expect(step.status).toBe("failed");
      const message = String((step.error as { message?: string } | null)?.message ?? "");
      expect(message).toContain("Could not send on any channel");
      // The email attempt got furthest (it had an address), so its own reason shows.
      expect(message).toContain("email");
      expect(message).toContain("whatsapp");
    }, 60_000);

    it("refuses a contact with no phone and no email before trying anything", async () => {
      const [bare] = await sql(
        `INSERT INTO public.contacts (workspace_id, name) VALUES ($1, 'No channels') RETURNING id`,
        [workspaceId],
      );
      const graph = oneNode({
        id: "o2",
        type: "action.omnichannel.send",
        position: { x: 1, y: 0 },
        config: { contact_id: bare.id, body: "Hello" },
      });
      const result = await run(graph, "Omnichannel, unreachable contact");
      const [step] = await sql(
        `SELECT status, error FROM public.workflow_run_steps WHERE run_id = $1 AND node_id = 'o2'`,
        [result.runId],
      );
      expect(step.status).toBe("failed");
      const message = String((step.error as { message?: string } | null)?.message ?? "");
      expect(message).toContain("no phone number");
      expect(message).toContain("no email address");
    }, 60_000);
  });

  describe("action.lead.create", () => {
    it("fills the blanks from the contact and satisfies the status CHECK", async () => {
      const graph = oneNode({
        id: "l",
        type: "action.lead.create",
        position: { x: 1, y: 0 },
        config: { contact_id: "{{trigger.contact_id}}", source: "whatsapp", score: 42 },
      });
      const result = await run(graph, "Create lead");
      const { status, output } = await stepOutput(result.runId as string, "l");

      expect(status).toBe("success");
      expect(output.created).toBe(true);
      expect(typeof output.lead_id).toBe("string");

      const [lead] = await sql(
        `SELECT full_name, first_name, last_name, email, phone, source, score, status, workspace_id
         FROM public.leads WHERE id = $1`,
        [output.lead_id],
      );
      expect(lead.full_name).toBe("Priya Sharma");
      expect(lead.first_name).toBe("Priya");
      expect(lead.last_name).toBe("Sharma");
      expect(lead.email).toBe("priya@example.com");
      expect(lead.phone).toBe("+919000000021");
      expect(lead.source).toBe("whatsapp");
      expect(lead.score).toBe(42);
      expect(lead.status).toBe("new");
      expect(lead.workspace_id).toBe(workspaceId);
    }, 60_000);

    it("reuses the existing lead for the same email instead of creating a twin", async () => {
      const graph = oneNode({
        id: "l2",
        type: "action.lead.create",
        position: { x: 1, y: 0 },
        config: { contact_id: "{{trigger.contact_id}}" },
      });
      const result = await run(graph, "Create lead again");
      const { status, output } = await stepOutput(result.runId as string, "l2");

      expect(status).toBe("success");
      expect(output.created).toBe(false);
      expect(output.duplicate).toBe(true);

      const [{ count }] = await sql(
        `SELECT count(*)::int AS count FROM public.leads WHERE workspace_id = $1 AND email = 'priya@example.com'`,
        [workspaceId],
      );
      expect(count).toBe(1);
    }, 60_000);

    it("fails the step, and writes nothing, when there is nothing to go on", async () => {
      const graph = oneNode({
        id: "l3",
        type: "action.lead.create",
        position: { x: 1, y: 0 },
        config: { notes: "no name, no email, no phone" },
      });
      const result = await run(graph, "Create empty lead");
      const { status } = await stepOutput(result.runId as string, "l3");
      expect(status).toBe("failed");

      const [{ count }] = await sql(
        `SELECT count(*)::int AS count FROM public.leads WHERE workspace_id = $1 AND email = 'priya@example.com'`,
        [workspaceId],
      );
      expect(count).toBe(1);
    }, 60_000);
  });
});
