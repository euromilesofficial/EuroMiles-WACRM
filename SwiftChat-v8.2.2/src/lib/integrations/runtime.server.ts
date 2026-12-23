/**
 * Server-side action dispatcher. Loaded on-demand from server functions.
 * Uses simple `fetch` calls — no per-provider SDKs — so it stays edge-safe.
 *
 * Individual providers implement one of the strategies:
 *   - webhook_url  → POST JSON payload to the stored URL
 *   - api_key      → provider-specific REST call using the config credentials
 *   - oauth2       → resolved via the App User Connector / gateway layer already
 *                     scaffolded in `src/lib/messaging/*` and reused here.
 *
 * Every action returns a normalized `ActionResult`. The workflow engine consumes
 * this shape and does not need per-provider knowledge.
 */

import { BRAND_NAME } from "@/lib/branding/brand";
import { createHmac, timingSafeEqual } from "node:crypto";
import { getProvider } from "./core";

export interface ActionResult {
  ok: boolean;
  status?: number;
  data?: string | null;
  error?: string;
  latencyMs: number;
}

export interface ActionContext {
  userId?: string;
  workspaceId?: string;
  providerId: string;
  capabilityId: string;
  config: Record<string, string | boolean | undefined>;
  input: Record<string, unknown>;
}

/** Verify inbound webhook signature. Used by `/api/public/integrations/webhook/*`. */
export function verifyInboundSignature(opts: {
  secret: string | undefined;
  header: string | null;
  rawBody: string;
}): boolean {
  if (!opts.secret) return true; // no secret configured → open
  if (!opts.header) return false;
  const expected = createHmac("sha256", opts.secret).update(opts.rawBody).digest("hex");
  const a = Buffer.from(opts.header.replace(/^sha256=/, ""));
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function callWebhook(
  url: string,
  body: unknown,
  extraHeaders?: Record<string, string>,
): Promise<ActionResult> {
  const t = Date.now();
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(extraHeaders ?? {}) },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    return { ok: res.ok, status: res.status, data: text, latencyMs: Date.now() - t };
  } catch (e) {
    return { ok: false, error: (e as Error).message, latencyMs: Date.now() - t };
  }
}

// (safeJson removed — payloads returned as raw strings for serialization safety.)

function authHeaders(config: ActionContext["config"]): Record<string, string> {
  const scheme = String(config.auth_scheme ?? "bearer");
  const cred = String(config.credential ?? "");
  if (!cred) return {};
  if (scheme === "bearer") return { Authorization: `Bearer ${cred}` };
  if (scheme === "basic") return { Authorization: `Basic ${Buffer.from(cred).toString("base64")}` };
  if (scheme === "custom_header") {
    const h = String(config.custom_header_name ?? "X-Api-Key");
    return { [h]: cred };
  }
  return {};
}

/**
 * Central dispatcher. New providers plug in with one `case`.
 * Core app calls `runIntegrationAction(...)` and never knows which vendor executed.
 */
