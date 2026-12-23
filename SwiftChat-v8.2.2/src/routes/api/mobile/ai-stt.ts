/**
 * Mobile speech-to-text proxy. Accepts multipart audio and transcribes it via
 * the workspace's configured multimodal AI model (`runChat`).
 * POST /api/mobile/ai-stt (multipart: file, workspace_id?)
 */
import { createFileRoute } from "@tanstack/react-router";
import { authenticateMobileRequest } from "@/lib/api/mobile-auth.server";
import { resolveDefaultModel, runChat } from "@/lib/ai/complete.functions";

export const Route = createFileRoute("/api/mobile/ai-stt")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authed = await authenticateMobileRequest(request);
        if ("response" in authed) return authed.response;
        const { userId, supabase } = authed.auth;

        const form = await request.formData().catch(() => null);
        const file = form?.get("file");
        if (!file || !(file instanceof Blob)) {
          return Response.json({ error: "Audio file is required." }, { status: 400 });
        }

        let workspaceId = String(form?.get("workspace_id") ?? "").trim();
        if (!workspaceId) {
          const { data: member } = await supabase
            .from("workspace_members")
            .select("workspace_id")
            .eq("user_id", userId)
            .limit(1)
            .maybeSingle();
          workspaceId = (member as { workspace_id?: string } | null)?.workspace_id ?? "";
        }
        if (!workspaceId) {
          return Response.json({ error: "No active workspace found." }, { status: 400 });
        }

        try {
          const buf = Buffer.from(await file.arrayBuffer());
          const mimeType = file.type || "audio/mp4";
          const filename =
            typeof (file as File).name === "string" && (file as File).name
              ? (file as File).name
              : "voice.m4a";

          const res = await runChat({
            workspaceId,
            userId,
            feature: "mobile_stt",
            request: {
              model: await resolveDefaultModel(workspaceId),
              messages: [
                {
                  role: "system",
                  content:
                    "Transcribe the user's spoken audio accurately into plain text. Return only the transcribed words with no commentary or quotes.",
                },
                {
                  role: "user",
                  content: [
                    {
                      type: "audio",
                      mimeType,
                      dataBase64: buf.toString("base64"),
                      filename,
                    },
                    { type: "text", text: "Transcribe this voice recording." },
                  ],
                },
              ],
            },
          });

          return Response.json({ text: (res.content ?? "").trim() });
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : "Transcription failed.";
          return Response.json({ error: msg }, { status: 500 });
        }
      },
    },
  },
});
