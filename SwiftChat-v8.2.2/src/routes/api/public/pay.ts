/**
 * Public payment link endpoint — `/api/public/pay`
 *
 * GET  /api/public/pay?token=...
 * POST /api/public/pay  { token, action: "start" | "confirm" | "verify_stripe", origin?, session_id? }
 *
 * Powers `/pay/$token` safely without exposing customer PII. When a linked
 * `booking_appointments` row exists in `metadata.appointment_id`, completing
 * payment automatically marks the appointment paid + confirmed and triggers
 * booking confirmation notifications + reminders.
 */
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { sbAny } from "@/lib/supabase/untyped";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const postSchema = z.object({
  token: z.string().min(8),
  action: z.enum(["start", "confirm", "verify_stripe"]).default("confirm"),
  origin: z.string().optional(),
  session_id: z.string().optional(),
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS },
  });
}

type PaymentLinkRow = {
  id: string;
  workspace_id: string;
  token: string;
  provider: string;
  provider_reference: string | null;
  amount: number;
  currency: string;
  description: string | null;
  status: string;
  url: string | null;
  expires_at: string | null;
  paid_at: string | null;
  paid_amount: number | null;
  metadata: Record<string, unknown> | null;
  customer_email: string | null;
  customer_name: string | null;
};

function sanitizePublicLink(link: PaymentLinkRow, stripeConfigured: boolean) {
  const meta = link.metadata && typeof link.metadata === "object" ? link.metadata : {};
  return {
    token: link.token,
    provider: link.provider,
    amount: Number(link.amount),
    currency: link.currency,
    description: link.description,
    status: link.status,
    expires_at: link.expires_at,
    paid_at: link.paid_at,
    hosted_url: link.url,
    instructions: typeof meta.instructions === "string" ? meta.instructions : null,
    appointment_manage_token: typeof meta.manage_token === "string" ? meta.manage_token : null,
    booking_slug: typeof meta.booking_slug === "string" ? meta.booking_slug : null,
    mode: link.provider === "stripe" && stripeConfigured ? "stripe_checkout" : "sandbox",
  };
}

async function markLinkAndAppointmentPaid(link: PaymentLinkRow, note: string) {
  const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
  const nowIso = new Date().toISOString();

  if (link.status !== "paid") {
    const { error: upErr } = await sbAny(supabaseAdmin)
      .from("commerce_payment_links")
      .update({
        status: "paid",
        paid_at: nowIso,
        paid_amount: Number(link.amount),
      })
      .eq("id", link.id);
    if (upErr) throw new Error(upErr.message);

    await sbAny(supabaseAdmin)
      .from("commerce_payment_link_events")
      .insert({
        workspace_id: link.workspace_id,
        payment_link_id: link.id,
        event_type: "paid",
        amount: Number(link.amount),
        currency: link.currency,
        metadata: { note, source: "public_pay" },
      });
  }

  const meta = link.metadata && typeof link.metadata === "object" ? link.metadata : {};
  const appointmentId = typeof meta.appointment_id === "string" ? meta.appointment_id : null;
  let manageToken = typeof meta.manage_token === "string" ? meta.manage_token : null;

  if (appointmentId) {
    const { data: appt } = await sbAny(supabaseAdmin)
      .from("booking_appointments")
      .select(
        "id, status, manage_token, start_at, end_at, location_kind, location_details, join_url, booking_event_types(name)",
      )
      .eq("id", appointmentId)
      .maybeSingle();

    if (appt) {
      const a = appt as {
        id: string;
        status: string;
        manage_token: string;
        start_at: string;
        end_at: string;
        location_kind: string | null;
        location_details: Record<string, unknown> | null;
        join_url: string | null;
        booking_event_types?: { name?: string | null } | null;
      };
      manageToken = a.manage_token || manageToken;
      const details =
        a.location_details && typeof a.location_details === "object" ? a.location_details : {};
      const prevPayment =
        details.payment && typeof details.payment === "object"
          ? (details.payment as Record<string, unknown>)
          : {};

      const wasPending = a.status === "pending";
      const nextStatus = wasPending || a.status === "confirmed" ? "confirmed" : a.status;

      await sbAny(supabaseAdmin)
        .from("booking_appointments")
        .update({
          status: nextStatus,
          location_details: {
            ...details,
            payment: {
              ...prevPayment,
              required: true,
              amount: Number(link.amount),
              currency: link.currency,
              status: "paid",
              paid_at: nowIso,
              payment_link_token: link.token,
            },
          },
        })
        .eq("id", a.id);

      let delivery: unknown = details.delivery ?? null;
      if (wasPending) {
        try {
          const { finalizeConfirmedBooking } = await import("@/lib/booking/confirm-booking.server");
          delivery = await finalizeConfirmedBooking(supabaseAdmin as never, a.id);
        } catch (err) {
          console.error("[pay] booking finalizeConfirmedBooking failed", err);
        }
      }

      return {
        paid_at: nowIso,
        manage_token: manageToken,
        appointment: {
          manage_token: manageToken,
          status: nextStatus,
          start_at: a.start_at,
          end_at: a.end_at,
          location_kind: a.location_kind,
          join_url: a.join_url,
          event_type_name: a.booking_event_types?.name ?? null,
          delivery,
        },
      };
    }
  }

  return { paid_at: nowIso, manage_token: manageToken, appointment: null };
}

