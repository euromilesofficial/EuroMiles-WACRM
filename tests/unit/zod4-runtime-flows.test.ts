import { createHmac } from "node:crypto";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { leadCaptureSchema } from "@/lib/marketing/lead-capture";
import { upsertAIProviderInput } from "@/lib/ai/config.functions";
import {
  platformFieldErrors,
  validatePlatformSettingValue,
} from "@/lib/admin/platform-settings-validation";
import {
  currencyAmount,
  nonNegativeInt,
  positiveNumber,
} from "@/shared/forms/validation";
import { Route as QrWebhookRoute } from "@/routes/api/public/whatsapp/qr-webhook";
import { Route as BookingBookRoute } from "@/routes/api/public/booking/book";
import { Route as WidgetTrackRoute } from "@/routes/api/public/widget/track";

// Mock server-side DB helpers so HTTP route handlers execute end-to-end offline
const insertedQrDeliveries: Record<string, unknown>[] = [];
const updatedQrSessions: Record<string, unknown>[] = [];

vi.mock("@/lib/demo/admin-write-guard.server", () => ({
  supabaseAdmin: {
    from: (table: string) => ({
      insert: (row: Record<string, unknown>) => {
        if (table === "wa_qr_webhook_deliveries") {
          insertedQrDeliveries.push(row);
        }
        return {
          select: () => ({
            single: async () => ({ data: { id: "deliv_qr_001", ...row }, error: null }),
          }),
          then: (resolve: (v: unknown) => void) => resolve({ data: row, error: null }),
        };
      },
      select: () => ({
        eq: () => ({
          gte: async () => ({ count: 0, error: null }),
          maybeSingle: async () => ({ data: null, error: null }),
          eq: () => ({
            maybeSingle: async () => ({ data: null, error: null }),
          }),
        }),
      }),
      update: (patch: Record<string, unknown>) => ({
        eq: async (_col: string, id: string) => {
          if (table === "whatsapp_qr_sessions") {
            updatedQrSessions.push({ id, ...patch });
          }
          return { data: null, error: null };
        },
      }),
    }),
  },
}));

vi.mock("@/lib/widget/widget-runtime.server", () => ({
  checkWidgetRate: () => true,
  loadEmbeddableBot: async (id: string) =>
    id === "550e8400-e29b-41d4-a716-446655440000"
      ? { id, workspace_id: "11111111-1111-4111-8111-111111111111" }
      : null,
}));

vi.mock("@/lib/livechat/visitor-engine.server", () => ({
  upsertVisitor: async (v: Record<string, unknown>) => ({
    id: "vis_001",
    visits_count: 2,
    contact_id: null,
    ...v,
  }),
  recordEvent: async () => ({ ok: true }),
}));

vi.mock("@/lib/livechat/livechat-automation.server", () => ({
  dispatchLivechatAutomations: async () => undefined,
}));

