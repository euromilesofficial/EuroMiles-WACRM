// @vitest-environment node
/**
 * Messenger ingest → workflow triggers, end to end through the real handler.
 *
 * The fan-out module has its own tests; what has never been tested is the path
 * that *calls* it. This file runs `processMessengerEntries` — the exported
 * handler behind the public webhook route — with a recorded Meta payload against
 * a real database, and asserts the message lands in the inbox **and** that the
 * automations listening on `trigger.message.received`,
 * `trigger.omnichannel.message.received` and `trigger.messenger.message.received`
 * all get exactly one queued run.
 *
 * Graph API calls are stubbed at `fetch`, so the test is deterministic and
 * offline; everything else (Supabase-shaped queries, RLS-free service-role
 * access) goes through `PgSnap` to real Postgres.
 *
 * Skipped (not failed) unless `E2E_PG_URL` is set. Owns its own database.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Pool, types } from "pg";
import { PgSnap } from "./support/pg-supabase";
import { encryptToken } from "@/lib/instagram/token-crypto.server";

const PG_URL = process.env.E2E_PG_URL;
const DB_NAME = "messenger_ingest_test";
const PAGE_ID = "1029384756";
const PSID = "9876543210";

types.setTypeParser(1184, (value: string) => value);
types.setTypeParser(1114, (value: string) => value);
types.setTypeParser(1082, (value: string) => value);

/** One inbound text message, shaped exactly like Meta's `object: "page"` envelope. */
function inboundPayload(mid: string, text: string) {
  return {
    object: "page",
    entry: [
      {
        id: PAGE_ID,
        time: Date.now(),
        messaging: [
          {
            sender: { id: PSID },
            recipient: { id: PAGE_ID },
            timestamp: Date.now(),
            message: { mid, text },
          },
        ],
      },
    ],
  };
}

/** A `delivery` receipt for a message we sent. */
function deliveryPayload(mid: string) {
  return {
    object: "page",
    entry: [
      {
        id: PAGE_ID,
        time: Date.now(),
        messaging: [
          {
            sender: { id: PSID },
            recipient: { id: PAGE_ID },
            timestamp: Date.now(),
            delivery: { mids: [mid], watermark: Date.now() },
          },
        ],
      },
    ],
  };
}

