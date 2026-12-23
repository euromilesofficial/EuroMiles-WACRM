import { requireWorkspaceRole } from "@/lib/rbac";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import {
  Archive,
  ShieldCheck,
  ShieldAlert,
  Database,
  HardDrive,
  Image as ImageIcon,
  Settings2,
  Layers,
  Play,
  RotateCcw,
  Trash2,
  CheckCircle2,
  Clock,
  Plus,
  RefreshCcw,
  Cloud,
  Lock,
  Bell,
  XCircle,
  History,
  Calendar,
  Server,
  Download,
} from "lucide-react";
import { toast } from "sonner";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { RichTextarea } from "@/shared/components/rich-textarea";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";

import {
  getBackupOverview,
  createBackup,
  cancelBackup,
  deleteBackup,
  verifyBackup,
  getBackupDownloadUrl,
  listBackupSchedules,
  upsertBackupSchedule,
  deleteBackupSchedule,
  toggleBackupSchedule,
  listRestoreOperations,
  previewRestore,
  executeRestore,
  listBackupNotifications,
  markNotificationRead,
  type BackupScope,
  type BackupType,
  type BackupDestination,
  type BackupJob,
  type BackupSchedule,
  type RestoreOperation,
  type BackupNotification,
} from "@/lib/backup/backup-manager.functions";
import { CONFIG_TABLES, DATA_TABLES } from "@/lib/backup/archive";
import { AppTopbar } from "@/components/app/app-topbar";

