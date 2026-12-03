// @vitest-environment node
/**
 * Link-click tracking against **real Postgres**.
 *
 * The unit tests prove the token and rewriting rules; they cannot prove that
 * the `link_clicks` insert fits the real table, that the campaign-recipient
 * update lands, or that a second tap on the same link does not start the same
 * workflow twice. That is what this file is for: `schema.sql` + the real
 * migration, applied verbatim, then `recordLinkClick` driven end to end.
 *
 * Skipped (not failed) unless `E2E_PG_URL` is set.
 *
 * Not covered, stated plainly:
 *   - The HTTP route itself (`/api/public/links/click/:token`) — it is a thin
 *     wrapper over the functions exercised here; the 302 is not fetched.
 *   - RLS: the test connects as a superuser, so the read policy on `link_clicks`
 *     is created but bypassed.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Pool, types } from "pg";
import { PgSnap } from "./support/pg-supabase";

const PG_URL = process.env.E2E_PG_URL;
const MIGRATION = "supabase/migrations/20261128130000_link_click_tracking.sql";

types.setTypeParser(1184, (value: string) => value);
types.setTypeParser(1114, (value: string) => value);
types.setTypeParser(1082, (value: string) => value);

const SECRET = "link-tracking-secret-value-long-enough-01";
const CONFIG = { secret: SECRET, baseUrl: "https://app.example.com" };

describe.skipIf(!PG_URL)("link click tracking (postgres)", () => {
  let pool: Pool;
  let db: PgSnap;
  let sql: (text: string, values?: unknown[]) => Promise<Record<string, unknown>[]>;

  let orgId: string;
  let workspaceId: string;
  let contactId: string;
  let campaignId: string;
  let recipientId: string;

  /**
   * A fresh workspace per fan-out test: `enqueueEventRuns` matches *every*
   * active automation for the trigger type in the workspace, so sharing one
   * workspace would make each test's enqueue count depend on the others.
   */
  const makeWorkspace = async (name: string) => {
    const [ws] = await sql(
      `INSERT INTO public.workspaces (organization_id, name) VALUES ($1, $2) RETURNING id`,
      [orgId, name],
    );
    return ws.id as string;
  };

  beforeAll(async () => {
    if (!PG_URL) return;

    // This file owns its own database. The suspend/resume test drops and
    // recreates `public` in the database it connects to, and vitest runs test
    // files in parallel workers — sharing one database would have the two
    // suites deleting each other's tables mid-run.
    const admin = new Pool({ connectionString: PG_URL, max: 1 });
    try {
      await admin.query(`DROP DATABASE IF EXISTS link_clicks_test WITH (FORCE)`);
      await admin.query(`CREATE DATABASE link_clicks_test`);
    } finally {
      await admin.end();
    }
    const scoped = new URL(PG_URL);
    scoped.pathname = "/link_clicks_test";

    pool = new Pool({ connectionString: scoped.toString(), max: 4 });
    db = new PgSnap(pool);
    sql = async (text, values = []) => {
      const result = await pool.query(text, values);
      return result.rows as Record<string, unknown>[];
    };

    await sql(`DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;`);
    await sql(readFileSync(path.resolve("tests/integration/support/schema.sql"), "utf8"));
    await sql(readFileSync(path.resolve(MIGRATION), "utf8"));

    const [org] = await sql(
      `INSERT INTO public.organizations (name, timezone) VALUES ('EuroMiles', 'Asia/Kolkata') RETURNING id`,
    );
    orgId = org.id as string;
    const [ws] = await sql(
      `INSERT INTO public.workspaces (organization_id, name) VALUES ($1, 'Main') RETURNING id`,
      [orgId],
    );
    workspaceId = ws.id as string;
    const [contact] = await sql(
      `INSERT INTO public.contacts (workspace_id, display_name, phone, whatsapp)
       VALUES ($1, 'Priya', '+919000000010', '+919000000010') RETURNING id`,
      [workspaceId],
    );
    contactId = contact.id as string;
    const [campaign] = await sql(
      `INSERT INTO public.campaigns (workspace_id, name, status) VALUES ($1, 'Diwali', 'running') RETURNING id`,
      [workspaceId],
    );
    campaignId = campaign.id as string;
    const [recipient] = await sql(
      `INSERT INTO public.campaign_recipients (campaign_id, contact_id, status)
       VALUES ($1, $2, 'delivered') RETURNING id`,
      [campaignId, contactId],
    );
    recipientId = recipient.id as string;
  }, 60_000);

  afterAll(async () => {
    await pool?.end();
  });

  it("creates the link_clicks table with the columns and indexes the metric needs", async () => {
    const columns = await sql(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'link_clicks'`,
    );
    expect(columns.map((c) => c.column_name)).toEqual(
      expect.arrayContaining([
        "workspace_id",
        "url",
        "link_label",
        "campaign_id",
        "campaign_recipient_id",
        "contact_id",
        "conversation_id",
        "workflow_run_id",
        "token_nonce",
        "user_agent",
        "ip_hash",
        "clicked_at",
      ]),
    );

    const indexes = await sql(
      `SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'link_clicks'`,
    );
    expect(indexes.map((i) => i.indexname)).toEqual(
      expect.arrayContaining([
        "link_clicks_workspace_time_idx",
        "link_clicks_campaign_time_idx",
        "link_clicks_contact_time_idx",
        "link_clicks_nonce_idx",
      ]),
    );
  });

  it("records a click: hashed IP, truncated UA, campaign attribution, recipient stamped", async () => {
    const { recordLinkClick } = await import("@/lib/tracking/links.server");

    const result = await recordLinkClick(
      db as never,
      {
        w: workspaceId,
        u: "https://shop.example.com/diwali",
        n: "nonce-attributed",
        c: campaignId,
        r: recipientId,
        e: contactId,
        l: "cta",
      },
      { userAgent: `Mozilla/5.0 ${"x".repeat(900)}`, ip: "203.0.113.7" },
      CONFIG,
    );

    expect(result.errors).toEqual([]);
    expect(result.clickId).toBeTruthy();

    const [row] = await sql(`SELECT * FROM public.link_clicks WHERE id = $1`, [result.clickId]);
    expect(row.workspace_id).toBe(workspaceId);
    expect(row.url).toBe("https://shop.example.com/diwali");
    expect(row.link_label).toBe("cta");
    expect(row.campaign_id).toBe(campaignId);
    expect(row.campaign_recipient_id).toBe(recipientId);
    expect(row.contact_id).toBe(contactId);
    expect(row.token_nonce).toBe("nonce-attributed");
    // Never the raw address, and capped so one request cannot bloat a row.
    expect(row.ip_hash).toBeTruthy();
    expect(row.ip_hash).not.toBe("203.0.113.7");
    expect(String(row.user_agent).length).toBe(512);

    const [recipient] = await sql(
      `SELECT clicked_at FROM public.campaign_recipients WHERE id = $1`,
      [recipientId],
    );
    expect(recipient.clicked_at).toBeTruthy();
  });

  it("campaigns.ctr is a rate (clicks / delivered), and campaigns.clicks is the raw count", async () => {
    const { recordLinkClick } = await import("@/lib/tracking/links.server");
    const { runMetric } = await import("@/lib/bi/analytics-engine.server");
    const { computeRatio } = await import("@/lib/bi/analytics-engine.server");

    // Its own workspace so the denominator is exactly what this test delivered.
    const wsId = await makeWorkspace("Metrics");
    const [localContact] = await sql(
      `INSERT INTO public.contacts (workspace_id, display_name, phone, whatsapp)
       VALUES ($1, 'Metric Contact', '+919000000012', '+919000000012') RETURNING id`,
      [wsId],
    );
    const [campaign] = await sql(
      `INSERT INTO public.campaigns (workspace_id, name, status) VALUES ($1, 'Rate', 'running') RETURNING id`,
      [wsId],
    );
    // 4 delivered, 1 still pending: the pending one must not dilute the rate.
    const recipients: string[] = [];
    for (const status of ["delivered", "delivered", "delivered", "delivered", "pending"]) {
      const [r] = await sql(
        `INSERT INTO public.campaign_recipients (campaign_id, contact_id, status)
         VALUES ($1, $2, $3) RETURNING id`,
        [campaign.id, localContact.id, status],
      );
      if (status === "delivered") recipients.push(r.id as string);
    }

    // 2 campaign clicks (one of them repeated by the same recipient).
    for (const [i, recipientId] of [recipients[0], recipients[1]].entries()) {
      await recordLinkClick(
        db as never,
        {
          w: wsId,
          u: `https://shop.example.com/offer-${i}`,
          n: `nonce-metric-${i}`,
          c: campaign.id as string,
          r: recipientId,
        },
        {},
        CONFIG,
      );
    }
    // An un-attributed click (no campaign) must not be counted as a campaign click.
    await recordLinkClick(
      db as never,
      { w: wsId, u: "https://shop.example.com/other", n: "nonce-metric-unattributed" },
      {},
      CONFIG,
    );

    const clicks = await runMetric(
      db as never,
      wsId,
      { metric: "campaigns.clicks", range: { preset: "last_30d" } } as never,
    );
    expect(clicks.total).toBe(2);

    const ctr = await runMetric(
      db as never,
      wsId,
      { metric: "campaigns.ctr", range: { preset: "last_30d" } } as never,
    );
    // 2 clicks / 4 delivered = 50%, NOT a count of clicks.
    expect(ctr.total).toBe(50);
    expect(computeRatio(2, 4)).toBe(50);
    expect(computeRatio(1, 0)).toBe(0);

    const delivered = await runMetric(
      db as never,
      wsId,
      { metric: "campaigns.delivered", range: { preset: "last_30d" } } as never,
    );
    expect(delivered.total).toBe(4);
  });

  it("fans out to an active trigger.link.clicked automation, once per link nonce", async () => {
    const { recordLinkClick } = await import("@/lib/tracking/links.server");

    const wsId = await makeWorkspace("Fan-out");
    const [automation] = await sql(
      `INSERT INTO public.automations (workspace_id, name, status, trigger_type, trigger_config, graph, version)
       VALUES ($1, 'On click', 'active', 'trigger.link.clicked', '{}'::jsonb, $2::jsonb, 1) RETURNING id`,
      [
        wsId,
        JSON.stringify({
          nodes: [
            {
              id: "n_start",
              type: "trigger.link.clicked",
              position: { x: 0, y: 0 },
              config: {},
            },
          ],
          edges: [],
        }),
      ],
    );

    const [localContact] = await sql(
      `INSERT INTO public.contacts (workspace_id, display_name, phone, whatsapp)
       VALUES ($1, 'Fanout Contact', '+919000000011', '+919000000011') RETURNING id`,
      [wsId],
    );
    const claims = {
      w: wsId,
      u: "https://shop.example.com/fanout",
      n: "nonce-fanout",
      e: localContact.id as string,
      l: "cta",
    };

    const first = await recordLinkClick(db as never, claims, { ip: "198.51.100.9" }, CONFIG);
    expect(first.errors).toEqual([]);
    expect(first.enqueued).toBe(1);

    const queued = await sql(
      `SELECT * FROM public.workflow_queue WHERE automation_id = $1`,
      [automation.id],
    );
    expect(queued).toHaveLength(1);
    expect(queued[0].event_type).toBe("trigger.link.clicked");
    expect(queued[0].trigger_source).toBe("event");
    const input = queued[0].input as Record<string, unknown>;
    expect(input.url).toBe("https://shop.example.com/fanout");
    expect(input.contact_id).toBe(localContact.id);
    expect(input.click_id).toBe(first.clickId);
    expect(queued[0].idempotency_key).toBe("link-click:nonce-fanout");

    // A second tap of the *same* link: recorded, but not a second workflow run.
    const second = await recordLinkClick(db as never, claims, { ip: "198.51.100.9" }, CONFIG);
    expect(second.enqueued).toBe(0);
    const afterSecond = await sql(
      `SELECT id FROM public.workflow_queue WHERE automation_id = $1`,
      [automation.id],
    );
    expect(afterSecond).toHaveLength(1);
    const clicks = await sql(
      `SELECT id FROM public.link_clicks WHERE token_nonce = 'nonce-fanout'`,
    );
    expect(clicks).toHaveLength(2);
  });

  it("honours trigger_config filters: a non-matching label does not enqueue", async () => {
    const { recordLinkClick } = await import("@/lib/tracking/links.server");

    const wsId = await makeWorkspace("Filters");
    const [automation] = await sql(
      `INSERT INTO public.automations (workspace_id, name, status, trigger_type, trigger_config, graph, version)
       VALUES ($1, 'CTA only', 'active', 'trigger.link.clicked', '{"link_label":"cta"}'::jsonb, NULL, 1) RETURNING id`,
      [wsId],
    );

    const skipped = await recordLinkClick(
      db as never,
      { w: wsId, u: "https://shop.example.com/footer", n: "nonce-filtered", l: "footer" },
      {},
      CONFIG,
    );
    expect(skipped.enqueued).toBe(0);

    const matched = await recordLinkClick(
      db as never,
      { w: wsId, u: "https://shop.example.com/cta", n: "nonce-matched", l: "cta-banner" },
      {},
      CONFIG,
    );
    expect(matched.enqueued).toBe(1);

    const queued = await sql(
      `SELECT idempotency_key FROM public.workflow_queue WHERE automation_id = $1`,
      [automation.id],
    );
    expect(queued.map((q) => q.idempotency_key)).toEqual(["link-click:nonce-matched"]);
  });

  it("falls back to the trigger node config when trigger_config is empty", async () => {
    const { recordLinkClick } = await import("@/lib/tracking/links.server");

    const wsId = await makeWorkspace("Node config");
    const [automation] = await sql(
      `INSERT INTO public.automations (workspace_id, name, status, trigger_type, trigger_config, graph, version)
       VALUES ($1, 'Node config', 'active', 'trigger.link.clicked', '{}'::jsonb, $2::jsonb, 1) RETURNING id`,
      [
        wsId,
        JSON.stringify({
          nodes: [
            {
              id: "n_start",
              type: "trigger.link.clicked",
              position: { x: 0, y: 0 },
              config: { url_contains: "/pricing" },
            },
          ],
          edges: [],
        }),
      ],
    );

    const wrong = await recordLinkClick(
      db as never,
      { w: wsId, u: "https://shop.example.com/blog", n: "nonce-node-wrong" },
      {},
      CONFIG,
    );
    expect(wrong.enqueued).toBe(0);

    const right = await recordLinkClick(
      db as never,
      { w: wsId, u: "https://shop.example.com/pricing", n: "nonce-node-right" },
      {},
      CONFIG,
    );
    expect(right.enqueued).toBe(1);

    const queued = await sql(
      `SELECT id FROM public.workflow_queue WHERE automation_id = $1`,
      [automation.id],
    );
    expect(queued).toHaveLength(1);
  });

  it("does not enqueue for a paused automation", async () => {
    const { recordLinkClick } = await import("@/lib/tracking/links.server");

    const wsId = await makeWorkspace("Paused");
    const [automation] = await sql(
      `INSERT INTO public.automations (workspace_id, name, status, trigger_type, trigger_config, version)
       VALUES ($1, 'Paused', 'paused', 'trigger.link.clicked', '{}'::jsonb, 1) RETURNING id`,
      [wsId],
    );

    const result = await recordLinkClick(
      db as never,
      { w: wsId, u: "https://shop.example.com/x", n: "nonce-paused" },
      {},
      CONFIG,
    );
    expect(result.enqueued).toBe(0);
    const queued = await sql(
      `SELECT id FROM public.workflow_queue WHERE automation_id = $1`,
      [automation.id],
    );
    expect(queued).toHaveLength(0);
  });
});
