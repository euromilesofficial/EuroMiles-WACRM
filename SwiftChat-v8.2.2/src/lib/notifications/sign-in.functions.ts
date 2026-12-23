import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { sbAny } from "@/lib/supabase/untyped";

/**
 * Records this browser in public.sessions (Profile → Devices) and, when the
 * browser has never been seen for this user, sends the "Security alerts"
 * e-mail (notification_preferences.email_security). The very first sign-in of
 * an account is not alerted.
 */
export const registerSignInDevice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ device: z.string().max(60) }).parse(d))
  .handler(async ({ data, context }) => {
    const { getRequest } = await import("@tanstack/react-start/server");
    const req = getRequest();
    const ua = req?.headers.get("user-agent")?.slice(0, 500) ?? null;
    const ip =
      req?.headers.get("cf-connecting-ip") ??
      req?.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      null;
    const db = sbAny(context.supabase);
    const { data: rows } = await db
      .from("sessions")
      .select("id, user_agent, revoked_at")
      .eq("user_id", context.userId)
      .order("last_seen_at", { ascending: false })
      .limit(500);
    const list = (rows ?? []) as Array<{
      id: string;
      user_agent: string | null;
      revoked_at: string | null;
    }>;
    const now = new Date().toISOString();

    const active = list.find((r) => r.user_agent === ua && !r.revoked_at);
    if (active) {
      await db.from("sessions").update({ last_seen_at: now }).eq("id", active.id);
      return { isNew: false, alerted: false };
    }
    await db.from("sessions").insert({
      user_id: context.userId,
      device: data.device,
      user_agent: ua,
      ip_address: ip,
      last_seen_at: now,
    });
    // Seen before (signed out and back in) or first sign-in ever: no alert.
    const seenBefore = list.some((r) => r.user_agent === ua);
    if (seenBefore || list.length === 0) return { isNew: !seenBefore, alerted: false };
    const { sendSecuritySignInAlert } = await import("@/lib/notifications/delivery.server");
    const alerted = await sendSecuritySignInAlert(context.userId, {
      device: data.device,
      ip,
    }).catch(() => false);
    return { isNew: true, alerted };
  });
