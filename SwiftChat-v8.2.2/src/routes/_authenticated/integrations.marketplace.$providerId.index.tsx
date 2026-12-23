import { BRAND_NAME } from "@/lib/branding/brand";
import { createFileRoute, Link, notFound, useParams } from "@tanstack/react-router";
import { useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Plug,
  ShieldCheck,
  Zap,
  Settings2,
  PauseCircle,
  RefreshCw,
  Unplug,
  Play,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { ALL_PROVIDERS } from "@/lib/integrations/providers";
import { ProviderAvatar } from "@/components/integrations/provider-avatar";
import { useIsInstalled } from "@/lib/integrations/installed-store";
import { describeScope } from "@/components/integrations/scope-description";
import { ConnectIntegrationDialog } from "@/components/integrations/connect-integration-dialog";
import { DisconnectIntegrationDialog } from "@/components/integrations/disconnect-integration-dialog";
import { RunActionDialog, RUNNABLE_PROVIDERS } from "@/components/integrations/run-action-dialog";
import { AppTopbar } from "@/components/app/app-topbar";
import { ActionBar } from "@/components/app/action-bar";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/integrations/marketplace/$providerId/")({
  staticData: { breadcrumb: "Provider" },
  component: ProviderDetailPage,
  loader: ({ params }) => {
    const provider = ALL_PROVIDERS.find((p) => p.id === params.providerId);
    if (!provider) throw notFound();
    return { provider };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.provider.name ?? "Integration"} · Marketplace · ${BRAND_NAME}` },
      { name: "description", content: loaderData?.provider.tagline ?? "Integration details" },
    ],
  }),
  notFoundComponent: function RouteNotFoundComponent() {
    const { t } = useTranslation("features");
    return (
      <div className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <BackToMarketplace />
        <div className="text-base text-muted-foreground">{t("page.integrationNotFound")}</div>
      </div>
    );
  },
  errorComponent: function RouteErrorComponent({ error, reset }) {
    const { t } = useTranslation("features");
    return (
      <div className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <BackToMarketplace />
        <div className="text-base text-destructive">{(error as Error).message}</div>
        <Button size="sm" variant="outline" onClick={reset}>
          {t("page.retry")}
        </Button>
      </div>
    );
  },
});

function BackToMarketplace() {
  const { t } = useTranslation("features");
  return (
    <Button asChild variant="ghost" size="sm" className="-ml-2">
      <Link to="/integrations/marketplace">
        <ArrowLeft className="h-4 w-4 mr-1.5" /> {t("backToMarketplace.backToMarketplace")}
      </Link>
    </Button>
  );
}

function ProviderDetailPage() {
  const { t } = useTranslation("features");
  const { providerId } = useParams({
    from: "/_authenticated/integrations/marketplace/$providerId/",
  });
  const provider = ALL_PROVIDERS.find((p) => p.id === providerId)!;
  const { installed } = useIsInstalled(providerId);
  const [connectOpen, setConnectOpen] = useState(false);
  const [reconnectOpen, setReconnectOpen] = useState(false);
  const [disconnectOpen, setDisconnectOpen] = useState(false);
  const [runCap, setRunCap] = useState<(typeof provider.capabilities)[number] | null>(null);
  const { installed: googleConnected } = useIsInstalled("google-workspace");
  const canRun =
    RUNNABLE_PROVIDERS.has(provider.id) &&
    (provider.id === "google-workspace" ? installed : googleConnected);

  const actions = provider.capabilities.filter((c) => c.kind !== "trigger");
  const triggers = provider.capabilities.filter((c) => c.kind === "trigger");
  const related = ALL_PROVIDERS.filter(
    (p) => p.category === provider.category && p.id !== provider.id,
  ).slice(0, 3);

  return (
    <>
      <AppTopbar
        title={provider.name}
        subtitle={provider.tagline}
        actions={
          <ActionBar
            primary={
              installed
                ? installed.status === "needs_reconnect"
                  ? [
                      <Button
                        key="reconnect"
                        size="sm"
                        variant="outline"
                        onClick={() => setReconnectOpen(true)}
                      >
                        <RefreshCw className="h-3.5 w-3.5 mr-1.5" />{" "}
                        {t("providerDetailPage.reconnect")}
                      </Button>,
                      <Button key="manage" asChild size="sm" variant="secondary">
                        <Link to="/integrations/installed">
                          <Settings2 className="h-3.5 w-3.5 mr-1.5" />{" "}
                          {t("providerDetailPage.manage")}
                        </Link>
                      </Button>,
                    ]
                  : [
                      <Button key="manage" asChild size="sm" variant="secondary">
                        <Link to="/integrations/installed">
                          <Settings2 className="h-3.5 w-3.5 mr-1.5" />{" "}
                          {t("providerDetailPage.manage")}
                        </Link>
                      </Button>,
                    ]
                : provider.authType === "oauth2" && !provider.oauthImplemented
                  ? []
                  : [
                      <Button key="connect" size="sm" onClick={() => setConnectOpen(true)}>
                        <Plug className="h-3.5 w-3.5 mr-1.5" /> {t("providerDetailPage.connect")}
                      </Button>,
                    ]
            }
            overflow={[
              ...(provider.docsUrl
                ? [
                    <DropdownMenuItem key="docs" asChild>
                      <a href={provider.docsUrl} target="_blank" rel="noreferrer">
                        <ExternalLink className="h-3.5 w-3.5 mr-1.5" />{" "}
                        {t("providerDetailPage.docs")}
                      </a>
                    </DropdownMenuItem>,
                  ]
                : []),
              ...(installed
                ? [
                    <DropdownMenuItem key="disconnect" onClick={() => setDisconnectOpen(true)}>
                      <Unplug className="h-3.5 w-3.5 mr-1.5" /> {t("providerDetailPage.disconnect")}
                    </DropdownMenuItem>,
                  ]
                : []),
            ]}
          />
        }
      />
      <div className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <BackToMarketplace />

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4 min-w-0 flex-1">
            <ProviderAvatar id={provider.id} name={provider.name} size="lg" />
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-2xl font-semibold">{provider.name}</h1>
              {(provider.description || provider.tagline) && (
                <p className="mt-1 max-w-3xl text-base text-muted-foreground">
                  {provider.description || provider.tagline}
                </p>
              )}
              <div className="mt-2 flex items-center gap-2 flex-wrap">
                <Badge variant="outline">{provider.category}</Badge>
                {provider.featured && (
                  <Badge variant="brand">{t("providerDetailPage.featured")}</Badge>
                )}
                {installed && (
                  <Badge variant="success">
                    {installed.status === "active"
                      ? "Installed"
                      : installed.status === "disabled"
                        ? "Disabled"
                        : "Needs attention"}
                  </Badge>
                )}
              </div>
              <p className="text-sm text-muted-foreground mt-2">
                {provider.vendor} · v{provider.version} · {provider.authType.replace("_", " ")}
                {provider.docsUrl && (
                  <>
                    {" · "}
                    <a
                      href={provider.docsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary hover:underline"
                    >
                      Documentation ↗
                    </a>
                  </>
                )}
              </p>
            </div>
          </div>
        </div>

        {/* Connection status: what is connected, since when, and what to do next. */}
        <Card>
          <CardContent className="flex flex-wrap items-center gap-4 p-4">
            {installed ? (
              <>
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-medium">
                    {installed.status === "active"
                      ? "Connected"
                      : installed.status === "disabled"
                        ? "Connected · turned off"
                        : "Needs reconnect"}
                    {installed.meta?.accountLabel ? ` as ${installed.meta.accountLabel}` : ""}
                  </p>
                  <p className="text-muted-foreground">
                    Since {new Date(installed.installedAt).toLocaleDateString()}
                    {installed.lastSyncAt
                      ? ` · last sync ${new Date(installed.lastSyncAt).toLocaleString()}`
                      : ""}
                  </p>
                </div>
                {installed.status === "needs_reconnect" && (
                  <Button size="sm" onClick={() => setReconnectOpen(true)}>
                    <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> {t("providerDetailPage.reconnect")}
                  </Button>
                )}
                <Button asChild size="sm" variant="outline">
                  <Link to="/integrations/installed">
                    <Settings2 className="h-3.5 w-3.5 mr-1.5" /> {t("providerDetailPage.manage")}
                  </Link>
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="text-destructive"
                  onClick={() => setDisconnectOpen(true)}
                >
                  <Unplug className="h-3.5 w-3.5 mr-1.5" /> {t("providerDetailPage.disconnect")}
                </Button>
              </>
            ) : provider.authType === "oauth2" && !provider.oauthImplemented ? (
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium">Not available yet</p>
                <p className="text-muted-foreground">
                  {provider.name} sign-in is not built into this version. Use Zapier or a webhook
                  meanwhile.
                </p>
              </div>
            ) : (
              <>
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-medium">Not connected</p>
                  <p className="text-muted-foreground">
                    {provider.authType === "oauth2"
                      ? `Sign in with your ${provider.vendor} account and approve the permissions listed below.`
                      : provider.authType === "api_key"
                        ? `Paste an API key from your ${provider.vendor} account settings.`
                        : "Add the webhook URL shown in the connect dialog to your account."}
                  </p>
                </div>
                <Button size="sm" onClick={() => setConnectOpen(true)}>
                  <Plug className="h-3.5 w-3.5 mr-1.5" /> {t("providerDetailPage.connect")}
                </Button>
              </>
            )}
          </CardContent>
        </Card>

        <ConnectIntegrationDialog
          provider={provider}
          open={connectOpen}
          onOpenChange={setConnectOpen}
        />
        <ConnectIntegrationDialog
          provider={provider}
          open={reconnectOpen}
          onOpenChange={setReconnectOpen}
          mode="reconnect"
        />
        <DisconnectIntegrationDialog
          provider={provider}
          open={disconnectOpen}
          onOpenChange={setDisconnectOpen}
        />
        <RunActionDialog
          provider={provider}
          capability={runCap}
          onOpenChange={(o) => !o && setRunCap(null)}
        />

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-base">{t("providerDetailPage.capabilities")}</CardTitle>
              <CardDescription>
                {canRun
                  ? t("providerDetailPage.capabilitiesRunHint", {
                      defaultValue: "What this connection can do. Click an action to run it now.",
                    })
                  : RUNNABLE_PROVIDERS.has(provider.id)
                    ? t("providerDetailPage.capabilitiesConnectHint", {
                        defaultValue: "Connect first, then you can run these actions from here.",
                      })
                    : t("providerDetailPage.capabilitiesListHint", {
                        defaultValue: "What this integration can do.",
                      })}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {actions.length > 0 && (
                <section>
                  <div className="uppercase text-[11px] text-muted-foreground mb-2 flex items-center gap-1.5">
                    <CheckCircle2 className="h-3 w-3" /> {t("providerDetailPage.actions")}
                  </div>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {actions.map((c) => (
                      <li key={c.id}>
                        {canRun ? (
                          <button
                            type="button"
                            onClick={() => setRunCap(c)}
                            className="group flex w-full items-center justify-between gap-2 rounded-control border border-border px-3 py-2 text-left text-base transition-colors hover:border-primary/40 hover:bg-primary/5"
                          >
                            <span className="truncate">{c.label}</span>
                            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary">
                              <Play className="h-3 w-3" /> Run
                            </span>
                          </button>
                        ) : (
                          <div className="rounded-control border border-border px-3 py-2 text-base">
                            {c.label}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {triggers.length > 0 && (
                <section>
                  <div className="uppercase text-[11px] text-muted-foreground mb-2 flex items-center gap-1.5">
                    <Zap className="h-3 w-3" /> {t("providerDetailPage.triggers")}
                  </div>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {triggers.map((c) => (
                      <li
                        key={c.id}
                        className="text-base border border-border rounded-control px-3 py-2"
                      >
                        {c.label}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {provider.capabilities.length === 0 && (
                <p className="text-base text-muted-foreground">
                  {t("providerDetailPage.noCapabilitiesDeclaredYet")}
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary" />{" "}
                {t("providerDetailPage.permissions")}
              </CardTitle>
              <CardDescription>
                {t("providerDetailPage.authorizationMethod")}{" "}
                <Badge variant="secondary">{provider.authType.replace("_", " ")}</Badge>
              </CardDescription>
            </CardHeader>
            <CardContent>
              {provider.scopes && provider.scopes.length > 0 ? (
                <ul className="space-y-2">
                  {provider.scopes.map((s) => (
                    <li key={s} className="text-base flex items-start gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 mt-0.5 text-primary shrink-0" />
                      <div className="min-w-0">
                        <div>{describeScope(s)}</div>
                        <div className="text-xs font-mono text-muted-foreground truncate">{s}</div>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-base text-muted-foreground">
                  {t("providerDetailPage.noAdditionalScopesRequired")}
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        {related.length > 0 && (
          <section>
            <Separator className="mb-4" />
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-medium uppercase text-[11px] text-muted-foreground">
                {t("providerDetailPage.relatedIn", { category: provider.category })}
              </h2>
              <Button asChild variant="ghost" size="sm">
                <Link to="/integrations/marketplace">{t("providerDetailPage.browseAll")}</Link>
              </Button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {related.map((p) => (
                <Link
                  key={p.id}
                  to="/integrations/marketplace/$providerId"
                  params={{ providerId: p.id }}
                  className="block"
                >
                  <Card className="pro-control hover:bg-[var(--bg-row-hover)]">
                    <CardContent className="p-3 flex items-center gap-3">
                      <ProviderAvatar id={p.id} name={p.name} size="sm" />
                      <div className="min-w-0">
                        <div className="text-base font-medium truncate">{p.name}</div>
                        <div className="text-xs text-muted-foreground truncate">{p.tagline}</div>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          </section>
        )}

        {installed?.status === "disabled" && (
          <Card className="border-amber-500/40 bg-amber-500/5">
            <CardContent className="py-3 px-4 text-base flex items-center gap-2">
              <PauseCircle className="h-4 w-4 text-amber-600" />
              {t("providerDetailPage.thisIntegrationIsCurrentlyDisabled")}
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
