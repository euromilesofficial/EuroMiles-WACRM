/**
 * CMS/email AI builder — streaming endpoint. This is the real backend
 * useAiBuilder.js's `aiMessageUrl` calls (see MAILPURSE_CMS_CATALOG.md §2.1
 * for the exact contract this implements: SSE events, tool names, guardrail
 * constants — all ported to contract.ts/agent.ts already).
 *
 * POST /api/cms/builder-ai-message
 * Body: { workspaceId, mode: "page"|"email", operation: "page"|"section"|"iteration",
 *         prompt, currentDocument?, model?, stream? }
 * Auth: Bearer <supabase-access-token> in Authorization header.
 *
 * Mirrors the real conversation-stream.ts route's auth/response-stream
 * pattern (see src/routes/api/ai/conversation-stream.ts) rather than
 * inventing a new convention.
 */
import { createFileRoute } from "@tanstack/react-router";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { runAgent } from "@/features/cms/builder/ai-agent/agent";
import { formatSseEvent, type SseEvent } from "@/features/cms/builder/contract";
import { emptyDocument, type BuilderDocument } from "@/features/cms/builder/schema";
import { sbAny } from "@/lib/supabase/untyped";

const BodySchema = z.object({
  workspaceId: z.string().uuid(),
  pageId: z.string().uuid().optional(),
  mode: z.enum(["page", "email"]).default("page"),
  operation: z.enum(["page", "section", "iteration"]).default("page"),
  prompt: z.string().min(1).max(4000),
  currentDocument: z.unknown().optional(),
  model: z.string().optional(),
  stream: z.boolean().optional().default(true),
});

/**
 * Persists chat history (cms_ai_builder_messages, ports Mailpurse's
 * AiBuilderMessage — MAILPURSE_CMS_CATALOG.md §6). Best-effort: a history
 * write failure must never break the actual AI generation it's logging.
 */
async function persistAiBuilderMessages(
  supabase: SupabaseClient<Database>,
  body: z.infer<typeof BodySchema>,
  userId: string,
  events: SseEvent[],
): Promise<void> {
  if (!body.pageId) return;
  try {
    const admin = sbAny(supabase);
    const { data: page } = await admin.from("cms_pages").select("workspace_id").eq("id", body.pageId).maybeSingle();
    if (!page) return;

    const done = events.find((e) => e.event === "done");
    const error = events.find((e) => e.event === "error");
    const clarification = events.find((e) => e.event === "clarification");
    const lastSection = [...events].reverse().find((e) => e.event === "section_ready");
    const plan = [...events].reverse().find((e) => e.event === "plan");

    const summary =
      (clarification?.data.question as string | undefined) ??
      (error?.data.message as string | undefined) ??
      (done?.data.summary as string | undefined) ??
      "Done.";
    const type = clarification ? "clarification" : error ? "error" : "summary";

    await admin.from("cms_ai_builder_messages").insert([
      { workspace_id: page.workspace_id, page_id: body.pageId, role: "user", content: body.prompt, scope: body.operation, created_by: userId },
      {
        workspace_id: page.workspace_id,
        page_id: body.pageId,
        role: "assistant",
        type,
        content: summary,
        section: lastSection?.data.section ?? null,
        plan: plan?.data.plan ?? null,
        scope: body.operation,
        model: body.model ?? null,
        status: error ? "error" : "done",
        created_by: userId,
      },
    ]);
  } catch (err) {
    console.error("[builder-ai-message] failed to persist chat history:", (err as Error).message);
  }
}

