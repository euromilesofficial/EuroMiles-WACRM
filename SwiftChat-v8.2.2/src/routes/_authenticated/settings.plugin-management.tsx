import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useMemo } from "react";
import { Trans, useTranslation } from "react-i18next";
import {
  getPluginManagementView,
  setPluginStatus,
  upgradePluginVersion,
  rollbackPlugin,
  backupPlugin,
  listPluginBackups,
  restorePluginBackup,
  listPluginLogs,
  updatePluginSettings,
  getPluginHealthHistory,
  listPluginCategories,
} from "@/lib/plugins/management.functions";
import { uninstallPlugin } from "@/lib/plugins/plugins.functions";
import { PERMISSION_GROUPS, ALL_PERMISSIONS } from "@/lib/plugins/permissions";
import { AppTopbar } from "@/components/app/app-topbar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Activity,
  ArrowUpCircle,
  CheckCircle2,
  ClipboardList,
  Database,
  FileText,
  History,
  Package,
  Power,
  RefreshCw,
  RotateCcw,
  Save,
  Shield,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { toast } from "sonner";
import { useZonedDateFormatter } from "@/hooks/use-timezone";

export const Route = createFileRoute("/_authenticated/settings/plugin-management")({
  staticData: { breadcrumb: "Plugin Management" },
  head: () => ({ meta: [{ title: "Plugin Management" }] }),
  component: PluginManagementPage,
});

function PluginManagementPage() {
  const { t } = useTranslation(["settings", "common"]);
  const qc = useQueryClient();
  const [category, setCategory] = useState<string>("all");
  const [selected, setSelected] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["plugin-mgmt"],
    queryFn: () => getPluginManagementView({}),
    refetchInterval: 30_000,
  });
  const { data: cats } = useQuery({
    queryKey: ["plugin-categories"],
    queryFn: () => listPluginCategories({}),
  });

  const installs = (data?.installations ?? []) as any[];
  const filtered = useMemo(
    () =>
      category === "all" ? installs : installs.filter((i) => i.plugins?.category === category),
    [installs, category],
  );
  const currentInstall = selected ? installs.find((i) => i.id === selected) : null;
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["installed-plugin-slugs"] });
    return qc.invalidateQueries({ queryKey: ["plugin-mgmt"] });
  };

  const oneClick =
    <T extends any[]>(fn: (...args: T) => Promise<any>, success: string) =>
    async (...args: T) => {
      try {
        await fn(...args);
        toast.success(success);
        refresh();
      } catch (e: unknown) {
        toast.error(
          e instanceof Error ? e.message : t("settings:routes.pluginMgmt.toasts.actionFailed"),
        );
      }
    };

  return (
    <>
      <AppTopbar
        title={t("settings:routes.pluginMgmt.title")}
        subtitle={t("settings:routes.pluginMgmt.subtitle")}
        actions={
          <Button variant="outline" onClick={refresh}>
            <RefreshCw className="size-4 mr-2" />
            {t("settings:routes.pluginMgmt.refresh")}
          </Button>
        }
      />
      <main className="mx-auto max-w-7xl w-full p-6 space-y-6">
        <StatsRow installs={installs} />

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={category === "all" ? "default" : "outline"}
            onClick={() => setCategory("all")}
          >
            {t("settings:routes.pluginMgmt.allCategories", { count: installs.length })}
          </Button>
          {(cats?.categories ?? []).map((c: any) => {
            const count = installs.filter((i) => i.plugins?.category === c.slug).length;
            if (count === 0) return null;
            return (
              <Button
                key={c.slug}
                size="sm"
                variant={category === c.slug ? "default" : "outline"}
                onClick={() => setCategory(c.slug)}
              >
                {c.label} ({count})
              </Button>
            );
          })}
        </div>

        {isLoading ? (
          <p className="text-muted-foreground">{t("common:actions.loading")}</p>
        ) : filtered.length === 0 ? (
          <Card>
            <CardContent className="p-10 text-center text-muted-foreground">
              <Trans
                t={t}
                i18nKey="settings:routes.pluginMgmt.empty"
                components={{
                  marketplaceLink: <a href="/marketplace/plugins" className="underline" />,
                }}
              />
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filtered.map((i) => (
              <PluginCard
                key={i.id}
                install={i}
                onOpen={() => setSelected(i.id)}
                onAction={oneClick}
              />
            ))}
          </div>
        )}

        <Dialog open={!!currentInstall} onOpenChange={(o) => !o && setSelected(null)}>
          <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
            {currentInstall && (
              <PluginDetail
                install={currentInstall}
                onChanged={refresh}
                onClose={() => setSelected(null)}
              />
            )}
          </DialogContent>
        </Dialog>
      </main>
    </>
  );
}

