import { createFileRoute } from "@tanstack/react-router";
import { useState, useSyncExternalStore } from "react";
import { Trans, useTranslation } from "react-i18next";
import { pluginManager } from "@/lib/plugins/manager";
import { PERMISSION_GROUPS } from "@/lib/plugins/permissions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { AlertTriangle, CheckCircle2, Power, RefreshCw, Trash2, ShieldAlert } from "lucide-react";
import { AppTopbar } from "@/components/app/app-topbar";
import { toast } from "sonner";
import { useZonedDateFormatter } from "@/hooks/use-timezone";

export const Route = createFileRoute("/_authenticated/settings/plugins")({
  staticData: { breadcrumb: "Installed Plugins" },
  head: () => ({ meta: [{ title: "Installed Plugins — Settings" }] }),
  component: InstalledPluginsPage,
});

function useManagerSnapshot() {
  return useSyncExternalStore(
    (cb) => pluginManager.subscribe(() => cb()),
    () => pluginManager.snapshot,
    () => pluginManager.snapshot,
  );
}

function InstalledPluginsPage() {
  const { t } = useTranslation("settings");
  const snap = useManagerSnapshot();
  const [busy, setBusy] = useState<string | null>(null);

  const act = async (slug: string, fn: () => Promise<void>) => {
    setBusy(slug);
    try {
      await fn();
      toast.success(t("routes.plugins.toasts.done"));
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : t("routes.plugins.toasts.actionFailed"));
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <AppTopbar
        title={t("routes.plugins.title")}
        subtitle={t("routes.plugins.subtitle")}
        actions={
          <Button variant="outline" onClick={() => window.location.reload()}>
            <RefreshCw className="size-4 mr-2" />
            {t("routes.plugins.reloadHost")}
          </Button>
        }
      />
      <main className="container mx-auto max-w-7xl p-6 space-y-6">
        {snap.installed.length === 0 ? (
          <Card>
            <CardContent className="p-10 text-center text-muted-foreground">
              <Trans
                t={t}
                i18nKey="routes.plugins.empty"
                components={{
                  marketplaceLink: <a href="/marketplace/plugins" className="underline" />,
                }}
              />
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {snap.installed.map((p) => {
              const err = snap.errors[p.slug];
              const lic = snap.licenses[p.slug];
              return (
                <Card key={p.slug}>
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle className="text-base flex items-center gap-2">
                          {p.pluginName}
                          <Badge variant="outline" className="font-mono text-xs">
                            v{p.version}
                          </Badge>
                          {p.status === "active" && !err && (
                            <Badge className="text-xs">
                              <CheckCircle2 className="size-3 " />
                              {t("routes.plugins.badges.active")}
                            </Badge>
                          )}
                          {err && (
                            <Badge variant="destructive" className="text-xs">
                              <AlertTriangle className="size-3 " />
                              {t("routes.plugins.badges.error")}
                            </Badge>
                          )}
                        </CardTitle>
                        <p className="text-xs text-muted-foreground mt-0.5 font-mono">{p.slug}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={p.status === "active"}
                          disabled={busy === p.slug}
                          onCheckedChange={(v) =>
                            act(p.slug, () =>
                              v ? pluginManager.enable(p.slug) : pluginManager.disable(p.slug),
                            )
                          }
                          aria-label={t("routes.plugins.enableAria")}
                        />
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy === p.slug}
                          onClick={() => act(p.slug, () => pluginManager.update(p.slug))}
                          aria-label={t("routes.plugins.updateAria")}
                        >
                          <RefreshCw className="size-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy === p.slug}
                          onClick={() =>
                            act(p.slug, () => pluginManager.remove(p.slug, p.pluginId))
                          }
                          aria-label={t("routes.plugins.removeAria")}
                        >
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {err && (
                      <div className="rounded-control border border-destructive/50 bg-destructive/5 p-3 text-base text-destructive flex items-start gap-2">
                        <ShieldAlert className="size-4 mt-0.5" /> {err}
                      </div>
                    )}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-base">
                      <div>
                        <p className="text-xs font-medium text-muted-foreground mb-1.5">
                          {t("routes.plugins.grantedPermissions")}
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {p.grantedPermissions.length === 0 ? (
                            <span className="text-xs text-muted-foreground">
                              {t("routes.plugins.nonePermissions")}
                            </span>
                          ) : (
                            p.grantedPermissions.map((perm) => (
                              <Badge
                                key={perm}
                                variant="secondary"
                                className="text-xs font-mono"
                              >
                                {perm}
                              </Badge>
                            ))
                          )}
                        </div>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-muted-foreground mb-1.5">
                          {t("routes.plugins.licenseTitle")}
                        </p>
                        <LicenseBadge status={lic} />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("routes.plugins.permissionReference")}</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3 text-base">
            {Object.entries(PERMISSION_GROUPS).map(([k, g]) => {
              const groupMap: Record<
                string,
                {
                  labelKey:
                    | "routes.plugins.permissionGroups.contacts.label"
                    | "routes.plugins.permissionGroups.conversations.label"
                    | "routes.plugins.permissionGroups.sales.label"
                    | "routes.plugins.permissionGroups.helpdesk.label"
                    | "routes.plugins.permissionGroups.marketing.label"
                    | "routes.plugins.permissionGroups.analytics.label"
                    | "routes.plugins.permissionGroups.ui.label"
                    | "routes.plugins.permissionGroups.integrations.label"
                    | "routes.plugins.permissionGroups.ai.label"
                    | "routes.plugins.permissionGroups.files.label"
                    | "routes.plugins.permissionGroups.schedule.label";
                  descKey:
                    | "routes.plugins.permissionGroups.contacts.description"
                    | "routes.plugins.permissionGroups.conversations.description"
                    | "routes.plugins.permissionGroups.sales.description"
                    | "routes.plugins.permissionGroups.helpdesk.description"
                    | "routes.plugins.permissionGroups.marketing.description"
                    | "routes.plugins.permissionGroups.analytics.description"
                    | "routes.plugins.permissionGroups.ui.description"
                    | "routes.plugins.permissionGroups.integrations.description"
                    | "routes.plugins.permissionGroups.ai.description"
                    | "routes.plugins.permissionGroups.files.description"
                    | "routes.plugins.permissionGroups.schedule.description";
                }
              > = {
                contacts: {
                  labelKey: "routes.plugins.permissionGroups.contacts.label",
                  descKey: "routes.plugins.permissionGroups.contacts.description",
                },
                conversations: {
                  labelKey: "routes.plugins.permissionGroups.conversations.label",
                  descKey: "routes.plugins.permissionGroups.conversations.description",
                },
                sales: {
                  labelKey: "routes.plugins.permissionGroups.sales.label",
                  descKey: "routes.plugins.permissionGroups.sales.description",
                },
                helpdesk: {
                  labelKey: "routes.plugins.permissionGroups.helpdesk.label",
                  descKey: "routes.plugins.permissionGroups.helpdesk.description",
                },
                marketing: {
                  labelKey: "routes.plugins.permissionGroups.marketing.label",
                  descKey: "routes.plugins.permissionGroups.marketing.description",
                },
                analytics: {
                  labelKey: "routes.plugins.permissionGroups.analytics.label",
                  descKey: "routes.plugins.permissionGroups.analytics.description",
                },
                ui: {
                  labelKey: "routes.plugins.permissionGroups.ui.label",
                  descKey: "routes.plugins.permissionGroups.ui.description",
                },
                integrations: {
                  labelKey: "routes.plugins.permissionGroups.integrations.label",
                  descKey: "routes.plugins.permissionGroups.integrations.description",
                },
                ai: {
                  labelKey: "routes.plugins.permissionGroups.ai.label",
                  descKey: "routes.plugins.permissionGroups.ai.description",
                },
                files: {
                  labelKey: "routes.plugins.permissionGroups.files.label",
                  descKey: "routes.plugins.permissionGroups.files.description",
                },
                schedule: {
                  labelKey: "routes.plugins.permissionGroups.schedule.label",
                  descKey: "routes.plugins.permissionGroups.schedule.description",
                },
              };
              const mapped = groupMap[k];
              return (
                <div key={k}>
                  <p className="font-medium">{mapped ? t(mapped.labelKey) : g.label}</p>
                  <p className="text-xs text-muted-foreground">
                    {mapped ? t(mapped.descKey) : g.description}
                  </p>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </main>
    </>
  );
}

function LicenseBadge({
  status,
}: {
  status: { state?: string; expiresAt?: string } | null | undefined;
}) {
  const { t } = useTranslation("settings");
  const formatZoned = useZonedDateFormatter();
  if (!status)
    return (
      <Badge variant="outline" className="text-xs">
        {t("routes.plugins.license.unknown")}
      </Badge>
    );
  if (status.state === "not_required")
    return (
      <Badge variant="secondary" className="text-xs">
        {t("routes.plugins.license.freeOpen")}
      </Badge>
    );
  if (status.state === "valid")
    return (
      <Badge className="text-xs">
        <CheckCircle2 className="size-3 " />
        {status.expiresAt
          ? t("routes.plugins.license.validExp", {
              date: formatZoned(new Date(status.expiresAt), { dateStyle: "short" }),
            })
          : t("routes.plugins.license.valid")}
      </Badge>
    );
  if (status.state === "expired")
    return (
      <Badge variant="destructive" className="text-xs">
        {t("routes.plugins.license.expired")}
      </Badge>
    );
  return (
    <Badge variant="destructive" className="text-xs">
      <Power className="size-3 " />
      {t("routes.plugins.license.invalid")}
    </Badge>
  );
}
