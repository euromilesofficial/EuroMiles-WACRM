import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useSuspenseQuery, queryOptions, useQueryClient } from "@tanstack/react-query";
import { Suspense, useMemo, useState, type ComponentType } from "react";
import { AdminPageShell } from "@/components/admin/admin-page-shell";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { KpiTile } from "@/components/ui/pro-patterns";
import { ProPagination } from "@/components/ui/pro-pagination";
import { SearchBox } from "@/shared/components/search-box";
import { clampPage, pageSlice } from "@/components/app/admin/admin-pagination";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { KeyRound, Webhook, ShieldAlert, Activity, RotateCcw, Ban, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import {
  getDeveloperOverview,
  revokeApiKey,
  retryWebhookEvent,
} from "@/lib/admin/developer.functions";
import {
  ApiTrafficLogsTab,
  GatewayPolicyTab,
  OAuthAppsTab,
  OutboundEndpointsTab,
} from "@/components/admin/integrations/developer-gateway-tabs";
import { useTranslation } from "react-i18next";

const devOverviewQO = queryOptions({
  queryKey: ["admin", "developer", "overview"],
  queryFn: () => getDeveloperOverview(),
});

export const Route = createFileRoute("/_authenticated/_super-admin/admin/developer")({
  loader: ({ context }) => context.queryClient.ensureQueryData(devOverviewQO),
  component: DeveloperPage,
  errorComponent: function RouteErrorComponent({ error }) {
    const { t } = useTranslation("admin");
    return (
      <AdminPageShell title={t("page.developerTools")} description={t("page.failedToLoad")}>
        <div role="alert" className="text-base text-destructive">
          {(error as Error).message}
        </div>
      </AdminPageShell>
    );
  },
  notFoundComponent: function RouteNotFoundComponent() {
    const { t } = useTranslation("admin");
    return <div className="p-6">{t("page.notFound")}</div>;
  },
});

function DeveloperPage() {
  const { t } = useTranslation("admin");
  return (
    <AdminPageShell
      title={t("developerPage.developerTools")}
      description={t("developerPage.apiKeysWebhooksAndThird")}
    >
      <Suspense
        fallback={
          <div className="text-base text-muted-foreground">{t("developerPage.loading")}</div>
        }
      >
        <DeveloperInner />
      </Suspense>
    </AdminPageShell>
  );
}

type DeveloperKeyRow = {
  id: string;
  name: string;
  prefix: string;
  scopes?: string[] | null;
  last_used_at: string | null;
  revoked_at: string | null;
  expires_at: string | null;
};

type SigningSecretRow = {
  id: string;
  secret_prefix: string;
  is_primary: boolean;
  activated_at: string | null;
  retired_at: string | null;
};

type WebhookEventRow = {
  id: string;
  provider: string;
  event_type: string;
  signature_valid: boolean;
  processed: boolean;
  attempts: number;
  received_at: string;
};

function DeveloperInner() {
  const { t } = useTranslation("admin");
  const { data, isFetching } = useSuspenseQuery(devOverviewQO);
  const qc = useQueryClient();
  const router = useRouter();
  const revoke = useServerFn(revokeApiKey);
  const retry = useServerFn(retryWebhookEvent);

  const [keysSearch, setKeysSearch] = useState("");
  const [keysStatus, setKeysStatus] = useState<"all" | "active" | "expired" | "revoked">("all");
  const [keysPage, setKeysPage] = useState(1);
  const [keysPageSize, setKeysPageSize] = useState(10);

  const [secretsSearch, setSecretsSearch] = useState("");
  const [secretsPage, setSecretsPage] = useState(1);
  const [secretsPageSize, setSecretsPageSize] = useState(10);

  const [eventsSearch, setEventsSearch] = useState("");
  const [eventsFilter, setEventsFilter] = useState<"all" | "valid" | "invalid" | "pending">("all");
  const [eventsPage, setEventsPage] = useState(1);
  const [eventsPageSize, setEventsPageSize] = useState(10);
  const [refreshing, setRefreshing] = useState(false);

  const filteredKeys = useMemo(() => {
    const q = keysSearch.trim().toLowerCase();
    const now = Date.now();
    return (data.apiKeys as DeveloperKeyRow[]).filter((k) => {
      const revoked = Boolean(k.revoked_at);
      const expired = !revoked && Boolean(k.expires_at && new Date(k.expires_at).getTime() < now);
      if (keysStatus === "active" && (revoked || expired)) return false;
      if (keysStatus === "expired" && !expired) return false;
      if (keysStatus === "revoked" && !revoked) return false;
      if (!q) return true;
      return [k.name, k.prefix, (k.scopes ?? []).join(" ")].some((v) =>
        (v ?? "").toLowerCase().includes(q),
      );
    });
  }, [data.apiKeys, keysSearch, keysStatus]);

  const safeKeysPage = clampPage(keysPage, filteredKeys.length, keysPageSize);
  const pagedKeys = useMemo(
    () => pageSlice(filteredKeys, safeKeysPage, keysPageSize),
    [filteredKeys, safeKeysPage, keysPageSize],
  );

  const filteredSecrets = useMemo(() => {
    const q = secretsSearch.trim().toLowerCase();
    return (data.signingSecrets as SigningSecretRow[]).filter((s) => {
      if (!q) return true;
      return s.secret_prefix.toLowerCase().includes(q);
    });
  }, [data.signingSecrets, secretsSearch]);

  const safeSecretsPage = clampPage(secretsPage, filteredSecrets.length, secretsPageSize);
  const pagedSecrets = useMemo(
    () => pageSlice(filteredSecrets, safeSecretsPage, secretsPageSize),
    [filteredSecrets, safeSecretsPage, secretsPageSize],
  );

  const filteredEvents = useMemo(() => {
    const q = eventsSearch.trim().toLowerCase();
    return (data.webhookEvents as WebhookEventRow[]).filter((e) => {
      if (eventsFilter === "valid" && !e.signature_valid) return false;
      if (eventsFilter === "invalid" && e.signature_valid) return false;
      if (eventsFilter === "pending" && e.processed) return false;
      if (!q) return true;
      return [e.provider, e.event_type].some((v) => (v ?? "").toLowerCase().includes(q));
    });
  }, [data.webhookEvents, eventsSearch, eventsFilter]);

  const safeEventsPage = clampPage(eventsPage, filteredEvents.length, eventsPageSize);
  const pagedWebhookEvents = useMemo(
    () => pageSlice(filteredEvents, safeEventsPage, eventsPageSize),
    [filteredEvents, safeEventsPage, eventsPageSize],
  );

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await qc.invalidateQueries({ queryKey: ["admin", "developer"] });
      await router.invalidate();
    } finally {
      setRefreshing(false);
    }
  }

  async function handleRevoke(id: string) {
    try {
      await revoke({ data: { id } });
      toast.success(t("developerInner.toastApiKeyRevoked"));
      await qc.invalidateQueries({ queryKey: ["admin", "developer"] });
      await router.invalidate();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to revoke");
    }
  }

  async function handleRetry(id: string) {
    try {
      await retry({ data: { id } });
      toast.success(t("developerInner.toastWebhookQueuedForRetry"));
      await qc.invalidateQueries({ queryKey: ["admin", "developer"] });
      await router.invalidate();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to retry");
    }
  }

  const s = data.stats;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat
          icon={KeyRound}
          label={t("developerInner.activeApiKeys")}
          value={s.activeKeys}
          sub={`${s.totalKeys} total`}
        />
        <Stat
          icon={ShieldAlert}
          label={t("developerInner.signingSecrets")}
          value={s.signingSecrets}
          sub="webhook rotation"
        />
        <Stat
          icon={Webhook}
          label={t("developerInner.recentEvents")}
          value={s.recentEvents}
          sub="last 100"
        />
        <Stat
          icon={Activity}
          label={t("developerInner.failingWebhooks")}
          value={s.failedWebhooks}
          sub={`${s.invalidSignatures} bad sig`}
          tone={s.failedWebhooks > 0 ? "danger" : "ok"}
        />
      </div>

      <Tabs defaultValue="keys" className="space-y-4">
        <TabsList className="h-10 flex-wrap">
          <TabsTrigger value="keys">{t("developerInner.apiKeys")}</TabsTrigger>
          <TabsTrigger value="secrets">{t("developerInner.signingSecrets2")}</TabsTrigger>
          <TabsTrigger value="events">{t("developerInner.webhookEvents")}</TabsTrigger>
          <TabsTrigger value="endpoints">Outbound Endpoints</TabsTrigger>
          <TabsTrigger value="oauth">OAuth Apps</TabsTrigger>
          <TabsTrigger value="traffic">API Traffic</TabsTrigger>
          <TabsTrigger value="policy">Gateway Policy</TabsTrigger>
        </TabsList>

        <TabsContent value="keys" className="mt-0 space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <SearchBox
              value={keysSearch}
              onValueChange={(v) => {
                setKeysSearch(v);
                setKeysPage(1);
              }}
              placeholder="Search key name, prefix, or scope..."
              className="flex-1 min-w-[220px] [&_input]:!h-10"
            />
            <Select
              value={keysStatus}
              onValueChange={(v) => {
                setKeysStatus(v as "all" | "active" | "expired" | "revoked");
                setKeysPage(1);
              }}
            >
              <SelectTrigger className="h-10 w-[160px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="expired">Expired</SelectItem>
                <SelectItem value="revoked">Revoked</SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="icon"
              className="h-10 w-10 shrink-0"
              onClick={() => void handleRefresh()}
              disabled={refreshing || isFetching}
              aria-label="Refresh developer data"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing || isFetching ? "animate-spin" : ""}`} />
            </Button>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("developerInner.platformApiKeys")}</CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="whitespace-nowrap">{t("developerInner.name")}</TableHead>
                    <TableHead className="whitespace-nowrap">
                      {t("developerInner.prefix")}
                    </TableHead>
                    <TableHead>{t("developerInner.scopes")}</TableHead>
                    <TableHead className="whitespace-nowrap">
                      {t("developerInner.lastUsed")}
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      {t("developerInner.status")}
                    </TableHead>
                    <TableHead className="text-right whitespace-nowrap">
                      {t("developerInner.actions")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredKeys.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                        {data.apiKeys.length === 0
                          ? t("developerInner.noApiKeysIssuedYet")
                          : "No API keys match the current filters."}
                      </TableCell>
                    </TableRow>
                  )}
                  {pagedKeys.map((k) => {
                    const revoked = !!k.revoked_at;
                    const expired = k.expires_at && new Date(k.expires_at) < new Date();
                    return (
                      <TableRow key={k.id}>
                        <TableCell className="font-medium whitespace-nowrap">{k.name}</TableCell>
                        <TableCell className="font-mono text-xs whitespace-nowrap">
                          {k.prefix}
                        </TableCell>
                        <TableCell className="text-xs min-w-[220px] max-w-md">
                          {k.scopes && k.scopes.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {k.scopes.map((scope) => (
                                <Badge
                                  key={scope}
                                  variant="secondary"
                                  className="font-mono text-[11px] font-normal whitespace-nowrap"
                                >
                                  {scope}
                                </Badge>
                              ))}
                            </div>
                          ) : (
                            "—"
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          {k.last_used_at ? new Date(k.last_used_at).toLocaleString() : "Never"}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {revoked ? (
                            <Badge variant="destructive">{t("developerInner.revoked")}</Badge>
                          ) : expired ? (
                            <Badge variant="secondary">{t("developerInner.expired")}</Badge>
                          ) : (
                            <Badge variant="success">{t("developerInner.active")}</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          {!revoked && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="gap-1.5 text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
                              onClick={() => void handleRevoke(k.id)}
                              aria-label={`Revoke ${k.name}`}
                            >
                              <Ban className="w-3.5 h-3.5" /> {t("developerInner.revoke")}
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
            {filteredKeys.length > 0 && (
              <ProPagination
                className="border-t border-[var(--hairline)] px-4 py-3"
                page={safeKeysPage}
                pageSize={keysPageSize}
                total={filteredKeys.length}
                onPage={setKeysPage}
                onPageSize={(next) => {
                  setKeysPageSize(next);
                  setKeysPage(1);
                }}
                pageSizes={[10, 25, 50]}
                itemLabel="keys"
              />
            )}
          </Card>
        </TabsContent>

        <TabsContent value="secrets" className="mt-0 space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <SearchBox
              value={secretsSearch}
              onValueChange={(v) => {
                setSecretsSearch(v);
                setSecretsPage(1);
              }}
              placeholder="Search secret prefix..."
              className="flex-1 min-w-[220px] [&_input]:!h-10"
            />
            <Button
              variant="outline"
              size="icon"
              className="h-10 w-10 shrink-0"
              onClick={() => void handleRefresh()}
              disabled={refreshing || isFetching}
              aria-label="Refresh signing secrets"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing || isFetching ? "animate-spin" : ""}`} />
            </Button>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {t("developerInner.webhookSigningSecrets")}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="whitespace-nowrap">
                      {t("developerInner.prefix")}
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      {t("developerInner.primary")}
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      {t("developerInner.activated")}
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      {t("developerInner.retired")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredSecrets.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-muted-foreground py-8">
                        {data.signingSecrets.length === 0
                          ? t("developerInner.noSigningSecretsProvisioned")
                          : "No signing secrets match your search."}
                      </TableCell>
                    </TableRow>
                  )}
                  {pagedSecrets.map((sec) => (
                    <TableRow key={sec.id}>
                      <TableCell className="font-mono text-xs whitespace-nowrap">
                        {sec.secret_prefix}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {sec.is_primary ? (
                          <Badge>{t("developerInner.primary")}</Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            {t("developerInner.rotational")}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap">
                        {sec.activated_at ? new Date(sec.activated_at).toLocaleString() : "—"}
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap">
                        {sec.retired_at ? (
                          new Date(sec.retired_at).toLocaleString()
                        ) : (
                          <span className="text-emerald-600 dark:text-emerald-400">
                            {t("developerInner.active")}
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
            {filteredSecrets.length > 0 && (
              <ProPagination
                className="border-t border-[var(--hairline)] px-4 py-3"
                page={safeSecretsPage}
                pageSize={secretsPageSize}
                total={filteredSecrets.length}
                onPage={setSecretsPage}
                onPageSize={(next) => {
                  setSecretsPageSize(next);
                  setSecretsPage(1);
                }}
                pageSizes={[10, 25, 50]}
                itemLabel="secrets"
              />
            )}
          </Card>
        </TabsContent>

        <TabsContent value="events" className="mt-0 space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <SearchBox
              value={eventsSearch}
              onValueChange={(v) => {
                setEventsSearch(v);
                setEventsPage(1);
              }}
              placeholder="Search provider or event type..."
              className="flex-1 min-w-[220px] [&_input]:!h-10"
            />
            <Select
              value={eventsFilter}
              onValueChange={(v) => {
                setEventsFilter(v as "all" | "valid" | "invalid" | "pending");
                setEventsPage(1);
              }}
            >
              <SelectTrigger className="h-10 w-[180px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All events</SelectItem>
                <SelectItem value="valid">Valid signature</SelectItem>
                <SelectItem value="invalid">Invalid signature</SelectItem>
                <SelectItem value="pending">Pending processing</SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="icon"
              className="h-10 w-10 shrink-0"
              onClick={() => void handleRefresh()}
              disabled={refreshing || isFetching}
              aria-label="Refresh webhook events"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing || isFetching ? "animate-spin" : ""}`} />
            </Button>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("developerInner.recentWebhookEvents")}</CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="whitespace-nowrap">
                      {t("developerInner.provider")}
                    </TableHead>
                    <TableHead className="whitespace-nowrap">{t("developerInner.event")}</TableHead>
                    <TableHead className="whitespace-nowrap">
                      {t("developerInner.signature")}
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      {t("developerInner.processed")}
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      {t("developerInner.attempts")}
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      {t("developerInner.received")}
                    </TableHead>
                    <TableHead className="text-right whitespace-nowrap">
                      {t("developerInner.actions")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredEvents.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                        {data.webhookEvents.length === 0
                          ? t("developerInner.noRecentWebhookEvents")
                          : "No webhook events match the current filters."}
                      </TableCell>
                    </TableRow>
                  )}
                  {pagedWebhookEvents.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="text-xs whitespace-nowrap">{e.provider}</TableCell>
                      <TableCell className="text-xs font-medium whitespace-nowrap">
                        {e.event_type}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {e.signature_valid ? (
                          <Badge variant="success">{t("developerInner.valid")}</Badge>
                        ) : (
                          <Badge variant="destructive">{t("developerInner.invalid")}</Badge>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {e.processed ? (
                          <span className="text-emerald-600 dark:text-emerald-400 text-xs">✓</span>
                        ) : (
                          <span className="text-amber-600 dark:text-amber-400 text-xs">
                            {t("developerInner.pending")}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs tabular-nums">{e.attempts}</TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {new Date(e.received_at).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        {!e.processed && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="gap-1.5"
                            onClick={() => void handleRetry(e.id)}
                            aria-label={t("developerInner.retryWebhook")}
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> {t("developerInner.retry")}
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
            {filteredEvents.length > 0 && (
              <ProPagination
                className="border-t border-[var(--hairline)] px-4 py-3"
                page={safeEventsPage}
                pageSize={eventsPageSize}
                total={filteredEvents.length}
                onPage={setEventsPage}
                onPageSize={(next) => {
                  setEventsPageSize(next);
                  setEventsPage(1);
                }}
                pageSizes={[10, 25, 50]}
                itemLabel="events"
              />
            )}
          </Card>
        </TabsContent>

        <TabsContent value="endpoints" className="mt-0">
          <OutboundEndpointsTab />
        </TabsContent>
        <TabsContent value="oauth" className="mt-0">
          <OAuthAppsTab />
        </TabsContent>
        <TabsContent value="traffic" className="mt-0">
          <ApiTrafficLogsTab />
        </TabsContent>
        <TabsContent value="policy" className="mt-0">
          <GatewayPolicyTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  sub,
  tone,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  value: number;
  sub?: string;
  tone?: "ok" | "danger";
}) {
  return (
    <KpiTile
      className="p-4"
      label={label}
      value={
        <span className={tone === "danger" ? "text-destructive" : undefined}>
          {value.toLocaleString()}
        </span>
      }
      hint={sub}
      icon={<Icon aria-hidden />}
      tone={tone === "danger" ? "rose" : "neutral"}
    />
  );
}