describe.skipIf(!PG_URL)("Messenger ingest → workflow triggers", () => {
  let pool: Pool | undefined;
  let db: PgSnap;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let sql: (text: string, values?: unknown[]) => Promise<any[]>;
  let workspaceId: string;

  const rows = async (query: string, values: unknown[] = []) => sql(query, values);
  const queuedFor = async (triggerType: string) =>
    (await rows(
      `SELECT q.event_type, q.input FROM public.workflow_queue q
       JOIN public.automations a ON a.id = q.automation_id
       WHERE a.trigger_type = $1 AND q.workspace_id = $2 ORDER BY q.created_at`,
      [triggerType, workspaceId],
    )) as Array<{ event_type: string; input: Record<string, unknown> }>;

  beforeAll(async () => {
    if (!PG_URL) return;
    process.env.META_TOKEN_ENCRYPTION_KEY = "messenger-ingest-test-key";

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
    await sql(`
      CREATE TABLE IF NOT EXISTS public.messenger_accounts (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
        page_id text NOT NULL,
        page_name text,
        status text NOT NULL DEFAULT 'connected',
        access_token_ciphertext text,
        connected_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS public.messages (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        workspace_id uuid NOT NULL,
        conversation_id uuid,
        external_message_id text,
        provider_message_id text,
        direction text NOT NULL DEFAULT 'inbound',
        message_type text NOT NULL DEFAULT 'text',
        body text,
        status text NOT NULL DEFAULT 'delivered',
        media_url text,
        media_type text,
        media_size bigint,
        from_address text,
        to_address text,
        reply_to_id uuid,
        delivered_at timestamptz,
        read_at timestamptz,
        failed_reason text,
        is_demo boolean NOT NULL DEFAULT false,
        metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      -- The shared stub contacts table only carries display_name/phone/whatsapp;
      -- the Messenger bridge writes the real name column.
      ALTER TABLE public.contacts
        ADD COLUMN IF NOT EXISTS name text,
        ADD COLUMN IF NOT EXISTS email text,
        ADD COLUMN IF NOT EXISTS avatar_url text,
        ADD COLUMN IF NOT EXISTS source text,
        ADD COLUMN IF NOT EXISTS company_id uuid,
        ADD COLUMN IF NOT EXISTS owner_id uuid,
        ADD COLUMN IF NOT EXISTS notes text,
        ADD COLUMN IF NOT EXISTS tags text[] NOT NULL DEFAULT '{}',
        ADD COLUMN IF NOT EXISTS custom_fields jsonb NOT NULL DEFAULT '{}'::jsonb,
        ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
        ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS last_contacted_at timestamptz,
        ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
      ALTER TABLE public.conversations
        ADD COLUMN IF NOT EXISTS unread_count integer NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS assigned_to uuid,
        ADD COLUMN IF NOT EXISTS resolved_at timestamptz,
        ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
        ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
      CREATE TABLE IF NOT EXISTS public.channel_identities (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        workspace_id uuid NOT NULL,
        channel text NOT NULL,
        external_id text NOT NULL,
        contact_id uuid,
        last_seen_at timestamptz
      );
    `);

    workspaceId = (await rows(`INSERT INTO public.workspaces (name) VALUES ('messenger') RETURNING id`))[0]
      .id as string;

    await rows(
      `INSERT INTO public.messenger_accounts (workspace_id, page_id, page_name, status, access_token_ciphertext)
       VALUES ($1, $2, 'Test Page', 'connected', $3)`,
      [workspaceId, PAGE_ID, encryptToken("page-access-token")],
    );

    for (const triggerType of [
      "trigger.message.received",
      "trigger.omnichannel.message.received",
      "trigger.messenger.message.received",
      "trigger.message.delivered",
      "trigger.message.read",
    ]) {
      await rows(
        `INSERT INTO public.automations (workspace_id, name, status, trigger_type)
         VALUES ($1, $2, 'active', $3)`,
        [workspaceId, triggerType, triggerType],
      );
    }

    // Graph API is stubbed: the profile lookup must not make this test network-bound.
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ name: "Test Customer" }), { status: 200 })),
    );
  });

  afterAll(async () => {
    vi.unstubAllGlobals();
    if (pool) await pool.end();
  });

  it("stores an inbound message and queues exactly one run per trigger type", async () => {
    const { processMessengerEntries } = await import("@/lib/messenger/webhook.server");
    await processMessengerEntries(db as never, inboundPayload("m_ingest_1", "do you ship to Pune?"));

    const messages = (await rows(
      `SELECT body, direction, provider_message_id FROM public.messages WHERE workspace_id = $1`,
      [workspaceId],
    )) as Array<{ body: string; direction: string; provider_message_id: string }>;
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({
      body: "do you ship to Pune?",
      direction: "inbound",
      provider_message_id: "m_ingest_1",
    });

    const conversations = await rows(
      `SELECT id, channel FROM public.conversations WHERE workspace_id = $1`,
      [workspaceId],
    );
    expect(conversations).toHaveLength(1);

    for (const triggerType of [
      "trigger.message.received",
      "trigger.omnichannel.message.received",
      "trigger.messenger.message.received",
    ]) {
      const rowsForTrigger = await queuedFor(triggerType);
      expect(rowsForTrigger, triggerType).toHaveLength(1);
      expect(rowsForTrigger[0].input).toMatchObject({
        channel: "messenger",
        text: "do you ship to Pune?",
        replied_already: false,
      });
      expect((rowsForTrigger[0].input.contact_id as string) ?? null).toEqual(expect.any(String));
    }
  });

  it("does not queue a second run when Meta redelivers the same message", async () => {
    const { processMessengerEntries } = await import("@/lib/messenger/webhook.server");
    await processMessengerEntries(db as never, inboundPayload("m_ingest_1", "do you ship to Pune?"));

    const messages = await rows(
      `SELECT id FROM public.messages WHERE provider_message_id = 'm_ingest_1'`,
    );
    expect(messages).toHaveLength(1);
    expect(await queuedFor("trigger.message.received")).toHaveLength(1);
  });

  it("queues a delivery receipt run for an outbound message", async () => {
    await rows(
      `INSERT INTO public.messages (workspace_id, conversation_id, direction, status, body, provider_message_id)
       VALUES ($1, (SELECT id FROM public.conversations WHERE workspace_id = $1 LIMIT 1), 'outbound', 'sent', 'our reply', 'm_out_1')`,
      [workspaceId],
    );

    const { processMessengerEntries } = await import("@/lib/messenger/webhook.server");
    await processMessengerEntries(db as never, deliveryPayload("m_out_1"));

    const delivered = await queuedFor("trigger.message.delivered");
    expect(delivered).toHaveLength(1);
    expect(delivered[0].input).toMatchObject({ channel: "messenger", status: "delivered" });
    // A delivery is not a read.
    expect(await queuedFor("trigger.message.read")).toHaveLength(0);
  });

  it("leaves the inbox alone when the page has no connected account", async () => {
    const { processMessengerEntries } = await import("@/lib/messenger/webhook.server");
    const foreign = {
      object: "page",
      entry: [
        {
          id: "555555",
          time: Date.now(),
          messaging: [
            {
              sender: { id: "other" },
              recipient: { id: "555555" },
              timestamp: Date.now(),
              message: { mid: "m_unknown", text: "hello?" },
            },
          ],
        },
      ],
    };
    await processMessengerEntries(db as never, foreign);

    const orphans = await rows(`SELECT id FROM public.messages WHERE provider_message_id = 'm_unknown'`);
    expect(orphans).toHaveLength(0);
  });
});
