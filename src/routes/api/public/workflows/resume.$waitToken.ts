/**
 * POST /api/public/workflows/resume/:waitToken
 *
 * Continues a workflow run that parked itself in `status = 'waiting'` at a
 * `control.wait_for_api_call` / `control.resume_from_api` node.
 *
 * Authentication
 * --------------
 * The token is the capability and the only one. It is a stateless HMAC
 * (`v1.<claims>.<sig>`, signed with `WORKFLOW_RESUME_HMAC_SECRET`) carrying the
 * run id and an expiry, so there is nothing stored to leak and the signature is
 * checked before the database is touched. No extra request-signature envelope is
 * required — the whole point is that the URL can be handed to a third-party
 * system that holds no shared secret.
 *
 * The token does not leak either: forged, malformed, expired and replayed
 * tokens all come back as generic 404/410/409 answers, and only `api_call`
 * waits are reachable from here at all (`reply`/`question` waits resume from
 * the inbound WhatsApp webhook).
 *
 * Body (optional, max 32 KB):
 *   { "answer": "…" }  →  exposed to the graph as {{resume.body.answer}}
 */
import { createFileRoute } from "@tanstack/react-router";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control": "no-store",
} as const;

const MAX_BODY_BYTES = 32 * 1024;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS },
  });
}

export const Route = createFileRoute("/api/public/workflows/resume/$waitToken")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),

      POST: async ({ request, params }) => {
        const raw = await request.text();
        if (raw.length > MAX_BODY_BYTES) {
          return json({ error: "payload_too_large" }, 413);
        }

        let body: Record<string, unknown> = {};
        if (raw.trim()) {
          try {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
              body = parsed as Record<string, unknown>;
            } else {
              body = { value: parsed };
            }
          } catch {
            return json({ error: "invalid_json" }, 400);
          }
        }

        try {
          const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
          const { resumeRunByToken } = await import("@/lib/workflows/resume.server");
          const outcome = await resumeRunByToken(supabaseAdmin as never, params.waitToken, body);

          if (outcome.ok) {
            return json({ ok: true, run_id: outcome.runId, status: outcome.status });
          }
          switch (outcome.code) {
            case "not_found":
            case "invalid_token":
              return json({ error: "not_found" }, 404);
            case "expired":
              return json({ error: "expired" }, 410);
            case "already_resumed":
              return json({ error: "not_waiting" }, 409);
            default:
              // "Resume tokens are not configured" is a deploy problem, not a
              // caller problem — say so plainly instead of a generic 500.
              if (outcome.message.includes("WORKFLOW_RESUME_HMAC_SECRET")) {
                return json({ error: "resume_not_configured" }, 503);
              }
              return json({ error: "resume_failed" }, 500);
          }
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          return json({ error: "resume_failed", message }, 500);
        }
      },
    },
  },
});
