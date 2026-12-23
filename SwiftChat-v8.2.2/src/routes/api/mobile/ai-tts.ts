/**
 * Mobile text-to-speech endpoint powered by Azure Neural Speech REST API.
 * POST /api/mobile/ai-tts  { text, voice?, lang? }
 *
 * Returns { audio_base64, mime: "audio/mpeg" } so the native app can play
 * neural voice replies directly without exposing AZURE_SPEECH_KEY.
 */
import { createFileRoute } from "@tanstack/react-router";
import { authenticateMobileRequest } from "@/lib/api/mobile-auth.server";
import { NEURAL_VOICE_BY_TARGET } from "@/lib/calls/translated-call";

const OPENAI_VOICE_MAP: Record<string, string> = {
  alloy: "en-US-JennyNeural",
  aria: "en-US-AriaNeural",
  echo: "en-US-GuyNeural",
  fable: "en-GB-SoniaNeural",
  onyx: "en-US-DavisNeural",
  nova: "en-US-EmmaMultilingualNeural",
  shimmer: "en-US-AvaMultilingualNeural",
};

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function resolveNeuralVoice(voice?: unknown, lang?: unknown): string {
  if (typeof voice === "string" && voice.trim()) {
    const v = voice.trim();
    if (v.includes("-") && v.endsWith("Neural")) return v;
    if (OPENAI_VOICE_MAP[v.toLowerCase()]) return OPENAI_VOICE_MAP[v.toLowerCase()]!;
  }
  if (typeof lang === "string" && lang.trim()) {
    const base = lang.trim().toLowerCase().split("-")[0]!;
    if (NEURAL_VOICE_BY_TARGET[base]) return NEURAL_VOICE_BY_TARGET[base]!;
  }
  return "en-US-JennyNeural";
}

export const Route = createFileRoute("/api/mobile/ai-tts")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authed = await authenticateMobileRequest(request);
        if ("response" in authed) return authed.response;

        const key = process.env.AZURE_SPEECH_KEY?.trim();
        const region = process.env.AZURE_SPEECH_REGION?.trim();
        if (!key || !region) {
          return Response.json(
            {
              error:
                "Text-to-speech is not configured on this server (missing Azure Speech credentials).",
            },
            { status: 501 },
          );
        }

        const body = (await request.json().catch(() => null)) as {
          text?: unknown;
          voice?: unknown;
          lang?: unknown;
        } | null;
        const text = typeof body?.text === "string" ? body.text.trim() : "";
        if (!text) {
          return Response.json({ error: "Text is required." }, { status: 400 });
        }

        const clipped = text.slice(0, 3000);
        const voiceName = resolveNeuralVoice(body?.voice, body?.lang);
        const xmlLang = voiceName.split("-").slice(0, 2).join("-") || "en-US";
        const ssml = `<speak version="1.0" xml:lang="${escapeXml(xmlLang)}"><voice name="${escapeXml(voiceName)}">${escapeXml(clipped)}</voice></speak>`;

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 15_000);
        try {
          const res = await fetch(
            `https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`,
            {
              method: "POST",
              headers: {
                "Ocp-Apim-Subscription-Key": key,
                "Content-Type": "application/ssml+xml",
                "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
                "User-Agent": "SwiftChat-Mobile-TTS",
              },
              body: ssml,
              signal: controller.signal,
            },
          );

          if (!res.ok) {
            const detail = (await res.text().catch(() => "")).slice(0, 200);
            return Response.json(
              { error: `TTS provider failed (${res.status})${detail ? `: ${detail}` : ""}` },
              { status: 502 },
            );
          }

          const audioBuf = Buffer.from(await res.arrayBuffer());
          return Response.json({
            audio_base64: audioBuf.toString("base64"),
            mime: "audio/mpeg",
          });
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : "Text-to-speech request failed.";
          return Response.json({ error: msg }, { status: 502 });
        } finally {
          clearTimeout(timer);
        }
      },
    },
  },
});
