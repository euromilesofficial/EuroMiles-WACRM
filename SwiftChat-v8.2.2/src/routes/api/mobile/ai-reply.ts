/**
 * Mobile AI reply suggestion endpoint.
 * The mobile app POSTs { conversation_id }; the server loads recent messages,
 * runs the shared AI Provider Engine, and returns a suggested reply.
 * Bearer auth is required so RLS scopes the read to the current agent.
 */
import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { runChat, resolveDefaultModel } from "@/lib/ai/complete.functions";
import { getPlatformBranding } from "@/lib/admin/platform-branding.functions";
import { toWhatsAppBold } from "@/lib/ai/whatsapp-format";

export const Route = createFileRoute("/api/mobile/ai-reply")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = request.headers.get("authorization") ?? request.headers.get("Authorization");
        if (!auth?.toLowerCase().startsWith("bearer ")) {
          return new Response("Unauthorized", { status: 401 });
        }
        const token = auth.slice(7);
        const body = (await request.json().catch(() => ({}))) as {
          conversation_id?: string;
          action?:
            "generate" | "shorten" | "expand" | "rephrase" | "fix_grammar" | "translate" | "custom";
          tone?: "default" | "friendly" | "professional" | "empathetic" | "concise";
          editMode?: "default" | "shorten" | "expand" | "rephrase" | "fix_grammar";
          language?: string;
          customInstruction?: string;
          draft?: string;
        };
        if (!body.conversation_id) return new Response("conversation_id required", { status: 400 });

        const supabase = createClient<Database>(
          process.env.SUPABASE_URL!,
          process.env.SUPABASE_PUBLISHABLE_KEY!,
          {
            auth: { persistSession: false, autoRefreshToken: false },
            global: { headers: { Authorization: `Bearer ${token}` } },
          },
        );

        const { data: convo, error: cErr } = await supabase
          .from("conversations")
          .select("id, workspace_id")
          .eq("id", body.conversation_id)
          .maybeSingle();
        if (cErr || !convo) return new Response("Conversation not found", { status: 404 });

        // messages has no sender_type column: direction says who wrote it.
        const { data: msgs } = await supabase
          .from("messages")
          .select("direction, body, created_at")
          .eq("conversation_id", body.conversation_id)
          .eq("is_internal", false)
          .is("deleted_at", null)
          .not("body", "is", null)
          .order("created_at", { ascending: false })
          .limit(15);

        const transcript = (msgs ?? [])
          .reverse()
          .map(
            (m: { direction?: string | null; body?: string | null }) =>
              `${m.direction === "outbound" ? "Agent" : "Customer"}: ${m.body ?? ""}`,
          )
          .join("\n");

        const toneMap: Record<string, string> = {
          friendly: "Use a warm, friendly tone.",
          professional: "Use a polite, professional tone.",
          empathetic: "Use an empathetic, understanding tone.",
          concise: "Keep the reply brief and to the point.",
        };
        const editMap: Record<string, string> = {
          shorten: "Make the reply shorter and more concise while keeping the core meaning.",
          expand: "Expand the reply with helpful, clear details.",
          rephrase: "Rephrase the reply naturally for better clarity and flow.",
          fix_grammar: "Fix any spelling, grammar, or punctuation issues without changing meaning.",
        };
        const action = body.action ?? "generate";
        const toneNote = body.tone && body.tone !== "default" ? (toneMap[body.tone] ?? "") : "";
        const styleKey =
          body.editMode && body.editMode !== "default"
            ? body.editMode
            : action !== "generate" && action !== "translate" && action !== "custom"
              ? action
              : "";
        const styleNote = styleKey ? (editMap[styleKey] ?? "") : "";
        const draftText = body.draft?.trim() ?? "";

        let userPrompt = `Conversation so far:\n${transcript}\n\nDraft the next agent reply.`;
        if (action === "translate") {
          const targetLang = body.language?.trim() || "English";
          userPrompt = draftText
            ? `Translate the following agent reply into ${targetLang}. Keep the meaning and WhatsApp formatting intact:\n\n${draftText}`
            : `Conversation so far:\n${transcript}\n\nDraft the next agent reply in ${targetLang}.`;
        } else if (action === "custom" && body.customInstruction?.trim()) {
          userPrompt = draftText
            ? `Conversation so far:\n${transcript}\n\nCurrent draft:\n${draftText}\n\nInstruction: ${body.customInstruction.trim()}`
            : `Conversation so far:\n${transcript}\n\nInstruction: ${body.customInstruction.trim()}\n\nDraft the agent reply following this instruction.`;
        } else if (draftText && styleNote) {
          userPrompt = `Conversation so far:\n${transcript}\n\nCurrent draft:\n${draftText}\n\n${styleNote}`;
        }

        const guidance = [toneNote, styleNote].filter(Boolean).join(" ");

        try {
          const { platformName } = await getPlatformBranding();
          const workspaceId = (convo as { workspace_id: string }).workspace_id;
          const { data: claims } = await supabase.auth.getClaims(token);
          const res = await runChat({
            workspaceId,
            userId: claims?.claims?.sub,
            feature: "mobile_reply_suggest",
            request: {
              // 'auto' is not a real model id; use the workspace default like the web features do.
              model: await resolveDefaultModel(workspaceId),
              messages: [
                {
                  role: "system",
                  content: `You are a helpful support agent replying inside ${platformName}. Never invent facts. Formatting is WhatsApp-style: bold is a SINGLE asterisk on each side (*bold*), never double asterisks (**bold**). No markdown headings.${guidance ? ` ${guidance}` : ""}`,
                },
                { role: "user", content: userPrompt },
              ],
            },
          });
          return Response.json({ suggestion: toWhatsAppBold(res.content ?? "") });
        } catch (e: unknown) {
          console.error("[mobile/ai-reply]", e);
          const msg = e instanceof Error ? e.message : "AI failed";
          return new Response(msg, { status: 500 });
        }
      },
    },
  },
});
