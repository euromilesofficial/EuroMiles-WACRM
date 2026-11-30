/**
 * Step parsing for `action.omnichannel.cascade`.
 *
 * A cascade is "send on channel A, wait, if no reply send on B, wait, …". The
 * node is the one place in the engine that parks more than once: each park
 * carries the step it is waiting after in the wait metadata, so the resume
 * pass knows where it is. That progress rule and the step validation are pure
 * functions here, so they can be tested without a database or a clock.
 */

export type CascadeChannel = "whatsapp" | "email" | "sms";

export type CascadeStep = {
  channel: CascadeChannel;
  body: string;
  /** Email only. */
  subject?: string;
  /** WhatsApp only — workflows may only send approved templates. */
  templateId?: string;
  /** How long to wait for a reply after this step. `0` means do not wait. */
  waitHours: number;
};

export type CascadePlan =
  | { ok: true; steps: CascadeStep[] }
  | { ok: false; error: string };

const CHANNELS: CascadeChannel[] = ["whatsapp", "email", "sms"];
/** Accepted spellings users actually type, mapped onto the sender we have. */
const ALIASES: Record<string, CascadeChannel> = {
  whatsapp: "whatsapp",
  wa: "whatsapp",
  email: "email",
  mail: "email",
  sms: "sms",
  text: "sms",
};

export const CASCADE_UNSUPPORTED_CHANNELS = ["instagram", "messenger", "telegram", "livechat"];

export const MAX_CASCADE_STEPS = 10;
export const MAX_CASCADE_WAIT_HOURS = 24 * 30;

function asNumber(value: unknown, fallback = 0): number {
  const n = typeof value === "number" ? value : Number(String(value ?? "").trim());
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Turns the node's `steps` config into a validated plan.
 *
 * `steps` may arrive as the raw JSON typed into the inspector (a string) or as
 * an already-parsed array (a saved graph, or a value interpolated from a
 * variable), so both are accepted.
 */
export function planCascade(raw: unknown): CascadePlan {
  let list: unknown = raw;

  if (typeof raw === "string") {
    const text = raw.trim();
    if (!text) return { ok: false, error: '"Cascade steps" is empty. Add at least one step.' };
    try {
      list = JSON.parse(text);
    } catch (err) {
      return { ok: false, error: `"Cascade steps" is not valid JSON: ${(err as Error).message}` };
    }
  }

  if (!Array.isArray(list)) {
    return { ok: false, error: '"Cascade steps" must be a JSON array, e.g. [{"channel":"whatsapp","body":"Hi","wait_hours":24}]' };
  }
  if (list.length === 0) {
    return { ok: false, error: '"Cascade steps" is empty. Add at least one step.' };
  }
  if (list.length > MAX_CASCADE_STEPS) {
    return { ok: false, error: `A cascade may have at most ${MAX_CASCADE_STEPS} steps; this one has ${list.length}.` };
  }

  const steps: CascadeStep[] = [];
  for (const [index, item] of list.entries()) {
    const at = `Step ${index + 1}`;
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return { ok: false, error: `${at} must be an object like {"channel":"email","body":"…"}.` };
    }
    const row = item as Record<string, unknown>;
    const rawChannel = String(row.channel ?? "").trim().toLowerCase();

    if ((CASCADE_UNSUPPORTED_CHANNELS as string[]).includes(rawChannel)) {
      return {
        ok: false,
        error: `${at}: ${rawChannel} has no sender in this workspace yet. Use whatsapp, email or sms.`,
      };
    }
    const channel = ALIASES[rawChannel];
    if (!channel) {
      return {
        ok: false,
        error: rawChannel
          ? `${at}: "${rawChannel}" is not a channel this node can send on. Use ${CHANNELS.join(", ")}.`
          : `${at}: "channel" is required. Use ${CHANNELS.join(", ")}.`,
      };
    }

    const body = String(row.body ?? "").trim();
    if (!body) return { ok: false, error: `${at}: "body" is required.` };

    const subject = String(row.subject ?? "").trim();
    if (channel === "email" && !subject) {
      return { ok: false, error: `${at}: an email step needs a "subject".` };
    }

    const templateId = String(row.template_id ?? row.templateId ?? "").trim();
    if (channel === "whatsapp" && !templateId) {
      return {
        ok: false,
        error: `${at}: a WhatsApp step needs "template_id" — workflows may only send approved templates.`,
      };
    }

    const waitHours = Math.max(0, Math.min(MAX_CASCADE_WAIT_HOURS, asNumber(row.wait_hours ?? row.waitHours, 24)));

    steps.push({ channel, body, subject: subject || undefined, templateId: templateId || undefined, waitHours });
  }

  return { ok: true, steps };
}

/**
 * Where a resumed run is: which step it was waiting after.
 *
 * `__wait` is the metadata the engine persisted at the previous park, so this
 * is the whole of the cascade's run state. A missing or broken value restarts
 * at step 0 rather than throwing: restarting is visible in the run log, while
 * throwing would strand a run that has already sent messages.
 */
export function cascadeResumeIndex(waitMeta: Record<string, unknown> | null | undefined, stepCount: number): number {
  const raw = Math.trunc(asNumber(waitMeta?.step, 0));
  if (raw < 0) return 0;
  if (raw >= stepCount) return Math.max(0, stepCount - 1);
  return raw;
}

/** True when the run is re-entering this node with a real reply payload. */
export function cascadeReplied(resume: unknown): { replied: boolean; text: string } {
  const r = (resume ?? {}) as { timed_out?: boolean; body?: Record<string, unknown> };
  if (r.timed_out === true) return { replied: false, text: "" };
  const body = (r.body ?? {}) as Record<string, unknown>;
  const text = String(body.text ?? body.message ?? body.answer ?? body.body ?? "").trim();
  return { replied: text.length > 0, text };
}
