/**
 * Super Admin — API Gateway Governance (`webhook_endpoints`, `oauth_clients`, `api_gateway_logs`).
 *
 * Extends `/admin/developer` beyond API keys & signing secrets to give Super Admin
 * visibility and lifecycle control over outbound tenant webhook endpoints, OAuth 2.0
 * client approvals/revocations, and cross-tenant API gateway traffic & latency logs.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  requireAdminRead,
  requireAdminWrite,
  resolveOrgNameMap,
  safeAdminQuery,
  workspaceLabel,
} from "./server/operations-shared.server";

export interface OutboundEndpointAdminItem {
  id: string;
  organizationId: string;
  organizationName: string;
  name: string;
  url: string;
  status: "active" | "paused" | "disabled";
  consecutiveFailures: number;
  lastStatusCode: number | null;
  autoDisabledAt: string | null;
  autoDisabledReason: string | null;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  createdAt: string;
}

export interface OAuthClientAdminItem {
  id: string;
  organizationId: string;
  organizationName: string;
  name: string;
  clientId: string;
  clientType: string;
  approved: boolean;
  isFirstParty: boolean;
  allowedScopes: string[];
  redirectUris: string[];
  revokedAt: string | null;
  createdAt: string;
}

export interface ApiGatewayLogAdminItem {
  id: string;
  organizationId: string | null;
  organizationName: string;
  method: string;
  path: string;
  statusCode: number;
  latencyMs: number;
  ip: string | null;
  error: string | null;
  createdAt: string;
}

export interface DeveloperGatewayOverview {
  kpis: {
    activeEndpoints: number;
    failingEndpoints: number;
    approvedOAuthApps: number;
    pendingOAuthApps: number;
    recentApiRequests: number;
    apiErrorRatePct: number;
    avgLatencyMs: number;
  };
  endpoints: OutboundEndpointAdminItem[];
  oauthApps: OAuthClientAdminItem[];
  gatewayLogs: ApiGatewayLogAdminItem[];
  tableNotices: string[];
}

export const getDeveloperGatewayOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<DeveloperGatewayOverview> => {
    const admin = await requireAdminRead(context.supabase, context.userId);
    const tableNotices: string[] = [];

    const [endpointRows, oauthRows, logRows] = await Promise.all([
      safeAdminQuery<{
        id: string;
        organization_id: string;
        name: string;
        url: string;
        status: "active" | "paused" | "disabled";
        consecutive_failures: number | null;
        last_status_code: number | null;
        auto_disabled_at: string | null;
        auto_disabled_reason: string | null;
        last_success_at: string | null;
        last_failure_at: string | null;
        created_at: string;
      }>(
        "webhook_endpoints",
        () =>
          admin
            .from("webhook_endpoints")
            .select(
              "id, organization_id, name, url, status, consecutive_failures, last_status_code, auto_disabled_at, auto_disabled_reason, last_success_at, last_failure_at, created_at",
            )
            .order("created_at", { ascending: false })
            .limit(200),
        tableNotices,
      ),
      safeAdminQuery<{
        id: string;
        organization_id: string;
        name: string;
        client_id: string;
        client_type: string;
        approved: boolean;
        is_first_party: boolean;
        allowed_scopes: string[] | null;
        redirect_uris: string[] | null;
        revoked_at: string | null;
        created_at: string;
      }>(
        "oauth_clients",
        () =>
          admin
            .from("oauth_clients")
            .select(
              "id, organization_id, name, client_id, client_type, approved, is_first_party, allowed_scopes, redirect_uris, revoked_at, created_at",
            )
            .order("created_at", { ascending: false })
            .limit(200),
        tableNotices,
      ),
      safeAdminQuery<{
        id: string;
        organization_id: string | null;
        method: string;
        path: string;
        status_code: number;
        latency_ms: number;
        ip: string | null;
        error: string | null;
        created_at: string;
      }>(
        "api_gateway_logs",
        () =>
          admin
            .from("api_gateway_logs")
            .select(
              "id, organization_id, method, path, status_code, latency_ms, ip, error, created_at",
            )
            .order("created_at", { ascending: false })
            .limit(250),
        tableNotices,
      ),
    ]);

    const orgMap = await resolveOrgNameMap(
      admin,
      [
        ...endpointRows.map((e) => e.organization_id),
        ...oauthRows.map((o) => o.organization_id),
        ...logRows.map((l) => l.organization_id),
      ],
      tableNotices,
    );

    const endpoints: OutboundEndpointAdminItem[] = endpointRows.map((e) => ({
      id: e.id,
      organizationId: e.organization_id,
      organizationName: workspaceLabel(orgMap, e.organization_id),
      name: e.name,
      url: e.url,
      status: e.status,
      consecutiveFailures: Number(e.consecutive_failures ?? 0),
      lastStatusCode: e.last_status_code,
      autoDisabledAt: e.auto_disabled_at,
      autoDisabledReason: e.auto_disabled_reason,
      lastSuccessAt: e.last_success_at,
      lastFailureAt: e.last_failure_at,
      createdAt: e.created_at,
    }));

    const oauthApps: OAuthClientAdminItem[] = oauthRows.map((o) => ({
      id: o.id,
      organizationId: o.organization_id,
      organizationName: workspaceLabel(orgMap, o.organization_id),
      name: o.name,
      clientId: o.client_id,
      clientType: o.client_type,
      approved: Boolean(o.approved),
      isFirstParty: Boolean(o.is_first_party),
      allowedScopes: o.allowed_scopes ?? [],
      redirectUris: o.redirect_uris ?? [],
      revokedAt: o.revoked_at,
      createdAt: o.created_at,
    }));

    const gatewayLogs: ApiGatewayLogAdminItem[] = logRows.map((l) => ({
      id: l.id,
      organizationId: l.organization_id,
      organizationName: workspaceLabel(orgMap, l.organization_id),
      method: l.method,
      path: l.path,
      statusCode: l.status_code,
      latencyMs: l.latency_ms,
      ip: l.ip,
      error: l.error,
      createdAt: l.created_at,
    }));

    const errorLogs = gatewayLogs.filter((l) => l.statusCode >= 400).length;
    const avgLatencyMs = gatewayLogs.length
      ? Math.round(gatewayLogs.reduce((s, l) => s + l.latencyMs, 0) / gatewayLogs.length)
      : 0;

    return {
      kpis: {
        activeEndpoints: endpoints.filter((e) => e.status === "active").length,
        failingEndpoints: endpoints.filter(
          (e) => e.consecutiveFailures > 0 || Boolean(e.autoDisabledAt),
        ).length,
        approvedOAuthApps: oauthApps.filter((o) => o.approved && !o.revokedAt).length,
        pendingOAuthApps: oauthApps.filter((o) => !o.approved && !o.revokedAt).length,
        recentApiRequests: gatewayLogs.length,
        apiErrorRatePct: gatewayLogs.length
          ? Math.round((errorLogs / gatewayLogs.length) * 100)
          : 0,
        avgLatencyMs,
      },
      endpoints,
      oauthApps,
      gatewayLogs,
      tableNotices,
    };
  });

export const mutateOutboundEndpointAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        action: z.enum(["enable", "pause", "disable", "reset_failures"]),
      })
      .parse(v),
  )
  .handler(async ({ data, context }) => {
    const admin = await requireAdminWrite(context.supabase, context.userId);
    const now = new Date().toISOString();
    const patch =
      data.action === "reset_failures"
        ? {
            status: "active",
            consecutive_failures: 0,
            auto_disabled_at: null,
            auto_disabled_reason: null,
            updated_at: now,
          }
        : data.action === "enable"
          ? { status: "active", updated_at: now }
          : data.action === "pause"
            ? { status: "paused", updated_at: now }
            : { status: "disabled", updated_at: now };
    const { error } = await admin.from("webhook_endpoints").update(patch).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const mutateOAuthAppAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v: unknown) =>
    z.object({ id: z.string().uuid(), action: z.enum(["approve", "revoke", "restore"]) }).parse(v),
  )
  .handler(async ({ data, context }) => {
    const admin = await requireAdminWrite(context.supabase, context.userId);
    const now = new Date().toISOString();
    const patch =
      data.action === "approve"
        ? {
            approved: true,
            approved_at: now,
            approved_by: context.userId,
            revoked_at: null,
            updated_at: now,
          }
        : data.action === "revoke"
          ? { revoked_at: now, approved: false, updated_at: now }
          : { revoked_at: null, approved: true, approved_at: now, updated_at: now };
    const { error } = await admin.from("oauth_clients").update(patch).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