export const Route = createFileRoute("/_authenticated/backup-management")({
  beforeLoad: requireWorkspaceRole("owner", "admin"),
  head: () => ({
    meta: [
      { title: "Backup Management" },
      {
        name: "description",
        content:
          "Automated backups, verification, point-in-time recovery, and multi-cloud destinations.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: BackupManagementPage,
});

const SCOPES: { v: BackupScope; icon: React.ElementType }[] = [
  { v: "full", icon: Layers },
  { v: "database", icon: Database },
  { v: "storage", icon: HardDrive },
  { v: "media", icon: ImageIcon },
  { v: "config", icon: Settings2 },
];

/** Scopes and destinations the backup engine supports today. */
const SELECTABLE_SCOPES = SCOPES.filter((s) => ["full", "database", "config"].includes(s.v));

const DESTINATIONS: { v: BackupDestination; brandLabel?: string }[] = [
  { v: "s3", brandLabel: "Amazon S3" },
  { v: "r2", brandLabel: "Cloudflare R2" },
  { v: "gcs", brandLabel: "Google Cloud Storage" },
  { v: "azure_blob", brandLabel: "Azure Blob Storage" },
  { v: "wasabi", brandLabel: "Wasabi" },
  { v: "backblaze", brandLabel: "Backblaze B2" },
  { v: "local" },
];

const SELECTABLE_DESTINATIONS = DESTINATIONS.filter((d) => d.v === "local");

function formatBytes(n: number) {
  if (!n) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  return `${(n / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
}

function formatRelative(iso: string, lang: string): string {
  const diffSec = Math.round((new Date(iso).getTime() - Date.now()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });
  const abs = Math.abs(diffSec);
  if (abs < 60) return rtf.format(diffSec, "second");
  const diffMin = Math.round(diffSec / 60);
  if (Math.abs(diffMin) < 60) return rtf.format(diffMin, "minute");
  const diffHr = Math.round(diffMin / 60);
  if (Math.abs(diffHr) < 24) return rtf.format(diffHr, "hour");
  const diffDay = Math.round(diffHr / 24);
  if (Math.abs(diffDay) < 30) return rtf.format(diffDay, "day");
  const diffMo = Math.round(diffDay / 30);
  if (Math.abs(diffMo) < 12) return rtf.format(diffMo, "month");
  return rtf.format(Math.round(diffDay / 365), "year");
}

function scopeLabel(t: TFunction<["settings", "common"]>, scope: BackupScope | string): string {
  switch (scope) {
    case "full":
      return t("settings:backups.scopes.full");
    case "database":
      return t("settings:backups.scopes.database");
    case "storage":
      return t("settings:backups.scopes.storage");
    case "media":
      return t("settings:backups.scopes.media");
    case "config":
      return t("settings:backups.scopes.config");
    default:
      return scope;
  }
}

/** What a scope puts in the backup file, so Full, Database and Configuration are told apart. */
function scopeHelp(t: TFunction<["settings", "common"]>, scope: BackupScope | string): string {
  switch (scope) {
    case "full":
      return t("settings:backups.scopeHelp.full", {
        tables: CONFIG_TABLES.length + DATA_TABLES.length,
      });
    case "database":
      return t("settings:backups.scopeHelp.database", { tables: DATA_TABLES.length });
    case "config":
      return t("settings:backups.scopeHelp.config", { tables: CONFIG_TABLES.length });
    default:
      return "";
  }
}

/** Tables and records actually saved, from the manifest written when the backup ran. */
function jobContents(manifest: unknown): { tables: number; rows: number } | null {
  const m = manifest as { tables?: Record<string, number>; total_rows?: number } | null;
  if (!m?.tables || typeof m.total_rows !== "number") return null;
  return { tables: Object.keys(m.tables).length, rows: m.total_rows };
}

function typeLabel(t: TFunction<["settings", "common"]>, type: BackupType | string): string {
  switch (type) {
    case "full":
      return t("settings:backups.types.full");
    case "incremental":
      return t("settings:backups.types.incremental");
    default:
      return type;
  }
}

function destinationLabel(
  t: TFunction<["settings", "common"]>,
  dest: BackupDestination | string,
): string {
  const found = DESTINATIONS.find((d) => d.v === dest);
  if (found?.brandLabel) return found.brandLabel;
  if (dest === "local") return t("settings:backups.destinations.local");
  return dest;
}

function statusBadge(status: string, label: string) {
  const map: Record<
    string,
    { v: "default" | "secondary" | "destructive" | "outline"; icon: React.ElementType }
  > = {
    completed: { v: "default", icon: CheckCircle2 },
    verified: { v: "default", icon: ShieldCheck },
    running: { v: "secondary", icon: Clock },
    queued: { v: "secondary", icon: Clock },
    failed: { v: "destructive", icon: XCircle },
    cancelled: { v: "outline", icon: XCircle },
    restoring: { v: "secondary", icon: RotateCcw },
    restored: { v: "default", icon: CheckCircle2 },
    verifying: { v: "secondary", icon: ShieldCheck },
  };
  const m = map[status] ?? { v: "outline" as const, icon: Clock };
  const Icon = m.icon;
  return (
    <Badge variant={m.v} className="capitalize gap-1 whitespace-nowrap">
      <Icon className="h-3 w-3" /> {label}
    </Badge>
  );
}

function backupStatusText(t: TFunction<["settings", "common"]>, status: string): string {
  switch (status) {
    case "completed":
      return t("settings:backups.statuses.completed");
    case "verified":
      return t("settings:backups.statuses.verified");
    case "running":
      return t("settings:backups.statuses.running");
    case "queued":
      return t("settings:backups.statuses.queued");
    case "failed":
      return t("settings:backups.statuses.failed");
    case "cancelled":
      return t("settings:backups.statuses.cancelled");
    case "restoring":
      return t("settings:backups.statuses.restoring");
    case "restored":
      return t("settings:backups.statuses.restored");
    case "verifying":
      return t("settings:backups.statuses.verifying");
    default:
      return status;
  }
}

function BackupManagementPage() {
  const { t } = useTranslation(["settings", "common"]);
  const fetchOverview = useServerFn(getBackupOverview);
  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["backup-overview"],
    queryFn: () => fetchOverview(),
    refetchInterval: 30_000,
  });

  const score = data?.health_score ?? 0;
  const posture = data?.posture ?? "critical";
  const engineAvailable = Boolean(data?.engine.available);
  const engineReason = data?.engine.reason ?? "";
  const restoreAvailable = Boolean(data?.engine.restore_available);
  const restoreReason = data?.engine.restore_reason ?? "";
  const gradient = useMemo(() => {
    if (posture === "healthy") return "from-emerald-500/20 via-emerald-500/5 to-transparent";
    if (posture === "at-risk") return "from-amber-500/20 via-amber-500/5 to-transparent";
    return "from-destructive/25 via-destructive/5 to-transparent";
  }, [posture]);

  function postureLabel(p: string): string {
    switch (p) {
      case "healthy":
        return t("settings:backups.posture.healthy");
      case "at-risk":
        return t("settings:backups.posture.atRisk");
      default:
        return t("settings:backups.posture.critical");
    }
  }

  return (
    <>
      <AppTopbar
        title={t("settings:backups.title")}
        subtitle={t("settings:backups.subtitle")}
        actions={
          <>
            <Button variant="outline" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCcw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />{" "}
              {t("settings:backups.actions.refresh")}
            </Button>
            <NewBackupDialog engineAvailable={engineAvailable} engineReason={engineReason} />
          </>
        }
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        {data && !data.engine.available && <EngineUnavailableBanner reason={data.engine.reason} />}

        {/* Health hero */}
        <Card className="relative overflow-hidden">
          <div className={`absolute inset-0 bg-gradient-to-br ${gradient} pointer-events-none`} />
          <CardContent className="relative p-6 md:p-8 grid md:grid-cols-3 gap-6 items-center">
            <div className="flex flex-col items-center justify-center">
              <div className="relative w-40 h-40">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100" aria-hidden>
                  <circle
                    cx="50"
                    cy="50"
                    r="46"
                    className="fill-white dark:fill-[var(--bg-layer-2)]"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="42"
                    strokeWidth="8"
                    className="stroke-muted/40"
                    fill="none"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="42"
                    strokeWidth="8"
                    fill="none"
                    strokeDasharray={`${(score / 100) * 264} 264`}
                    className={
                      posture === "healthy"
                        ? "stroke-emerald-500"
                        : posture === "at-risk"
                          ? "stroke-amber-500"
                          : "stroke-destructive"
                    }
                    strokeLinecap="round"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <div className="text-4xl font-bold ">{isLoading ? "--" : score}</div>
                  <div className="text-xs text-muted-foreground ">
                    {t("settings:backups.hero.health")}
                  </div>
                </div>
              </div>
              <Badge
                className="mt-3 uppercase text-[11px]"
                variant={
                  posture === "healthy"
                    ? "default"
                    : posture === "at-risk"
                      ? "secondary"
                      : "destructive"
                }
              >
                {posture === "healthy" ? (
                  <ShieldCheck className="h-3 w-3 " />
                ) : (
                  <ShieldAlert className="h-3 w-3 " />
                )}
                {postureLabel(posture)}
              </Badge>
            </div>
            <div className="md:col-span-2 grid grid-cols-2 md:grid-cols-4 gap-3">
              <Stat
                icon={Archive}
                label={t("settings:backups.stats.totalBackups")}
                value={data?.metrics.total_backups}
              />
              <Stat
                icon={CheckCircle2}
                label={t("settings:backups.stats.success30d")}
                value={data?.metrics.successful_last_30d}
              />
              <Stat
                icon={XCircle}
                label={t("settings:backups.stats.failed30d")}
                value={data?.metrics.failed_last_30d}
                tone={(data?.metrics.failed_last_30d ?? 0) > 0 ? "danger" : undefined}
              />
              <Stat
                icon={ShieldCheck}
                label={t("settings:backups.stats.verified")}
                value={data?.metrics.verified_backups}
              />
              <Stat
                icon={Lock}
                label={t("settings:backups.stats.encrypted")}
                value={data?.metrics.encrypted_backups}
              />
              <Stat
                icon={Calendar}
                label={t("settings:backups.stats.activeSchedules")}
                value={data?.metrics.active_schedules}
              />
              <Stat
                icon={RotateCcw}
                label={t("settings:backups.stats.restores30d")}
                value={data?.metrics.restore_operations_30d}
              />
              <Stat
                icon={Server}
                label={t("settings:backups.stats.totalSize")}
                value={formatBytes(data?.metrics.total_size_bytes ?? 0)}
              />
            </div>
          </CardContent>
        </Card>

        <Tabs defaultValue="history" className="space-y-4">
          <TabsList>
            <TabsTrigger value="history">
              <History className="h-4 w-4 " /> {t("settings:backups.tabs.history")}
            </TabsTrigger>
            <TabsTrigger value="schedules">
              <Calendar className="h-4 w-4 " /> {t("settings:backups.tabs.scheduler")}
            </TabsTrigger>
            <TabsTrigger value="restore">
              <RotateCcw className="h-4 w-4 " /> {t("settings:backups.tabs.restore")}
            </TabsTrigger>
            <TabsTrigger value="destinations">
              <Cloud className="h-4 w-4 " /> {t("settings:backups.tabs.destinations")}
            </TabsTrigger>
            <TabsTrigger value="notifications">
              <Bell className="h-4 w-4 " /> {t("settings:backups.tabs.notifications")}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="history">
            <HistoryPanel
              jobs={data?.recent_jobs ?? []}
              engineAvailable={engineAvailable}
              engineReason={engineReason}
            />
          </TabsContent>
          <TabsContent value="schedules">
            <SchedulesPanel engineAvailable={engineAvailable} engineReason={engineReason} />
          </TabsContent>
          <TabsContent value="restore">
            <RestorePanel
              jobs={data?.recent_jobs ?? []}
              engineAvailable={restoreAvailable}
              engineReason={restoreReason}
            />
          </TabsContent>
          <TabsContent value="destinations">
            <DestinationsPanel
              data={data}
              engineAvailable={engineAvailable}
              engineReason={engineReason}
            />
          </TabsContent>
          <TabsContent value="notifications">
            <NotificationsPanel />
          </TabsContent>
        </Tabs>
      </main>
    </>
  );
}

/* -------- Shared alerts -------- */

function EngineUnavailableBanner({
  reason,
  compact = false,
  title,
  description,
}: {
  reason: string;
  compact?: boolean;
  title?: string;
  description?: string;
}) {
  const { t } = useTranslation(["settings"]);
  return (
    <div
      role="alert"
      className={`rounded-control border border-amber-500/40 bg-amber-500/5 text-base ${
        compact ? "p-3" : "p-4"
      }`}
    >
      <div className="font-medium flex items-center gap-2">
        <ShieldAlert className="h-4 w-4 text-amber-500 shrink-0" aria-hidden="true" />
        {title ?? t("settings:backups.engineUnavailable.title")}
      </div>
      {description ? (
        <p className="text-xs text-muted-foreground mt-1">{description}</p>
      ) : (
        reason && (
          <p className="text-xs text-muted-foreground mt-1">
            {t("settings:backups.engineUnavailable.description", { reason })}
          </p>
        )
      )}
    </div>
  );
}

/* -------- Stats -------- */

function Stat({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: React.ElementType;
  label: string;
  value: number | string | undefined;
  tone?: "danger";
}) {
  const color =
    tone === "danger" && typeof value === "number" && value > 0 ? "text-destructive" : "";
  return (
    <div className="layer-2 p-3">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="h-3.5 w-3.5" /> {label}
      </div>
      <div className={`text-2xl font-semibold  mt-1 ${color}`}>{value ?? "--"}</div>
    </div>
  );
}

/* -------- New backup dialog -------- */

function NewBackupDialog({
  engineAvailable,
  engineReason,
}: {
  engineAvailable: boolean;
  engineReason: string;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const createFn = useServerFn(createBackup);
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    scope: "full" as BackupScope,
    backup_type: "full" as BackupType,
    destination: "local" as BackupDestination,
    is_encrypted: true,
  });
  const mut = useMutation({
    mutationFn: (payload: typeof form) => createFn({ data: payload }),
    onSuccess: (job) => {
      toast.success(
        t("settings:backups.newDialog.completedToast", {
          rows: Number((job.manifest as { total_rows?: number })?.total_rows ?? 0).toLocaleString(),
        }),
      );
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["backup-overview"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {/* Same size/shape as the other header buttons; the wrapper carries the tooltip because a disabled button swallows pointer events. */}
        <span title={!engineAvailable ? engineReason : undefined} className="inline-flex">
          <Button variant="light" size="sm" className="rounded-full" disabled={!engineAvailable}>
            <Play className="h-4 w-4" /> {t("settings:backups.newDialog.trigger")}
          </Button>
        </span>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("settings:backups.newDialog.title")}</DialogTitle>
          <DialogDescription>{t("settings:backups.newDialog.description")}</DialogDescription>
        </DialogHeader>
        {!engineAvailable && <EngineUnavailableBanner reason={engineReason} compact />}
        <div className="space-y-3">
          <div>
            <Label>{t("settings:backups.fields.scope")}</Label>
            <Select
              value={form.scope}
              onValueChange={(v) => setForm({ ...form, scope: v as BackupScope })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SELECTABLE_SCOPES.map((s) => (
                  <SelectItem key={s.v} value={s.v}>
                    {scopeLabel(t, s.v)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground mt-1.5">{scopeHelp(t, form.scope)}</p>
          </div>
          <div>
            <Label>{t("settings:backups.fields.type")}</Label>
            <Select
              value={form.backup_type}
              onValueChange={(v) => setForm({ ...form, backup_type: v as BackupType })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="full">{t("settings:backups.newDialog.fullBackup")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>{t("settings:backups.fields.destination")}</Label>
            <Select
              value={form.destination}
              onValueChange={(v) => setForm({ ...form, destination: v as BackupDestination })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SELECTABLE_DESTINATIONS.map((d) => (
                  <SelectItem key={d.v} value={d.v}>
                    {destinationLabel(t, d.v)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between">
            <Label className="flex items-center gap-2">
              <Lock className="h-4 w-4" /> {t("settings:backups.newDialog.encryptAtRest")}
            </Label>
            <Switch checked disabled aria-readonly />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            {t("common:actions.cancel")}
          </Button>
          <Button onClick={() => mut.mutate(form)} disabled={!engineAvailable || mut.isPending}>
            <Play className="h-4 w-4 " /> {t("settings:backups.newDialog.start")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* -------- History -------- */

function HistoryPanel({
  jobs,
  engineAvailable,
  engineReason,
}: {
  jobs: BackupJob[];
  engineAvailable: boolean;
  engineReason: string;
}) {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const lang = i18n.language || "en";
  const cancelFn = useServerFn(cancelBackup);
  const deleteFn = useServerFn(deleteBackup);
  const verifyFn = useServerFn(verifyBackup);
  const downloadFn = useServerFn(getBackupDownloadUrl);
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: ["backup-overview"] });

  const cancelMut = useMutation({
    mutationFn: (id: string) => cancelFn({ data: { id } }),
    onSuccess: () => {
      toast.success(t("settings:backups.history.cancelledToast"));
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { id } }),
    onSuccess: () => {
      toast.success(t("settings:backups.history.deletedToast"));
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const verifyMut = useMutation({
    mutationFn: (id: string) => verifyFn({ data: { id } }),
    onSuccess: () => {
      toast.success(t("settings:backups.history.verifiedToast"));
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const downloadMut = useMutation({
    mutationFn: (id: string) => downloadFn({ data: { id } }),
    onSuccess: ({ url }) => {
      const link = document.createElement("a");
      link.href = url;
      link.rel = "noopener noreferrer";
      document.body.appendChild(link);
      link.click();
      link.remove();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t("settings:backups.history.title")}</CardTitle>
        <CardDescription>{t("settings:backups.history.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        {jobs.length === 0 ? (
          <p className="text-base text-muted-foreground py-8 text-center">
            {engineAvailable
              ? t("settings:backups.history.empty")
              : t("settings:backups.history.emptyNoEngine")}
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="whitespace-nowrap">
                  {t("settings:backups.fields.scope")}
                </TableHead>
                <TableHead className="whitespace-nowrap">
                  {t("settings:backups.fields.type")}
                </TableHead>
                <TableHead className="whitespace-nowrap">
                  {t("settings:backups.fields.destination")}
                </TableHead>
                <TableHead className="whitespace-nowrap">
                  {t("settings:backups.fields.status")}
                </TableHead>
                <TableHead className="whitespace-nowrap">
                  {t("settings:backups.fields.size")}
                </TableHead>
                <TableHead className="whitespace-nowrap">
                  {t("settings:backups.fields.encrypted")}
                </TableHead>
                <TableHead className="whitespace-nowrap">
                  {t("settings:backups.fields.created")}
                </TableHead>
                <TableHead className="text-right whitespace-nowrap">
                  {t("settings:backups.fields.actions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {jobs.map((j) => (
                <TableRow key={j.id}>
                  <TableCell className="whitespace-nowrap">
                    <div className="capitalize font-medium">{scopeLabel(t, j.scope)}</div>
                    {(() => {
                      const c = jobContents(j.manifest);
                      return c ? (
                        <div className="text-xs text-muted-foreground tabular-nums">
                          {t("settings:backups.history.contents", {
                            tables: c.tables,
                            rows: c.rows.toLocaleString(),
                          })}
                        </div>
                      ) : null;
                    })()}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <Badge variant="outline" className="capitalize whitespace-nowrap">
                      {typeLabel(t, j.backup_type)}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                    {destinationLabel(t, j.destination)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {statusBadge(j.status, backupStatusText(t, j.status))}
                  </TableCell>
                  <TableCell className="text-base whitespace-nowrap tabular-nums">
                    {formatBytes(j.size_bytes)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {j.is_encrypted ? (
                      <Badge variant="outline" className="gap-1 whitespace-nowrap">
                        <Lock className="h-3 w-3" /> {j.encryption_algorithm}
                      </Badge>
                    ) : (
                      <span className="text-xs text-destructive whitespace-nowrap">
                        {t("settings:backups.history.off")}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                    {formatRelative(j.created_at, lang)}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      {["queued", "running"].includes(j.status) && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => cancelMut.mutate(j.id)}
                          disabled={cancelMut.isPending && cancelMut.variables === j.id}
                        >
                          {t("common:actions.cancel")}
                        </Button>
                      )}
                      {["completed", "verified"].includes(j.status) && !j.verified && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => verifyMut.mutate(j.id)}
                          disabled={
                            !engineAvailable ||
                            (verifyMut.isPending && verifyMut.variables === j.id)
                          }
                          title={!engineAvailable ? engineReason : undefined}
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          {t("settings:backups.history.verify")}
                        </Button>
                      )}
                      {["completed", "verified"].includes(j.status) && j.storage_path && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => downloadMut.mutate(j.id)}
                          disabled={downloadMut.isPending && downloadMut.variables === j.id}
                        >
                          <Download className="h-3.5 w-3.5" />
                          {t("settings:backups.history.download")}
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="iconSM"
                        variant="outline"
                        className="rounded-full shrink-0"
                        onClick={() => deleteMut.mutate(j.id)}
                        disabled={deleteMut.isPending && deleteMut.variables === j.id}
                        aria-label={t("common:actions.delete")}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

/* -------- Schedules -------- */

const emptySchedule = {
  name: "",
  description: "",
  scope: "full" as BackupScope,
  backup_type: "full" as BackupType,
  cron_expression: "0 3 * * *",
  timezone: "UTC",
  retention_days: 30,
  keep_last_n: 30,
  destination: "local" as BackupDestination,
  is_encrypted: true,
  notify_on_success: false,
  notify_on_failure: true,
  notify_emails: "",
  is_active: true,
};

function SchedulesPanel({
  engineAvailable,
  engineReason,
}: {
  engineAvailable: boolean;
  engineReason: string;
}) {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const lang = i18n.language || "en";
  const listFn = useServerFn(listBackupSchedules);
  const upsertFn = useServerFn(upsertBackupSchedule);
  const deleteFn = useServerFn(deleteBackupSchedule);
  const toggleFn = useServerFn(toggleBackupSchedule);
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["backup-schedules"], queryFn: () => listFn() });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptySchedule);
  const [editingId, setEditingId] = useState<string | null>(null);
  const invalidateSchedulesAndOverview = () => {
    qc.invalidateQueries({ queryKey: ["backup-schedules"] });
    qc.invalidateQueries({ queryKey: ["backup-overview"] });
  };

  const upsertMut = useMutation({
    mutationFn: (payload: typeof form & { id?: string }) => {
      const { notify_emails, id, ...rest } = payload;
      return upsertFn({
        data: {
          ...(id ? { id } : {}),
          ...rest,
          notify_emails: notify_emails
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
        },
      });
    },
    onSuccess: () => {
      toast.success(t("settings:backups.schedules.savedToast"));
      invalidateSchedulesAndOverview();
      setOpen(false);
      setForm(emptySchedule);
      setEditingId(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { id } }),
    onSuccess: () => invalidateSchedulesAndOverview(),
    onError: (e: Error) => toast.error(e.message),
  });
  const toggleMut = useMutation({
    mutationFn: (p: { id: string; is_active: boolean }) => toggleFn({ data: p }),
    onSuccess: () => invalidateSchedulesAndOverview(),
    onError: (e: Error) => toast.error(e.message),
  });

  const openEdit = (s: BackupSchedule) => {
    setEditingId(s.id);
    setForm({
      name: s.name,
      description: s.description ?? "",
      scope: s.scope,
      backup_type: s.backup_type,
      cron_expression: s.cron_expression,
      timezone: s.timezone,
      retention_days: s.retention_days,
      keep_last_n: s.keep_last_n,
      destination: s.destination,
      is_encrypted: s.is_encrypted,
      notify_on_success: s.notify_on_success,
      notify_on_failure: s.notify_on_failure,
      notify_emails: (s.notify_emails ?? []).join(", "),
      is_active: s.is_active,
    });
    setOpen(true);
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-base">{t("settings:backups.schedules.title")}</CardTitle>
          <CardDescription>{t("settings:backups.schedules.description")}</CardDescription>
        </div>
        <Dialog
          open={open}
          onOpenChange={(v) => {
            setOpen(v);
            if (!v) {
              setEditingId(null);
              setForm(emptySchedule);
            }
          }}
        >
          <DialogTrigger asChild>
            <Button
              variant="light"
              size="sm"
              className="rounded-full"
              disabled={!engineAvailable}
              title={!engineAvailable ? engineReason : undefined}
            >
              <Plus className="h-4 w-4 " /> {t("settings:backups.schedules.newButton")}
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>
                {editingId
                  ? t("settings:backups.schedules.editTitle")
                  : t("settings:backups.schedules.newTitle")}
              </DialogTitle>
              <DialogDescription>{t("settings:backups.schedules.dialogDesc")}</DialogDescription>
            </DialogHeader>
            {!engineAvailable && <EngineUnavailableBanner reason={engineReason} compact />}
            <ScrollArea className="max-h-[60vh] pr-3">
              <div className="space-y-3">
                <div>
                  <Label>{t("settings:backups.fields.name")}</Label>
                  <Input
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder={t("settings:backups.schedules.namePlaceholder")}
                  />
                </div>
                <div>
                  <Label>{t("settings:backups.fields.description")}</Label>
                  <RichTextarea
                    rows={2}
                    value={form.description}
                    onChange={(v) => setForm({ ...form, description: v })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>{t("settings:backups.fields.scope")}</Label>
                    <Select
                      value={form.scope}
                      onValueChange={(v) => setForm({ ...form, scope: v as BackupScope })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {SELECTABLE_SCOPES.map((s) => (
                          <SelectItem key={s.v} value={s.v}>
                            {scopeLabel(t, s.v)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>{t("settings:backups.fields.type")}</Label>
                    <Select
                      value={form.backup_type}
                      onValueChange={(v) => setForm({ ...form, backup_type: v as BackupType })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="full">{t("settings:backups.types.full")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <p className="col-span-2 -mt-1 text-xs text-muted-foreground">
                    {scopeHelp(t, form.scope)}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>{t("settings:backups.schedules.cronExpression")}</Label>
                    <Input
                      value={form.cron_expression}
                      onChange={(e) => setForm({ ...form, cron_expression: e.target.value })}
                      placeholder="0 3 * * *"
                    />
                  </div>
                  <div>
                    <Label>{t("settings:backups.schedules.timezone")}</Label>
                    <Input
                      value={form.timezone}
                      onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>{t("settings:backups.schedules.retentionDays")}</Label>
                    <Input
                      type="number"
                      min={1}
                      max={3650}
                      value={form.retention_days}
                      onChange={(e) => setForm({ ...form, retention_days: Number(e.target.value) })}
                    />
                  </div>
                  <div>
                    <Label>{t("settings:backups.schedules.keepLastN")}</Label>
                    <Input
                      type="number"
                      min={1}
                      max={1000}
                      value={form.keep_last_n}
                      onChange={(e) => setForm({ ...form, keep_last_n: Number(e.target.value) })}
                    />
                  </div>
                </div>
                <div>
                  <Label>{t("settings:backups.fields.destination")}</Label>
                  <Select
                    value={form.destination}
                    onValueChange={(v) => setForm({ ...form, destination: v as BackupDestination })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SELECTABLE_DESTINATIONS.map((d) => (
                        <SelectItem key={d.v} value={d.v}>
                          {destinationLabel(t, d.v)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>{t("settings:backups.schedules.notifyEmails")}</Label>
                  <Input
                    value={form.notify_emails}
                    onChange={(e) => setForm({ ...form, notify_emails: e.target.value })}
                    placeholder="ops@example.com, cto@example.com"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <Label>{t("settings:backups.schedules.encrypt")}</Label>
                  <Switch checked disabled aria-readonly />
                </div>
                <div className="flex items-center justify-between">
                  <Label>{t("settings:backups.schedules.notifyFailure")}</Label>
                  <Switch
                    checked={form.notify_on_failure}
                    onCheckedChange={(v) => setForm({ ...form, notify_on_failure: v })}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <Label>{t("settings:backups.schedules.notifySuccess")}</Label>
                  <Switch
                    checked={form.notify_on_success}
                    onCheckedChange={(v) => setForm({ ...form, notify_on_success: v })}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <Label>{t("settings:backups.fields.active")}</Label>
                  <Switch
                    checked={form.is_active}
                    onCheckedChange={(v) => setForm({ ...form, is_active: v })}
                  />
                </div>
              </div>
            </ScrollArea>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>
                {t("common:actions.cancel")}
              </Button>
              <Button
                onClick={() => upsertMut.mutate(editingId ? { ...form, id: editingId } : form)}
                disabled={
                  !engineAvailable ||
                  !form.name.trim() ||
                  !form.cron_expression.trim() ||
                  upsertMut.isPending
                }
              >
                {t("common:actions.save")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {(data?.length ?? 0) === 0 ? (
          <p className="text-base text-muted-foreground py-8 text-center">
            {engineAvailable
              ? t("settings:backups.schedules.empty")
              : t("settings:backups.schedules.emptyNoEngine")}
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="whitespace-nowrap">
                  {t("settings:backups.fields.name")}
                </TableHead>
                <TableHead className="whitespace-nowrap">
                  {t("settings:backups.fields.scope")}
                </TableHead>
                <TableHead className="whitespace-nowrap">
                  {t("settings:backups.fields.cron")}
                </TableHead>
                <TableHead className="whitespace-nowrap">
                  {t("settings:backups.fields.retention")}
                </TableHead>
                <TableHead className="whitespace-nowrap">
                  {t("settings:backups.fields.destination")}
                </TableHead>
                <TableHead className="whitespace-nowrap">
                  {t("settings:backups.fields.active")}
                </TableHead>
                <TableHead className="whitespace-nowrap">
                  {t("settings:backups.fields.lastRun")}
                </TableHead>
                <TableHead className="text-right whitespace-nowrap">
                  {t("settings:backups.fields.actions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(data ?? []).map((s: BackupSchedule) => (
                <TableRow key={s.id}>
                  <TableCell className="font-medium whitespace-nowrap">{s.name}</TableCell>
                  <TableCell className="capitalize whitespace-nowrap">
                    {scopeLabel(t, s.scope)}
                  </TableCell>
                  <TableCell className="font-mono text-xs whitespace-nowrap">
                    {s.cron_expression}
                  </TableCell>
                  <TableCell className="text-xs whitespace-nowrap">
                    {t("settings:backups.schedules.retentionFormat", {
                      days: s.retention_days,
                      count: s.keep_last_n,
                    })}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                    {destinationLabel(t, s.destination)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <Switch
                      checked={s.is_active}
                      disabled={toggleMut.isPending || (!s.is_active && !engineAvailable)}
                      onCheckedChange={(v) => toggleMut.mutate({ id: s.id, is_active: v })}
                    />
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                    {s.last_run_at ? formatRelative(s.last_run_at, lang) : "—"}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <Button type="button" size="sm" variant="ghost" onClick={() => openEdit(s)}>
                        {t("common:actions.edit")}
                      </Button>
                      <Button
                        type="button"
                        size="iconSM"
                        variant="outline"
                        className="rounded-full shrink-0"
                        onClick={() => deleteMut.mutate(s.id)}
                        aria-label={t("common:actions.delete")}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

/* -------- Restore -------- */

type RestoreStrategy = "missing" | "merge";

function RestorePanel({
  jobs,
  engineAvailable,
  engineReason,
}: {
  jobs: BackupJob[];
  engineAvailable: boolean;
  engineReason: string;
}) {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const lang = i18n.language || "en";
  const previewFn = useServerFn(previewRestore);
  const executeFn = useServerFn(executeRestore);
  const listFn = useServerFn(listRestoreOperations);
  const qc = useQueryClient();
  const { data: ops } = useQuery({
    queryKey: ["restore-ops"],
    queryFn: () => listFn(),
  });

  const [backupId, setBackupId] = useState<string | null>(null);
  const [strategy, setStrategy] = useState<RestoreStrategy>("missing");
  const [preview, setPreview] = useState<RestoreOperation | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [confirmed, setConfirmed] = useState(false);

  const previewMut = useMutation({
    mutationFn: () => previewFn({ data: { backup_id: backupId as string, strategy } }),
    onSuccess: (op) => {
      setPreview(op);
      setSelected(op.affected_tables ?? []);
      setConfirmed(false);
      toast.success(t("settings:backups.restore.previewGeneratedToast"));
      qc.invalidateQueries({ queryKey: ["restore-ops"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const executeMut = useMutation({
    mutationFn: (opId: string) =>
      executeFn({
        data: { operation_id: opId, confirm: true, tables: selected },
      }),
    onSuccess: (op) => {
      const r = op.preview_summary?.result;
      toast.success(
        t("settings:backups.restore.doneToast", {
          inserted: (r?.inserted ?? 0).toLocaleString(lang),
          updated: (r?.updated ?? 0).toLocaleString(lang),
        }),
      );
      if (r?.failed) {
        toast.warning(
          t("settings:backups.restore.failedRowsToast", {
            n: r.failed.toLocaleString(lang),
          }),
        );
      }
      setPreview(null);
      setConfirmed(false);
      qc.invalidateQueries({ queryKey: ["restore-ops"] });
      qc.invalidateQueries({ queryKey: ["backup-overview"] });
    },
    onError: (e: Error) => {
      toast.error(e.message);
      setPreview(null);
      qc.invalidateQueries({ queryKey: ["restore-ops"] });
      qc.invalidateQueries({ queryKey: ["backup-overview"] });
    },
  });

  function strategyLabel(s: string | undefined): string {
    return s === "merge"
      ? t("settings:backups.restore.strategies.merge")
      : t("settings:backups.restore.strategies.missing");
  }

  const restorable = jobs.filter(
    (j) => ["completed", "verified"].includes(j.status) && j.storage_path,
  );
  const dateFmt = new Intl.DateTimeFormat(lang, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const num = (n: number | undefined) => (n ?? 0).toLocaleString(lang);

  const summary = preview?.preview_summary;
  const previewMerge = summary?.strategy === "merge";
  const affected = preview?.affected_tables ?? [];

  return (
    <div className="grid md:grid-cols-2 gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("settings:backups.restore.title")}</CardTitle>
          <CardDescription>{t("settings:backups.restore.description")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {!engineAvailable && (
            <EngineUnavailableBanner
              reason={engineReason}
              compact
              title={t("settings:backups.restore.unavailableTitle")}
              description={t("settings:backups.restore.unavailableDescription")}
            />
          )}
          <div>
            <Label>{t("settings:backups.restore.sourceBackupLabel")}</Label>
            <Select
              value={backupId ?? ""}
              onValueChange={(v) => {
                setBackupId(v);
                setPreview(null);
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder={t("settings:backups.restore.selectBackupPlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                {restorable.map((j) => {
                  const c = jobContents(j.manifest);
                  return (
                    <SelectItem key={j.id} value={j.id}>
                      {scopeLabel(t, j.scope)} · {dateFmt.format(new Date(j.created_at))}
                      {c
                        ? ` · ${t("settings:backups.history.contents", {
                            tables: c.tables,
                            rows: c.rows.toLocaleString(lang),
                          })}`
                        : ""}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>{t("settings:backups.restore.strategyLabel")}</Label>
            <Select
              value={strategy}
              onValueChange={(v) => {
                setStrategy(v as RestoreStrategy);
                setPreview(null);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="missing">{strategyLabel("missing")}</SelectItem>
                <SelectItem value="merge">{strategyLabel("merge")}</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground mt-1.5">
              {strategy === "merge"
                ? t("settings:backups.restore.strategyHelp.merge")
                : t("settings:backups.restore.strategyHelp.missing")}
            </p>
          </div>

          <Button
            className="rounded-full"
            onClick={() => previewMut.mutate()}
            disabled={!engineAvailable || previewMut.isPending || !backupId}
            title={!engineAvailable ? engineReason : undefined}
          >
            <RotateCcw className="h-4 w-4" />{" "}
            {previewMut.isPending
              ? t("settings:backups.restore.previewing")
              : t("settings:backups.restore.generatePreview")}
          </Button>

          {preview && (
            <Card className="mt-4 border-primary/40 bg-primary/5">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">
                  {t("settings:backups.restore.previewTitle")}
                </CardTitle>
                <CardDescription className="text-xs">
                  {strategyLabel(summary?.strategy)}
                  {summary?.backup_created_at
                    ? ` · ${dateFmt.format(new Date(summary.backup_created_at))}`
                    : ""}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-base">
                {affected.length === 0 ? (
                  <p className="text-muted-foreground">
                    {t("settings:backups.restore.nothingToRestore")}
                  </p>
                ) : (
                  <>
                    <p>
                      {t("settings:backups.restore.previewMissing", {
                        n: num(summary?.totals?.missing),
                      })}
                      {previewMerge
                        ? ` ${t("settings:backups.restore.previewChanged", {
                            n: num(summary?.totals?.changed),
                          })}`
                        : ""}
                    </p>
                    <div className="layer-2 divide-y divide-[var(--hairline)] overflow-hidden">
                      {affected.map((table) => {
                        const c = summary?.tables?.[table];
                        const checked = selected.includes(table);
                        return (
                          <label
                            key={table}
                            className="flex items-center gap-3 px-3 py-2 text-xs cursor-pointer"
                          >
                            <Checkbox
                              checked={checked}
                              onCheckedChange={(v) =>
                                setSelected((s) =>
                                  v ? [...s, table] : s.filter((x) => x !== table),
                                )
                              }
                            />
                            <span className="font-mono flex-1 truncate">{table}</span>
                            <span className="tabular-nums text-muted-foreground whitespace-nowrap">
                              {t("settings:backups.restore.rowMissing", {
                                n: num(c?.missing),
                              })}
                              {previewMerge
                                ? ` · ${t("settings:backups.restore.rowChanged", {
                                    n: num(c?.changed),
                                  })}`
                                : ""}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                    <ul className="text-xs text-muted-foreground list-disc pl-4 space-y-1">
                      <li>{t("settings:backups.restore.noteSafety")}</li>
                      <li>{t("settings:backups.restore.noteKeepsNew")}</li>
                      {previewMerge && <li>{t("settings:backups.restore.noteMerge")}</li>}
                    </ul>
                    {summary?.warnings?.map((w, i) => (
                      <div
                        key={i}
                        className="flex items-start gap-2 p-2 rounded bg-amber-500/10 border border-amber-500/30 text-xs"
                      >
                        <ShieldAlert className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" /> {w}
                      </div>
                    ))}
                    <label className="flex items-start gap-2 text-xs cursor-pointer">
                      <Checkbox
                        checked={confirmed}
                        onCheckedChange={(v) => setConfirmed(Boolean(v))}
                        className="mt-0.5"
                      />
                      <span>{t("settings:backups.restore.confirmLabel")}</span>
                    </label>
                    <Button
                      size="sm"
                      variant="destructive"
                      className="w-full"
                      onClick={() => executeMut.mutate(preview.id)}
                      disabled={
                        !engineAvailable ||
                        executeMut.isPending ||
                        !confirmed ||
                        selected.length === 0
                      }
                    >
                      <Play className="h-3.5 w-3.5" />{" "}
                      {executeMut.isPending
                        ? t("settings:backups.restore.restoring")
                        : t("settings:backups.restore.restoreNow")}
                    </Button>
                  </>
                )}
              </CardContent>
            </Card>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("settings:backups.restore.recentTitle")}</CardTitle>
          <CardDescription>{t("settings:backups.restore.recentDesc")}</CardDescription>
        </CardHeader>
        <CardContent>
          {(ops?.length ?? 0) === 0 ? (
            <p className="text-base text-muted-foreground py-6 text-center">
              {t("settings:backups.restore.empty")}
            </p>
          ) : (
            <ul className="layer-2 divide-y divide-[var(--hairline)] overflow-hidden">
              {(ops ?? []).map((o: RestoreOperation) => {
                const r = o.preview_summary?.result;
                return (
                  <li key={o.id} className="p-3 text-base">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {statusBadge(o.status, backupStatusText(t, o.status))}
                        <span className="truncate">
                          {strategyLabel(o.preview_summary?.strategy)}
                        </span>
                      </div>
                      <span className="text-xs text-muted-foreground whitespace-nowrap">
                        {formatRelative(o.created_at, lang)}
                      </span>
                    </div>
                    {r && (
                      <div className="text-xs text-muted-foreground mt-1 tabular-nums">
                        {t("settings:backups.restore.resultLine", {
                          inserted: num(r.inserted),
                          updated: num(r.updated),
                        })}
                      </div>
                    )}
                    {o.error && <div className="text-xs text-destructive mt-1">{o.error}</div>}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
/* -------- Destinations -------- */

function DestinationsPanel({
  data,
  engineAvailable,
  engineReason,
}: {
  data: ReturnType<typeof getBackupOverview> extends Promise<infer R> ? R | undefined : never;
  engineAvailable: boolean;
  engineReason: string;
}) {
  const { t } = useTranslation(["settings", "common"]);
  return (
    <div className="grid md:grid-cols-2 gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("settings:backups.destinations.title")}</CardTitle>
          <CardDescription>{t("settings:backups.destinations.description")}</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="space-y-2">
            {DESTINATIONS.map((d) => {
              const count =
                data?.destination_breakdown.find((b) => b.destination === d.v)?.count ?? 0;
              return (
                <li
                  key={d.v}
                  className="flex items-center justify-between text-base py-1.5 border-b last:border-0"
                >
                  <span className="flex items-center gap-2">
                    <Cloud className="h-4 w-4 text-muted-foreground" /> {destinationLabel(t, d.v)}
                  </span>
                  <Badge variant={count > 0 ? "default" : "outline"}>{count}</Badge>
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-muted-foreground mt-3">
            {engineAvailable
              ? t("settings:backups.destinations.externalNote")
              : engineReason
                ? t("settings:backups.engineUnavailable.description", { reason: engineReason })
                : t("settings:backups.engineUnavailable.title")}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {t("settings:backups.destinations.scopeDistTitle")}
          </CardTitle>
          <CardDescription>{t("settings:backups.destinations.scopeDistDesc")}</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="space-y-2">
            {SCOPES.map((s) => {
              const row = data?.scope_breakdown.find((b) => b.scope === s.v);
              const Icon = s.icon;
              return (
                <li
                  key={s.v}
                  className="flex items-center justify-between text-base py-1.5 border-b last:border-0"
                >
                  <span className="flex items-center gap-2">
                    <Icon className="h-4 w-4 text-muted-foreground" /> {scopeLabel(t, s.v)}
                  </span>
                  <span className="text-xs text-muted-foreground ">
                    {t("settings:backups.destinations.scopeUsage", {
                      count: row?.count ?? 0,
                      size: formatBytes(row?.total_size ?? 0),
                    })}
                  </span>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

/* -------- Notifications -------- */

function NotificationsPanel() {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const lang = i18n.language || "en";
  const listFn = useServerFn(listBackupNotifications);
  const readFn = useServerFn(markNotificationRead);
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["backup-notifications"], queryFn: () => listFn() });
  const readMut = useMutation({
    mutationFn: (id: string) => readFn({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["backup-notifications"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t("settings:backups.notifications.title")}</CardTitle>
        <CardDescription>{t("settings:backups.notifications.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        {(data?.length ?? 0) === 0 ? (
          <p className="text-base text-muted-foreground py-6 text-center">
            {t("settings:backups.notifications.empty")}
          </p>
        ) : (
          <ul className="layer-2 divide-y divide-[var(--hairline)] overflow-hidden">
            {(data ?? []).map((n: BackupNotification) => (
              <li
                key={n.id}
                className={`p-3 flex items-baseline gap-3 ${n.is_read ? "opacity-75" : ""}`}
              >
                <div
                  className={`mt-1 h-2 w-2 rounded-full ${
                    n.severity === "error"
                      ? "bg-destructive"
                      : n.severity === "warning"
                        ? "bg-amber-500"
                        : n.severity === "success"
                          ? "bg-emerald-500"
                          : "bg-primary"
                  }`}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-medium text-base truncate">{n.title}</div>
                    <span className="text-xs text-muted-foreground shrink-0">
                      {formatRelative(n.created_at, lang)}
                    </span>
                  </div>
                  {n.body && <div className="text-base text-muted-foreground mt-0.5">{n.body}</div>}
                </div>
                {!n.is_read && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="rounded-full"
                    onClick={() => readMut.mutate(n.id)}
                  >
                    {t("settings:backups.notifications.markRead")}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
