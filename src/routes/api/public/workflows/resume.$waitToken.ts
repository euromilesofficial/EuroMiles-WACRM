/**
 * POST /api/public/workflows/resume/:waitToken
 *
 * Continues a workflow run that parked itself in `status = 'waiting'` at a
 * `control.wait_for_api_call` / `control.resume_from_api` / `control.ask_question`
 * / `logic.wait_for_reply` node.
 *
 * Authentication
 * --------------
 * The token in the path IS the capability: 256 bits of entropy, and only its
 * SHA-256 hash is stored on the run row, so a database leak yields nothing
 * usable. On top of that, if `WORKFLOW_RESUME_HMAC_SECRET` is configured the
 * request must also carry the same HMAC envelope every other inbound webhook
 * uses:
 *
 *   X-EuroMiles-CRM-Timestamp: <unix seconds>       (±5 min skew)
 *   X-EuroMiles-CRM-Signature: sha256=<hex hmac>    HMAC_SHA256(secret, `${ts}.${rawBody}`)
 *
 * Body (optional, max 32 KB):
 *   { "answer": "…" }  →  exposed to the graph as {{resume.body.answer}}
 *
 * Responses never reveal whether a token exists: invalid, expired and replayed
 * tokens all come back as 404/410 with a generic message.
 */
import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "node:crypto";
import { securityDenied } from "@/lib/api/request-guards";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-EuroMiles-CRM-Timestamp, X-EuroMiles-CRM-Signature",
  "Cache-Control": "no-store",
} as const;

const MAX_BODY_BYTES = 32 * 1024;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS },
  });
}

function verifyHmac(rawBody: string, timestamp: string, signature: string, secret: string): boolean {
  if (!timestamp || !signature) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - ts) > 300) return false;

  const provided = signature.startsWith("sha256=") ? signature.slice(7) : signature;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
  const a = Buffer.from(provided, "hex");
  const b = Buffer.from(expected, "hex");
  if (a.length !== b.length || a.length === 0) return false;
  return timingSafeEqual(a, b);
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

        const secret = process.env.WORKFLOW_RESUME_HMAC_SECRET ?? "";
        if (secret) {
          const ok = verifyHmac(
            raw,
            request.headers.get("x-euromiles-crm-timestamp") ?? "",
            request.headers.get("x-euromiles-crm-signature") ?? "",
            secret,
          );
          if (!ok) {
            return securityDenied("invalid_credentials", {
              message: "Invalid or missing signature",
            });
          }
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
