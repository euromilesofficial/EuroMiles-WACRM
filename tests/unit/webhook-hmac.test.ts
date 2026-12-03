import { createHmac } from "node:crypto";
import { describe, it, expect, vi } from "vitest";
import {
  buildSignatureHeader,
  sendOneDelivery,
  type DeliveryRow,
  type EndpointRow,
} from "@/lib/webhooks/dispatch.server";
import { callWorker } from "@/lib/messaging/qr-worker.server";

describe("webhook HMAC signing & x-euromiles-crm-signature headers", () => {
  it("computes deterministic t=<unix>,v1=<hmac-sha256> signatures", async () => {
    const secret = "whsec_test_secret_123456";
    const body = JSON.stringify({ id: "evt_1", type: "contact.created", data: { id: "c_1" } });
    const ts = 1_700_000_000;

    const header = await buildSignatureHeader(secret, body, ts);
    const expectedHmac = createHmac("sha256", secret)
      .update(`${ts}.${body}`)
      .digest("hex");

    expect(header).toBe(`t=${ts},v1=${expectedHmac}`);
  });

  it("attaches x-euromiles-crm-signature and sibling headers on outbound webhook delivery", async () => {
    const capturedRequests: Array<{ url: string; headers: Headers; body: string }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        capturedRequests.push({
          url: String(input),
          headers: new Headers(init?.headers),
          body: String(init?.body ?? ""),
        });
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }),
    );

    const updates: Array<{ table: string; patch: Record<string, unknown> }> = [];
    const mockAdmin = {
      from: (table: string) => ({
        update: (patch: Record<string, unknown>) => ({
          eq: async () => {
            updates.push({ table, patch });
            return { data: null, error: null };
          },
        }),
      }),
    };

    const delivery: DeliveryRow = {
      id: "deliv_001",
      endpoint_id: "ep_001",
      organization_id: "org_001",
      event_type: "message.received",
      event_id: "evt_001",
      payload: { text: "Hello EuroMilesCRM" },
      attempt: 0,
      max_attempts: 5,
    };
    const endpoint: EndpointRow = {
      id: "ep_001",
      url: "https://hooks.example.com/receive",
      headers: { "x-custom": "yes" },
      timeout_ms: 5000,
      status: "active",
      consecutive_failures: 0,
    };
    const secret = "whsec_live_secret";

    const outcome = await sendOneDelivery(mockAdmin, delivery, endpoint, secret);
    expect(outcome).toBe("succeeded");
    expect(capturedRequests).toHaveLength(1);

    const req = capturedRequests[0];
    const sigHeader = req.headers.get("x-euromiles-crm-signature");
    expect(sigHeader).toMatch(/^t=\d+,v1=[0-9a-f]{64}$/);
    expect(req.headers.get("x-wacrm-signature")).toBeNull();
    expect(req.headers.get("x-euromiles-crm-event")).toBe("message.received");
    expect(req.headers.get("x-euromiles-crm-event-id")).toBe("evt_001");
    expect(req.headers.get("x-euromiles-crm-delivery-id")).toBe("deliv_001");
    expect(req.headers.get("x-euromiles-crm-attempt")).toBe("1");
    expect(req.headers.get("user-agent")).toBe("EuroMilesCRM-Webhooks/1.0");

    // Verify signature matches exact wire body
    const [tPart, v1Part] = sigHeader!.split(",");
    const ts = Number(tPart.slice(2));
    const recomputed = await buildSignatureHeader(secret, req.body, ts);
    expect(recomputed).toBe(`${tPart},${v1Part}`);
  });

  it("signs QR worker requests with x-euromiles-crm-timestamp and x-euromiles-crm-signature", async () => {
    process.env.WA_QR_WORKER_URL = "https://wa-worker.example.com";
    process.env.WA_QR_WORKER_TOKEN = "worker_bearer_tok";
    process.env.WA_QR_WORKER_SIGNING_SECRET = "worker_hmac_secret";

    let seenHeaders: Headers | null = null;
    let seenBody = "";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
        seenHeaders = new Headers(init?.headers);
        seenBody = String(init?.body ?? "");
        return new Response(JSON.stringify({ status: "awaiting_scan" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }),
    );

    const res = await callWorker("/sessions", {
      method: "POST",
      body: { session_id: "11111111-1111-1111-1111-111111111111" },
    });

    expect(res.ok).toBe(true);
    expect(seenHeaders).not.toBeNull();
    const ts = seenHeaders!.get("x-euromiles-crm-timestamp")!;
    const sig = seenHeaders!.get("x-euromiles-crm-signature")!;
    expect(ts).toMatch(/^\d+$/);
    const expected = createHmac("sha256", "worker_hmac_secret")
      .update(`${ts}.${seenBody}`)
      .digest("hex");
    expect(sig).toBe(`sha256=${expected}`);
  });
});