export const Route = createFileRoute("/api/public/pay")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),

      GET: async ({ request }) => {
        const url = new URL(request.url);
        const token = url.searchParams.get("token");
        if (!token || token.length < 8) return json({ error: "invalid_token" }, 400);

        const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
        const { data: link, error } = await sbAny(supabaseAdmin)
          .from("commerce_payment_links")
          .select(
            "id, workspace_id, token, provider, provider_reference, amount, currency, description, status, url, expires_at, paid_at, paid_amount, metadata",
          )
          .eq("token", token)
          .maybeSingle();

        if (error) return json({ error: "query_failed" }, 500);
        if (!link) return json({ error: "not_found" }, 404);

        const stripeConfigured = Boolean(process.env.STRIPE_SECRET_KEY);
        const sanitized = sanitizePublicLink(link as PaymentLinkRow, stripeConfigured);
        const linkMeta =
          (link as PaymentLinkRow).metadata && typeof (link as PaymentLinkRow).metadata === "object"
            ? ((link as PaymentLinkRow).metadata as Record<string, unknown>)
            : {};
        let appointment: Record<string, unknown> | null = null;
        if (sanitized.status === "paid" && typeof linkMeta.appointment_id === "string") {
          const { data: apptRow } = await sbAny(supabaseAdmin)
            .from("booking_appointments")
            .select(
              "manage_token, status, start_at, end_at, location_kind, join_url, location_details, booking_event_types(name)",
            )
            .eq("id", linkMeta.appointment_id)
            .maybeSingle();
          if (apptRow) {
            const ar = apptRow as {
              manage_token: string;
              status: string;
              start_at: string;
              end_at: string;
              location_kind: string | null;
              join_url: string | null;
              location_details: Record<string, unknown> | null;
              booking_event_types?: { name?: string | null } | null;
            };
            appointment = {
              manage_token: ar.manage_token,
              status: ar.status,
              start_at: ar.start_at,
              end_at: ar.end_at,
              location_kind: ar.location_kind,
              join_url: ar.status === "pending" ? null : ar.join_url,
              event_type_name: ar.booking_event_types?.name ?? null,
              delivery: ar.location_details?.delivery ?? null,
            };
          }
        }
        return json({ link: sanitized, appointment });
      },

      POST: async ({ request }) => {
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return json({ error: "invalid_json" }, 400);
        }
        const parsed = postSchema.safeParse(body);
        if (!parsed.success) {
          return json({ error: "invalid_body", issues: parsed.error.issues }, 400);
        }

        const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
        const { data: linkRow, error } = await sbAny(supabaseAdmin)
          .from("commerce_payment_links")
          .select(
            "id, workspace_id, token, provider, provider_reference, amount, currency, description, status, url, expires_at, paid_at, paid_amount, metadata, customer_email, customer_name",
          )
          .eq("token", parsed.data.token)
          .maybeSingle();

        if (error) return json({ error: "query_failed" }, 500);
        if (!linkRow) return json({ error: "not_found" }, 404);
        const link = linkRow as PaymentLinkRow;

        if (link.status === "cancelled" || link.status === "expired") {
          return json({ error: "link_unavailable", status: link.status }, 409);
        }

        if (
          link.expires_at &&
          new Date(link.expires_at).getTime() < Date.now() &&
          link.status !== "paid"
        ) {
          return json({ error: "link_expired" }, 410);
        }

        const stripeKey = process.env.STRIPE_SECRET_KEY;

        if (parsed.data.action === "verify_stripe" && parsed.data.session_id) {
          if (!stripeKey) return json({ error: "stripe_not_configured" }, 400);
          const sRes = await fetch(
            `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(parsed.data.session_id)}`,
            { headers: { Authorization: `Bearer ${stripeKey}` } },
          );
          if (!sRes.ok) return json({ error: "stripe_verify_failed" }, 502);
          const session = (await sRes.json()) as { payment_status?: string; status?: string };
          if (session.payment_status === "paid") {
            const out = await markLinkAndAppointmentPaid(
              link,
              `Stripe Checkout ${parsed.data.session_id}`,
            );
            return json({ ok: true, status: "paid", ...out });
          }
          return json({ ok: false, status: link.status, payment_status: session.payment_status });
        }

        if (link.status === "paid") {
          const out = await markLinkAndAppointmentPaid(link, "Already paid");
          return json({ ok: true, status: "paid", ...out });
        }

        if (parsed.data.action === "start" && link.provider === "stripe" && stripeKey) {
          const reqOrigin = parsed.data.origin || new URL(request.url).origin;
          const meta = link.metadata && typeof link.metadata === "object" ? link.metadata : {};
          const successUrl = `${reqOrigin}/pay/${link.token}?session_id={CHECKOUT_SESSION_ID}`;
          const cancelUrl = `${reqOrigin}/pay/${link.token}?cancelled=1`;
          const unitAmount = Math.round(Number(link.amount) * 100);
          const formParams = new URLSearchParams({
            mode: "payment",
            success_url: successUrl,
            cancel_url: cancelUrl,
            "line_items[0][price_data][currency]": link.currency.toLowerCase(),
            "line_items[0][price_data][unit_amount]": String(unitAmount),
            "line_items[0][price_data][product_data][name]":
              link.description || "Appointment Booking",
            "line_items[0][quantity]": "1",
            "metadata[payment_link_token]": link.token,
          });
          if (link.customer_email) {
            formParams.set("customer_email", link.customer_email);
          }
          if (typeof meta.appointment_id === "string") {
            formParams.set("metadata[appointment_id]", meta.appointment_id);
          }

          const sRes = await fetch("https://api.stripe.com/v1/checkout/sessions", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${stripeKey}`,
              "Content-Type": "application/x-www-form-urlencoded",
            },
            body: formParams.toString(),
          });
          if (!sRes.ok) {
            const errTxt = await sRes.text();
            return json({ error: "stripe_session_failed", detail: errTxt }, 502);
          }
          const session = (await sRes.json()) as { id: string; url: string };
          await sbAny(supabaseAdmin)
            .from("commerce_payment_links")
            .update({ provider_reference: session.id, url: session.url })
            .eq("id", link.id);
          return json({ ok: true, redirectUrl: session.url });
        }

        // Sandbox / stub provider / direct confirm flow
        const out = await markLinkAndAppointmentPaid(
          link,
          `Confirmed via ${link.provider} checkout`,
        );
        return json({ ok: true, status: "paid", ...out });
      },
    },
  },
});
