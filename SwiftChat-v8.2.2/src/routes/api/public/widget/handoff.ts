/**
 * Public widget handoff follow-up endpoint.
 *
 * Allows a queued visitor (verified by HMAC `visitorToken`) to:
 *  - `remind`: nudge workspace agents again via in-app notification + inbox note
 *  - `leave_contact`: submit/update fallback email, phone, or callback note while waiting
 */
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import {
  checkWidgetRate,
  saveWidgetHandoffContact,
  triggerWidgetHandoffReminder,
  verifyVisitor,
} from "@/lib/widget/widget-runtime.server";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS },
  });
}

const BodySchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("remind"),
    sessionId: z.string().uuid(),
    visitorToken: z.string().min(10).max(200),
    note: z.string().trim().max(400).optional(),
  }),
  z.object({
    action: z.literal("leave_contact"),
    sessionId: z.string().uuid(),
    visitorToken: z.string().min(10).max(200),
    email: z.string().trim().email().max(255).optional().or(z.literal("")),
    phone: z.string().trim().max(32).optional().or(z.literal("")),
    note: z.string().trim().max(600).optional(),
  }),
]);

export const Route = createFileRoute("/api/public/widget/handoff")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),

      POST: async ({ request }) => {
        let raw: unknown;
        try {
          raw = await request.json();
        } catch {
          return json(400, { error: "Invalid JSON" });
        }

        const parsed = BodySchema.safeParse(raw);
        if (!parsed.success) {
          return json(400, { error: parsed.error.issues[0]?.message ?? "Invalid input" });
        }

        const { sessionId, visitorToken } = parsed.data;
        const ip =
          request.headers.get("cf-connecting-ip") ??
          request.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
          "unknown";
        if (!checkWidgetRate(`handoff:${sessionId}:${ip}`, 8)) {
          return json(429, { error: "Please wait a moment before sending another update." });
        }
        if (!verifyVisitor(sessionId, visitorToken)) {
          return json(401, { error: "Invalid session" });
        }

        if (parsed.data.action === "remind") {
          const result = await triggerWidgetHandoffReminder({
            sessionId,
            note: parsed.data.note,
          });
          if (!result.ok) {
            return json(result.status ?? 400, {
              error: result.error,
              retryAfterSeconds: result.retryAfterSeconds ?? 0,
            });
          }
          return json(200, result);
        }

        const saved = await saveWidgetHandoffContact({
          sessionId,
          email: parsed.data.email || undefined,
          phone: parsed.data.phone || undefined,
          note: parsed.data.note,
        });
        if (!saved.ok) return json(400, { error: saved.error });
        return json(200, saved);
      },
    },
  },
});
