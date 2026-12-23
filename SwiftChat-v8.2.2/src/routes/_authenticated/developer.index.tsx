import { BRAND_NAME } from "@/lib/branding/brand";
import { requireOrgRole } from "@/lib/rbac";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useSuspenseQuery, queryOptions, useQueryClient } from "@tanstack/react-query";
import { Suspense, useMemo, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SearchBox } from "@/shared/components/search-box";
import { EmptyState } from "@/shared/components/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useZonedDateFormatter } from "@/hooks/use-timezone";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  KeyRound,
  Webhook,
  Book,
  Boxes,
  Copy,
  Ban,
  Plus,
  ShieldCheck,
  Terminal,
  ExternalLink,
  CheckCircle2,
  Info,
  Plug,
  Search,
  Settings2,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import {
  listApiKeys,
  createApiKey,
  revokeApiKey,
  listWebhookActivity,
} from "@/lib/developer/api-keys.functions";
import { useResolvedOrgId } from "@/hooks/use-organization";
import { AppTopbar } from "@/components/app/app-topbar";
import { ApiKeysManager } from "@/components/app/developer/api-keys-manager";
import { DeveloperOrgSwitcher } from "@/components/app/developer/developer-org-switcher";
import { ProPagination } from "@/components/ui/pro-pagination";
import { useClientPagination } from "@/hooks/use-client-pagination";
import { ALL_PROVIDERS } from "@/lib/integrations/providers";
import type { IntegrationProvider } from "@/lib/integrations/core";
import { useInstalledIntegrations } from "@/lib/integrations/installed-store";
import { ProviderAvatar } from "@/components/integrations/provider-avatar";
import { ConnectIntegrationDialog } from "@/components/integrations/connect-integration-dialog";
import { ProviderDetailsSheet } from "@/components/integrations/provider-details-sheet";
import { useTranslation } from "react-i18next";

const keysQO = (organizationId: string) =>
  queryOptions({
    queryKey: ["developer", "api-keys", organizationId],
    queryFn: () => listApiKeys({ data: { organizationId } }),
  });
const webhooksQO = (organizationId: string) =>
  queryOptions({
    queryKey: ["developer", "webhooks", organizationId],
    queryFn: () => listWebhookActivity({ data: { organizationId } }),
  });