export async function runIntegrationAction(ctx: ActionContext): Promise<ActionResult> {
  const t = Date.now();
  const provider = getProvider(ctx.providerId);
  if (!provider) return { ok: false, error: `Unknown provider: ${ctx.providerId}`, latencyMs: 0 };

  const capability = provider.capabilities.find((c) => c.id === ctx.capabilityId);
  if (!capability)
    return { ok: false, error: `Unknown capability: ${ctx.capabilityId}`, latencyMs: 0 };
  if (capability.kind !== "action")
    return { ok: false, error: "Capability is a trigger, not an action.", latencyMs: 0 };

  // Provider-specific dispatch
  switch (ctx.providerId) {
    // ── Webhook-URL providers: uniform push ──────────────────────────────
    case "discord": {
      const url = String(ctx.config.webhook_url ?? "");
      if (!url) return { ok: false, error: "Missing webhook URL", latencyMs: 0 };
      return callWebhook(url, {
        username: ctx.config.username ?? BRAND_NAME,
        content: ctx.input.text ?? JSON.stringify(ctx.input),
      });
    }
    case "zapier":
    case "make":
    case "n8n": {
      const url = String(ctx.config.webhook_url ?? "");
      if (!url) return { ok: false, error: "Missing webhook URL", latencyMs: 0 };
      const headers: Record<string, string> = {};
      const auth = ctx.config.auth_header;
      if (auth) headers.Authorization = String(auth);
      return callWebhook(url, ctx.input, headers);
    }

    // ── Resend ────────────────────────────────────────────────────────────
    case "resend": {
      const key = String(ctx.config.api_key ?? "");
      const from = String(ctx.config.from_email ?? "");
      if (!key || !from) return { ok: false, error: "Resend not configured", latencyMs: 0 };
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from,
          to: ctx.input.to,
          subject: ctx.input.subject,
          html: ctx.input.html,
        }),
      });
      const data = await res.text();
      return { ok: res.ok, status: res.status, data, latencyMs: Date.now() - t };
    }

    // ── Mailgun ──────────────────────────────────────────────────────────
    case "mailgun": {
      const domain = String(ctx.config.domain ?? "");
      const key = String(ctx.config.api_key ?? "");
      const region = String(ctx.config.region ?? "US");
      const host = region === "EU" ? "api.eu.mailgun.net" : "api.mailgun.net";
      if (!domain || !key) return { ok: false, error: "Mailgun not configured", latencyMs: 0 };
      const form = new URLSearchParams();
      form.set("from", String(ctx.input.from ?? `${BRAND_NAME} <mailgun@${domain}>`));
      form.set("to", String(ctx.input.to ?? ""));
      form.set("subject", String(ctx.input.subject ?? ""));
      form.set("html", String(ctx.input.html ?? ""));
      const res = await fetch(`https://${host}/v3/${domain}/messages`, {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`api:${key}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: form.toString(),
      });
      const data = await res.text();
      return { ok: res.ok, status: res.status, data, latencyMs: Date.now() - t };
    }

    // ── Universal HTTP connector ─────────────────────────────────────────
    case "http-connector": {
      const base = String(ctx.config.base_url ?? "").replace(/\/$/, "");
      const path = String(ctx.input.path ?? "");
      const method = String(ctx.input.method ?? "GET").toUpperCase();
      if (!base) return { ok: false, error: "Missing base URL", latencyMs: 0 };
      const controller = new AbortController();
      const timeout = Number(ctx.config.timeout_ms ?? 10000);
      const timer = setTimeout(() => controller.abort(), timeout);
      try {
        const res = await fetch(`${base}${path.startsWith("/") ? "" : "/"}${path}`, {
          method,
          signal: controller.signal,
          headers: { "Content-Type": "application/json", ...authHeaders(ctx.config) },
          body: ["POST", "PUT", "PATCH"].includes(method)
            ? JSON.stringify(ctx.input.body ?? {})
            : undefined,
        });
        const data = await res.text();
        return { ok: res.ok, status: res.status, data, latencyMs: Date.now() - t };
      } catch (e) {
        return { ok: false, error: (e as Error).message, latencyMs: Date.now() - t };
      } finally {
        clearTimeout(timer);
      }
    }

    // ── OAuth-backed providers (Google/MS/Zoom/Slack/Teams): delegated ──
    // Workspace calls use direct Google OAuth. Other providers report their
    // connection status until a native adapter is configured.
    case "google-workspace":
      return (await import("./google-workspace-runtime.server")).runGoogleWorkspaceAction(ctx);
    case "google-calendar":
    case "google-drive":
    case "google-contacts":
      return (await import("./google-api-runtime.server")).runGoogleApiAction(ctx);
    case "google-sheets":
    case "microsoft-365":
    case "microsoft-teams":
    case "zoom":
    case "slack":
      return {
        ok: false,
        error:
          "Per-user OAuth connection required. Connect this integration under Settings → Integrations to activate.",
        latencyMs: Date.now() - t,
      };

    // ── S3 / R2: signed URL flow ─────────────────────────────────────────
    case "aws-s3":
    case "cloudflare-r2":
      return {
        ok: false,
        error:
          "Object storage actions run through the storage abstraction. Use `getSignedUploadUrl` from `@/lib/storage`.",
        latencyMs: Date.now() - t,
      };

    // ── Stripe ───────────────────────────────────────────────────────────
    case "stripe": {
      const key = String(ctx.config.secret_key ?? "");
      if (!key) return { ok: false, error: "Stripe secret key not configured", latencyMs: 0 };
      if (ctx.capabilityId === "create_payment_link") {
        const body = new URLSearchParams();
        body.set("line_items[0][price]", String(ctx.input.price_id ?? ""));
        body.set("line_items[0][quantity]", String(ctx.input.quantity ?? 1));
        const res = await fetch("https://api.stripe.com/v1/payment_links", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${key}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: body.toString(),
        });
        return {
          ok: res.ok,
          status: res.status,
          data: await res.text(),
          latencyMs: Date.now() - t,
        };
      }
      const res = await fetch("https://api.stripe.com/v1/customers?limit=25", {
        headers: { Authorization: `Bearer ${key}` },
      });
      return { ok: res.ok, status: res.status, data: await res.text(), latencyMs: Date.now() - t };
    }

    // ── HubSpot ──────────────────────────────────────────────────────────
    case "hubspot": {
      const token = String(ctx.config.access_token ?? "");
      if (!token) return { ok: false, error: "HubSpot access token not configured", latencyMs: 0 };
      const endpoint = ctx.capabilityId === "create_deal" ? "deals" : "contacts";
      const properties =
        ctx.capabilityId === "create_deal"
          ? { dealname: ctx.input.dealname ?? "New Deal", amount: ctx.input.amount ?? "0" }
          : {
              email: ctx.input.email ?? "",
              firstname: ctx.input.firstname ?? "",
              lastname: ctx.input.lastname ?? "",
            };
      const res = await fetch(`https://api.hubapi.com/crm/v3/objects/${endpoint}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ properties }),
      });
      return { ok: res.ok, status: res.status, data: await res.text(), latencyMs: Date.now() - t };
    }

    // ── Salesforce ───────────────────────────────────────────────────────
    case "salesforce": {
      const instanceUrl = String(ctx.config.instance_url ?? "").replace(/\/$/, "");
      const token = String(ctx.config.access_token ?? "");
      if (!instanceUrl || !token)
        return { ok: false, error: "Salesforce credentials missing", latencyMs: 0 };
      if (ctx.capabilityId === "query_records") {
        const q = encodeURIComponent(
          String(ctx.input.soql ?? "SELECT Id, Name FROM Lead LIMIT 10"),
        );
        const res = await fetch(`${instanceUrl}/services/data/v60.0/query?q=${q}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        return {
          ok: res.ok,
          status: res.status,
          data: await res.text(),
          latencyMs: Date.now() - t,
        };
      }
      const res = await fetch(`${instanceUrl}/services/data/v60.0/sobjects/Lead`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          LastName: ctx.input.LastName ?? "Lead",
          Company: ctx.input.Company ?? "Unknown",
          ...(ctx.input.Email ? { Email: ctx.input.Email } : {}),
        }),
      });
      return { ok: res.ok, status: res.status, data: await res.text(), latencyMs: Date.now() - t };
    }

    // ── Shopify ──────────────────────────────────────────────────────────
    case "shopify": {
      const domain = String(ctx.config.store_domain ?? "")
        .replace(/^https?:\/\//, "")
        .replace(/\/$/, "");
      const token = String(ctx.config.access_token ?? "");
      if (!domain || !token)
        return { ok: false, error: "Shopify store credentials missing", latencyMs: 0 };
      const resource =
        ctx.capabilityId === "lookup_customer"
          ? "customers.json?limit=25"
          : "orders.json?status=any&limit=25";
      const res = await fetch(`https://${domain}/admin/api/2024-10/${resource}`, {
        headers: { "X-Shopify-Access-Token": token },
      });
      return { ok: res.ok, status: res.status, data: await res.text(), latencyMs: Date.now() - t };
    }

    // ── Meta Ads ─────────────────────────────────────────────────────────
    case "meta-ads": {
      const adAccountId = String(ctx.config.ad_account_id ?? "");
      const pixelId = String(ctx.config.pixel_id ?? "");
      const token = String(ctx.config.access_token ?? "");
      if (!token) return { ok: false, error: "Meta Ads token missing", latencyMs: 0 };
      if (ctx.capabilityId === "list_campaigns") {
        const res = await fetch(
          `https://graph.facebook.com/v21.0/${adAccountId}/campaigns?fields=id,name,status`,
          {
            headers: { Authorization: `Bearer ${token}` },
          },
        );
        return {
          ok: res.ok,
          status: res.status,
          data: await res.text(),
          latencyMs: Date.now() - t,
        };
      }
      const res = await fetch(`https://graph.facebook.com/v21.0/${pixelId}/events`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ data: [ctx.input] }),
      });
      return { ok: res.ok, status: res.status, data: await res.text(), latencyMs: Date.now() - t };
    }

    // ── OpenAI ───────────────────────────────────────────────────────────
    case "openai": {
      const key = String(ctx.config.api_key ?? "");
      const model = String(ctx.config.model ?? "gpt-4o-mini");
      if (!key) return { ok: false, error: "OpenAI API key missing", latencyMs: 0 };
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: String(ctx.input.prompt ?? "") }],
        }),
      });
      return { ok: res.ok, status: res.status, data: await res.text(), latencyMs: Date.now() - t };
    }

    // ── Twilio ───────────────────────────────────────────────────────────
    case "twilio": {
      const sid = String(ctx.config.account_sid ?? "");
      const token = String(ctx.config.auth_token ?? "");
      const from = String(ctx.config.from_number ?? "");
      if (!sid || !token || !from)
        return { ok: false, error: "Twilio credentials missing", latencyMs: 0 };
      const form = new URLSearchParams();
      form.set("To", String(ctx.input.to ?? ""));
      form.set("From", from);
      form.set("Body", String(ctx.input.body ?? ""));
      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: form.toString(),
      });
      return { ok: res.ok, status: res.status, data: await res.text(), latencyMs: Date.now() - t };
    }

    // ── Notion ───────────────────────────────────────────────────────────
    case "notion": {
      const token = String(ctx.config.integration_token ?? "");
      if (!token) return { ok: false, error: "Notion token missing", latencyMs: 0 };
      const path = ctx.capabilityId === "create_page" ? "pages" : "search";
      const res = await fetch(`https://api.notion.com/v1/${path}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Notion-Version": "2022-06-28",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(ctx.input ?? {}),
      });
      return { ok: res.ok, status: res.status, data: await res.text(), latencyMs: Date.now() - t };
    }

    // ── Airtable ─────────────────────────────────────────────────────────
    case "airtable": {
      const token = String(ctx.config.access_token ?? "");
      const baseId = String(ctx.config.base_id ?? "");
      if (!token || !baseId)
        return { ok: false, error: "Airtable credentials missing", latencyMs: 0 };
      const table = encodeURIComponent(String(ctx.input.table ?? "Table 1"));
      const isCreate = ctx.capabilityId === "create_record";
      const res = await fetch(`https://api.airtable.com/v0/${baseId}/${table}`, {
        method: isCreate ? "POST" : "GET",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        ...(isCreate ? { body: JSON.stringify({ fields: ctx.input.fields ?? {} }) } : {}),
      });
      return { ok: res.ok, status: res.status, data: await res.text(), latencyMs: Date.now() - t };
    }

    // ── Linear ───────────────────────────────────────────────────────────
    case "linear": {
      const key = String(ctx.config.api_key ?? "");
      if (!key) return { ok: false, error: "Linear API key missing", latencyMs: 0 };
      const res = await fetch("https://api.linear.app/graphql", {
        method: "POST",
        headers: { Authorization: key, "Content-Type": "application/json" },
        body: JSON.stringify({
          query:
            "mutation IssueCreate($teamId: String!, $title: String!) { issueCreate(input: { teamId: $teamId, title: $title }) { success issue { id identifier url } } }",
          variables: {
            teamId: String(ctx.input.teamId ?? ""),
            title: String(ctx.input.title ?? ""),
          },
        }),
      });
      return { ok: res.ok, status: res.status, data: await res.text(), latencyMs: Date.now() - t };
    }

    // ── Triggers ─────────────────────────────────────────────────────────
    case "webhook-trigger":
      return { ok: false, error: "webhook-trigger is a trigger, not an action.", latencyMs: 0 };
  }

  return {
    ok: false,
    error: `No runtime for provider ${ctx.providerId}`,
    latencyMs: Date.now() - t,
  };
}
