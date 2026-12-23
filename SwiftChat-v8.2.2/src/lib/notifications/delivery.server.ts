/**
 * E-mail delivery for Profile → Notifications preferences
 * (profiles.notification_preferences).
 *
 * - email_marketing / email_product: platform mail (broadcasts, release notes),
 *   sent only through the platform Resend sender (RESEND_API_KEY + RESEND_FROM_EMAIL
 *   or EMAIL_FROM), never through a customer's own mailbox.
 * - email_security and the digest: account mail, sent like 2FA codes (platform
 *   sender first, otherwise the user's workspace Resend/Gmail account).
 */
import { sbAny } from "@/lib/supabase/untyped";

type Db = Parameters<typeof sbAny>[0];
export type EmailPrefKey = "email_marketing" | "email_product" | "email_security";
type Prefs = Partial<Record<EmailPrefKey, boolean>> & { digest_frequency?: string };
type ProfileRow = { id: string; email: string | null; notification_preferences: Prefs | null };

const brand = () => process.env.VITE_BRAND_NAME || "SwiftChat";
export const appOrigin = () =>
  (process.env.APP_ORIGIN || "https://your-domain.com").replace(/\/$/, "");

/** Missing keys count as on, matching the profiles column default. */
export function prefOn(prefs: Prefs | null | undefined, key: EmailPrefKey): boolean {
  return prefs?.[key] !== false;
}

function platformSender() {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = (process.env.RESEND_FROM_EMAIL || process.env.EMAIL_FROM || "").trim();
  return apiKey && from
    ? { apiKey, from: from.includes("<") ? from : `${brand()} <${from}>` }
    : null;
}

async function adminDb(): Promise<Db> {
  const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
  return supabaseAdmin as Db;
}

/** Account mail to one user (security alert, digest). Returns false when no sender exists. */
export async function sendAccountEmail(
  userId: string,
  to: string,
  subject: string,
  text: string,
): Promise<boolean> {
  const { findEmailSender, deliverEmail } = await import("@/lib/security/two-factor.functions");
  const sender = await findEmailSender(await adminDb(), userId);
  if (!sender) return false;
  await deliverEmail(sender, to, subject, text);
  return true;
}

/**
 * Platform mail to every user (or the given users) whose preference `key` is on.
 * Uses Resend's batch endpoint (100 per call) to stay under its rate limit.
 */
export async function emailOptedInUsers(
  key: "email_marketing" | "email_product",
  subject: string,
  text: string,
  userIds?: string[],
): Promise<{ sent: number; skipped: number; error?: string }> {
  const sender = platformSender();
  if (!sender) return { sent: 0, skipped: 0, error: "no_platform_sender" };
  const db = sbAny(await adminDb());
  let q = db.from("profiles").select("id, email, notification_preferences").limit(10000);
  if (userIds) q = q.in("id", userIds);
  const { data, error } = await q;
  if (error) return { sent: 0, skipped: 0, error: error.message };
  const rows = (data ?? []) as ProfileRow[];
  const targets = rows.filter((r) => r.email && prefOn(r.notification_preferences, key));
  const label = key === "email_product" ? "Product updates" : "Product news & tips";
  const footer = `\n\n—\nYou get this because "${label}" is on in ${appOrigin()}/profile (Notifications).`;
  let sent = 0;
  for (let i = 0; i < targets.length; i += 100) {
    const batch = targets.slice(i, i + 100).map((r) => ({
      from: sender.from,
      to: [r.email as string],
      subject,
      text: text + footer,
    }));
    const resp = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: { Authorization: `Bearer ${sender.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(batch),
    });
    if (!resp.ok) {
      const j = (await resp.json().catch(() => ({}))) as { message?: string };
      return {
        sent,
        skipped: rows.length - targets.length,
        error: j.message ?? `HTTP ${resp.status}`,
      };
    }
    sent += batch.length;
  }
  return { sent, skipped: rows.length - targets.length };
}

/** "New sign-in" alert for email_security. */
export async function sendSecuritySignInAlert(
  userId: string,
  info: { device: string; ip: string | null },
): Promise<boolean> {
  const db = sbAny(await adminDb());
  const { data } = await db
    .from("profiles")
    .select("id, email, notification_preferences")
    .eq("id", userId)
    .maybeSingle();
  const p = data as ProfileRow | null;
  if (!p?.email || !prefOn(p.notification_preferences, "email_security")) return false;
  const text = [
    `A new device just signed in to your ${brand()} account.`,
    ``,
    `Device: ${info.device}`,
    info.ip ? `IP address: ${info.ip}` : null,
    `Time: ${new Date().toUTCString()}`,
    ``,
    `If this was you, you can ignore this e-mail.`,
    `If not, change your password and sign out other devices at ${appOrigin()}/profile (Security and Devices tabs).`,
  ]
    .filter((l) => l !== null)
    .join("\n");
  return sendAccountEmail(userId, p.email, `New sign-in to your ${brand()} account`, text);
}

/** Days covered by today's digest: daily every day, weekly on Mondays, monthly on the 1st (UTC). */
export function digestDue(freq: string | undefined, now: Date): number | null {
  const f = freq ?? "weekly";
  if (f === "daily") return 1;
  if (f === "weekly" && now.getUTCDay() === 1) return 7;
  if (f === "monthly" && now.getUTCDate() === 1) return 30;
  return null;
}

export async function runNotificationDigest(now = new Date()) {
  const db = sbAny(await adminDb());
  const { data, error } = await db
    .from("profiles")
    .select("id, email, notification_preferences")
    .limit(10000);
  if (error) throw new Error(error.message);
  let sent = 0,
    empty = 0,
    noSender = 0,
    failed = 0;
  for (const p of (data ?? []) as ProfileRow[]) {
    const days = digestDue(p.notification_preferences?.digest_frequency, now);
    if (!days || !p.email) continue;
    const since = new Date(now.getTime() - days * 86400000).toISOString();
    const { data: items, count } = await db
      .from("notifications")
      .select("title, body", { count: "exact" })
      .eq("user_id", p.id)
      .eq("status", "unread")
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(10);
    const total = count ?? 0;
    if (!total) {
      empty++;
      continue;
    }
    const list = ((items ?? []) as Array<{ title: string; body: string | null }>)
      .map((n) => `• ${n.title}${n.body ? ` — ${n.body.slice(0, 120)}` : ""}`)
      .join("\n");
    const period = days === 1 ? "today" : days === 7 ? "this week" : "this month";
    const more = total > 10 ? `\n…and ${total - 10} more.` : "";
    const text = `You have ${total} unread notification${total === 1 ? "" : "s"} from ${period}:\n\n${list}${more}\n\nOpen them: ${appOrigin()}/notifications\n\n—\nChange how often you get this in ${appOrigin()}/profile (Notifications → Digest frequency).`;
    try {
      const ok = await sendAccountEmail(
        p.id,
        p.email,
        `${brand()}: ${total} unread notification${total === 1 ? "" : "s"}`,
        text,
      );
      if (ok) sent++;
      else noSender++;
    } catch {
      failed++;
    }
  }
  return { sent, empty, noSender, failed };
}
