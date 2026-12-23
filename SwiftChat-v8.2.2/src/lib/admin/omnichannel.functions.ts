/**
 * Super Admin — Omnichannel & Platform Integrations Control Plane.
 *
 * Aggregates cross-tenant messaging channels (WhatsApp Cloud/QR, Messenger,
 * Instagram, Telegram, Viber, LINE, WeChat, Email, SMS, TikTok Business DM,
 * Social Channels, Live Chat Widgets), Third-Party Marketplace Connectors,
 * E-Commerce Stores, and Server OAuth / Webhook Readiness without ever
 * returning tokens, ciphertexts, or API secrets to the browser.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { sbAny } from "@/lib/supabase/untyped";
import { parseProvider } from "@/lib/inbox/channel-capabilities";

export type ChannelKind =
  | "messenger"
  | "instagram"
  | "telegram"
  | "viber"
  | "line"
  | "wechat"
  | "email"
  | "sms"
  | "tiktok_dm"
  | "social"
  | "widget"
  | "ecommerce";

export interface ChannelMatrixItem {
  key: string;
  label: string;
  adapter: string;
  connected: number;
  attention: number;
  total: number;
  envReady: boolean;
  envMode: "platform" | "tenant" | "mixed";
  webhookPath: string | null;
  adminRoute: string | null;
}

export interface OmnichannelAccountItem {
  id: string;
  channel: ChannelKind;
  channelLabel: string;
  subProvider: string | null;
  workspaceId: string;
  workspaceName: string;
  displayName: string;
  identifier: string | null;
  status: string;
  statusReason: string | null;
  connectedAt: string | null;
  lastVerifiedAt: string | null;
  tokenExpiresAt: string | null;
  webhookPath: string | null;
  details: Record<string, string | number | boolean | null>;
}

export interface PlatformEnvReadinessItem {
  id: string;
  label: string;
  scope: string;
  configured: boolean;
  vars: Array<{ name: string; set: boolean }>;
  callbackPath: string | null;
  webhookPath: string | null;
}

export interface MarketplaceConnectorItem {
  id: string;
  slug: string;
  name: string;
  category: string;
  tagline: string;
  vendor: string | null;
  version: string;
  status: string;
  featured: boolean;
  recommended: boolean;
  installCount: number;
  rating: number | null;
  docsUrl: string | null;
  updatedAt: string;
}

export interface EcommerceConnectionItem {
  id: string;
  workspaceId: string;
  workspaceName: string;
  name: string;
  platform: string;
  storeUrl: string;
  status: string;
  lastError: string | null;
  lastSyncAt: string | null;
  productsSynced: number;
  ordersSynced: number;
  customersSynced: number;
  createdAt: string;
}

export interface OmnichannelAdminOverview {
  kpis: {
    connectedChannels: number;
    totalAccounts: number;
    widgetsAndSocial: number;
    attentionCount: number;
    configuredOAuthModules: number;
    totalOAuthModules: number;
    activeConnectors: number;
    totalConnectors: number;
  };
  matrix: ChannelMatrixItem[];
  accounts: OmnichannelAccountItem[];
  envReadiness: PlatformEnvReadinessItem[];
  connectors: MarketplaceConnectorItem[];
  ecommerce: EcommerceConnectionItem[];
  tableNotices: string[];
}

async function assertPlatformStaff(
  supabase: Parameters<typeof sbAny>[0],
  userId: string,
  writeAccess = false,
) {
  const { data, error } = await sbAny(supabase)
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .in("role", ["superadmin", "support"]);
  if (error) throw new Error("Unable to verify platform role");
  const roles = ((data ?? []) as Array<{ role: string }>).map((r) => r.role);
  if (roles.length === 0) throw new Error("Forbidden: platform staff only");
  if (writeAccess && !roles.includes("superadmin")) {
    throw new Error("Forbidden: superadmin role required for this action");
  }
}

async function safeSelect<T>(
  table: string,
  queryFn: () => PromiseLike<{ data: unknown; error: { message: string } | null }>,
  notices: string[],
): Promise<T[]> {
  try {
    const res = await queryFn();
    if (res.error) {
      notices.push(`${table}: ${res.error.message}`);
      return [];
    }
    return (res.data ?? []) as T[];
  } catch (err) {
    notices.push(`${table}: ${err instanceof Error ? err.message : "query failed"}`);
    return [];
  }
}

function hasEnv(...names: string[]): boolean {
  return names.some((n) => Boolean(process.env[n]?.trim()));
}

function isConnectedStatus(status: string): boolean {
  return status === "connected" || status === "active" || status === "syncing";
}

function isAttentionStatus(status: string, reason: string | null): boolean {
  return (
    Boolean(reason) ||
    status === "error" ||
    status === "expired" ||
    status === "reauth_required" ||
    status === "pending_webhook" ||
    status === "pending"
  );
}

type ChannelMutationSpec = {
  table: string;
  applyStatus: (action: "suspend" | "enable", now: string) => Record<string, unknown>;
};

const CHANNEL_MUTATION_SPECS: Record<ChannelKind, ChannelMutationSpec> = {
  messenger: {
    table: "messenger_accounts",
    applyStatus: (a, now) => ({
      status: a === "enable" ? "connected" : "disconnected",
      status_reason: a === "suspend" ? "Suspended by Super Admin." : null,
      updated_at: now,
    }),
  },
  instagram: {
    table: "instagram_accounts",
    applyStatus: (a, now) => ({
      status: a === "enable" ? "connected" : "disconnected",
      status_reason: a === "suspend" ? "Suspended by Super Admin." : null,
      updated_at: now,
    }),
  },
  telegram: {
    table: "telegram_accounts",
    applyStatus: (a, now) => ({
      status: a === "enable" ? "connected" : "disconnected",
      status_reason: a === "suspend" ? "Suspended by Super Admin." : null,
      updated_at: now,
    }),
  },
  viber: {
    table: "viber_accounts",
    applyStatus: (a, now) => ({
      status: a === "enable" ? "connected" : "disconnected",
      status_reason: a === "suspend" ? "Suspended by Super Admin." : null,
      updated_at: now,
    }),
  },
  line: {
    table: "line_accounts",
    applyStatus: (a, now) => ({
      status: a === "enable" ? "connected" : "disconnected",
      status_reason: a === "suspend" ? "Suspended by Super Admin." : null,
      updated_at: now,
    }),
  },
  wechat: {
    table: "wechat_accounts",
    applyStatus: (a, now) => ({
      status: a === "enable" ? "connected" : "disconnected",
      status_reason: a === "suspend" ? "Suspended by Super Admin." : null,
      updated_at: now,
    }),
  },
  email: {
    table: "email_accounts",
    applyStatus: (a, now) => ({
      status: a === "enable" ? "connected" : "suspended",
      status_reason: a === "suspend" ? "Suspended by Super Admin." : null,
      updated_at: now,
    }),
  },
  sms: {
    table: "sms_accounts",
    applyStatus: (a, now) => ({
      status: a === "enable" ? "connected" : "suspended",
      status_reason: a === "suspend" ? "Suspended by Super Admin." : null,
      updated_at: now,
    }),
  },
  tiktok_dm: {
    table: "tiktok_business_accounts",
    applyStatus: (a, now) => ({
      status: a === "enable" ? "active" : "disconnected",
      last_error: a === "suspend" ? "Suspended by Super Admin." : null,
      updated_at: now,
    }),
  },
  social: {
    table: "social_channels",
    applyStatus: (a, now) => ({
      status: a === "enable" ? "connected" : "disconnected",
      token_refresh_error: a === "suspend" ? "Suspended by Super Admin." : null,
      updated_at: now,
    }),
  },
  widget: {
    table: "chat_widgets",
    applyStatus: (a, now) => ({
      is_active: a === "enable",
      updated_at: now,
    }),
  },
  ecommerce: {
    table: "ecommerce_connections",
    applyStatus: (a, now) => ({
      status: a === "enable" ? "connected" : "disconnected",
      last_error: a === "suspend" ? "Disconnected by Super Admin." : null,
      updated_at: now,
    }),
  },
};

export const getOmnichannelAdminOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<OmnichannelAdminOverview> => {
    await assertPlatformStaff(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
    const { googleOAuthConfig } = await import("@/lib/integrations/connector-config.server");
    const admin = sbAny(supabaseAdmin);
    const tableNotices: string[] = [];

    const [
      channelAccounts,
      qrSessions,
      messengerRows,
      instagramRows,
      telegramRows,
      viberRows,
      lineRows,
      wechatRows,
      emailRows,
      smsRows,
      tiktokDmRows,
      socialRows,
      widgetRows,
      ecommerceRows,
      connectorRows,
      googleCfg,
    ] = await Promise.all([
      safeSelect<{
        id: string;
        workspace_id: string | null;
        provider: string | null;
        status: string | null;
      }>(
        "channel_accounts",
        () => admin.from("channel_accounts").select("id, workspace_id, provider, status"),
        tableNotices,
      ),
      safeSelect<{ id: string; workspace_id: string; status: string }>(
        "whatsapp_qr_sessions",
        () => admin.from("whatsapp_qr_sessions").select("id, workspace_id, status"),
        tableNotices,
      ),
      safeSelect<{
        id: string;
        workspace_id: string;
        page_id: string;
        page_name: string | null;
        category: string | null;
        scopes: string[] | null;
        status: string;
        status_reason: string | null;
        connected_at: string;
        last_verified_at: string | null;
        token_expires_at: string | null;
      }>(
        "messenger_accounts",
        () =>
          admin
            .from("messenger_accounts")
            .select(
              "id, workspace_id, page_id, page_name, category, scopes, status, status_reason, connected_at, last_verified_at, token_expires_at",
            )
            .order("connected_at", { ascending: false }),
        tableNotices,
      ),
      safeSelect<{
        id: string;
        workspace_id: string;
        ig_user_id: string;
        username: string | null;
        name: string | null;
        page_id: string | null;
        page_name: string | null;
        scopes: string[] | null;
        status: string;
        status_reason: string | null;
        connected_at: string;
        last_verified_at: string | null;
        token_expires_at: string | null;
      }>(
        "instagram_accounts",
        () =>
          admin
            .from("instagram_accounts")
            .select(
              "id, workspace_id, ig_user_id, username, name, page_id, page_name, scopes, status, status_reason, connected_at, last_verified_at, token_expires_at",
            )
            .order("connected_at", { ascending: false }),
        tableNotices,
      ),
      safeSelect<{
        id: string;
        workspace_id: string;
        bot_id: string;
        bot_name: string | null;
        bot_username: string | null;
        status: string;
        status_reason: string | null;
        connected_at: string;
        last_verified_at: string | null;
      }>(
        "telegram_accounts",
        () =>
          admin
            .from("telegram_accounts")
            .select(
              "id, workspace_id, bot_id, bot_name, bot_username, status, status_reason, connected_at, last_verified_at",
            )
            .order("connected_at", { ascending: false }),
        tableNotices,
      ),
      safeSelect<{
        id: string;
        workspace_id: string;
        bot_id: string;
        bot_name: string | null;
        bot_uri: string | null;
        status: string;
        status_reason: string | null;
        connected_at: string;
        last_verified_at: string | null;
      }>(
        "viber_accounts",
        () =>
          admin
            .from("viber_accounts")
            .select(
              "id, workspace_id, bot_id, bot_name, bot_uri, status, status_reason, connected_at, last_verified_at",
            )
            .order("connected_at", { ascending: false }),
        tableNotices,
      ),
      safeSelect<{
        id: string;
        workspace_id: string;
        bot_user_id: string;
        basic_id: string | null;
        display_name: string | null;
        status: string;
        status_reason: string | null;
        connected_at: string;
        last_verified_at: string | null;
      }>(
        "line_accounts",
        () =>
          admin
            .from("line_accounts")
            .select(
              "id, workspace_id, bot_user_id, basic_id, display_name, status, status_reason, connected_at, last_verified_at",
            )
            .order("connected_at", { ascending: false }),
        tableNotices,
      ),
      safeSelect<{
        id: string;
        workspace_id: string;
        app_id: string;
        account_name: string | null;
        original_id: string | null;
        status: string;
        status_reason: string | null;
        connected_at: string;
        last_verified_at: string | null;
      }>(
        "wechat_accounts",
        () =>
          admin
            .from("wechat_accounts")
            .select(
              "id, workspace_id, app_id, account_name, original_id, status, status_reason, connected_at, last_verified_at",
            )
            .order("connected_at", { ascending: false }),
        tableNotices,
      ),
      safeSelect<{
        id: string;
        workspace_id: string;
        provider: string;
        display_name: string;
        from_email: string;
        inbound_address: string | null;
        status: string;
        status_reason: string | null;
        connected_at: string;
        last_verified_at: string | null;
      }>(
        "email_accounts",
        () =>
          admin
            .from("email_accounts")
            .select(
              "id, workspace_id, provider, display_name, from_email, inbound_address, status, status_reason, connected_at, last_verified_at",
            )
            .order("connected_at", { ascending: false }),
        tableNotices,
      ),
      safeSelect<{
        id: string;
        workspace_id: string;
        provider: string;
        display_name: string;
        phone_number: string;
        account_sid: string | null;
        status: string;
        status_reason: string | null;
        connected_at: string;
        last_verified_at: string | null;
      }>(
        "sms_accounts",
        () =>
          admin
            .from("sms_accounts")
            .select(
              "id, workspace_id, provider, display_name, phone_number, account_sid, status, status_reason, connected_at, last_verified_at",
            )
            .order("connected_at", { ascending: false }),
        tableNotices,
      ),
      safeSelect<{
        id: string;
        workspace_id: string;
        business_id: string;
        username: string | null;
        display_name: string | null;
        status: string;
        last_error: string | null;
        last_event_at: string | null;
        expires_at: string | null;
        created_at: string;
      }>(
        "tiktok_business_accounts",
        () =>
          admin
            .from("tiktok_business_accounts")
            .select(
              "id, workspace_id, business_id, username, display_name, status, last_error, last_event_at, expires_at, created_at",
            )
            .order("created_at", { ascending: false }),
        tableNotices,
      ),
      safeSelect<{
        id: string;
        workspace_id: string;
        platform: string;
        name: string;
        username: string | null;
        external_id: string | null;
        status: string;
        last_health_check_at: string | null;
        token_expires_at: string | null;
        token_refresh_error: string | null;
        created_at: string;
      }>(
        "social_channels",
        () =>
          admin
            .from("social_channels")
            .select(
              "id, workspace_id, platform, name, username, external_id, status, last_health_check_at, token_expires_at, token_refresh_error, created_at",
            )
            .order("created_at", { ascending: false }),
        tableNotices,
      ),
      safeSelect<{
        id: string;
        workspace_id: string;
        name: string;
        is_active: boolean;
        allowed_domains: string[] | null;
        chatbot_id: string | null;
        created_at: string;
        updated_at: string;
      }>(
        "chat_widgets",
        () =>
          admin
            .from("chat_widgets")
            .select(
              "id, workspace_id, name, is_active, allowed_domains, chatbot_id, created_at, updated_at",
            )
            .order("created_at", { ascending: false }),
        tableNotices,
      ),
      safeSelect<{
        id: string;
        workspace_id: string;
        name: string;
        platform: string;
        store_url: string;
        status: string;
        last_error: string | null;
        last_sync_at: string | null;
        products_synced: number;
        orders_synced: number;
        customers_synced: number;
        created_at: string;
      }>(
        "ecommerce_connections",
        () =>
          admin
            .from("ecommerce_connections")
            .select(
              "id, workspace_id, name, platform, store_url, status, last_error, last_sync_at, products_synced, orders_synced, customers_synced, created_at",
            )
            .order("created_at", { ascending: false }),
        tableNotices,
      ),
      safeSelect<{
        id: string;
        slug: string;
        name: string;
        category: string;
        tagline: string;
        vendor: string | null;
        version: string;
        status: string;
        featured: boolean;
        recommended: boolean;
        install_count: number;
        rating: number | null;
        docs_url: string | null;
        updated_at: string;
      }>(
        "marketplace_integrations",
        () =>
          admin
            .from("marketplace_integrations")
            .select(
              "id, slug, name, category, tagline, vendor, version, status, featured, recommended, install_count, rating, docs_url, updated_at",
            )
            .order("install_count", { ascending: false }),
        tableNotices,
      ),
      googleOAuthConfig().catch(() => ({ clientId: null, clientSecret: null })),
    ]);

    // Collect distinct workspace IDs across all tables for name resolution
    const workspaceIdSet = new Set<string>();
    const addWs = (id: string | null | undefined) => {
      if (id) workspaceIdSet.add(id);
    };
    messengerRows.forEach((r) => addWs(r.workspace_id));
    instagramRows.forEach((r) => addWs(r.workspace_id));
    telegramRows.forEach((r) => addWs(r.workspace_id));
    viberRows.forEach((r) => addWs(r.workspace_id));
    lineRows.forEach((r) => addWs(r.workspace_id));
    wechatRows.forEach((r) => addWs(r.workspace_id));
    emailRows.forEach((r) => addWs(r.workspace_id));
    smsRows.forEach((r) => addWs(r.workspace_id));
    tiktokDmRows.forEach((r) => addWs(r.workspace_id));
    socialRows.forEach((r) => addWs(r.workspace_id));
    widgetRows.forEach((r) => addWs(r.workspace_id));
    ecommerceRows.forEach((r) => addWs(r.workspace_id));

    const wsNames = new Map<string, string>();
    const wsIds = Array.from(workspaceIdSet);
    if (wsIds.length > 0) {
      const wsRows = await safeSelect<{ id: string; name: string | null }>(
        "workspaces",
        () => admin.from("workspaces").select("id, name").in("id", wsIds),
        tableNotices,
      );
      for (const w of wsRows) {
        if (w.name) wsNames.set(w.id, w.name);
      }
    }
    const wsLabel = (id: string) => wsNames.get(id) ?? id.slice(0, 8);

    // Flatten accounts across every non-WhatsApp channel + social + widgets
    const accounts: OmnichannelAccountItem[] = [
      ...messengerRows.map((r) => ({
        id: r.id,
        channel: "messenger" as const,
        channelLabel: "Messenger",
        subProvider: r.category,
        workspaceId: r.workspace_id,
        workspaceName: wsLabel(r.workspace_id),
        displayName: r.page_name || `Page ${r.page_id}`,
        identifier: `Page ID: ${r.page_id}`,
        status: r.status,
        statusReason: r.status_reason,
        connectedAt: r.connected_at,
        lastVerifiedAt: r.last_verified_at,
        tokenExpiresAt: r.token_expires_at,
        webhookPath: "/api/public/webhooks/messenger",
        details: {
          pageId: r.page_id,
          category: r.category,
          scopes: (r.scopes ?? []).join(", ") || "default",
        },
      })),
      ...instagramRows.map((r) => ({
        id: r.id,
        channel: "instagram" as const,
        channelLabel: "Instagram",
        subProvider: r.page_name ? `Linked to ${r.page_name}` : null,
        workspaceId: r.workspace_id,
        workspaceName: wsLabel(r.workspace_id),
        displayName: r.name || (r.username ? `@${r.username}` : `IG ${r.ig_user_id}`),
        identifier: r.username ? `@${r.username} (${r.ig_user_id})` : `IG ID: ${r.ig_user_id}`,
        status: r.status,
        statusReason: r.status_reason,
        connectedAt: r.connected_at,
        lastVerifiedAt: r.last_verified_at,
        tokenExpiresAt: r.token_expires_at,
        webhookPath: "/api/public/webhooks/instagram",
        details: {
          igUserId: r.ig_user_id,
          linkedPageId: r.page_id,
          scopes: (r.scopes ?? []).join(", ") || "default",
        },
      })),
      ...telegramRows.map((r) => ({
        id: r.id,
        channel: "telegram" as const,
        channelLabel: "Telegram",
        subProvider: "Bot API",
        workspaceId: r.workspace_id,
        workspaceName: wsLabel(r.workspace_id),
        displayName: r.bot_name || (r.bot_username ? `@${r.bot_username}` : `Bot ${r.bot_id}`),
        identifier: r.bot_username ? `@${r.bot_username}` : `Bot ID: ${r.bot_id}`,
        status: r.status,
        statusReason: r.status_reason,
        connectedAt: r.connected_at,
        lastVerifiedAt: r.last_verified_at,
        tokenExpiresAt: null,
        webhookPath: `/api/public/webhooks/telegram/${r.id}`,
        details: { botId: r.bot_id, botUsername: r.bot_username },
      })),
      ...viberRows.map((r) => ({
        id: r.id,
        channel: "viber" as const,
        channelLabel: "Viber",
        subProvider: "Public Account",
        workspaceId: r.workspace_id,
        workspaceName: wsLabel(r.workspace_id),
        displayName: r.bot_name || r.bot_uri || `Bot ${r.bot_id}`,
        identifier: r.bot_uri ? `viber://${r.bot_uri}` : `Bot ID: ${r.bot_id}`,
        status: r.status,
        statusReason: r.status_reason,
        connectedAt: r.connected_at,
        lastVerifiedAt: r.last_verified_at,
        tokenExpiresAt: null,
        webhookPath: `/api/public/webhooks/viber/${r.id}`,
        details: { botId: r.bot_id, botUri: r.bot_uri },
      })),
      ...lineRows.map((r) => ({
        id: r.id,
        channel: "line" as const,
        channelLabel: "LINE",
        subProvider: "Official Account",
        workspaceId: r.workspace_id,
        workspaceName: wsLabel(r.workspace_id),
        displayName: r.display_name || r.basic_id || r.bot_user_id,
        identifier: r.basic_id || r.bot_user_id,
        status: r.status,
        statusReason: r.status_reason,
        connectedAt: r.connected_at,
        lastVerifiedAt: r.last_verified_at,
        tokenExpiresAt: null,
        webhookPath: `/api/public/webhooks/line/${r.id}`,
        details: { botUserId: r.bot_user_id, basicId: r.basic_id },
      })),
      ...wechatRows.map((r) => ({
        id: r.id,
        channel: "wechat" as const,
        channelLabel: "WeChat",
        subProvider: "Official Account",
        workspaceId: r.workspace_id,
        workspaceName: wsLabel(r.workspace_id),
        displayName: r.account_name || r.app_id,
        identifier: `AppID: ${r.app_id}`,
        status: r.status,
        statusReason: r.status_reason,
        connectedAt: r.connected_at,
        lastVerifiedAt: r.last_verified_at,
        tokenExpiresAt: null,
        webhookPath: `/api/public/webhooks/wechat/${r.id}`,
        details: { appId: r.app_id, originalId: r.original_id },
      })),
      ...emailRows.map((r) => ({
        id: r.id,
        channel: "email" as const,
        channelLabel: "Email",
        subProvider: r.provider,
        workspaceId: r.workspace_id,
        workspaceName: wsLabel(r.workspace_id),
        displayName: r.display_name || r.from_email,
        identifier: r.from_email,
        status: r.status,
        statusReason: r.status_reason,
        connectedAt: r.connected_at,
        lastVerifiedAt: r.last_verified_at,
        tokenExpiresAt: null,
        webhookPath: `/api/public/webhooks/email/${r.id}`,
        details: { provider: r.provider, inboundAddress: r.inbound_address },
      })),
      ...smsRows.map((r) => ({
        id: r.id,
        channel: "sms" as const,
        channelLabel: "SMS",
        subProvider: r.provider,
        workspaceId: r.workspace_id,
        workspaceName: wsLabel(r.workspace_id),
        displayName: r.display_name || r.phone_number,
        identifier: r.phone_number,
        status: r.status,
        statusReason: r.status_reason,
        connectedAt: r.connected_at,
        lastVerifiedAt: r.last_verified_at,
        tokenExpiresAt: null,
        webhookPath: "/api/public/webhooks/sms/twilio",
        details: { provider: r.provider, accountSid: r.account_sid },
      })),
      ...tiktokDmRows.map((r) => ({
        id: r.id,
        channel: "tiktok_dm" as const,
        channelLabel: "TikTok DM",
        subProvider: "Business Messaging",
        workspaceId: r.workspace_id,
        workspaceName: wsLabel(r.workspace_id),
        displayName: r.display_name || (r.username ? `@${r.username}` : r.business_id),
        identifier: r.username ? `@${r.username}` : `Biz ID: ${r.business_id}`,
        status: r.status,
        statusReason: r.last_error,
        connectedAt: r.created_at,
        lastVerifiedAt: r.last_event_at,
        tokenExpiresAt: r.expires_at,
        webhookPath: "/api/public/webhooks/tiktok",
        details: { businessId: r.business_id, username: r.username },
      })),
      ...socialRows.map((r) => ({
        id: r.id,
        channel: "social" as const,
        channelLabel: `Social (${r.platform})`,
        subProvider: r.platform,
        workspaceId: r.workspace_id,
        workspaceName: wsLabel(r.workspace_id),
        displayName: r.name,
        identifier: r.username ? `@${r.username}` : r.external_id,
        status: r.status,
        statusReason: r.token_refresh_error,
        connectedAt: r.created_at,
        lastVerifiedAt: r.last_health_check_at,
        tokenExpiresAt: r.token_expires_at,
        webhookPath: `/api/public/social/${r.platform}-callback`,
        details: { platform: r.platform, externalId: r.external_id },
      })),
      ...widgetRows.map((r) => ({
        id: r.id,
        channel: "widget" as const,
        channelLabel: "WebChat Widget",
        subProvider: r.chatbot_id ? "Bot-backed" : "Live agent",
        workspaceId: r.workspace_id,
        workspaceName: wsLabel(r.workspace_id),
        displayName: r.name,
        identifier:
          (r.allowed_domains ?? []).length > 0
            ? (r.allowed_domains ?? []).slice(0, 2).join(", ")
            : "All origins",
        status: r.is_active ? "connected" : "disconnected",
        statusReason: r.is_active ? null : "Widget disabled",
        connectedAt: r.created_at,
        lastVerifiedAt: r.updated_at,
        tokenExpiresAt: null,
        webhookPath: null,
        details: {
          allowedDomains: (r.allowed_domains ?? []).join(", ") || "*",
          chatbotLinked: Boolean(r.chatbot_id),
        },
      })),
    ];

    // Env / OAuth readiness checks (boolean presence only — never values)
    const metaEnv = hasEnv("META_APP_ID") && hasEnv("META_APP_SECRET");
    const googleAppEnv = Boolean(googleCfg.clientId && googleCfg.clientSecret);
    const encSecret = process.env.APP_USER_CONNECTION_KEY_SECRET;
    const googleEncOk = Boolean(encSecret && Buffer.from(encSecret, "base64").length === 32);

    const envReadiness: PlatformEnvReadinessItem[] = [
      {
        id: "whatsapp",
        label: "WhatsApp Cloud API",
        scope: "Messaging & Templates",
        configured:
          hasEnv("WHATSAPP_ACCESS_TOKEN") && hasEnv("WHATSAPP_APP_SECRET", "META_APP_SECRET"),
        vars: [
          { name: "WHATSAPP_ACCESS_TOKEN", set: hasEnv("WHATSAPP_ACCESS_TOKEN") },
          { name: "WHATSAPP_APP_SECRET", set: hasEnv("WHATSAPP_APP_SECRET", "META_APP_SECRET") },
          {
            name: "WHATSAPP_WEBHOOK_VERIFY_TOKEN",
            set: hasEnv("WHATSAPP_WEBHOOK_VERIFY_TOKEN", "META_WEBHOOK_VERIFY_TOKEN"),
          },
        ],
        callbackPath: null,
        webhookPath: "/api/public/webhooks/whatsapp",
      },
      {
        id: "meta",
        label: "Meta App (Messenger & Instagram)",
        scope: "Page OAuth & Messaging",
        configured: metaEnv,
        vars: [
          { name: "META_APP_ID", set: hasEnv("META_APP_ID") },
          { name: "META_APP_SECRET", set: hasEnv("META_APP_SECRET") },
          {
            name: "META_WEBHOOK_VERIFY_TOKEN",
            set: hasEnv(
              "META_WEBHOOK_VERIFY_TOKEN",
              "MESSENGER_WEBHOOK_VERIFY_TOKEN",
              "IG_WEBHOOK_VERIFY_TOKEN",
            ),
          },
        ],
        callbackPath: "/api/public/messenger/callback",
        webhookPath: "/api/public/webhooks/messenger",
      },
      {
        id: "google",
        label: "Google Workspace / Gmail / Calendar",
        scope: "DB Settings or Env OAuth",
        configured: googleAppEnv && googleEncOk,
        vars: [
          { name: "GOOGLE CLIENT ID", set: Boolean(googleCfg.clientId) },
          { name: "GOOGLE CLIENT SECRET", set: Boolean(googleCfg.clientSecret) },
          { name: "APP_USER_CONNECTION_KEY_SECRET (32B)", set: googleEncOk },
        ],
        callbackPath: "/api/public/integrations/google-workspace/callback",
        webhookPath: null,
      },
      {
        id: "tiktok_dm",
        label: "TikTok Business Messaging",
        scope: "TikTok DM OAuth & Webhook",
        configured: hasEnv("TIKTOK_BUSINESS_APP_ID") && hasEnv("TIKTOK_BUSINESS_APP_SECRET"),
        vars: [
          { name: "TIKTOK_BUSINESS_APP_ID", set: hasEnv("TIKTOK_BUSINESS_APP_ID") },
          { name: "TIKTOK_BUSINESS_APP_SECRET", set: hasEnv("TIKTOK_BUSINESS_APP_SECRET") },
        ],
        callbackPath: "/api/public/tiktok-dm/callback",
        webhookPath: "/api/public/webhooks/tiktok",
      },
      {
        id: "tiktok_social",
        label: "TikTok Social Publishing",
        scope: "Content OAuth",
        configured: hasEnv("TIKTOK_CLIENT_KEY") && hasEnv("TIKTOK_CLIENT_SECRET"),
        vars: [
          { name: "TIKTOK_CLIENT_KEY", set: hasEnv("TIKTOK_CLIENT_KEY") },
          { name: "TIKTOK_CLIENT_SECRET", set: hasEnv("TIKTOK_CLIENT_SECRET") },
        ],
        callbackPath: "/api/public/social/tiktok-callback",
        webhookPath: null,
      },
      {
        id: "youtube",
        label: "YouTube Channel & Comments",
        scope: "Google YouTube OAuth",
        configured:
          hasEnv("YOUTUBE_CLIENT_ID", "GOOGLE_CLIENT_ID") &&
          hasEnv("YOUTUBE_CLIENT_SECRET", "GOOGLE_CLIENT_SECRET"),
        vars: [
          { name: "YOUTUBE_CLIENT_ID", set: hasEnv("YOUTUBE_CLIENT_ID", "GOOGLE_CLIENT_ID") },
          {
            name: "YOUTUBE_CLIENT_SECRET",
            set: hasEnv("YOUTUBE_CLIENT_SECRET", "GOOGLE_CLIENT_SECRET"),
          },
        ],
        callbackPath: "/api/public/social/youtube-callback",
        webhookPath: null,
      },
      {
        id: "linkedin",
        label: "LinkedIn Social Publishing",
        scope: "Member OAuth",
        configured: hasEnv("LINKEDIN_CLIENT_ID") && hasEnv("LINKEDIN_CLIENT_SECRET"),
        vars: [
          { name: "LINKEDIN_CLIENT_ID", set: hasEnv("LINKEDIN_CLIENT_ID") },
          { name: "LINKEDIN_CLIENT_SECRET", set: hasEnv("LINKEDIN_CLIENT_SECRET") },
        ],
        callbackPath: "/api/public/social/linkedin-callback",
        webhookPath: null,
      },
      {
        id: "x",
        label: "X (Twitter) Social",
        scope: "PKCE OAuth 2.0",
        configured: hasEnv("X_CLIENT_ID") && hasEnv("X_CLIENT_SECRET"),
        vars: [
          { name: "X_CLIENT_ID", set: hasEnv("X_CLIENT_ID") },
          { name: "X_CLIENT_SECRET", set: hasEnv("X_CLIENT_SECRET") },
        ],
        callbackPath: "/api/public/social/x-callback",
        webhookPath: null,
      },
      {
        id: "threads",
        label: "Meta Threads Social",
        scope: "Threads OAuth",
        configured: hasEnv("THREADS_APP_ID") && hasEnv("THREADS_APP_SECRET"),
        vars: [
          { name: "THREADS_APP_ID", set: hasEnv("THREADS_APP_ID") },
          { name: "THREADS_APP_SECRET", set: hasEnv("THREADS_APP_SECRET") },
        ],
        callbackPath: "/api/public/social/threads-callback",
        webhookPath: null,
      },
      {
        id: "microsoft",
        label: "Microsoft Calendar",
        scope: "Booking Sync OAuth",
        configured:
          hasEnv("MICROSOFT_CALENDAR_CLIENT_ID") && hasEnv("MICROSOFT_CALENDAR_CLIENT_SECRET"),
        vars: [
          { name: "MICROSOFT_CALENDAR_CLIENT_ID", set: hasEnv("MICROSOFT_CALENDAR_CLIENT_ID") },
          {
            name: "MICROSOFT_CALENDAR_CLIENT_SECRET",
            set: hasEnv("MICROSOFT_CALENDAR_CLIENT_SECRET"),
          },
        ],
        callbackPath: "/api/public/booking/microsoft-calendar/callback",
        webhookPath: null,
      },
      {
        id: "sms_email",
        label: "Default Twilio SMS & Resend Email",
        scope: "Fallback Platform Relay",
        configured:
          hasEnv("RESEND_API_KEY") || (hasEnv("TWILIO_ACCOUNT_SID") && hasEnv("TWILIO_AUTH_TOKEN")),
        vars: [
          { name: "RESEND_API_KEY", set: hasEnv("RESEND_API_KEY") },
          { name: "TWILIO_ACCOUNT_SID", set: hasEnv("TWILIO_ACCOUNT_SID") },
          { name: "TWILIO_AUTH_TOKEN", set: hasEnv("TWILIO_AUTH_TOKEN") },
        ],
        callbackPath: null,
        webhookPath: "/api/public/webhooks/sms/twilio",
      },
    ];

    const waCloudConnected = channelAccounts.filter((r) => r.status === "connected").length;
    const waCloudUnsupported = channelAccounts.filter((r) => !parseProvider(r.provider).ok).length;
    const waCloudAttention =
      channelAccounts.filter((r) => r.status !== "connected" && r.status !== "disconnected")
        .length + waCloudUnsupported;

    const qrConnected = qrSessions.filter((r) => r.status === "connected").length;
    const qrAttention = qrSessions.filter((r) => r.status === "error").length;

    const countStats = <
      T extends {
        status: string;
        status_reason?: string | null;
        last_error?: string | null;
        token_refresh_error?: string | null;
      },
    >(
      rows: T[],
    ) => ({
      connected: rows.filter((r) => isConnectedStatus(r.status)).length,
      attention: rows.filter((r) =>
        isAttentionStatus(
          r.status,
          r.status_reason ?? r.last_error ?? r.token_refresh_error ?? null,
        ),
      ).length,
      total: rows.length,
    });

    const mStats = countStats(messengerRows);
    const igStats = countStats(instagramRows);
    const tgStats = countStats(telegramRows);
    const vbStats = countStats(viberRows);
    const lnStats = countStats(lineRows);
    const wcStats = countStats(wechatRows);
    const emStats = countStats(emailRows);
    const smStats = countStats(smsRows);
    const ttStats = countStats(tiktokDmRows);
    const scStats = countStats(socialRows);
    const wdConnected = widgetRows.filter((w) => w.is_active).length;

    const matrix: ChannelMatrixItem[] = [
      {
        key: "whatsapp_cloud",
        label: "WhatsApp Cloud API",
        adapter: "Meta Graph API",
        connected: waCloudConnected,
        attention: waCloudAttention,
        total: channelAccounts.length,
        envReady:
          hasEnv("WHATSAPP_ACCESS_TOKEN") && hasEnv("WHATSAPP_APP_SECRET", "META_APP_SECRET"),
        envMode: "mixed",
        webhookPath: "/api/public/webhooks/whatsapp",
        adminRoute: "/admin/whatsapp",
      },
      {
        key: "whatsapp_qr",
        label: "WhatsApp QR Devices",
        adapter: "Baileys Worker",
        connected: qrConnected,
        attention: qrAttention,
        total: qrSessions.length,
        envReady: true,
        envMode: "tenant",
        webhookPath: "/api/public/whatsapp/qr-webhook",
        adminRoute: "/admin/whatsapp",
      },
      {
        key: "messenger",
        label: "Facebook Messenger",
        adapter: "Meta Graph API",
        ...mStats,
        envReady: metaEnv,
        envMode: "platform",
        webhookPath: "/api/public/webhooks/messenger",
        adminRoute: null,
      },
      {
        key: "instagram",
        label: "Instagram Direct",
        adapter: "Meta Graph API",
        ...igStats,
        envReady: metaEnv,
        envMode: "platform",
        webhookPath: "/api/public/webhooks/instagram",
        adminRoute: null,
      },
      {
        key: "telegram",
        label: "Telegram Bots",
        adapter: "Bot Token API",
        ...tgStats,
        envReady: true,
        envMode: "tenant",
        webhookPath: "/api/public/webhooks/telegram/:accountId",
        adminRoute: null,
      },
      {
        key: "viber",
        label: "Viber Bots",
        adapter: "Viber REST API",
        ...vbStats,
        envReady: true,
        envMode: "tenant",
        webhookPath: "/api/public/webhooks/viber/:accountId",
        adminRoute: null,
      },
      {
        key: "line",
        label: "LINE Official",
        adapter: "LINE Messaging API",
        ...lnStats,
        envReady: true,
        envMode: "tenant",
        webhookPath: "/api/public/webhooks/line/:accountId",
        adminRoute: null,
      },
      {
        key: "wechat",
        label: "WeChat Official",
        adapter: "WeChat MP API",
        ...wcStats,
        envReady: true,
        envMode: "tenant",
        webhookPath: "/api/public/webhooks/wechat/:accountId",
        adminRoute: null,
      },
      {
        key: "email",
        label: "Email Inbox",
        adapter: "Resend / SMTP",
        ...emStats,
        envReady: hasEnv("RESEND_API_KEY") || emStats.total > 0,
        envMode: "mixed",
        webhookPath: "/api/public/webhooks/email/:accountId",
        adminRoute: null,
      },
      {
        key: "sms",
        label: "SMS Gateway",
        adapter: "Twilio / Custom",
        ...smStats,
        envReady:
          (hasEnv("TWILIO_ACCOUNT_SID") && hasEnv("TWILIO_AUTH_TOKEN")) || smStats.total > 0,
        envMode: "mixed",
        webhookPath: "/api/public/webhooks/sms/twilio",
        adminRoute: null,
      },
      {
        key: "tiktok_dm",
        label: "TikTok Business DM",
        adapter: "TikTok Business API",
        ...ttStats,
        envReady: hasEnv("TIKTOK_BUSINESS_APP_ID") && hasEnv("TIKTOK_BUSINESS_APP_SECRET"),
        envMode: "platform",
        webhookPath: "/api/public/webhooks/tiktok",
        adminRoute: null,
      },
      {
        key: "widget",
        label: "Live WebChat Widgets",
        adapter: "Embed JS SDK",
        connected: wdConnected,
        attention: widgetRows.length - wdConnected,
        total: widgetRows.length,
        envReady: true,
        envMode: "tenant",
        webhookPath: null,
        adminRoute: null,
      },
      {
        key: "social",
        label: "Social Channels",
        adapter: "OAuth (X / LI / YT / TT)",
        ...scStats,
        envReady: envReadiness.some(
          (e) =>
            ["youtube", "linkedin", "tiktok_social", "x", "threads"].includes(e.id) && e.configured,
        ),
        envMode: "platform",
        webhookPath: "/api/public/social/:platform-callback",
        adminRoute: null,
      },
    ];

    const ecommerce: EcommerceConnectionItem[] = ecommerceRows.map((r) => ({
      id: r.id,
      workspaceId: r.workspace_id,
      workspaceName: wsLabel(r.workspace_id),
      name: r.name,
      platform: r.platform,
      storeUrl: r.store_url,
      status: r.status,
      lastError: r.last_error,
      lastSyncAt: r.last_sync_at,
      productsSynced: r.products_synced,
      ordersSynced: r.orders_synced,
      customersSynced: r.customers_synced,
      createdAt: r.created_at,
    }));

    const connectors: MarketplaceConnectorItem[] = connectorRows.map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      category: r.category,
      tagline: r.tagline,
      vendor: r.vendor,
      version: r.version,
      status: r.status,
      featured: r.featured,
      recommended: r.recommended,
      installCount: r.install_count,
      rating: r.rating,
      docsUrl: r.docs_url,
      updatedAt: r.updated_at,
    }));

    const connectedMessaging =
      waCloudConnected +
      qrConnected +
      mStats.connected +
      igStats.connected +
      tgStats.connected +
      vbStats.connected +
      lnStats.connected +
      wcStats.connected +
      emStats.connected +
      smStats.connected +
      ttStats.connected;

    const totalAccounts = matrix.reduce((acc, m) => acc + m.total, 0);
    const attentionCount =
      waCloudAttention +
      qrAttention +
      accounts.filter((a) => a.channel !== "widget" && isAttentionStatus(a.status, a.statusReason))
        .length +
      ecommerce.filter((e) => e.status === "error").length;

    return {
      kpis: {
        connectedChannels: connectedMessaging,
        totalAccounts,
        widgetsAndSocial: wdConnected + scStats.connected,
        attentionCount,
        configuredOAuthModules: envReadiness.filter((e) => e.configured).length,
        totalOAuthModules: envReadiness.length,
        activeConnectors: connectors.filter(
          (c) => c.status !== "disabled" && c.status !== "deprecated",
        ).length,
        totalConnectors: connectors.length,
      },
      matrix,
      accounts,
      envReadiness,
      connectors,
      ecommerce,
      tableNotices,
    };
  });

const channelMutationInput = z.object({
  channel: z.enum([
    "messenger",
    "instagram",
    "telegram",
    "viber",
    "line",
    "wechat",
    "email",
    "sms",
    "tiktok_dm",
    "social",
    "widget",
    "ecommerce",
  ]),
  ids: z.array(z.string().uuid()).min(1).max(100),
  action: z.enum(["suspend", "enable", "delete"]),
});

export const setOmnichannelAccountState = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v: unknown) => channelMutationInput.parse(v))
  .handler(async ({ data, context }) => {
    await assertPlatformStaff(context.supabase, context.userId, true);
    const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
    const spec = CHANNEL_MUTATION_SPECS[data.channel];
    const admin = sbAny(supabaseAdmin);
    const now = new Date().toISOString();

    if (data.action === "delete") {
      const { data: deleted, error } = await admin
        .from(spec.table)
        .delete()
        .in("id", data.ids)
        .select("id");
      if (error) throw new Error(error.message);
      return { affected: ((deleted ?? []) as Array<{ id: string }>).length };
    }

    const patch = spec.applyStatus(data.action, now);
    const { data: updated, error } = await admin
      .from(spec.table)
      .update(patch)
      .in("id", data.ids)
      .select("id");
    if (error) throw new Error(error.message);
    return { affected: ((updated ?? []) as Array<{ id: string }>).length };
  });

export const setMarketplaceConnectorState = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        status: z.enum(["available", "beta", "coming_soon", "disabled"]).optional(),
        featured: z.boolean().optional(),
        recommended: z.boolean().optional(),
      })
      .parse(v),
  )
  .handler(async ({ data, context }) => {
    await assertPlatformStaff(context.supabase, context.userId, true);
    const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (data.status !== undefined) patch.status = data.status;
    if (data.featured !== undefined) patch.featured = data.featured;
    if (data.recommended !== undefined) patch.recommended = data.recommended;
    const { error } = await sbAny(supabaseAdmin)
      .from("marketplace_integrations")
      .update(patch)
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
