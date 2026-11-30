// @vitest-environment node
/**
 * Inbound-message and delivery-receipt triggers against **real Postgres**.
 *
 * The fan-out itself is small; what needs proving is that a message reaches the
 * automations on `message.received`, on `omnichannel.message.received`, and on
 * the channel-specific node exactly once each — that the payload carries
 * `replied_already` and a resolved `contact_id`, that a redelivered provider
 * webhook cannot start the same automation twice, and that a paused automation
 * hears nothing.
 *
 * Skipped (not failed) unless `E2E_PG_URL` is set. Owns its own database.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Pool, types } from "pg";
import { PgSnap } from "./support/pg-supabase";
import {
  emitDeliveryReceiptTriggers,
  emitInboundMessageTriggers,
} from "@/lib/workflows/inbound-triggers.server";

const PG_URL = process.env.E2E_PG_URL;
const DB_NAME = "inbound_trigger_test";

types.setTypeParser(1184, (value: string) => value);
types.setTypeParser(1114, (value: string) => value);
types.setTypeParser(1082, (value: string) => value);

describe.skipIf(!PG_URL)("inbound + receipt triggers (real Postgres)", () => {
  let pool: Pool | undefined;
  let db: PgSnap;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let sql: (text: string, values?: unknown[]) => Promise<any[]>;

  const workspace = async () =>
    (await sql(`INSERT INTO public.workspaces (name) VALUES ('inbound') RETURNING id`))[0]
      .id as string;

  const automation = async (workspaceId: string, triggerType: string, status = "active") =>
    (
      await sql(
        `INSERT INTO public.automations (workspace_id, name, status, trigger_type)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [workspaceId, triggerType, status, triggerType],
      )
    )[0].id as string;

  const contact = async (workspaceId: string) =>
    (await sql(`INSERT INTO public.contacts (workspace_id) VALUES ($1) RETURNING id`, [workspaceId]))[0]
      .id as string;

  const conversation = async (workspaceId: string, contactId: string) =>
    (
      await sql(
        `INSERT INTO public.conversations (workspace_id, contact_id) VALUES ($1, $2) RETURNING id`,
        [workspaceId, contactId],
      )
    )[0].id as string;

  const queued = async (automationId: string) =>
    (await sql(
      `SELECT event_type, input FROM public.workflow_queue WHERE automation_id = $1 ORDER BY created_at`,
      [automationId],
    )) as Array<{ event_type: string; input: Record<string, unknown> }>;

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
    sql = async (text, values = []) => (await pool!.query(text, values)).rows as Record<string, unknown>[];
    await sql(readFileSync(path.resolve("tests/integration/support/schema.sql"), "utf8"));
  });

  afterAll(async () => {
    if (pool) await pool.end();
  });

  it("reaches message.received and omnichannel.message.received for WhatsApp", async () => {
    const ws = await workspace();
    const c = await contact(ws);
    const conv = await conversation(ws, c);
    const generic = await automation(ws, "trigger.message.received");
    const omni = await automation(ws, "trigger.omnichannel.message.received");
    const unrelated = await automation(ws, "trigger.email.received");

    const enqueued = await emitInboundMessageTriggers(db as never, {
      workspaceId: ws,
      channel: "whatsapp",
      conversationId: conv,
      messageId: "00000000-0000-0000-0000-0000000000aa",
      externalMessageId: "wamid.1",
      text: "do you deliver to Pune?",
      messageType: "text",
      repliedAlready: true,
    });

    expect(enqueued).toBe(2);
    const rows = await queued(generic);
    expect(rows).toHaveLength(1);
    expect(rows[0].event_type).toBe("trigger.message.received");
    expect(rows[0].input).toMatchObject({
      channel: "whatsapp",
      contact_id: c,
      conversation_id: conv,
      text: "do you deliver to Pune?",
      replied_already: true,
    });
    expect((await queued(omni))[0].input.replied_already).toBe(true);
    expect(await queued(unrelated)).toHaveLength(0);
  });

  it("adds the channel-specific node once per message", async () => {
    const ws = await workspace();
    const c = await contact(ws);
    const conv = await conversation(ws, c);
    const generic = await automation(ws, "trigger.message.received");
    const channelNode = await automation(ws, "trigger.instagram.message.received");

    await emitInboundMessageTriggers(db as never, {
      workspaceId: ws,
      channel: "instagram",
      conversationId: conv,
      externalMessageId: "ig.1",
      text: "price?",
      repliedAlready: false,
    });

    expect((await queued(generic)).map((r) => r.event_type)).toEqual(["trigger.message.received"]);
    const channelRows = await queued(channelNode);
    expect(channelRows).toHaveLength(1);
    expect(channelRows[0].input.replied_already).toBe(false);
  });

  it("does not start the same automation twice for a redelivered message", async () => {
    const ws = await workspace();
    const c = await contact(ws);
    const conv = await conversation(ws, c);
    const subject = await automation(ws, "trigger.message.received");

    const event = {
      workspaceId: ws,
      channel: "whatsapp" as const,
      conversationId: conv,
      messageId: "00000000-0000-0000-0000-0000000000bb",
      text: "same message twice",
    };
    await emitInboundMessageTriggers(db as never, event);
    await emitInboundMessageTriggers(db as never, event);

    expect(await queued(subject)).toHaveLength(1);
  });

  it("leaves paused automations alone", async () => {
    const ws = await workspace();
    const c = await contact(ws);
    const conv = await conversation(ws, c);
    const paused = await automation(ws, "trigger.message.received", "paused");

    await emitInboundMessageTriggers(db as never, {
      workspaceId: ws,
      channel: "whatsapp",
      conversationId: conv,
      text: "hi",
    });

    expect(await queued(paused)).toHaveLength(0);
  });

  it("fans a template delivery out to delivered + template.delivered, once each", async () => {
    const ws = await workspace();
    const delivered = await automation(ws, "trigger.message.delivered");
    const templateDelivered = await automation(ws, "trigger.template.delivered");
    const read = await automation(ws, "trigger.message.read");

    const enqueued = await emitDeliveryReceiptTriggers(db as never, {
      workspaceId: ws,
      channel: "whatsapp",
      status: "delivered",
      externalMessageId: "wamid.tpl",
      isTemplate: true,
      templateName: "order_update",
    });

    expect(enqueued).toBe(2);
    const templateRows = await queued(templateDelivered);
    expect(templateRows).toHaveLength(1);
    expect(templateRows[0].input).toMatchObject({
      status: "delivered",
      is_template: true,
      template_name: "order_update",
    });
    expect((await queued(delivered)).map((r) => r.event_type)).toEqual(["trigger.message.delivered"]);
    expect(await queued(read)).toHaveLength(0);
  });

  it("treats read as its own receipt and dedupes a repeated one", async () => {
    const ws = await workspace();
    const read = await automation(ws, "trigger.message.read");
    const delivered = await automation(ws, "trigger.message.delivered");

    const receipt = {
      workspaceId: ws,
      channel: "whatsapp" as const,
      status: "read" as const,
      externalMessageId: "wamid.read",
    };
    await emitDeliveryReceiptTriggers(db as never, receipt);
    await emitDeliveryReceiptTriggers(db as never, receipt);

    expect((await queued(read)).map((r) => r.event_type)).toEqual(["trigger.message.read"]);
    expect(await queued(delivered)).toHaveLength(0);
  });
});
