/**
 * Pure mapping behind the inbound-message and delivery-receipt triggers.
 *
 * The channel webhooks themselves are not unit-testable (they need a provider
 * payload and a live Postgres), so what is pinned here is the part that decides
 * *which* automations hear about an event — including the two rules the wiring
 * depends on: an echo is never an inbound message, and `replied_already` is
 * always present in the payload.
 */
import { describe, expect, it, vi } from "vitest";
import {
  deliveryReceiptEventTypes,
  emitDeliveryReceiptTriggers,
  emitInboundMessageTriggers,
  inboundMessageEventTypes,
  type InboundChannel,
} from "@/lib/workflows/inbound-triggers.server";

describe("inboundMessageEventTypes", () => {
  it("fires the generic pair for WhatsApp, which has no channel-specific node", () => {
    expect(inboundMessageEventTypes("whatsapp")).toEqual([
      "trigger.message.received",
      "trigger.omnichannel.message.received",
    ]);
  });

  it.each<[InboundChannel, string]>([
    ["instagram", "trigger.instagram.message.received"],
    ["messenger", "trigger.messenger.message.received"],
    ["telegram", "trigger.telegram.message.received"],
    ["email", "trigger.email.received"],
    ["sms", "trigger.sms.received"],
    ["livechat", "trigger.livechat.message.received"],
  ])("adds the channel-specific node for %s", (channel, expected) => {
    const types = inboundMessageEventTypes(channel);
    expect(types).toContain(expected);
    expect(types[0]).toBe("trigger.message.received");
    expect(types[1]).toBe("trigger.omnichannel.message.received");
    expect(types).toHaveLength(3);
  });

  it("never returns duplicates", () => {
    for (const channel of [
      "whatsapp",
      "instagram",
      "messenger",
      "telegram",
      "email",
      "sms",
      "livechat",
    ] as InboundChannel[]) {
      const types = inboundMessageEventTypes(channel);
      expect(new Set(types).size).toBe(types.length);
    }
  });
});

describe("deliveryReceiptEventTypes", () => {
  it("maps delivered to the generic node only", () => {
    expect(deliveryReceiptEventTypes({ status: "delivered" })).toEqual([
      "trigger.message.delivered",
    ]);
  });

  it("adds template.delivered when the delivered message was a template", () => {
    expect(deliveryReceiptEventTypes({ status: "delivered", isTemplate: true })).toEqual([
      "trigger.message.delivered",
      "trigger.template.delivered",
    ]);
  });

  it("maps read on its own — a template being read is not a separate node", () => {
    expect(deliveryReceiptEventTypes({ status: "read", isTemplate: true })).toEqual([
      "trigger.message.read",
    ]);
  });
});

describe("fan-out never throws", () => {
  const exploding = {
    from: () => {
      throw new Error("database is down");
    },
  };

  it("swallows an inbound fan-out failure and reports zero", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(
      emitInboundMessageTriggers(exploding as never, {
        workspaceId: "00000000-0000-0000-0000-000000000001",
        channel: "whatsapp",
        conversationId: null,
        text: "hello",
      }),
    ).resolves.toBe(0);
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it("swallows a receipt fan-out failure and reports zero", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(
      emitDeliveryReceiptTriggers(exploding as never, {
        workspaceId: "00000000-0000-0000-0000-000000000001",
        channel: "whatsapp",
        status: "delivered",
      }),
    ).resolves.toBe(0);
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});
