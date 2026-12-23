/**
 * Marketplace Buy-now — real Stripe Checkout for paid plugin listings.
 *
 * Flow:
 *   1. `startPluginCheckoutServer` reads the listing (`plugins`), verifies the
 *      Stripe gateway is enabled, and creates a live Stripe Checkout Session
 *      with `price_data` derived from the listing price (one-time for
 *      perpetual/one_time listings, recurring for subscription listings).
 *   2. Stripe redirects the buyer back; the `checkout.session.completed`
 *      webhook calls `fulfilPluginCheckout`, which issues the license,
 *      records the purchase + revenue share, and marks it paid.
 *
 * Free listings are fulfilled inline (no Stripe round trip).
 */
import { sbAny } from "@/lib/supabase/untyped";
import { resolveWorkspaceCurrency } from "@/lib/currency/resolve.server";

const STRIPE_API = "https://api.stripe.com/v1";
export const PLUGIN_CHECKOUT_PURPOSE = "plugin_purchase";

/**
 * The Stripe key comes from Super Admin → Payment Gateways: the enabled Stripe
 * row names the secret (e.g. STRIPE_GATEWAY_SECRET_KEY) that holds the key.
 * STRIPE_SECRET_KEY stays as a fallback for older installs.
 */
async function requireStripeKey(): Promise<string> {
  const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
  const { data: gw } = await sbAny(supabaseAdmin)
    .from("payment_gateway_settings")
    .select("enabled, secret_name")
    .eq("provider_id", "stripe")
    .maybeSingle();
  const row = gw as { enabled: boolean; secret_name: string | null } | null;
  if (row && !row.enabled) {
    throw new Error(
      "Plugin purchases use Stripe, and Stripe is turned off in Super Admin → Payment Gateways.",
    );
  }
  const named = row?.secret_name ? process.env[row.secret_name] : undefined;
  const key = (named || process.env.STRIPE_SECRET_KEY || "").trim();
  if (!key) {
    throw new Error(
      row?.secret_name
        ? `Stripe is enabled, but the secret "${row.secret_name}" has no value on the server. Add it to the server secrets and redeploy.`
        : "Stripe is not configured for this platform yet. Add the Stripe secret key in Super Admin → Payment Gateways before selling plugins.",
    );
  }
  return key;
}

function form(body: Record<string, unknown>): URLSearchParams {
  const params = new URLSearchParams();
  const walk = (prefix: string, value: unknown) => {
    if (value === undefined || value === null) return;
    if (Array.isArray(value)) value.forEach((v, i) => walk(`${prefix}[${i}]`, v));
    else if (typeof value === "object")
      for (const [k, v] of Object.entries(value as Record<string, unknown>))
        walk(`${prefix}[${k}]`, v);
    else params.append(prefix, String(value));
  };
  for (const [k, v] of Object.entries(body)) walk(k, v);
  return params;
}

async function stripePost<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${STRIPE_API}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${await requireStripeKey()}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: form(body).toString(),
  });
  const json = (await res.json()) as { error?: { message?: string } } & T;
  if (!res.ok) throw new Error(`Stripe checkout failed: ${json.error?.message ?? res.statusText}`);
  return json as T;
}

export type PluginGatewayId = "stripe" | "paypal" | "manual" | "custom";

export type StartPluginCheckoutInput = {
  pluginId: string;
  workspaceId: string;
  origin: string;
  seats?: number;
  gateway?: PluginGatewayId;
};

type GatewayRow = {
  provider_id: string;
  enabled: boolean;
  mode: string | null;
  secret_name: string | null;
  publishable_key: string | null;
  display_label: string | null;
  notes: string | null;
  config: Record<string, unknown> | null;
};

async function loadGateway(providerId: string): Promise<GatewayRow | null> {
  const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
  const { data } = await sbAny(supabaseAdmin)
    .from("payment_gateway_settings")
    .select(
      "provider_id, enabled, mode, secret_name, publishable_key, display_label, notes, config",
    )
    .eq("provider_id", providerId)
    .maybeSingle();
  return (data as GatewayRow | null) ?? null;
}

function customCheckoutUrl(row: GatewayRow | null): string | null {
  const c = row?.config ?? {};
  const url = String(c.checkout_url ?? c.payment_url ?? c.url ?? "").trim();
  return /^https:\/\//i.test(url) ? url : null;
}

/* ------------------------------------------------------------------ PayPal */

