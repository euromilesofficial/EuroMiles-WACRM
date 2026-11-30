/**
 * Channel planning for `action.omnichannel.send`.
 *
 * Kept as a pure module so the ordering/eligibility rules can be tested without
 * a database or network: the engine case only executes the plan this returns.
 *
 * The rules encode a constraint that is real in this product: workflows cannot
 * send free-form WhatsApp messages, only approved templates, so "whatsapp" is
 * only a candidate when a template is configured. Instagram, Messenger,
 * Telegram and Live Chat have no sender in the engine at all and are reported
 * as unsupported rather than silently retried.
 */

export const CHANNEL_SEND_SUPPORTED = ["whatsapp", "email", "sms"] as const;
export type SupportedChannel = (typeof CHANNEL_SEND_SUPPORTED)[number];

/** Channels the node offers in its dropdown but the engine cannot send on. */
export const CHANNEL_NO_SENDER = [
  "instagram",
  "messenger",
  "telegram",
  "livechat",
] as const;

/** Tried when `preferred_channel` is "auto" and nothing else is configured. */
export const DEFAULT_CHANNEL_ORDER: SupportedChannel[] = ["whatsapp", "email", "sms"];

export type ChannelAttempt =
  | { channel: string; feasible: true }
  | { channel: string; feasible: false; reason: string };

export interface ChannelPlanInput {
  preferredChannel?: string | null;
  fallbackChannels?: string | null;
  hasWhatsappTemplate: boolean;
  hasEmailSubject: boolean;
  contactPhone?: string | null;
  contactEmail?: string | null;
}

function normalise(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * The channel order to try, de-duplicated, with the preference first.
 * Unknown names are kept (so the caller can report them) but never attempted.
 */
export function channelOrder(input: ChannelPlanInput): string[] {
  const preferred = normalise(String(input.preferredChannel ?? ""));
  const fallbacks = String(input.fallbackChannels ?? "")
    .split(",")
    .map(normalise)
    .filter(Boolean);

  const order: string[] = [];
  const push = (channel: string) => {
    if (channel && !order.includes(channel)) order.push(channel);
  };

  if (preferred && preferred !== "auto") push(preferred);
  for (const channel of fallbacks) push(channel);
  // A preference is a hint, not a limit: if it is unusable the run should still
  // reach the customer. Auto starts from the default order.
  for (const channel of DEFAULT_CHANNEL_ORDER) push(channel);
  return order;
}

/** One entry per channel, in order, saying whether it can be tried and why not. */
export function planChannelAttempts(input: ChannelPlanInput): ChannelAttempt[] {
  const phone = String(input.contactPhone ?? "").trim();
  const email = String(input.contactEmail ?? "").trim();

  return channelOrder(input).map((channel): ChannelAttempt => {
    if ((CHANNEL_NO_SENDER as readonly string[]).includes(channel)) {
      return {
        channel,
        feasible: false,
        reason: `${channel} has no sender in this workspace yet`,
      };
    }
    if (!(CHANNEL_SEND_SUPPORTED as readonly string[]).includes(channel)) {
      return { channel, feasible: false, reason: `unknown channel "${channel}"` };
    }
    if (channel === "whatsapp") {
      if (!phone) return { channel, feasible: false, reason: "the contact has no phone number" };
      if (!input.hasWhatsappTemplate) {
        return {
          channel,
          feasible: false,
          reason: "no approved WhatsApp template configured for this step",
        };
      }
      return { channel, feasible: true };
    }
    if (channel === "email") {
      if (!email) return { channel, feasible: false, reason: "the contact has no email address" };
      if (!input.hasEmailSubject) {
        return { channel, feasible: false, reason: "no email subject configured for this step" };
      }
      return { channel, feasible: true };
    }
    // sms
    if (!phone) return { channel, feasible: false, reason: "the contact has no phone number" };
    return { channel, feasible: true };
  });
}
