/**
 * Mobile outbound delivery endpoint.
 * The mobile app inserts the outbound `messages` row itself (RLS-scoped, same
 * shape as the web composer), then POSTs { message_id } here so the server
 * delivers it to the external channel exactly like the web Inbox does via
 * `deliverOutboundMessage`. Bearer auth is required; the RLS read below makes
 * sure the caller can actually see the message before anything is sent.
 */
import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export const Route = createFileRoute("/api/mobile/send")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = request.headers.get("authorization") ?? "";
        if (!auth.toLowerCase().startsWith("bearer ")) return json({ error: "Unauthorized" }, 401);
        const token = auth.slice(7);

        const body = (await request.json().catch(() => ({}))) as { message_id?: string };
        if (!body.message_id || !UUID_RE.test(body.message_id)) {
          return json({ error: "message_id required" }, 400);
        }

        const supabase = createClient<Database>(
          process.env.SUPABASE_URL!,
          process.env.SUPABASE_PUBLISHABLE_KEY!,
          {
            auth: { persistSession: false, autoRefreshToken: false },
            global: { headers: { Authorization: `Bearer ${token}` } },
          },
        );

        const { data: claims, error: authErr } = await supabase.auth.getClaims(token);
        const userId = claims?.claims?.sub;
        if (authErr || !userId) return json({ error: "Unauthorized" }, 401);

        const { data: visible, error } = await supabase
          .from("messages")
          .select("id")
          .eq("id", body.message_id)
          .maybeSingle();
        if (error) return json({ error: error.message }, 500);
        if (!visible) return json({ error: "Message not found" }, 404);

        const { deliverInboxMessage } = await import("@/lib/inbox/outbound.server");
        const result = await deliverInboxMessage({ messageId: body.message_id, userId });
        return json(result);
      },
    },
  },
});
