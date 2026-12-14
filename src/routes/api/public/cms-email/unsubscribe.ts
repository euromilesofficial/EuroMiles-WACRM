/**
 * One-click unsubscribe — the {{unsubscribe_url}} merge tag every
 * newsletter template's footer already uses (merge-tags.ts), now pointing
 * somewhere real. The token is a cms_email_campaign_sends row's own id
 * (unguessable UUID, created once per recipient per campaign send in
 * campaigns.functions.ts's sendEmailCampaign) — no separate token scheme.
 *
 * Uses the admin client, same as cms-forms/submit.ts: whoever clicks this
 * link in their inbox is never a logged-in workspace member.
 */
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/cms-email/unsubscribe")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const token = url.searchParams.get("token");
        if (!token) return new Response("Missing token", { status: 400 });

        const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");

        const { data: send, error } = await supabaseAdmin
          .from("cms_email_campaign_sends")
          .select("contact_id")
          .eq("id", token)
          .maybeSingle();
        if (error || !send) {
          return new Response("Unknown unsubscribe link", { status: 404 });
        }

        await supabaseAdmin
          .from("contacts")
          .update({ email_unsubscribed: true, email_unsubscribed_at: new Date().toISOString() })
          .eq("id", send.contact_id);

        return new Response(
          `<!DOCTYPE html><html><head><meta charset="utf-8" /><title>Unsubscribed</title></head><body style="font-family:sans-serif;max-width:480px;margin:80px auto;text-align:center;color:#111827"><h1 style="font-size:20px">You've been unsubscribed</h1><p style="color:#6b7280">You won't receive any more emails from this list.</p></body></html>`,
          { headers: { "Content-Type": "text/html; charset=utf-8" } },
        );
      },
    },
  },
});
