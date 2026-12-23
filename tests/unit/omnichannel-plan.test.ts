import { describe, expect, it } from "vitest";
import {
  CHANNEL_NO_SENDER,
  DEFAULT_CHANNEL_ORDER,
  channelOrder,
  planChannelAttempts,
} from "@/lib/workflows/omnichannel-plan";

const base = {
  hasWhatsappTemplate: true,
  hasEmailSubject: true,
  contactPhone: "+919000000021",
  contactEmail: "priya@example.com",
};

describe("omnichannel channel planning", () => {
  it("puts the preferred channel first and de-duplicates the fallbacks", () => {
    expect(channelOrder({ ...base, preferredChannel: "sms", fallbackChannels: "email, sms ,WhatsApp" })).toEqual([
      "sms",
      "email",
      "whatsapp",
    ]);
  });

  it("starts from the default order when the preference is auto or empty", () => {
    expect(channelOrder({ ...base, preferredChannel: "auto" })).toEqual(DEFAULT_CHANNEL_ORDER);
    expect(channelOrder({ ...base, preferredChannel: "" })).toEqual(DEFAULT_CHANNEL_ORDER);
  });

  it("always includes the default channels, so an unusable preference is not a dead end", () => {
    const order = channelOrder({ ...base, preferredChannel: "instagram" });
    expect(order[0]).toBe("instagram");
    for (const channel of DEFAULT_CHANNEL_ORDER) expect(order).toContain(channel);
  });

  it("refuses WhatsApp without an approved template, because workflows may not free-text", () => {
    const attempts = planChannelAttempts({ ...base, hasWhatsappTemplate: false, preferredChannel: "whatsapp" });
    expect(attempts[0]).toEqual({
      channel: "whatsapp",
      feasible: false,
      reason: "no approved WhatsApp template configured for this step",
    });
  });

  it("refuses email without a subject and without an address, with distinct reasons", () => {
    const noSubject = planChannelAttempts({ ...base, hasEmailSubject: false, preferredChannel: "email" });
    expect(noSubject[0]).toMatchObject({ channel: "email", feasible: false });

    const noAddress = planChannelAttempts({ ...base, contactEmail: "", preferredChannel: "email" });
    expect(noAddress[0]).toMatchObject({ channel: "email", feasible: false });
    expect((noSubject[0] as { reason: string }).reason).not.toBe((noAddress[0] as { reason: string }).reason);
  });

  it("reports channels the engine has no sender for instead of pretending to try them", () => {
    for (const channel of CHANNEL_NO_SENDER) {
      const attempts = planChannelAttempts({ ...base, preferredChannel: channel });
      expect(attempts[0]).toMatchObject({ channel, feasible: false });
      expect((attempts[0] as { reason: string }).reason).toContain("no sender");
    }
  });

  it("flags an unknown channel name rather than dropping it silently", () => {
    const attempts = planChannelAttempts({ ...base, preferredChannel: "carrier-pigeon" });
    expect(attempts[0]).toMatchObject({ channel: "carrier-pigeon", feasible: false });
    expect((attempts[0] as { reason: string }).reason).toContain("unknown channel");
  });

  it("marks a channel feasible only when it has both a target and what it needs to send", () => {
    const attempts = planChannelAttempts({ ...base, preferredChannel: "auto" });
    const byChannel = new Map(attempts.map((a) => [a.channel, a.feasible]));
    expect(byChannel.get("whatsapp")).toBe(true);
    expect(byChannel.get("email")).toBe(true);
    expect(byChannel.get("sms")).toBe(true);

    const noTargets = planChannelAttempts({
      ...base,
      contactPhone: "",
      contactEmail: "",
    });
    expect(noTargets.every((a) => !a.feasible)).toBe(true);
  });
});
