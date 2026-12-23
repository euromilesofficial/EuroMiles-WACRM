import { confirmDialog } from "@/components/ui/confirm-dialog-host";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useServerFn } from "@tanstack/react-start";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { Suspense } from "react";
import { AppTopbar } from "@/components/app/app-topbar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ShieldOff, ShieldCheck, Loader2, Blocks, PackageCheck } from "lucide-react";
import { toast } from "sonner";
import { revokeConnectedApp } from "@/lib/oauth/oauth.functions";
import { connectedAppsQueryOptions } from "@/lib/oauth/connected-apps-query";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { ALL_PROVIDERS } from "@/lib/integrations/providers";
import { ProviderAvatar } from "@/components/integrations/provider-avatar";
import { useInstalledIntegrations } from "@/lib/integrations/installed-store";

function ConnectedAppsPage() {
  const { t } = useTranslation("settings");
  return (
    <>
      <AppTopbar
        title={t("routes.connectedApps.title")}
        subtitle={t("routes.connectedApps.subtitle")}
        actions={
          <Button asChild size="sm" variant="outline">
            <Link to="/integrations/marketplace">
              <Blocks className="h-4 w-4" />{" "}
              {t("routes.connectedApps.browse", { defaultValue: "Browse integrations" })}
            </Link>
          </Button>
        }
      />
      <main className="p-6 space-y-4 max-w-7xl w-full mx-auto">
        <WorkspaceIntegrationsCard />
        <Suspense fallback={<Loader2 className="animate-spin" />}>
          <AppsList />
        </Suspense>
      </main>
    </>
  );
}

/**
 * Integrations SwiftChat itself connects to (Google Workspace, …). They are not
 * OAuth consents, so they never show in the list above — surfacing them here
 * stops "Active on Installed, empty on Connected Apps" from looking like a bug.
 */
function WorkspaceIntegrationsCard() {
  const { t } = useTranslation("settings");
  const { items, hydrated } = useInstalledIntegrations();
  const rows = items
    .map((i) => ({ i, p: ALL_PROVIDERS.find((p) => p.id === i.providerId) }))
    .filter((r) => Boolean(r.p));
  if (!hydrated || rows.length === 0) return null;
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle className="text-base">
            {t("routes.connectedApps.workspaceIntegrations", {
              defaultValue: "Integrations connected to this workspace",
            })}
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            {t("routes.connectedApps.workspaceIntegrationsHint", {
              defaultValue:
                "Services SwiftChat connects to. Manage or disconnect them under Integrations → Installed.",
            })}
          </p>
        </div>
        <Button asChild size="sm" variant="white" className="rounded-full">
          <Link to="/integrations/installed">
            <PackageCheck className="h-4 w-4" />{" "}
            {t("routes.connectedApps.manage", { defaultValue: "Manage" })}
          </Link>
        </Button>
      </CardHeader>
      <CardContent className="p-0 divide-y divide-border">
        {rows.map(({ i, p }) => (
          <div key={i.providerId} className="flex items-center gap-3 px-6 py-3">
            <ProviderAvatar id={p!.id} name={p!.name} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-base font-medium">{p!.name}</div>
              <div className="truncate text-xs text-muted-foreground">{p!.category}</div>
            </div>
            <Badge variant={i.status === "active" ? "secondary" : "outline"} className="capitalize">
              {i.status.replace("_", " ")}
            </Badge>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function ConnectedAppsError({ error }: { error: unknown }) {
  const { t } = useTranslation("settings");
  return (
    <div className="p-6" role="alert">
      <h1 className="font-display text-xl font-semibold">{t("routes.connectedApps.title")}</h1>
      <p className="text-base text-destructive mt-2">{(error as Error).message}</p>
    </div>
  );
}

function ConnectedAppsNotFound() {
  const { t } = useTranslation("settings");
  return <div className="p-6">{t("routes.connectedApps.notFound")}</div>;
}

export const Route = createFileRoute("/_authenticated/settings/connected-apps")({
  staticData: { breadcrumb: "Connected Apps" },
  head: () => ({
    meta: [
      { title: "Connected Applications" },
      {
        name: "description",
        content: "Review and revoke third-party applications connected to your account.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(connectedAppsQueryOptions),
  component: ConnectedAppsPage,
  errorComponent: ConnectedAppsError,
  notFoundComponent: ConnectedAppsNotFound,
});

function AppsList() {
  const { t } = useTranslation("settings");
  const { data } = useSuspenseQuery(connectedAppsQueryOptions);
  const qc = useQueryClient();
  const revoke = useServerFn(revokeConnectedApp);
  const formatZoned = useZonedDateFormatter();

  if (!data.apps.length) {
    return (
      <Card>
        <CardContent className="flex items-start gap-4 p-6">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-(--brand-soft) text-primary">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div className="min-w-0 space-y-1">
            <p className="text-base font-semibold">{t("routes.connectedApps.empty")}</p>
            <p className="text-sm text-muted-foreground">
              {t("routes.connectedApps.emptyHint", {
                defaultValue:
                  "This list shows only third-party apps that you have authorized to access your SwiftChat account (OAuth sign-ins). Integrations that SwiftChat itself connects to, like Google Workspace, are managed under Integrations → Installed.",
              })}
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }
  return (
    <div className="space-y-3">
      {data.apps.map((a: any) => {
        const appName = a.client?.name ?? t("routes.connectedApps.unknownApp");
        return (
          <Card key={a.consent_id}>
            <CardHeader className="flex-row items-center gap-4 space-y-0">
              <Avatar className="w-12 h-12">
                {a.client?.logo_url ? <AvatarImage src={a.client.logo_url} alt={appName} /> : null}
                <AvatarFallback>{a.client?.name?.slice(0, 2).toUpperCase() ?? "?"}</AvatarFallback>
              </Avatar>
              <div className="flex-1">
                <CardTitle className="text-base">{appName}</CardTitle>
                <p className="text-xs text-muted-foreground">
                  {t("routes.connectedApps.connectedAt", {
                    date: formatZoned(new Date(a.granted_at), { dateStyle: "short" }),
                  })}
                </p>
              </div>
              <Button
                variant="white"
                size="sm"
                className="text-destructive"
                onClick={async () => {
                  if (
                    !(await confirmDialog(
                      t("routes.connectedApps.revokeConfirm", { name: appName }),
                    ))
                  )
                    return;
                  await revoke({ data: { consentId: a.consent_id } });
                  qc.invalidateQueries({ queryKey: ["oauth", "connected-apps"] });
                  toast.success(t("routes.connectedApps.revokedToast"));
                }}
              >
                <ShieldOff className="w-4 h-4" /> {t("routes.connectedApps.revoke")}
              </Button>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="flex flex-wrap gap-1">
                {(a.scopes as string[]).map((s) => (
                  <Badge key={s} variant="secondary" className="text-xs">
                    {s}
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