describe("Zod v4 runtime validation & end-to-end flow verification", () => {
  beforeEach(() => {
    insertedQrDeliveries.length = 0;
    updatedQrSessions.length = 0;
    process.env.WA_QR_WEBHOOK_SECRET = "qr_whsec_unit_test_secret_999";
  });

  it("validates leadCaptureSchema (form submission, trim/lowercase, free-email refine, enum error, z.record utm, superRefine)", () => {
    // 1. Valid corporate lead with whitespace, mixed-case email, and UTM z.record(z.string(), z.string().max(200))
    const valid = leadCaptureSchema.safeParse({
      fullName: "  Ada Lovelace  ",
      workEmail: "  Ada.Lovelace@EuroMiles.com  ",
      companySize: "51-200",
      contactMethod: "whatsapp",
      whatsappNumber: "+44 7700 900123",
      utm: { utm_source: "linkedin", utm_campaign: "q4_launch" },
    });

    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.fullName).toBe("Ada Lovelace");
      expect(valid.data.workEmail).toBe("ada.lovelace@euromiles.com");
      expect(valid.data.companySize).toBe("51-200");
      expect(valid.data.utm).toEqual({ utm_source: "linkedin", utm_campaign: "q4_launch" });
    }

    // 2. Field-level errors: free email domain + invalid companySize enum + oversized UTM value
    const invalidFields = leadCaptureSchema.safeParse({
      fullName: "Ada Lovelace",
      workEmail: "ada@gmail.com",
      companySize: "invalid-bucket",
      contactMethod: "email",
      utm: { utm_source: "x".repeat(205) },
    });

    expect(invalidFields.success).toBe(false);
    if (!invalidFields.success) {
      const byPath = Object.fromEntries(
        invalidFields.error.issues.map((iss) => [iss.path.join("."), iss.message]),
      );
      expect(byPath["workEmail"]).toBe("Please use your work email address");
      expect(byPath["companySize"]).toBe("Select your company size");
      expect(byPath["utm.utm_source"]).toBeDefined();
    }

    // 3. Object-level .superRefine() when all base fields pass: WhatsApp contactMethod with short number
    const invalidSuperRefine = leadCaptureSchema.safeParse({
      fullName: "Ada Lovelace",
      workEmail: "ada@euromiles.com",
      companySize: "11-50",
      contactMethod: "whatsapp",
      whatsappNumber: "123",
    });

    expect(invalidSuperRefine.success).toBe(false);
    if (!invalidSuperRefine.success) {
      const byPath = Object.fromEntries(
        invalidSuperRefine.error.issues.map((iss) => [iss.path.join("."), iss.message]),
      );
      expect(byPath["whatsappNumber"]).toBe(
        "Enter a WhatsApp number in international format, e.g. +971 50 123 4567",
      );
    }
  });

  it("validates settings save schema upsertAIProviderInput (createServerFn validator with z.record + defaults)", () => {
    const validSave = upsertAIProviderInput.safeParse({
      kind: "gemini",
      name: "Primary Gemini",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta",
      apiKeySecretName: "GEMINI_API_KEY",
      config: { temperature: 0.2, extra_headers: { "x-region": "eu-west-1" } },
    });

    expect(validSave.success).toBe(true);
    if (validSave.success) {
      expect(validSave.data.enabled).toBe(true);
      expect(validSave.data.isDefault).toBe(false);
      expect(validSave.data.priority).toBe(100);
      expect(validSave.data.config).toEqual({
        temperature: 0.2,
        extra_headers: { "x-region": "eu-west-1" },
      });
    }

    // Passing non-object (array) to migrated z.record(z.string(), z.unknown()) must fail cleanly
    const badConfig = upsertAIProviderInput.safeParse({
      kind: "openai",
      name: "Bad Config",
      baseUrl: "not-a-url",
      config: ["not", "a", "record"],
    });

    expect(badConfig.success).toBe(false);
    if (!badConfig.success) {
      const paths = badConfig.error.issues.map((i) => i.path.join("."));
      expect(paths).toContain("baseUrl");
      expect(paths).toContain("config");
    }

    // Platform settings save validation (.superRefine)
    const validAnalytics = validatePlatformSettingValue("analytics", {
      provider: "plausible",
      key: "euromilescrm.com",
      require_consent: true,
    });
    expect(validAnalytics.provider).toBe("plausible");

    const analyticsErrs = platformFieldErrors("analytics", {
      provider: "ga4",
      key: "wrong-id",
    });
    expect(analyticsErrs).toEqual({ key: "Measurement ID looks like G-XXXXXXXXXX" });
  });

  it("executes public API routes (booking/book & widget/track) with migrated z.record schemas end-to-end", async () => {
    const bookPost = (BookingBookRoute as any).options.server.handlers.POST as (ctx: {
      request: Request;
    }) => Promise<Response>;

    // 1. Invalid booking request -> 400 invalid_body with Zod issues array
    const badBookRes = await bookPost({
      request: new Request("http://localhost/api/public/booking/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_name: "",
          customer_email: "not-an-email",
          start_at: "bad-date",
          end_at: "2026-12-01T10:30:00Z",
          answers: "not-a-record",
        }),
      }),
    });
    const badBookJson = await badBookRes.json();
    expect(badBookRes.status).toBe(400);
    expect(badBookJson.error).toBe("invalid_body");
    expect(Array.isArray(badBookJson.issues)).toBe(true);
    expect(badBookJson.issues.length).toBeGreaterThanOrEqual(3);

    // 2. Valid booking payload passes Zod v4 validation and reaches event_type DB lookup (404 not_found since mock DB is empty)
    const validBookRes = await bookPost({
      request: new Request("http://localhost/api/public/booking/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: "demo-call-30m",
          customer_name: "Grace Hopper",
          customer_email: "grace@euromiles.com",
          start_at: "2026-12-01T10:00:00Z",
          end_at: "2026-12-01T10:30:00Z",
          answers: { company: "EuroMiles", seats: 25 },
        }),
      }),
    });
    const validBookJson = await validBookRes.json();
    expect(validBookRes.status).toBe(404);
    expect(validBookJson).toEqual({ error: "not_found" });

    // 3. Public widget track route with z.record(z.string(), z.unknown()) properties -> 200 OK
    const trackPost = (WidgetTrackRoute as any).options.server.handlers.POST as (ctx: {
      request: Request;
    }) => Promise<Response>;

    const trackRes = await trackPost({
      request: new Request("http://localhost/api/public/widget/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chatbotId: "550e8400-e29b-41d4-a716-446655440000",
          visitorKey: "vis_key_abcdef12345",
          event: "custom",
          eventName: "pricing_cta_clicked",
          properties: { plan: "enterprise", annual: true },
        }),
      }),
    });
    const trackJson = await trackRes.json();
    expect(trackRes.status).toBe(200);
    expect(trackJson).toEqual({
      visitorId: "vis_001",
      returning: true,
      knownContact: false,
    });
  });

  it("executes inbound HMAC-verified webhook handler (/api/public/whatsapp/qr-webhook) end-to-end", async () => {
    const qrPost = (QrWebhookRoute as any).options.server.handlers.POST as (ctx: {
      request: Request;
    }) => Promise<Response>;

    const secret = process.env.WA_QR_WEBHOOK_SECRET!;
    const nowSec = String(Math.floor(Date.now() / 1000));
    const rawBody = JSON.stringify({
      session_id: "sess_01",
      workspace_id: "11111111-1111-4111-8111-111111111111",
      event_type: "session.qr_updated",
      data: { qr_expires_at: "2026-11-28T18:00:00.000Z" },
    });
    const validSig =
      "sha256=" + createHmac("sha256", secret).update(`${nowSec}.${rawBody}`).digest("hex");

    // 1. Tampered signature -> 401 Invalid signature
    const tamperedRes = await qrPost({
      request: new Request("http://localhost/api/public/whatsapp/qr-webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-EuroMiles-CRM-Timestamp": nowSec,
          "X-EuroMiles-CRM-Signature": "sha256=" + "0".repeat(64),
          "X-EuroMiles-CRM-Event-Id": "evt_tampered_1",
        },
        body: rawBody,
      }),
    });
    const tamperedJson = await tamperedRes.json();
    expect(tamperedRes.status).toBe(401);
    expect(tamperedJson).toEqual({ error: "Invalid signature" });

    // 2. Valid HMAC signature + fresh timestamp -> 200 OK + session state updated
    const okRes = await qrPost({
      request: new Request("http://localhost/api/public/whatsapp/qr-webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-EuroMiles-CRM-Timestamp": nowSec,
          "X-EuroMiles-CRM-Signature": validSig,
          "X-EuroMiles-CRM-Event-Id": "evt_valid_1",
        },
        body: rawBody,
      }),
    });
    const okJson = await okRes.json();
    expect(okRes.status).toBe(200);
    expect(okJson).toEqual({ ok: true });
    expect(insertedQrDeliveries).toHaveLength(1);
    expect(updatedQrSessions).toHaveLength(1);
    expect(updatedQrSessions[0]?.status).toBe("awaiting_scan");
  });

  it("validates shared form primitives (positiveNumber, nonNegativeInt, currencyAmount) custom error copy under Zod v4", () => {
    const posInvalid = positiveNumber("Seats").safeParse("not-a-number");
    expect(posInvalid.success).toBe(false);
    if (!posInvalid.success) {
      expect(posInvalid.error.issues[0]?.message).toBe("Seats must be a number");
    }
    expect(positiveNumber("Seats").safeParse("12")).toEqual({ success: true, data: 12 });

    const intInvalid = nonNegativeInt("Quantity").safeParse("abc");
    expect(intInvalid.success).toBe(false);
    if (!intInvalid.success) {
      expect(intInvalid.error.issues[0]?.message).toBe("Quantity must be a number");
    }
    expect(nonNegativeInt("Quantity").safeParse("0")).toEqual({ success: true, data: 0 });

    const amtInvalid = currencyAmount.safeParse("xyz");
    expect(amtInvalid.success).toBe(false);
    if (!amtInvalid.success) {
      expect(amtInvalid.error.issues[0]?.message).toBe("Enter an amount");
    }
    expect(currencyAmount.safeParse("499.95")).toEqual({ success: true, data: 499.95 });
  });
});