async function paypalAuth() {
  const row = await loadGateway("paypal");
  if (!row?.enabled) throw new Error("PayPal is turned off in Super Admin → Payment Gateways.");
  const clientId = (row.publishable_key || process.env.PAYPAL_CLIENT_ID || "").trim();
  const secret = (
    (row.secret_name ? process.env[row.secret_name] : undefined) ||
    process.env.PAYPAL_CLIENT_SECRET ||
    ""
  ).trim();
  if (!clientId || !secret) {
    throw new Error(
      row.secret_name
        ? `PayPal is enabled, but the client ID or the secret "${row.secret_name}" is missing on the server.`
        : "PayPal is enabled, but its client ID and secret are not configured. Add them in Super Admin → Payment Gateways → PayPal.",
    );
  }
  const base =
    row.mode === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
  const res = await fetch(`${base}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${btoa(`${clientId}:${secret}`)}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  const json = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    error_description?: string;
  };
  if (!res.ok || !json.access_token)
    throw new Error(`PayPal sign-in failed: ${json.error_description ?? res.statusText}`);
  return { base, token: json.access_token };
}

async function paypalCall<T>(path: string, method: "GET" | "POST", body?: unknown): Promise<T> {
  const { base, token } = await paypalAuth();
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as T & {
    message?: string;
    details?: Array<{ issue?: string; description?: string }>;
  };
  if (!res.ok) {
    const err = new Error(
      `PayPal: ${json.details?.[0]?.description ?? json.message ?? res.statusText}`,
    ) as Error & { issue?: string };
    err.issue = json.details?.[0]?.issue;
    throw err;
  }
  return json;
}

/* --------------------------------------------------------- Payment options */

export type PluginPaymentOption = {
  id: PluginGatewayId;
  label: string;
  description: string;
  ready: boolean;
  reason?: string;
};

/** Enabled gateways a buyer can pay a plugin with, in a stable order. */
export async function listPluginPaymentOptionsServer(): Promise<PluginPaymentOption[]> {
  const [stripe, paypal, manual, custom] = await Promise.all(
    ["stripe", "paypal", "manual", "custom"].map(loadGateway),
  );
  const out: PluginPaymentOption[] = [];
  if (stripe?.enabled) {
    const key =
      (stripe.secret_name ? process.env[stripe.secret_name] : undefined) ||
      process.env.STRIPE_SECRET_KEY;
    out.push({
      id: "stripe",
      label: "Card (Stripe)",
      description: "Pay now by card. The license is issued right after payment.",
      ready: Boolean(key),
      reason: key ? undefined : "Stripe key is missing on the server.",
    });
  }
  if (paypal?.enabled) {
    const secret =
      (paypal.secret_name ? process.env[paypal.secret_name] : undefined) ||
      process.env.PAYPAL_CLIENT_SECRET;
    const ok = Boolean((paypal.publishable_key || process.env.PAYPAL_CLIENT_ID) && secret);
    out.push({
      id: "paypal",
      label: "PayPal",
      description: "Pay with your PayPal account or a card through PayPal.",
      ready: ok,
      reason: ok ? undefined : "PayPal client ID or secret is missing.",
    });
  }
  if (manual?.enabled) {
    out.push({
      id: "manual",
      label: manual.display_label || "Bank transfer / invoice",
      description:
        manual.notes?.trim() ||
        "Request an invoice and pay offline. The license is issued once the payment is confirmed.",
      ready: true,
    });
  }
  if (custom?.enabled) {
    const url = customCheckoutUrl(custom);
    out.push({
      id: "custom",
      label: custom.display_label || "Other payment method",
      description:
        custom.notes?.trim() ||
        "Pay on the provider's page. The license is issued once the payment is confirmed.",
      ready: Boolean(url),
      reason: url ? undefined : "No payment link is set for this gateway.",
    });
  }
  return out;
}

type PluginRow = {
  id: string;
  name: string;
  slug: string;
  tagline: string | null;
  price_cents: number;
  currency: string;
  pricing_model: string;
  status: string;
  is_public: boolean;
};

export type PluginCheckoutResult = {
  free: boolean;
  url?: string;
  sessionId?: string;
  licenseId?: string;
  /** Manual / custom: payment recorded as awaiting confirmation. */
  pending?: boolean;
  reference?: string;
};

/** Starts checkout on the chosen gateway (free listings are fulfilled inline). */
export async function startPluginCheckoutServer(
  supabase: any,
  userId: string,
  input: StartPluginCheckoutInput,
): Promise<PluginCheckoutResult> {
  const seats = Math.max(1, Math.min(input.seats ?? 1, 500));

  const { data: plugin, error } = await sbAny(supabase)
    .from("plugins")
    .select("id, name, slug, tagline, price_cents, currency, pricing_model, status, is_public")
    .eq("id", input.pluginId)
    .maybeSingle();
  if (error) throw error;
  if (!plugin) throw new Error("Listing not found");
  const listing = plugin as PluginRow;
  if (!listing.is_public || listing.status !== "published")
    throw new Error("This listing is not available for purchase");

  const { data: release, error: releaseError } = await sbAny(supabase)
    .from("plugin_versions")
    .select("id, entry_url")
    .eq("plugin_id", listing.id)
    .eq("is_stable", true)
    .order("published_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (releaseError) throw releaseError;
  if (!release?.entry_url) {
    throw new Error(
      "This plugin has no installable release yet. You cannot purchase it until its publisher publishes one.",
    );
  }

  const isSubscription = listing.pricing_model === "subscription";
  const amount = listing.price_cents * seats;

  // Free listing → issue the license immediately, no payment step.
  if (amount <= 0) {
    const { adminPurchasePlugin } = await import("@/lib/plugins/server/licensing.server");
    const res = await adminPurchasePlugin(
      {
        pluginId: listing.id,
        workspaceId: input.workspaceId,
        gateway: "manual",
        amountCents: 0,
        currency: (
          listing.currency || (await resolveWorkspaceCurrency(input.workspaceId))
        ).toUpperCase(),
        licenseType: "free",
        seats,
      },
      userId,
    );
    return { free: true, licenseId: res.license?.id };
  }

  const gateway: PluginGatewayId = input.gateway ?? "stripe";
  if (gateway === "paypal") return startPayPalCheckout(listing, input, userId, seats, amount);
  if (gateway === "manual" || gateway === "custom")
    return requestOfflinePayment(listing, input, userId, seats, amount, gateway);

  const { assertGatewayEnabled } = await import("@/lib/billing/gateway-guard.server");
  await assertGatewayEnabled(supabase, "stripe");

  const currency = (
    listing.currency || (await resolveWorkspaceCurrency(input.workspaceId))
  ).toLowerCase();
  const successUrl = `${input.origin}/marketplace/plugins/${listing.slug}?checkout=success&session_id={CHECKOUT_SESSION_ID}`;
  const cancelUrl = `${input.origin}/marketplace/plugins/${listing.slug}?checkout=cancelled`;

  const metadata = {
    swiftchat_purpose: PLUGIN_CHECKOUT_PURPOSE,
    plugin_id: listing.id,
    workspace_id: input.workspaceId,
    buyer_user_id: userId,
    seats: String(seats),
  };

  const session = await stripePost<{ id: string; url: string }>("/checkout/sessions", {
    mode: isSubscription ? "subscription" : "payment",
    success_url: successUrl,
    cancel_url: cancelUrl,
    client_reference_id: `${listing.id}:${input.workspaceId}`,
    allow_promotion_codes: true,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency,
          unit_amount: amount,
          ...(isSubscription ? { recurring: { interval: "month" } } : {}),
          product_data: {
            name: listing.name,
            description: listing.tagline ?? undefined,
          },
        },
      },
    ],
    metadata,
    ...(isSubscription
      ? { subscription_data: { metadata } }
      : { payment_intent_data: { metadata } }),
  });

  return { free: false, url: session.url, sessionId: session.id };
}

/**
 * Webhook fulfilment for `checkout.session.completed` sessions created above.
 * Idempotent: a session already recorded in `plugin_purchases` is skipped.
 */
export async function fulfilPluginCheckout(
  session: any,
): Promise<{ handled: boolean; reason?: string }> {
  const meta = (session?.metadata ?? {}) as Record<string, string>;
  if (meta.swiftchat_purpose !== PLUGIN_CHECKOUT_PURPOSE)
    return { handled: false, reason: "not a plugin checkout" };
  if (session.payment_status && session.payment_status !== "paid" && session.status !== "complete")
    return { handled: false, reason: "session not paid" };

  const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
  const reference = String(session.id);

  const existing = await sbAny(supabaseAdmin)
    .from("plugin_purchases")
    .select("id")
    .eq("gateway_reference", reference)
    .maybeSingle();
  if (existing.data) return { handled: true, reason: "already fulfilled" };

  const seats = Math.max(1, Number(meta.seats ?? "1") || 1);
  const amountCents = Number(session.amount_total ?? 0);
  const currency = String(session.currency ?? "usd").toUpperCase();
  const isSubscription = session.mode === "subscription";

  const { adminPurchasePlugin } = await import("@/lib/plugins/server/licensing.server");
  const res = await adminPurchasePlugin(
    {
      pluginId: meta.plugin_id,
      workspaceId: meta.workspace_id,
      gateway: "stripe",
      gatewayReference: reference,
      amountCents,
      currency,
      licenseType: isSubscription ? "subscription" : "perpetual",
      seats,
    },
    meta.buyer_user_id,
  );

  // Stripe already collected the money — mark the purchase and share as paid.
  if (res.purchase?.id) {
    await sbAny(supabaseAdmin)
      .from("plugin_purchases")
      .update({ status: "paid" })
      .eq("id", res.purchase.id);
    await sbAny(supabaseAdmin)
      .from("plugin_revenue_shares")
      .update({ status: "paid" })
      .eq("purchase_id", res.purchase.id);
  }

  return { handled: true };
}

/* ------------------------------------------------- PayPal plugin checkout */

async function startPayPalCheckout(
  listing: PluginRow,
  input: StartPluginCheckoutInput,
  userId: string,
  seats: number,
  amount: number,
): Promise<PluginCheckoutResult> {
  const currency = (
    listing.currency || (await resolveWorkspaceCurrency(input.workspaceId))
  ).toUpperCase();
  const back = `${input.origin}/marketplace/plugins/${listing.slug}`;
  const order = await paypalCall<{ id: string; links?: Array<{ rel: string; href: string }> }>(
    "/v2/checkout/orders",
    "POST",
    {
      intent: "CAPTURE",
      purchase_units: [
        {
          reference_id: listing.id,
          // plugin | workspace | buyer | seats — read back on capture.
          custom_id: [listing.id, input.workspaceId, userId, seats].join("|"),
          description: listing.name.slice(0, 120),
          amount: { currency_code: currency, value: (amount / 100).toFixed(2) },
        },
      ],
      application_context: {
        brand_name: (process.env.VITE_BRAND_NAME || "SwiftChat").slice(0, 120),
        user_action: "PAY_NOW",
        shipping_preference: "NO_SHIPPING",
        return_url: `${back}?checkout=paypal`,
        cancel_url: `${back}?checkout=cancelled`,
      },
    },
  );
  const approve = order.links?.find((l) => l.rel === "approve" || l.rel === "payer-action");
  if (!approve) throw new Error("PayPal did not return an approval link.");
  return { free: false, url: approve.href, sessionId: order.id };
}

type PurchaseResult = {
  purchase?: { id: string } | null;
  license?: { id: string } | null;
};

/** Marks a purchase paid; one-off payments for subscription listings buy one month. */
async function markPurchasePaid(res: PurchaseResult, oneMonth: boolean) {
  const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
  if (res.purchase?.id) {
    await sbAny(supabaseAdmin)
      .from("plugin_purchases")
      .update({ status: "paid" })
      .eq("id", res.purchase.id);
    await sbAny(supabaseAdmin)
      .from("plugin_revenue_shares")
      .update({ status: "paid" })
      .eq("purchase_id", res.purchase.id);
  }
  if (oneMonth && res.license?.id) {
    const expires = new Date();
    expires.setMonth(expires.getMonth() + 1);
    await sbAny(supabaseAdmin)
      .from("plugin_licenses")
      .update({ expires_at: expires.toISOString() })
      .eq("id", res.license.id);
  }
}

/**
 * Runs when the buyer returns from PayPal (?checkout=paypal&token=ORDER_ID).
 * Captures the order and issues the license. Idempotent per order id.
 */
export async function capturePayPalPluginOrder(
  orderId: string,
  userId: string,
): Promise<{ ok: boolean; pluginId?: string; already?: boolean }> {
  const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
  const done = await sbAny(supabaseAdmin)
    .from("plugin_purchases")
    .select("id, plugin_id")
    .eq("gateway_reference", orderId)
    .maybeSingle();
  if (done.data) return { ok: true, already: true, pluginId: done.data.plugin_id };

  type Money = { value: string; currency_code: string };
  type Order = {
    id: string;
    status: string;
    purchase_units?: Array<{
      custom_id?: string;
      amount?: Money;
      payments?: { captures?: Array<{ status: string; custom_id?: string; amount?: Money }> };
    }>;
  };
  let order: Order;
  try {
    order = await paypalCall<Order>(`/v2/checkout/orders/${orderId}/capture`, "POST", {});
  } catch (e) {
    if ((e as { issue?: string }).issue !== "ORDER_ALREADY_CAPTURED") throw e;
    order = await paypalCall<Order>(`/v2/checkout/orders/${orderId}`, "GET");
  }
  const unit = order.purchase_units?.[0];
  const capture = unit?.payments?.captures?.[0];
  if (order.status !== "COMPLETED" || capture?.status !== "COMPLETED")
    throw new Error("PayPal has not completed this payment yet.");
  const [pluginId, workspaceId, buyerId, seatsRaw] = String(
    capture.custom_id ?? unit?.custom_id ?? "",
  ).split("|");
  if (!pluginId || !workspaceId) throw new Error("This PayPal payment is not a plugin purchase.");
  if (buyerId !== userId) throw new Error("This PayPal payment belongs to another account.");

  const money = capture.amount ?? unit?.amount;
  const { data: plugin } = await sbAny(supabaseAdmin)
    .from("plugins")
    .select("pricing_model")
    .eq("id", pluginId)
    .maybeSingle();
  const isSubscription =
    (plugin as { pricing_model?: string } | null)?.pricing_model === "subscription";
  const { adminPurchasePlugin } = await import("@/lib/plugins/server/licensing.server");
  const res = await adminPurchasePlugin(
    {
      pluginId,
      workspaceId,
      gateway: "paypal",
      gatewayReference: order.id,
      amountCents: Math.round(Number(money?.value ?? 0) * 100),
      currency: String(money?.currency_code ?? "USD").toUpperCase(),
      licenseType: isSubscription ? "subscription" : "perpetual",
      seats: Math.max(1, Number(seatsRaw) || 1),
    },
    buyerId,
  );
  await markPurchasePaid(res, isSubscription);
  return { ok: true, pluginId };
}

/* ------------------------------------------------ Manual / custom payments */

async function requestOfflinePayment(
  listing: PluginRow,
  input: StartPluginCheckoutInput,
  userId: string,
  seats: number,
  amount: number,
  gateway: "manual" | "custom",
): Promise<PluginCheckoutResult> {
  const row = await loadGateway(gateway);
  if (!row?.enabled) throw new Error("This payment method is turned off.");
  const url = gateway === "custom" ? customCheckoutUrl(row) : null;
  if (gateway === "custom" && !url)
    throw new Error(
      "This payment method has no payment link yet. Ask the platform admin to add one.",
    );

  const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
  const existing = await sbAny(supabaseAdmin)
    .from("plugin_purchases")
    .select("gateway_reference")
    .eq("plugin_id", listing.id)
    .eq("buyer_workspace_id", input.workspaceId)
    .eq("status", "awaiting_payment")
    .limit(1)
    .maybeSingle();
  let reference = (existing.data as { gateway_reference?: string } | null)?.gateway_reference;
  if (!reference) {
    reference = `${gateway === "manual" ? "INV" : "PAY"}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const currency = (
      listing.currency || (await resolveWorkspaceCurrency(input.workspaceId))
    ).toUpperCase();
    const { error } = await sbAny(supabaseAdmin)
      .from("plugin_purchases")
      .insert({
        plugin_id: listing.id,
        buyer_user_id: userId,
        buyer_workspace_id: input.workspaceId,
        amount_cents: amount,
        currency,
        gateway,
        gateway_reference: reference,
        status: "awaiting_payment",
        metadata: { seats, pricing_model: listing.pricing_model, plugin_name: listing.name },
      });
    if (error) throw error;

    // Tell the platform admins there is a payment to confirm.
    const { data: admins } = await sbAny(supabaseAdmin)
      .from("user_roles")
      .select("user_id")
      .eq("role", "superadmin");
    const rows = ((admins ?? []) as Array<{ user_id: string }>).map((a) => ({
      user_id: a.user_id,
      category: "billing",
      title: `Plugin payment to confirm: ${listing.name}`,
      body: `${reference} · ${(amount / 100).toFixed(2)} ${currency} · ${
        gateway === "manual" ? "bank transfer / invoice" : "custom gateway"
      }`,
      action_url: "/admin/marketplace-ops?tab=payments",
      data: { plugin_id: listing.id, reference },
    }));
    if (rows.length) await sbAny(supabaseAdmin).from("notifications").insert(rows);
  }
  const link = url
    ? `${url}${url.includes("?") ? "&" : "?"}reference=${encodeURIComponent(reference)}`
    : undefined;
  return { free: false, pending: true, reference, url: link };
}