export const Route = createFileRoute("/api/cms/builder-ai-message")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authHeader = request.headers.get("authorization") ?? "";
        if (!authHeader.startsWith("Bearer ")) {
          return new Response("Unauthorized", { status: 401 });
        }
        const token = authHeader.slice("Bearer ".length);

        const supabaseUrl = process.env.SUPABASE_URL;
        const supabaseKey = process.env.SUPABASE_PUBLISHABLE_KEY;
        const apiKey = process.env.GEMINI_API_KEY;
        if (!supabaseUrl || !supabaseKey) {
          return new Response("Server misconfigured", { status: 500 });
        }

        const supabase = createClient<Database>(supabaseUrl, supabaseKey, {
          auth: { persistSession: false, autoRefreshToken: false },
          global: { headers: { Authorization: `Bearer ${token}`, apikey: supabaseKey } },
        });
        const { data: userData, error: authError } = await supabase.auth.getUser(token);
        if (authError || !userData?.user) {
          return new Response("Unauthorized", { status: 401 });
        }

        let body: z.infer<typeof BodySchema>;
        try {
          body = BodySchema.parse(await request.json());
        } catch (err) {
          return new Response(`Invalid request: ${(err as Error).message}`, { status: 400 });
        }

        const { data: membership } = await supabase
          .from("workspace_members")
          .select("user_id")
          .eq("workspace_id", body.workspaceId)
          .eq("user_id", userData.user.id)
          .maybeSingle();
        if (!membership) {
          return new Response("Forbidden", { status: 403 });
        }

        if (!apiKey) {
          const placeholder: SseEvent[] = [
            { event: "agent.start", data: { operation: body.operation, mode: body.mode } },
            {
              event: "section_ready",
              data: {
                section: {
                  id: "sec_not_configured",
                  name: "AI Designer (Not configured)",
                  style: { backgroundType: "color", backgroundColor: "#fff7ed" },
                  columns: [
                    {
                      id: "col_not_configured",
                      spans: { base: 12 },
                      widgets: [
                        {
                          id: "w_not_configured",
                          type: "rich_text",
                          props: { text: "AI builder is not configured. Set GEMINI_API_KEY to enable it." },
                        },
                      ],
                    },
                  ],
                },
              },
            },
            { event: "done", data: { summary: "AI provider not configured." } },
          ];
          const encoder = new TextEncoder();
          const streamBody = placeholder.map(formatSseEvent).join("");
          return new Response(encoder.encode(streamBody), {
            headers: { "Content-Type": "text/event-stream", "X-Accel-Buffering": "no" },
          });
        }

        const currentDocument = (body.currentDocument as BuilderDocument) ?? emptyDocument();

        if (!body.stream) {
          const events: SseEvent[] = [];
          const result = await runAgent({
            apiKey,
            model: body.model,
            mode: body.mode,
            operation: body.operation,
            prompt: body.prompt,
            currentDocument,
            onEvent: (e) => events.push(e),
          });
          await persistAiBuilderMessages(supabase, body, userData.user.id, events);
          return Response.json({
            success: true,
            data: { operation: body.operation, events, result: result.document, rounds: result.rounds },
          });
        }

        const encoder = new TextEncoder();
        const capturedEvents: SseEvent[] = [];
        const stream = new ReadableStream<Uint8Array>({
          async start(controller) {
            controller.enqueue(encoder.encode(formatSseEvent({ event: "agent.start", data: { connected: true } })));
            try {
              await runAgent({
                apiKey,
                model: body.model,
                mode: body.mode,
                operation: body.operation,
                prompt: body.prompt,
                currentDocument,
                onEvent: (event) => {
                  capturedEvents.push(event);
                  if (request.signal.aborted) return;
                  controller.enqueue(encoder.encode(formatSseEvent(event)));
                },
              });
            } catch (err) {
              if (!request.signal.aborted) {
                const errorEvent: SseEvent = { event: "error", data: { message: (err as Error).message } };
                capturedEvents.push(errorEvent);
                controller.enqueue(encoder.encode(formatSseEvent(errorEvent)));
              }
            } finally {
              await persistAiBuilderMessages(supabase, body, userData.user.id, capturedEvents);
              controller.close();
            }
          },
        });

        return new Response(stream, {
          headers: { "Content-Type": "text/event-stream", "X-Accel-Buffering": "no" },
        });
      },
    },
  },
});
