import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldOff,
  Webhook,
} from "lucide-react";

import {
  getDeveloperGatewayOverview,
  mutateOAuthAppAdmin,
  mutateOutboundEndpointAdmin,
} from "@/lib/admin/developer-gateway.functions";
import {
  getPlatformSettings,
  updatePlatformSetting,
} from "@/lib/admin/platform-settings.functions";
import {
  OP_STATUS_TONE,
  OpErrorBanner,
  OpKpiCard,
  OpNoticesBanner,
  fmtWhen,
} from "../operations/shared-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ProPagination } from "@/components/ui/pro-pagination";
import { clampPage, pageSlice } from "@/components/app/admin/admin-pagination";
import { SearchBox } from "@/shared/components/search-box";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

export function useGatewayOverview() {
  const fetchFn = useServerFn(getDeveloperGatewayOverview);
  return useQuery({
    queryKey: ["admin", "developer-gateway"],
    queryFn: () => fetchFn(),
    staleTime: 30_000,
  });
}

export function OutboundEndpointsTab() {
  const qc = useQueryClient();
  const query = useGatewayOverview();
  const mutateFn = useServerFn(mutateOutboundEndpointAdmin);
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(10);

  const mutation = useMutation({
    mutationFn: (input: {
      id: string;
      action: "enable" | "pause" | "disable" | "reset_failures";
    }) => mutateFn({ data: input }),
    onSuccess: () => {
      toast.success("Outbound webhook endpoint updated.");
      void qc.invalidateQueries({ queryKey: ["admin", "developer-gateway"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return (query.data?.endpoints ?? []).filter((e) => {
      if (statusFilter === "failing") {
        if (e.consecutiveFailures === 0 && !e.autoDisabledAt) return false;
      } else if (statusFilter !== "all" && e.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return [e.name, e.url, e.organizationName].some((v) => v.toLowerCase().includes(q));
    });
  }, [query.data?.endpoints, search, statusFilter]);

  const safePage = clampPage(page, filtered.length, pageSize);
  const visible = React.useMemo(
    () => pageSlice(filtered, safePage, pageSize),
    [filtered, safePage, pageSize],
  );

  if (query.error) {
    return (
      <OpErrorBanner message={(query.error as Error).message} onRetry={() => query.refetch()} />
    );
  }

  return (
    <div className="space-y-4">
      <OpNoticesBanner notices={query.data?.tableNotices ?? []} />

      <div className="flex flex-wrap items-center gap-2.5">
        <SearchBox
          value={search}
          onValueChange={(next) => {
            setSearch(next);
            setPage(1);
          }}
          placeholder="Search endpoint name, URL, or organization..."
          className="flex-1 min-w-[220px] [&_input]:!h-10"
        />
        <Select
          value={statusFilter}
          onValueChange={(v) => {
            setStatusFilter(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="h-10 w-[165px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="paused">Paused</SelectItem>
            <SelectItem value="disabled">Disabled</SelectItem>
            <SelectItem value="failing">Has failures</SelectItem>
          </SelectContent>
        </Select>
        <Button
          variant="outline"
          size="icon"
          className="h-10 w-10 shrink-0"
          onClick={() => query.refetch()}
          disabled={query.isFetching}
          aria-label="Refresh outbound endpoints"
        >
          <RefreshCw className={`w-4 h-4 ${query.isFetching ? "animate-spin" : ""}`} />
        </Button>
      </div>

      {visible.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-muted-foreground">
            No outbound webhook endpoints found.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {visible.map((ep) => (
            <Card key={ep.id}>
              <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Webhook className="w-4 h-4 text-muted-foreground shrink-0" />
                    <span className="font-medium truncate">{ep.name}</span>
                    <Badge variant="outline" className={OP_STATUS_TONE[ep.status] ?? ""}>
                      {ep.status}
                    </Badge>
                    {ep.consecutiveFailures > 0 && (
                      <Badge variant="outline" className={OP_STATUS_TONE.failed}>
                        {ep.consecutiveFailures} failures
                      </Badge>
                    )}
                    {ep.lastStatusCode != null && (
                      <Badge variant="secondary">HTTP {ep.lastStatusCode}</Badge>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                    <span className="font-medium text-foreground/80">{ep.organizationName}</span>
                    <code className="font-mono break-all">· {ep.url}</code>
                  </div>
                  {ep.autoDisabledReason && (
                    <div className="text-xs text-rose-600 dark:text-rose-400">
                      {ep.autoDisabledReason}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {(ep.consecutiveFailures > 0 || ep.autoDisabledAt) && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={mutation.isPending}
                      onClick={() => mutation.mutate({ id: ep.id, action: "reset_failures" })}
                    >
                      <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
                      Reset &amp; Enable
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={mutation.isPending}
                    onClick={() =>
                      mutation.mutate({
                        id: ep.id,
                        action: ep.status === "active" ? "pause" : "enable",
                      })
                    }
                  >
                    {ep.status === "active" ? (
                      <>
                        <PauseCircle className="w-3.5 h-3.5 mr-1.5" />
                        Pause
                      </>
                    ) : (
                      <>
                        <PlayCircle className="w-3.5 h-3.5 mr-1.5" />
                        Activate
                      </>
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
          <ProPagination
            className="pt-2 border-t border-[var(--hairline)]"
            page={safePage}
            pageSize={pageSize}
            total={filtered.length}
            onPage={setPage}
            onPageSize={(n) => {
              setPageSize(n);
              setPage(1);
            }}
            pageSizes={[10, 25, 50]}
            itemLabel="endpoints"
          />
        </div>
      )}
    </div>
  );
}

export function OAuthAppsTab() {
  const qc = useQueryClient();
  const query = useGatewayOverview();
  const mutateFn = useServerFn(mutateOAuthAppAdmin);
  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(10);

  const mutation = useMutation({
    mutationFn: (input: { id: string; action: "approve" | "revoke" | "restore" }) =>
      mutateFn({ data: input }),
    onSuccess: () => {
      toast.success("OAuth application updated.");
      void qc.invalidateQueries({ queryKey: ["admin", "developer-gateway"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = query.data?.oauthApps ?? [];
    if (!q) return list;
    return list.filter((o) =>
      [o.name, o.clientId, o.organizationName].some((v) => v.toLowerCase().includes(q)),
    );
  }, [query.data?.oauthApps, search]);

  const safePage = clampPage(page, filtered.length, pageSize);
  const visible = React.useMemo(
    () => pageSlice(filtered, safePage, pageSize),
    [filtered, safePage, pageSize],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <SearchBox
          value={search}
          onValueChange={(next) => {
            setSearch(next);
            setPage(1);
          }}
          placeholder="Search OAuth app name, client ID, or organization..."
          className="flex-1 min-w-[220px] [&_input]:!h-10"
        />
        <Button
          variant="outline"
          size="icon"
          className="h-10 w-10 shrink-0"
          onClick={() => query.refetch()}
          disabled={query.isFetching}
          aria-label="Refresh OAuth apps"
        >
          <RefreshCw className={`w-4 h-4 ${query.isFetching ? "animate-spin" : ""}`} />
        </Button>
      </div>

      {visible.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-muted-foreground">
            No OAuth 2.0 applications registered across organizations.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {visible.map((app) => {
            const active = app.approved && !app.revokedAt;
            return (
              <Card key={app.id}>
                <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <KeyRound className="w-4 h-4 text-muted-foreground shrink-0" />
                      <span className="font-medium truncate">{app.name}</span>
                      <Badge
                        variant="outline"
                        className={
                          app.revokedAt
                            ? OP_STATUS_TONE.disabled
                            : app.approved
                              ? OP_STATUS_TONE.approved
                              : OP_STATUS_TONE.pending
                        }
                      >
                        {app.revokedAt ? "Revoked" : app.approved ? "Approved" : "Pending approval"}
                      </Badge>
                      <Badge variant="secondary">{app.clientType}</Badge>
                    </div>
                    <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                      <span className="font-medium text-foreground/80">{app.organizationName}</span>
                      <code className="font-mono">· {app.clientId}</code>
                      {app.allowedScopes.length > 0 && (
                        <span>· Scopes: {app.allowedScopes.slice(0, 4).join(", ")}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!active && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={mutation.isPending}
                        onClick={() =>
                          mutation.mutate({
                            id: app.id,
                            action: app.revokedAt ? "restore" : "approve",
                          })
                        }
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                        {app.revokedAt ? "Restore" : "Approve"}
                      </Button>
                    )}
                    {!app.revokedAt && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        disabled={mutation.isPending}
                        onClick={() => mutation.mutate({ id: app.id, action: "revoke" })}
                      >
                        <ShieldOff className="w-3.5 h-3.5 mr-1.5" />
                        Revoke
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
          <ProPagination
            className="pt-2 border-t border-[var(--hairline)]"
            page={safePage}
            pageSize={pageSize}
            total={filtered.length}
            onPage={setPage}
            onPageSize={(n) => {
              setPageSize(n);
              setPage(1);
            }}
            pageSizes={[10, 25, 50]}
            itemLabel="apps"
          />
        </div>
      )}
    </div>
  );
}

export function ApiTrafficLogsTab() {
  const query = useGatewayOverview();
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<"all" | "errors">("all");
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(10);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return (query.data?.gatewayLogs ?? []).filter((l) => {
      if (statusFilter === "errors" && l.statusCode < 400) return false;
      if (!q) return true;
      return [l.path, l.method, l.organizationName, l.error ?? ""].some((v) =>
        v.toLowerCase().includes(q),
      );
    });
  }, [query.data?.gatewayLogs, search, statusFilter]);

  const safePage = clampPage(page, filtered.length, pageSize);
  const visible = React.useMemo(
    () => pageSlice(filtered, safePage, pageSize),
    [filtered, safePage, pageSize],
  );
  const k = query.data?.kpis;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <OpKpiCard
          label="Recent Requests"
          value={query.isLoading ? null : String(k?.recentApiRequests ?? 0)}
          icon={Activity}
        />
        <OpKpiCard
          label="4xx/5xx Error Rate"
          value={query.isLoading ? null : `${k?.apiErrorRatePct ?? 0}%`}
          icon={Shield}
          tone={
            (k?.apiErrorRatePct ?? 0) > 5
              ? "text-rose-600 dark:text-rose-400"
              : "text-emerald-600 dark:text-emerald-400"
          }
        />
        <OpKpiCard
          label="Avg Gateway Latency"
          value={query.isLoading ? null : `${k?.avgLatencyMs ?? 0}ms`}
          icon={Activity}
        />
        <OpKpiCard
          label="Pending OAuth Apps"
          value={query.isLoading ? null : String(k?.pendingOAuthApps ?? 0)}
          icon={KeyRound}
          hint={`${k?.approvedOAuthApps ?? 0} approved`}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <SearchBox
          value={search}
          onValueChange={(next) => {
            setSearch(next);
            setPage(1);
          }}
          placeholder="Filter API logs by path, HTTP method, organization, or error..."
          className="flex-1 min-w-[220px] [&_input]:!h-10"
        />
        <Select
          value={statusFilter}
          onValueChange={(v) => {
            setStatusFilter(v as "all" | "errors");
            setPage(1);
          }}
        >
          <SelectTrigger className="h-10 w-[165px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All responses</SelectItem>
            <SelectItem value="errors">4xx / 5xx Errors</SelectItem>
          </SelectContent>
        </Select>
        <Button
          variant="outline"
          size="icon"
          className="h-10 w-10 shrink-0"
          onClick={() => query.refetch()}
          disabled={query.isFetching}
          aria-label="Refresh API traffic"
        >
          <RefreshCw className={`w-4 h-4 ${query.isFetching ? "animate-spin" : ""}`} />
        </Button>
      </div>

      {visible.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-muted-foreground">
            No API gateway traffic logs recorded yet.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {visible.map((log) => (
            <Card key={log.id}>
              <CardContent className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary" className="font-mono text-[11px]">
                      {log.method}
                    </Badge>
                    <code className="font-mono text-xs truncate">{log.path}</code>
                    <Badge
                      variant="outline"
                      className={
                        log.statusCode >= 400 ? OP_STATUS_TONE.failed : OP_STATUS_TONE.active
                      }
                    >
                      {log.statusCode}
                    </Badge>
                  </div>
                  <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                    <span>{log.organizationName}</span>
                    <span>· {log.latencyMs}ms</span>
                    {log.ip && <span>· {log.ip}</span>}
                    <span>· {fmtWhen(log.createdAt)}</span>
                  </div>
                  {log.error && (
                    <div className="text-xs text-rose-600 dark:text-rose-400">{log.error}</div>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
          <ProPagination
            className="pt-2 border-t border-[var(--hairline)]"
            page={safePage}
            pageSize={pageSize}
            total={filtered.length}
            onPage={setPage}
            onPageSize={(n) => {
              setPageSize(n);
              setPage(1);
            }}
            pageSizes={[10, 25, 50]}
            itemLabel="requests"
          />
        </div>
      )}
    </div>
  );
}

export function GatewayPolicyTab() {
  const qc = useQueryClient();
  const getFn = useServerFn(getPlatformSettings);
  const saveFn = useServerFn(updatePlatformSetting);

  const settingsQ = useQuery({
    queryKey: ["admin", "platform-settings"],
    queryFn: () => getFn(),
  });

  const apiVal = (settingsQ.data?.api?.value as Record<string, unknown> | undefined) ?? {};
  const [publicApiEnabled, setPublicApiEnabled] = React.useState(true);
  const [requireApiKey, setRequireApiKey] = React.useState(true);
  const [rateLimit, setRateLimit] = React.useState(300);
  const [corsOrigins, setCorsOrigins] = React.useState("*");
  const [deprecatedVersions, setDeprecatedVersions] = React.useState("");

  React.useEffect(() => {
    if (!settingsQ.data) return;
    setPublicApiEnabled((apiVal.public_api_enabled as boolean | undefined) ?? true);
    setRequireApiKey((apiVal.require_api_key as boolean | undefined) ?? true);
    setRateLimit(Number(apiVal.default_rate_limit_per_minute ?? 300));
    setCorsOrigins(String(apiVal.cors_origins ?? "*"));
    setDeprecatedVersions(String(apiVal.deprecated_versions ?? ""));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsQ.data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      saveFn({
        data: {
          key: "api",
          value: {
            public_api_enabled: publicApiEnabled,
            require_api_key: requireApiKey,
            default_rate_limit_per_minute: rateLimit,
            cors_origins: corsOrigins,
            deprecated_versions: deprecatedVersions,
          },
        },
      }),
    onSuccess: () => {
      toast.success("Public API gateway policy saved.");
      void qc.invalidateQueries({ queryKey: ["admin", "platform-settings"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle>Public API Gateway Policy</CardTitle>
        <CardDescription>
          Manage global API rate limits, authentication requirements, CORS allowlists, and
          deprecation headers directly from API &amp; Developer Gateway.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid md:grid-cols-2 gap-3">
          <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--hairline)] p-3">
            <div>
              <div className="text-sm font-medium">Public API Enabled</div>
              <div className="text-xs text-muted-foreground">Allow external API requests</div>
            </div>
            <Switch checked={publicApiEnabled} onCheckedChange={setPublicApiEnabled} />
          </div>
          <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--hairline)] p-3">
            <div>
              <div className="text-sm font-medium">Require API Key</div>
              <div className="text-xs text-muted-foreground">Reject unauthenticated calls</div>
            </div>
            <Switch checked={requireApiKey} onCheckedChange={setRequireApiKey} />
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="gw-rate-limit">Default rate limit (req/min)</Label>
            <Input
              id="gw-rate-limit"
              type="number"
              value={rateLimit}
              onChange={(e) => setRateLimit(Number(e.target.value))}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="gw-cors">Allowed CORS origins</Label>
            <Input
              id="gw-cors"
              value={corsOrigins}
              onChange={(e) => setCorsOrigins(e.target.value)}
              placeholder="*"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="gw-deprecated">Deprecated API versions</Label>
          <Input
            id="gw-deprecated"
            value={deprecatedVersions}
            onChange={(e) => setDeprecatedVersions(e.target.value)}
            placeholder="v1, v1.1"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <Button asChild variant="outline" size="sm">
            <Link to="/admin/settings">
              Open all Platform Settings
              <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
            </Link>
          </Button>
          <Button disabled={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
            {saveMutation.isPending ? "Saving..." : "Save API Policy"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