function StatsRow({ installs }: { installs: any[] }) {
  const { t } = useTranslation("settings");
  const active = installs.filter((i) => i.status === "active").length;
  const disabled = installs.filter((i) => i.status === "disabled").length;
  const errored = installs.filter((i) => i.status === "error" || i.last_error).length;
  const healthy = installs.filter((i) => i.last_health_status === "healthy").length;
  const stats = [
    { label: t("routes.pluginMgmt.stats.total"), value: installs.length, icon: Package, tone: "" },
    {
      label: t("routes.pluginMgmt.stats.active"),
      value: active,
      icon: CheckCircle2,
      tone: "text-emerald-500",
    },
    {
      label: t("routes.pluginMgmt.stats.disabled"),
      value: disabled,
      icon: Power,
      tone: "text-muted-foreground",
    },
    {
      label: t("routes.pluginMgmt.stats.errored"),
      value: errored,
      icon: TriangleAlert,
      tone: "text-destructive",
    },
    {
      label: t("routes.pluginMgmt.stats.healthy"),
      value: healthy,
      icon: Activity,
      tone: "text-blue-500",
    },
  ];
  return (
    <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
      {stats.map((s) => (
        <Card key={s.label}>
          <CardContent className="p-4 flex items-center gap-3">
            <s.icon className={`size-5 ${s.tone}`} />
            <div>
              <div className="text-2xl font-bold leading-none">{s.value}</div>
              <p className="text-xs text-muted-foreground mt-1">{s.label}</p>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function PluginCard({
  install: i,
  onOpen,
  onAction,
}: {
  install: any;
  onOpen: () => void;
  onAction: any;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const isActive = i.status === "active";
  const version = i.plugin_versions?.version ?? "—";
  const healthLabel = (status: string) => {
    if (status === "healthy") return t("settings:routes.pluginMgmt.health.healthy");
    if (status === "degraded") return t("settings:routes.pluginMgmt.health.degraded");
    if (status === "failing") return t("settings:routes.pluginMgmt.health.failing");
    if (status === "unknown") return t("settings:routes.pluginMgmt.health.unknown");
    return status;
  };
  return (
    <Card className={i.last_error ? "border-destructive/50" : ""}>
      <CardHeader className="pb-3">
        <div className="flex items-start gap-3">
          {i.plugins?.icon_url ? (
            <img src={i.plugins.icon_url} alt="" className="size-11 rounded-control object-cover" />
          ) : (
            <div className="size-11 rounded-control bg-muted flex items-center justify-center">
              <Package className="size-5" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <CardTitle className="text-base flex items-center gap-2 flex-wrap">
              {i.plugins?.name ?? t("settings:routes.pluginMgmt.card.unknown")}
              <Badge variant="outline" className="font-mono text-xs">
                v{version}
              </Badge>
              {isActive && !i.last_error && (
                <Badge className="text-xs bg-emerald-500 hover:bg-emerald-500">
                  <CheckCircle2 className="size-3 " />
                  {t("settings:routes.pluginMgmt.badges.active")}
                </Badge>
              )}
              {i.status === "disabled" && (
                <Badge variant="secondary" className="text-xs">
                  {t("settings:routes.pluginMgmt.badges.disabled")}
                </Badge>
              )}
              {i.last_error && (
                <Badge variant="destructive" className="text-xs">
                  <TriangleAlert className="size-3 " />
                  {t("settings:routes.pluginMgmt.badges.error")}
                </Badge>
              )}
              {i.last_health_status && i.last_health_status !== "healthy" && (
                <Badge variant="outline" className="text-xs">
                  {healthLabel(i.last_health_status)}
                </Badge>
              )}
            </CardTitle>
            <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">
              {i.plugins?.tagline ?? i.plugins?.slug}
            </p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {i.last_error && <p className="text-xs text-destructive line-clamp-2">{i.last_error}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <Switch
            checked={isActive}
            onCheckedChange={(v) =>
              onAction(
                (s: string) =>
                  setPluginStatus({ data: { installationId: i.id, status: s as any } }),
                v
                  ? t("settings:routes.pluginMgmt.toasts.enabled")
                  : t("settings:routes.pluginMgmt.toasts.disabled"),
              )(v ? "active" : "disabled")
            }
            aria-label={t("settings:routes.pluginMgmt.card.enableAria")}
          />
          <Button
            size="sm"
            variant="outline"
            onClick={onAction(
              () => upgradePluginVersion({ data: { installationId: i.id } }),
              t("settings:routes.pluginMgmt.toasts.upgraded"),
            )}
          >
            <ArrowUpCircle className="size-3.5 mr-1.5" />
            {t("settings:routes.pluginMgmt.card.update")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!i.previous_version_id}
            onClick={onAction(
              () => rollbackPlugin({ data: { installationId: i.id } }),
              t("settings:routes.pluginMgmt.toasts.rolledBack"),
            )}
          >
            <RotateCcw className="size-3.5 mr-1.5" />
            {t("settings:routes.pluginMgmt.card.rollback")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={onAction(
              () => backupPlugin({ data: { installationId: i.id, reason: "manual" } }),
              t("settings:routes.pluginMgmt.toasts.backupCreated"),
            )}
          >
            <Database className="size-3.5 mr-1.5" />
            {t("settings:routes.pluginMgmt.card.backup")}
          </Button>
          <Button size="sm" variant="ghost" onClick={onOpen}>
            {t("settings:routes.pluginMgmt.card.manage")}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="text-destructive ml-auto"
            aria-label={t("settings:routes.pluginMgmt.card.uninstallAria")}
            onClick={onAction(
              () => uninstallPlugin({ data: { pluginId: i.plugin_id } }),
              t("settings:routes.pluginMgmt.toasts.uninstalled"),
            )}
          >
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function PluginDetail({
  install: i,
  onChanged,
  onClose,
}: {
  install: any;
  onChanged: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation("settings");
  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Package className="size-5" />
          {i.plugins?.name}{" "}
          <Badge variant="outline" className="font-mono">
            v{i.plugin_versions?.version}
          </Badge>
        </DialogTitle>
      </DialogHeader>
      <Tabs defaultValue="settings" className="mt-4">
        <TabsList>
          <TabsTrigger value="settings">
            <Shield className="size-3.5 mr-1.5" />
            {t("routes.pluginMgmt.detail.tabs.settings")}
          </TabsTrigger>
          <TabsTrigger value="perms">
            <Shield className="size-3.5 mr-1.5" />
            {t("routes.pluginMgmt.detail.tabs.permissions")}
          </TabsTrigger>
          <TabsTrigger value="health">
            <Activity className="size-3.5 mr-1.5" />
            {t("routes.pluginMgmt.detail.tabs.health")}
          </TabsTrigger>
          <TabsTrigger value="logs">
            <FileText className="size-3.5 mr-1.5" />
            {t("routes.pluginMgmt.detail.tabs.logs")}
          </TabsTrigger>
          <TabsTrigger value="backups">
            <Database className="size-3.5 mr-1.5" />
            {t("routes.pluginMgmt.detail.tabs.backups")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="settings" className="mt-4">
          <SettingsTab install={i} onChanged={onChanged} />
        </TabsContent>
        <TabsContent value="perms" className="mt-4">
          <PermissionsTab install={i} onChanged={onChanged} />
        </TabsContent>
        <TabsContent value="health" className="mt-4">
          <HealthTab install={i} />
        </TabsContent>
        <TabsContent value="logs" className="mt-4">
          <LogsTab install={i} />
        </TabsContent>
        <TabsContent value="backups" className="mt-4">
          <BackupsTab install={i} onChanged={onChanged} onClose={onClose} />
        </TabsContent>
      </Tabs>
    </>
  );
}

function SettingsTab({ install: i, onChanged }: { install: any; onChanged: () => void }) {
  const { t } = useTranslation("settings");
  const [text, setText] = useState(JSON.stringify(i.config ?? {}, null, 2));
  const [err, setErr] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: (config: any) => updatePluginSettings({ data: { installationId: i.id, config } }),
    onSuccess: () => {
      toast.success(t("routes.pluginMgmt.toasts.settingsSaved"));
      onChanged();
    },
    onError: (e: unknown) =>
      toast.error(e instanceof Error ? e.message : t("routes.pluginMgmt.toasts.saveFailed")),
  });
  return (
    <div className="space-y-3">
      <p className="text-base text-muted-foreground">
        {t("routes.pluginMgmt.detail.settingsTab.hint")}
      </p>
      <Textarea
        rows={14}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setErr(null);
        }}
        className="font-mono text-xs"
      />
      {err && <p className="text-base text-destructive">{err}</p>}
      <div className="flex justify-end">
        <Button
          onClick={() => {
            try {
              const parsed = JSON.parse(text);
              save.mutate(parsed);
            } catch (e: unknown) {
              setErr(
                t("routes.pluginMgmt.detail.settingsTab.invalidJson", {
                  message: e instanceof Error ? e.message : String(e),
                }),
              );
            }
          }}
          disabled={save.isPending}
        >
          <Save className="size-4 mr-2" />
          {t("routes.pluginMgmt.detail.settingsTab.saveButton")}
        </Button>
      </div>
    </div>
  );
}

function PermissionsTab({ install: i, onChanged }: { install: any; onChanged: () => void }) {
  const { t } = useTranslation("settings");
  const [granted, setGranted] = useState<string[]>(i.granted_permissions ?? []);
  const requested = (i.plugin_versions?.permissions ?? []) as string[];
  const save = useMutation({
    mutationFn: () =>
      updatePluginSettings({ data: { installationId: i.id, grantedPermissions: granted } }),
    onSuccess: () => {
      toast.success(t("routes.pluginMgmt.toasts.permissionsUpdated"));
      onChanged();
    },
  });
  const toggle = (p: string) =>
    setGranted((g) => (g.includes(p) ? g.filter((x) => x !== p) : [...g, p]));

  const groupKeys: Record<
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

  return (
    <div className="space-y-4">
      <p className="text-base text-muted-foreground">
        {t("routes.pluginMgmt.detail.permissionsTab.hint")}
      </p>
      {Object.entries(PERMISSION_GROUPS).map(([k, g]) => {
        const relevant = g.permissions.filter((p) =>
          requested.length === 0 ? true : requested.includes(p),
        );
        if (relevant.length === 0) return null;
        const mapped = groupKeys[k];
        return (
          <div key={k} className="border rounded-control p-3 space-y-2">
            <div>
              <p className="font-semibold text-base">{mapped ? t(mapped.labelKey) : g.label}</p>
              <p className="text-xs text-muted-foreground">
                {mapped ? t(mapped.descKey) : g.description}
              </p>
            </div>
            <div className="space-y-1.5">
              {relevant.map((p) => (
                <label key={p} className="flex items-center gap-2 text-base">
                  <Checkbox checked={granted.includes(p)} onCheckedChange={() => toggle(p)} />
                  <span className="font-mono text-xs">{p}</span>
                  {requested.includes(p) && (
                    <Badge variant="secondary" className="text-xs">
                      {t("routes.pluginMgmt.detail.permissionsTab.requestedBadge")}
                    </Badge>
                  )}
                </label>
              ))}
            </div>
          </div>
        );
      })}
      <div className="flex justify-end">
        <Button onClick={() => save.mutate()} disabled={save.isPending}>
          <Save className="size-4 mr-2" />
          {t("routes.pluginMgmt.detail.permissionsTab.saveButton")}
        </Button>
      </div>
    </div>
  );
}

function HealthTab({ install: i }: { install: any }) {
  const { t } = useTranslation("settings");
  const formatZoned = useZonedDateFormatter();
  const { data } = useQuery({
    queryKey: ["plugin-health", i.id],
    queryFn: () => getPluginHealthHistory({ data: { installationId: i.id, limit: 30 } }),
    refetchInterval: 30_000,
  });
  const rows = data?.history ?? [];
  const latest = rows[0];
  const healthLabel = (status: string | undefined) => {
    if (status === "healthy") return t("routes.pluginMgmt.health.healthy");
    if (status === "degraded") return t("routes.pluginMgmt.health.degraded");
    if (status === "failing") return t("routes.pluginMgmt.health.failing");
    return t("routes.pluginMgmt.health.unknown");
  };
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <HealthStat
          label={t("routes.pluginMgmt.detail.healthTab.status")}
          value={healthLabel(latest?.status)}
          tone={
            latest?.status === "healthy"
              ? "emerald"
              : latest?.status === "failing"
                ? "red"
                : "default"
          }
        />
        <HealthStat
          label={t("routes.pluginMgmt.detail.healthTab.latency")}
          value={latest?.latency_ms != null ? `${latest.latency_ms} ms` : "—"}
        />
        <HealthStat
          label={t("routes.pluginMgmt.detail.healthTab.errorRate")}
          value={latest?.error_rate != null ? `${latest.error_rate}%` : "—"}
        />
        <HealthStat
          label={t("routes.pluginMgmt.detail.healthTab.memory")}
          value={latest?.memory_mb != null ? `${latest.memory_mb} MB` : "—"}
        />
      </div>
      <div className="border rounded-control">
        <div className="text-xs font-medium px-3 py-2 border-b bg-muted/40">
          {t("routes.pluginMgmt.detail.healthTab.lastChecks", { count: rows.length })}
        </div>
        <div className="divide-y max-h-64 overflow-y-auto">
          {rows.length === 0 && (
            <p className="p-4 text-base text-muted-foreground">
              {t("routes.pluginMgmt.detail.healthTab.empty")}
            </p>
          )}
          {rows.map((r: any) => (
            <div key={r.id} className="flex items-center justify-between px-3 py-2 text-xs">
              <span className="font-medium">{healthLabel(r.status)}</span>
              <span className="text-muted-foreground">{r.latency_ms ?? "—"} ms</span>
              <span className="text-muted-foreground">
                {formatZoned(new Date(r.checked_at), { dateStyle: "short", timeStyle: "medium" })}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function HealthStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "emerald" | "red" | "default";
}) {
  const colour = tone === "emerald" ? "text-emerald-500" : tone === "red" ? "text-destructive" : "";
  return (
    <div className="border rounded-control p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`text-lg font-semibold capitalize ${colour}`}>{value}</p>
    </div>
  );
}

function LogsTab({ install: i }: { install: any }) {
  const { t } = useTranslation("settings");
  const formatZoned = useZonedDateFormatter();
  const [levels, setLevels] = useState<string[]>(["info", "warn", "error"]);
  const { data } = useQuery({
    queryKey: ["plugin-logs", i.id, levels.join(",")],
    queryFn: () =>
      listPluginLogs({ data: { installationId: i.id, levels: levels as any, limit: 200 } }),
    refetchInterval: 15_000,
  });
  const rows = data?.logs ?? [];
  const toggle = (l: string) =>
    setLevels((v) => (v.includes(l) ? v.filter((x) => x !== l) : [...v, l]));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {["debug", "info", "warn", "error"].map((l) => (
          <Button
            key={l}
            size="sm"
            variant={levels.includes(l) ? "default" : "outline"}
            onClick={() => toggle(l)}
            className="capitalize"
          >
            {l}
          </Button>
        ))}
      </div>
      <div className="border rounded-control max-h-96 overflow-y-auto">
        {rows.length === 0 ? (
          <p className="p-4 text-base text-muted-foreground">
            {t("routes.pluginMgmt.detail.logsTab.empty")}
          </p>
        ) : (
          rows.map((r: any) => (
            <div key={r.id} className="border-b last:border-0 p-3 text-xs">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge
                  variant={
                    r.level === "error"
                      ? "destructive"
                      : r.level === "warn"
                        ? "secondary"
                        : "outline"
                  }
                  className="uppercase text-[11px]"
                >
                  {r.level}
                </Badge>
                <span className="font-mono">{r.event}</span>
                <span className="text-muted-foreground ml-auto">
                  {formatZoned(new Date(r.created_at), { timeStyle: "medium" })}
                </span>
              </div>
              {r.message && <p className="mt-1 text-muted-foreground">{r.message}</p>}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function BackupsTab({
  install: i,
  onChanged,
  onClose,
}: {
  install: any;
  onChanged: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation("settings");
  const qc = useQueryClient();
  const formatZoned = useZonedDateFormatter();
  const { data } = useQuery({
    queryKey: ["plugin-backups", i.id],
    queryFn: () => listPluginBackups({ data: { installationId: i.id } }),
  });
  const create = useMutation({
    mutationFn: (reason: string) => backupPlugin({ data: { installationId: i.id, reason } }),
    onSuccess: () => {
      toast.success(t("routes.pluginMgmt.toasts.backupCreated"));
      qc.invalidateQueries({ queryKey: ["plugin-backups", i.id] });
    },
  });
  const restore = useMutation({
    mutationFn: (backupId: string) => restorePluginBackup({ data: { backupId } }),
    onSuccess: () => {
      toast.success(t("routes.pluginMgmt.toasts.backupRestored"));
      onChanged();
      onClose();
    },
    onError: (e: unknown) =>
      toast.error(e instanceof Error ? e.message : t("routes.pluginMgmt.toasts.restoreFailed")),
  });
  const [reason, setReason] = useState("");
  const rows = data?.backups ?? [];
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <Input
          placeholder={t("routes.pluginMgmt.detail.backupsTab.reasonPlaceholder")}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        <Button onClick={() => create.mutate(reason || "manual")} disabled={create.isPending}>
          <Database className="size-4 mr-2" />
          {t("routes.pluginMgmt.detail.backupsTab.createButton")}
        </Button>
      </div>
      <div className="border rounded-control">
        <div className="text-xs font-medium px-3 py-2 border-b bg-muted/40 flex items-center justify-between">
          <span>{t("routes.pluginMgmt.detail.backupsTab.savedSnapshots")}</span>
          <span className="text-muted-foreground">{rows.length}</span>
        </div>
        <div className="divide-y max-h-72 overflow-y-auto">
          {rows.length === 0 && (
            <p className="p-4 text-base text-muted-foreground">
              {t("routes.pluginMgmt.detail.backupsTab.empty")}
            </p>
          )}
          {rows.map((b: any) => (
            <div key={b.id} className="p-3 flex items-center justify-between text-base">
              <div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="font-mono text-xs">
                    v{b.version_string}
                  </Badge>
                  <span className="text-xs text-muted-foreground">{b.reason ?? "—"}</span>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {formatZoned(new Date(b.created_at), { dateStyle: "short", timeStyle: "medium" })}
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => restore.mutate(b.id)}
                disabled={restore.isPending}
              >
                <History className="size-3.5 mr-1.5" />
                {t("routes.pluginMgmt.detail.backupsTab.restoreButton")}
              </Button>
            </div>
          ))}
        </div>
      </div>
      <p className="text-xs text-muted-foreground flex items-center gap-1.5">
        <ClipboardList className="size-3.5" /> {t("routes.pluginMgmt.detail.backupsTab.hint")}
      </p>
    </div>
  );
}