export const Route = createFileRoute("/_authenticated/developer/")({
  beforeLoad: requireOrgRole("owner", "admin"),
  staticData: { breadcrumb: "Developer Center" },
  head: () => ({
    meta: [
      { title: "Developer Center" },
      { name: "description", content: `API keys, webhooks, and integrations for ${BRAND_NAME}.` },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: DeveloperPage,
  errorComponent: function RouteErrorComponent({ error }) {
    const { t } = useTranslation("developer");
    return (
      <div className="p-6" role="alert">
        <h1 className="font-display text-xl font-semibold">{t("page.developerCenter")}</h1>
        <p className="text-base text-destructive mt-2">{(error as Error).message}</p>
      </div>
    );
  },
  notFoundComponent: function RouteNotFoundComponent() {
    const { t } = useTranslation("developer");
    return <div className="p-6">{t("page.notFound")}</div>;
  },
});

function DeveloperPage() {
  const { t } = useTranslation("developer");
  return (
    <>
      <AppTopbar
        title={t("developerPage.developerCenter")}
        subtitle={t("developerPage.restApiWebhooksOauthApps")}
        actions={
          <div className="flex items-center gap-2 flex-wrap justify-end">
            <DeveloperOrgSwitcher />
            <div className="hidden sm:flex items-center gap-2">
              <Button asChild size="sm" variant="outline" className="rounded-full gap-1.5">
                <Link to="/developer/platform-health">
                  <span className="size-2 rounded-full bg-emerald-500 shrink-0" aria-hidden />
                  {t("developerPage.apiV1Operational")}
                </Link>
              </Button>
              <Button asChild size="sm" variant="light" className="rounded-full gap-1.5">
                <Link to="/developer-tools">
                  <Terminal className="w-3.5 h-3.5 shrink-0" />{" "}
                  {t("developerPage.pluginDeveloperTools")}
                </Link>
              </Button>
            </div>
          </div>
        }
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <Tabs defaultValue="keys" className="w-full">
          <TabsList>
            <TabsTrigger value="keys">
              <KeyRound className="w-3.5 h-3.5 mr-1.5" />
              {t("developerPage.apiKeys")}
            </TabsTrigger>
            <TabsTrigger value="webhooks">
              <Webhook className="w-3.5 h-3.5 mr-1.5" />
              {t("developerPage.webhooks")}
            </TabsTrigger>
            <TabsTrigger value="integrations">
              <Boxes className="w-3.5 h-3.5 mr-1.5" />
              {t("developerPage.integrations")}
            </TabsTrigger>
            <TabsTrigger value="docs">
              <Book className="w-3.5 h-3.5 mr-1.5" />
              {t("developerPage.apiReference")}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="keys" className="mt-4">
            <Suspense fallback={<Skeleton />}>
              <KeysTab />
            </Suspense>
          </TabsContent>
          <TabsContent value="webhooks" className="mt-4">
            <Suspense fallback={<Skeleton />}>
              <WebhooksTab />
            </Suspense>
          </TabsContent>
          <TabsContent value="integrations" className="mt-4">
            <IntegrationsTab />
          </TabsContent>
          <TabsContent value="docs" className="mt-4">
            <DocsTab />
          </TabsContent>
        </Tabs>
      </main>
    </>
  );
}

function Skeleton() {
  const { t } = useTranslation("developer");
  return <div className="layer-2 p-8 text-base text-muted-foreground">{t("skeleton.loading")}</div>;
}

/* ---------------------- API Keys ---------------------- */

// Implementation lives in the shared manager so Settings and the Developer
// Center never drift apart.
function KeysTab() {
  return <ApiKeysManager showOrgSwitcher={false} />;
}

/* ---------------------- Webhooks ---------------------- */

function WebhooksTab() {
  const { t } = useTranslation("developer");
  const { organizationId, isLoading, isMissingContext } = useResolvedOrgId();
  if (isLoading)
    return <div className="p-6 text-base text-muted-foreground">{t("webhooksTab.loading")}</div>;
  if (!organizationId) {
    return (
      <div className="p-6 text-base text-muted-foreground" role="status">
        {isMissingContext
          ? "You're not a member of any organization yet. Create or join one to manage webhooks."
          : "Loading"}
      </div>
    );
  }
  return <WebhooksTabInner organizationId={organizationId} />;
}

function WebhooksTabInner({ organizationId }: { organizationId: string }) {
  const { t } = useTranslation("developer");
  const formatZoned = useZonedDateFormatter();
  const { data } = useSuspenseQuery(webhooksQO(organizationId));
  const events = useMemo(() => data.events ?? [], [data.events]);
  const deliveriesPagination = useClientPagination(events, 10);
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <ShieldCheck className="w-4 h-4" />
            {t("webhooksTabInner.signingSecrets")}
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            {t("webhooksTabInner.verifyEveryIncomingWebhookUsing")}
          </p>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("webhooksTabInner.prefix")}</TableHead>
                <TableHead>{t("webhooksTabInner.role")}</TableHead>
                <TableHead>{t("webhooksTabInner.activated")}</TableHead>
                <TableHead>{t("webhooksTabInner.retired")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.secrets.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground py-8">
                    {t("webhooksTabInner.noSigningSecretsProvisionedYet")}
                  </TableCell>
                </TableRow>
              )}
              {data.secrets.map((s: any) => (
                <TableRow key={s.id}>
                  <TableCell className="font-mono text-xs">{s.secret_prefix}</TableCell>
                  <TableCell>
                    {s.is_primary ? (
                      <Badge>{t("webhooksTabInner.primary")}</Badge>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        {t("webhooksTabInner.rotational")}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-xs">
                    {s.activated_at
                      ? formatZoned(new Date(s.activated_at), {
                          dateStyle: "short",
                          timeStyle: "medium",
                        })
                      : "—"}
                  </TableCell>
                  <TableCell className="text-xs">
                    {s.retired_at ? (
                      formatZoned(new Date(s.retired_at), {
                        dateStyle: "short",
                        timeStyle: "medium",
                      })
                    ) : (
                      <span className="text-emerald-600">{t("webhooksTabInner.active")}</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("webhooksTabInner.recentDeliveries")}</CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("webhooksTabInner.provider")}</TableHead>
                <TableHead>{t("webhooksTabInner.event")}</TableHead>
                <TableHead>{t("webhooksTabInner.signature")}</TableHead>
                <TableHead>{t("webhooksTabInner.processed")}</TableHead>
                <TableHead>{t("webhooksTabInner.attempts")}</TableHead>
                <TableHead>{t("webhooksTabInner.received")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {events.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                    {t("webhooksTabInner.noWebhookEventsYet")}
                  </TableCell>
                </TableRow>
              )}
              {deliveriesPagination.pageItems.map((e: any) => (
                <TableRow key={e.id}>
                  <TableCell className="text-xs">{e.provider}</TableCell>
                  <TableCell className="text-xs font-medium">{e.event_type}</TableCell>
                  <TableCell>
                    {e.signature_valid ? (
                      <Badge variant="success">{t("webhooksTabInner.valid")}</Badge>
                    ) : (
                      <Badge variant="destructive">{t("webhooksTabInner.invalid")}</Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    {e.processed ? (
                      <span className="text-emerald-600 text-xs">
                        {t("webhooksTabInner.delivered")}
                      </span>
                    ) : (
                      <span className="text-amber-600 text-xs">
                        {t("webhooksTabInner.pending")}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-xs">{e.attempts}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatZoned(new Date(e.received_at), {
                      dateStyle: "short",
                      timeStyle: "medium",
                    })}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {events.length > 0 && (
            <div className="border-t border-[var(--hairline)] px-4 py-3">
              <ProPagination
                page={deliveriesPagination.page}
                pageSize={deliveriesPagination.pageSize}
                total={deliveriesPagination.total}
                onPage={deliveriesPagination.onPage}
                onPageSize={deliveriesPagination.onPageSize}
              />
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/* ---------------------- Integrations Marketplace ---------------------- */

function IntegrationsTab() {
  const { t } = useTranslation("developer");
  const { items: installedList } = useInstalledIntegrations();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("All");
  const [statusFilter, setStatusFilter] = useState<"all" | "installed" | "ready">("all");
  const [connectProvider, setConnectProvider] = useState<IntegrationProvider | null>(null);
  const [detailsProvider, setDetailsProvider] = useState<IntegrationProvider | null>(null);

  const installedIds = useMemo(
    () => new Set(installedList.map((i) => i.providerId)),
    [installedList],
  );

  const categories = useMemo(
    () => ["All", ...Array.from(new Set(ALL_PROVIDERS.map((p) => p.category))).sort()],
    [],
  );

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    return ALL_PROVIDERS.filter((p) => {
      if (cat !== "All" && p.category !== cat) return false;
      const isInstalled = installedIds.has(p.id);
      if (statusFilter === "installed" && !isInstalled) return false;
      if (
        statusFilter === "ready" &&
        (isInstalled || (p.authType === "oauth2" && !p.oauthImplemented))
      ) {
        return false;
      }
      if (!query) return true;
      return [p.name, p.vendor, p.category, p.tagline, ...p.capabilities.map((c) => c.label)].some(
        (s) => s.toLowerCase().includes(query),
      );
    }).sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
  }, [q, cat, statusFilter, installedIds]);
  const integrationsPage = useClientPagination(filtered, 9);

  return (
    <div className="space-y-4">
      <div className="layer-2 p-3 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="flex-1 min-w-0">
            <SearchBox
              size="sm"
              value={q}
              onValueChange={setQ}
              placeholder={t("integrationsTab.searchIntegrations")}
              aria-label={t("integrationsTab.searchIntegrations")}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={cat} onValueChange={setCat}>
              <SelectTrigger className="w-[170px] h-9" aria-label="Category">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {categories.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c === "All" ? t("integrationsTab.allCategories") : c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={statusFilter}
              onValueChange={(v) => setStatusFilter(v as "all" | "installed" | "ready")}
            >
              <SelectTrigger className="w-[170px] h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("integrationsTab.statusAll")}</SelectItem>
                <SelectItem value="ready">{t("integrationsTab.statusReady")}</SelectItem>
                <SelectItem value="installed">{t("integrationsTab.statusInstalled")}</SelectItem>
              </SelectContent>
            </Select>
            <span className="text-xs text-muted-foreground tabular-nums px-1">
              {t("integrationsTab.of", { length: filtered.length, length2: ALL_PROVIDERS.length })}
            </span>
            <Button variant="outline" size="sm" className="h-9" asChild>
              <Link to="/integrations/installed">
                <Settings2 className="size-3.5" />
                {t("integrationsTab.manageInstalled")}
                {installedList.length > 0 ? ` (${installedList.length})` : ""}
              </Link>
            </Button>
            <Button variant="outline" size="sm" className="h-9" asChild>
              <Link to="/integrations/marketplace">
                <ExternalLink className="size-3.5" />
                {t("integrationsTab.browseMarketplace")}
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="p-0">
            <EmptyState
              icon={Search}
              variant="filter"
              title={t("integrationsTab.noMatches")}
              action={
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setQ("");
                    setCat("All");
                    setStatusFilter("all");
                  }}
                >
                  {t("integrationsTab.clearFilters")}
                </Button>
              }
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {integrationsPage.pageItems.map((p) => {
            const isInstalled = installedIds.has(p.id);
            const oauthPending = p.authType === "oauth2" && !p.oauthImplemented;
            return (
              <Card key={p.id} className="flex flex-col pro-control">
                <CardHeader className="pb-3">
                  <div className="flex items-start gap-3">
                    <ProviderAvatar id={p.id} name={p.name} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setDetailsProvider(p)}
                          className="min-w-0 text-left hover:text-primary control-focus rounded cursor-pointer"
                        >
                          <CardTitle className="text-base truncate">{p.name}</CardTitle>
                        </button>
                        {isInstalled ? (
                          <Badge variant="success" className="shrink-0">
                            {t("integrationsTab.installed")}
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="shrink-0">
                            {p.category}
                          </Badge>
                        )}
                      </div>
                      <CardDescription className="text-xs mt-0.5 truncate">
                        {`${p.vendor} · v${p.version}`}
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="flex-1 flex flex-col gap-3">
                  <p className="text-base text-muted-foreground line-clamp-2">{p.tagline}</p>

                  <div className="flex flex-wrap gap-1.5">
                    {p.capabilities.slice(0, 3).map((cap) => (
                      <Badge key={cap.id} variant="secondary" className="text-[11px] gap-1">
                        {cap.kind === "trigger" ? (
                          <Zap className="size-3" />
                        ) : (
                          <CheckCircle2 className="size-3" />
                        )}
                        {cap.label}
                      </Badge>
                    ))}
                    {p.capabilities.length > 3 && (
                      <Badge variant="secondary" className="text-[11px]">
                        {`+${p.capabilities.length - 3}`}
                      </Badge>
                    )}
                  </div>

                  <div className="mt-auto pt-3 border-t border-[var(--hairline)] flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] uppercase text-muted-foreground">
                      <ShieldCheck className="size-3" />
                      {p.authType.replace("_", " ")}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <Button
                        size="iconSM"
                        variant="ghost"
                        onClick={() => setDetailsProvider(p)}
                        aria-label={`${p.name} ${t("integrationsTab.details")}`}
                        title={t("integrationsTab.details")}
                      >
                        <Info className="size-4" />
                      </Button>
                      {isInstalled ? (
                        <Button size="sm" variant="secondary" asChild>
                          <Link to="/integrations/installed">{t("integrationsTab.configure")}</Link>
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant={oauthPending ? "outline" : "default"}
                          onClick={() => setConnectProvider(p)}
                        >
                          <Plug className="size-3.5" />
                          {oauthPending
                            ? t("integrationsTab.oauthSetup")
                            : t("integrationsTab.install")}
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {filtered.length > 0 && (
        <ProPagination
          page={integrationsPage.page}
          pageSize={integrationsPage.pageSize}
          total={integrationsPage.total}
          onPage={integrationsPage.onPage}
          onPageSize={integrationsPage.onPageSize}
        />
      )}

      <ConnectIntegrationDialog
        provider={connectProvider}
        open={Boolean(connectProvider)}
        onOpenChange={(open) => {
          if (!open) setConnectProvider(null);
        }}
      />
      <ProviderDetailsSheet
        provider={detailsProvider}
        open={Boolean(detailsProvider)}
        onOpenChange={(open) => {
          if (!open) setDetailsProvider(null);
        }}
      />
    </div>
  );
}

/* ---------------------- API Reference ---------------------- */

function DocsTab() {
  const { t } = useTranslation("developer");
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <Card className="md:col-span-2">
        <CardHeader>
          <CardTitle className="text-base">{t("docsTab.quickStart")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-base">
          <p>{t("docsTab.baseUrl")}</p>
          <pre className="rounded-control bg-muted/60 p-3 text-xs font-mono overflow-x-auto">
            https://api.swiftchat.io/v1
          </pre>
          <p>{t("docsTab.authenticateWithABearerToken")}</p>
          <pre className="rounded-control bg-muted/60 p-3 text-xs font-mono overflow-x-auto">{`curl https://api.swiftchat.io/v1/contacts \\
  -H "Authorization: Bearer wdf_live_..." \\
  -H "Content-Type: application/json"`}</pre>
          <p>{t("docsTab.sendAWhatsappMessage")}</p>
          <pre className="rounded-control bg-muted/60 p-3 text-xs font-mono overflow-x-auto">{`curl -X POST https://api.swiftchat.io/v1/messages \\
  -H "Authorization: Bearer wdf_live_..." \\
  -H "Content-Type: application/json" \\
  -d '{"to":"+15551234567","template":"welcome_v1"}'`}</pre>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("docsTab.resources")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-base">
          {[
            { l: "Platform Health", h: "/developer/platform-health" },
            { l: "API Analytics", h: "/developer/api-analytics" },
            { l: "API Security", h: "/developer/api-security" },
            { l: "REST API reference", h: "/developer/reference" },
            { l: "Webhooks guide", h: "/developer/webhooks-guide" },
            { l: "OAuth 2.0 apps", h: "/developer/oauth" },
            { l: "SDK downloads", h: "/developer/sdks" },
            { l: "Changelog", h: "/developer/changelog" },
            { l: "Status", h: "/status" },
          ].map((r) => (
            <a
              key={r.l}
              href={r.h}
              className="flex items-center justify-between  rounded-[12px] bg-card border px-3 py-2 pro-control hover:bg-[var(--bg-row-hover)]"
            >
              <span>{r.l}</span>
              <ExternalLink className="w-3.5 h-3.5 text-muted-foreground" aria-hidden />
            </a>
          ))}
        </CardContent>
      </Card>

      <Card className="md:col-span-3">
        <CardHeader>
          <CardTitle className="text-base">{t("docsTab.coreEndpoints")}</CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("docsTab.method")}</TableHead>
                <TableHead>{t("docsTab.endpoint")}</TableHead>
                <TableHead>{t("docsTab.description")}</TableHead>
                <TableHead>{t("docsTab.scope")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {[
                ["GET", "/v1/contacts", "List contacts", "contacts:read"],
                ["POST", "/v1/contacts", "Create a contact", "contacts:write"],
                ["POST", "/v1/messages", "Send a message", "messages:write"],
                ["GET", "/v1/conversations", "List conversations", "messages:read"],
                ["POST", "/v1/campaigns", "Create a campaign", "campaigns:write"],
                ["POST", "/v1/deals", "Create a deal", "deals:write"],
                ["POST", "/v1/workflows/:id/run", "Trigger a workflow", "workflows:run"],
              ].map(([m, p, d, s]) => (
                <TableRow key={p}>
                  <TableCell>
                    <Badge variant={m === "GET" ? "secondary" : "default"}>{m}</Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{p}</TableCell>
                  <TableCell className="text-base">{d}</TableCell>
                  <TableCell className="text-xs font-mono text-muted-foreground">{s}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