type OfflineRow = {
  id: string;
  plugin_id: string;
  buyer_user_id: string;
  buyer_workspace_id: string;
  amount_cents: number;
  currency: string;
  gateway: string;
  gateway_reference: string;
  status: string;
  metadata: { seats?: number; pricing_model?: string; plugin_name?: string } | null;
};

/** Super admin confirms an offline payment: issues the license. */
export async function approveOfflinePluginPayment(purchaseId: string) {
  const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
  const { data } = await sbAny(supabaseAdmin)
    .from("plugin_purchases")
    .select(
      "id, plugin_id, buyer_user_id, buyer_workspace_id, amount_cents, currency, gateway, gateway_reference, status, metadata",
    )
    .eq("id", purchaseId)
    .maybeSingle();
  const row = data as OfflineRow | null;
  if (!row || row.status !== "awaiting_payment")
    throw new Error("This payment is not waiting for confirmation.");
  // Drop the placeholder; the real purchase below carries the same reference.
  await sbAny(supabaseAdmin).from("plugin_purchases").delete().eq("id", row.id);
  const isSubscription = row.metadata?.pricing_model === "subscription";
  const { adminPurchasePlugin } = await import("@/lib/plugins/server/licensing.server");
  const res = await adminPurchasePlugin(
    {
      pluginId: row.plugin_id,
      workspaceId: row.buyer_workspace_id,
      gateway: row.gateway,
      gatewayReference: row.gateway_reference,
      amountCents: row.amount_cents,
      currency: row.currency,
      licenseType: isSubscription ? "subscription" : "perpetual",
      seats: Math.max(1, Number(row.metadata?.seats) || 1),
    },
    row.buyer_user_id,
  );
  await markPurchasePaid(res, isSubscription);
  await sbAny(supabaseAdmin)
    .from("notifications")
    .insert({
      user_id: row.buyer_user_id,
      category: "billing",
      title: `Payment confirmed: ${row.metadata?.plugin_name ?? "plugin"}`,
      body: "Your license is active. You can install the plugin now.",
      action_url: "/marketplace/plugins",
      data: { plugin_id: row.plugin_id, reference: row.gateway_reference },
    });
  return { ok: true };
}

