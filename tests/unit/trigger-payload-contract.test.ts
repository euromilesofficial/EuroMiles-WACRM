/**
 * The trigger payload is a contract with the builder UI.
 *
 * `replied_already` and the rest of the inbound payload exist so a graph author
 * can branch on them, but nothing stopped the registry from advertising fields
 * the fan-out never writes (or the fan-out writing fields the UI cannot
 * suggest). That drift is invisible in production — the expression just renders
 * empty — so it is pinned here instead: whatever the registry promises for a
 * trigger type must actually appear in the queue row that type produces.
 */
import { describe, expect, it } from "vitest";
import {
  emitDeliveryReceiptTriggers,
  emitInboundMessageTriggers,
} from "@/lib/workflows/inbound-triggers.server";
import { NODE_REGISTRY_BY_TYPE } from "@/lib/workflows/node-registry";
import { MERGE_FIELD_SUGGESTIONS } from "@/lib/workflows/variables";
import { WORKFLOW_TEMPLATES } from "@/lib/workflows/templates";

type Captured = { eventType: string; payload: Record<string, unknown> };

/**
 * Minimal Supabase stand-in: one active automation for every event type, and a
 * queue that records what the fan-out tries to insert.
 */
function recorder(captured: Captured[]) {
  const chain = (table: string) => {
    const state: { eqs: Record<string, unknown>; insert?: unknown[] } = { eqs: {} };
    const q = {
      select: () => q,
      eq: (column: string, value: unknown) => {
        state.eqs[column] = value;
        return q;
      },
      neq: () => q,
      in: () => q,
      order: () => q,
      limit: () => q,
      maybeSingle: async () => ({ data: null, error: null }),
      insert: (rows: unknown[]) => {
        state.insert = rows;
        return q;
      },
      then: (resolve: (value: unknown) => void) => {
        if (table === "automations") {
          return resolve({
            data: [
              {
                id: "11111111-1111-1111-1111-111111111111",
                workspace_id: "22222222-2222-2222-2222-222222222222",
                version: 1,
                trigger_config: {},
                graph: { nodes: [], edges: [] },
              },
            ],
            error: null,
          });
        }
        if (table === "workflow_queue") {
          if (Array.isArray(state.insert)) {
            for (const row of state.insert as Array<Record<string, unknown>>) {
              captured.push({
                eventType: String(row.event_type),
                payload: row.input as Record<string, unknown>,
              });
            }
          }
          return resolve({ data: [], error: null });
        }
        return resolve({ data: [], error: null });
      },
    };
    return q;
  };
  return { from: chain };
}

async function inboundPayloads(): Promise<Captured[]> {
  const captured: Captured[] = [];
  const fake = recorder(captured);
  for (const channel of ["whatsapp", "messenger", "instagram", "sms", "email", "telegram", "livechat"] as const) {
    await emitInboundMessageTriggers(fake as never, {
      workspaceId: "22222222-2222-2222-2222-222222222222",
      channel,
      conversationId: null,
      contactId: "33333333-3333-3333-3333-333333333333",
      messageId: null,
      externalMessageId: `ext-${channel}`,
      text: "hello",
    });
  }
  return captured;
}

async function receiptPayloads(): Promise<Captured[]> {
  const captured: Captured[] = [];
  const fake = recorder(captured);
  for (const [status, isTemplate] of [
    ["delivered", false],
    ["delivered", true],
    ["read", false],
  ] as const) {
    await emitDeliveryReceiptTriggers(fake as never, {
      workspaceId: "22222222-2222-2222-2222-222222222222",
      channel: "whatsapp",
      status,
      conversationId: null,
      contactId: "33333333-3333-3333-3333-333333333333",
      messageId: "44444444-4444-4444-4444-444444444444",
      externalMessageId: "wamid.1",
      isTemplate,
    });
  }
  return captured;
}

const schemaKeys = (type: string): string[] =>
  Object.keys((NODE_REGISTRY_BY_TYPE[type]?.outputSchema ?? {}) as Record<string, unknown>);

describe("trigger payload ↔ registry schema", () => {
  it("emits every field the inbound triggers advertise", async () => {
    const payloads = await inboundPayloads();
    expect(payloads.length).toBeGreaterThan(0);
    for (const { eventType, payload } of payloads) {
      const promised = schemaKeys(eventType);
      expect(promised.length, `${eventType} declares an output schema`).toBeGreaterThan(0);
      for (const key of promised) {
        expect(Object.keys(payload), `${eventType} declares ${key}`).toContain(key);
      }
    }
  });

  it("emits every field the receipt triggers advertise", async () => {
    for (const { eventType, payload } of await receiptPayloads()) {
      for (const key of schemaKeys(eventType)) {
        expect(Object.keys(payload), `${eventType} declares ${key}`).toContain(key);
      }
    }
  });

  it("always carries replied_already, as a boolean, on every inbound event", async () => {
    for (const { eventType, payload } of await inboundPayloads()) {
      expect(typeof payload.replied_already, eventType).toBe("boolean");
      expect(payload.replied_already, `${eventType} defaults to false`).toBe(false);
    }
  });

  it("passes replied_already through when a parked run already answered", async () => {
    const captured: Captured[] = [];
    await emitInboundMessageTriggers(recorder(captured) as never, {
      workspaceId: "22222222-2222-2222-2222-222222222222",
      channel: "messenger",
      conversationId: null,
      contactId: "33333333-3333-3333-3333-333333333333",
      text: "still there?",
      repliedAlready: true,
    });
    expect(captured).not.toHaveLength(0);
    for (const { payload } of captured) expect(payload.replied_already).toBe(true);
  });
});

describe("builder surface for replied_already", () => {
  it("suggests it in the expression builder", () => {
    const paths = MERGE_FIELD_SUGGESTIONS.map((s) => s.path);
    expect(paths).toContain("trigger.replied_already");
    expect(paths).toContain("trigger.contact_id");
    expect(paths).toContain("trigger.channel");
  });

  it("ships a template that branches on it", () => {
    const tpl = WORKFLOW_TEMPLATES.find((t) => t.id === "answer-only-when-silent");
    expect(tpl, "template exists").toBeTruthy();
    const branch = tpl!.graph.nodes.find((n) => n.type === "logic.not");
    expect(branch?.config?.expression).toContain("trigger.replied_already");
    // It must be wired in, not just present on the canvas.
    const target = tpl!.graph.edges.find((e) => e.source === branch!.id);
    expect(target, "the gate feeds a node").toBeTruthy();
  });
});
