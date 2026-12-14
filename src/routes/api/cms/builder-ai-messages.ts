/**
 * Chat-history read/clear for the AI page-builder — the backend
 * useAiBuilder.js's aiMessagesUrl already expects (GET returns
 * {messages: [...]} per MAILPURSE_CMS_CATALOG.md §6's AiBuilderMessage
 * shape). Messages are written by builder-ai-message.ts.
 *
 * GET    /api/cms/builder-ai-messages?pageId=<uuid>
 * DELETE /api/cms/builder-ai-messages?pageId=<uuid>
 * Auth: Bearer <supabase-access-token>, same pattern as builder-ai-message.ts.
 */
import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { sbAny } from "@/lib/supabase/untyped";

async function authenticate(request: Request) {
  const authHeader = request.headers.get("authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.slice("Bearer ".length);

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !supabaseKey) return null;

  const supabase = createClient<Database>(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}`, apikey: supabaseKey } },
  });
  const { data: userData, error } = await supabase.auth.getUser(token);
  if (error || !userData?.user) return null;
  return { supabase, userId: userData.user.id };
}

export const Route = createFileRoute("/api/cms/builder-ai-messages")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const auth = await authenticate(request);
        if (!auth) return new Response("Unauthorized", { status: 401 });

        const pageId = new URL(request.url).searchParams.get("pageId");
        if (!pageId) return Response.json({ messages: [] });

        const admin = sbAny(auth.supabase);
        const { data: messages, error } = await admin
          .from("cms_ai_builder_messages")
          .select("id, role, type, content, section, plan, scope, model, status, tokens, created_at")
          .eq("page_id", pageId)
          .order("created_at", { ascending: true });
        if (error) return new Response("Lookup failed", { status: 500 });
        return Response.json({ messages: messages ?? [] });
      },
      DELETE: async ({ request }) => {
        const auth = await authenticate(request);
        if (!auth) return new Response("Unauthorized", { status: 401 });

        const pageId = new URL(request.url).searchParams.get("pageId");
        if (!pageId) return new Response("Missing pageId", { status: 400 });

        const admin = sbAny(auth.supabase);
        const { error } = await admin.from("cms_ai_builder_messages").delete().eq("page_id", pageId);
        if (error) return new Response("Delete failed", { status: 500 });
        return Response.json({ success: true });
      },
    },
  },
});