/** Super admin rejects an offline payment. */
export async function rejectOfflinePluginPayment(purchaseId: string) {
  const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
  const { data } = await sbAny(supabaseAdmin)
    .from("plugin_purchases")
    .update({ status: "rejected" })
    .eq("id", purchaseId)
    .eq("status", "awaiting_payment")
    .select("buyer_user_id, metadata, gateway_reference")
    .maybeSingle();
  const row = data as Pick<OfflineRow, "buyer_user_id" | "metadata" | "gateway_reference"> | null;
  if (!row) throw new Error("This payment is not waiting for confirmation.");
  await sbAny(supabaseAdmin)
    .from("notifications")
    .insert({
      user_id: row.buyer_user_id,
      category: "billing",
      title: `Payment not confirmed: ${row.metadata?.plugin_name ?? "plugin"}`,
      body: `We could not confirm payment ${row.gateway_reference}. Contact support if you already paid.`,
      action_url: "/marketplace/plugins",
      data: { reference: row.gateway_reference },
    });
  return { ok: true };
}

/** Offline payments waiting for the Super Admin. */
export async function listOfflinePluginPayments() {
  const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
  const { data, error } = await sbAny(supabaseAdmin)
    .from("plugin_purchases")
    .select(
      "id, amount_cents, currency, gateway, gateway_reference, purchased_at, metadata, plugins(name, slug), workspaces:buyer_workspace_id(name)",
    )
    .eq("status", "awaiting_payment")
    .order("purchased_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return data ?? [];
}

/** Super Admin: all recent plugin purchases across awaiting_payment, paid, rejected, and refunded. */
export async function listAllPluginPurchases() {
  const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
  const { data, error } = await sbAny(supabaseAdmin)
    .from("plugin_purchases")
    .select(
      "id, plugin_id, license_id, amount_cents, fee_cents, net_cents, currency, gateway, gateway_reference, status, purchased_at, refunded_at, metadata, plugins(name, slug), workspaces:buyer_workspace_id(name)",
    )
    .order("purchased_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  return data ?? [];
}
