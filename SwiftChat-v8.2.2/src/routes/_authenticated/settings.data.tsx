import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppTopbar } from "@/components/app/app-topbar";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentWorkspace, useDeleteWorkspace, useWorkspaceRole } from "@/hooks/use-workspace";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  getCallRetention,
  runCallRetentionNow,
  saveCallRetention,
  type CallRetentionPolicy,
} from "@/lib/calls/retention.functions";
import { sbAny } from "@/lib/supabase/untyped";
import { useZonedDateFormatter } from "@/hooks/use-timezone";

export const Route = createFileRoute("/_authenticated/settings/data")({
  component: DataSettings,
  head: () => ({
    meta: [
      { title: "Data & Privacy — Workspace Settings" },
      {
        name: "description",
        content:
          "Export workspace data, manage retention, submit GDPR requests, and delete the workspace.",
      },
    ],
  }),
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const anyFrom = (t: string) => sbAny(supabase).from(t as any) as any;

const DATASETS = [
  "contacts",
  "conversations",
  "messages",
  "deals",
  "activities",
  "audit_logs",
] as const;
const RETENTION_RESOURCES = [
  "messages",
  "conversations",
  "media",
  "audit_logs",
  "webhook_events",
  "login_history",
  "activities",
  "notifications",
] as const;
const GDPR_TYPES = ["export", "erasure", "rectification", "portability", "restriction"] as const;

function DataSettings() {
  const { t } = useTranslation(["settings", "common"]);
  const qc = useQueryClient();
  const nav = useNavigate();
  const formatZoned = useZonedDateFormatter();
  const { data: ws } = useCurrentWorkspace();
  const { data: role } = useWorkspaceRole(ws?.id);
  const canManage = role === "owner" || role === "admin";
  const isOwner = role === "owner";
  const del = useDeleteWorkspace(ws?.id);

  const datasetLabel = (d: string) => {
    if (d === "contacts") return t("settings:routes.data.datasets.contacts");
    if (d === "conversations") return t("settings:routes.data.datasets.conversations");
    if (d === "messages") return t("settings:routes.data.datasets.messages");
    if (d === "deals") return t("settings:routes.data.datasets.deals");
    if (d === "activities") return t("settings:routes.data.datasets.activities");
    if (d === "audit_logs") return t("settings:routes.data.datasets.audit_logs");
    return d;
  };

  const resourceLabel = (r: string) => {
    if (r === "messages") return t("settings:enterpriseSecurity.retention.resources.messages");
    if (r === "conversations")
      return t("settings:enterpriseSecurity.retention.resources.conversations");
    if (r === "media") return t("settings:enterpriseSecurity.retention.resources.media");
    if (r === "audit_logs") return t("settings:enterpriseSecurity.retention.resources.audit_logs");
    if (r === "webhook_events")
      return t("settings:enterpriseSecurity.retention.resources.webhook_events");
    if (r === "login_history")
      return t("settings:enterpriseSecurity.retention.resources.login_history");
    if (r === "activities") return t("settings:enterpriseSecurity.retention.resources.activities");
    if (r === "notifications")
      return t("settings:enterpriseSecurity.retention.resources.notifications");
    return r.replace("_", " ");
  };

  const gdprTypeLabel = (tp: string) => {
    if (tp === "export") return t("settings:enterpriseSecurity.gdpr.typesShort.export");
    if (tp === "erasure") return t("settings:enterpriseSecurity.gdpr.typesShort.erasure");
    if (tp === "rectification")
      return t("settings:enterpriseSecurity.gdpr.typesShort.rectification");
    if (tp === "portability") return t("settings:enterpriseSecurity.gdpr.typesShort.portability");
    if (tp === "restriction") return t("settings:enterpriseSecurity.gdpr.typesShort.restriction");
    return tp;
  };

  const jobStatusLabel = (st: string) => {
    if (st === "completed") return t("settings:routes.data.statuses.completed");
    if (st === "pending") return t("settings:routes.data.statuses.pending");
    if (st === "running") return t("settings:routes.data.statuses.running");
    if (st === "failed") return t("settings:routes.data.statuses.failed");
    if (st === "queued") return t("settings:routes.data.statuses.queued");
    if (st === "rejected") return t("settings:routes.data.statuses.rejected");
    return st;
  };

  // Exports
  const [exportDataset, setExportDataset] = useState<string>("contacts");
  const [exportFormat, setExportFormat] = useState<string>("csv");
  const exports = useQuery({
    queryKey: ["export_jobs", ws?.id],
    enabled: !!ws?.id,
    queryFn: async () => {
      const { data } = await anyFrom("export_jobs")
        .select("id, name, dataset, format, status, row_count, created_at, file_path")
        .eq("workspace_id", ws!.id)
        .order("created_at", { ascending: false })
        .limit(20);
      return (data ?? []) as Array<{
        id: string;
        name: string;
        dataset: string;
        format: string;
        status: string;
        row_count: number | null;
        created_at: string;
        file_path: string | null;
      }>;
    },
  });

  async function createExport() {
    const { data: u } = await supabase.auth.getUser();
    if (!ws || !u.user) return;
    try {
      const { error } = await anyFrom("export_jobs").insert({
        workspace_id: ws.id,
        created_by: u.user.id,
        name: t("settings:routes.data.exports.jobName", { dataset: datasetLabel(exportDataset) }),
        dataset: exportDataset,
        format: exportFormat,
      });
      if (error) throw error;
      toast.success(t("settings:routes.data.toasts.exportQueued"));
      qc.invalidateQueries({ queryKey: ["export_jobs", ws.id] });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t("settings:routes.data.toasts.exportFailed"),
      );
    }
  }

  // Retention
  const retention = useQuery({
    queryKey: ["retention", ws?.id],
    enabled: !!ws?.id,
    queryFn: async () => {
      const { data } = await anyFrom("data_retention_policies")
        .select("id, resource, retention_days, is_active, last_run_at")
        .eq("workspace_id", ws!.id);
      return (data ?? []) as Array<{
        id: string;
        resource: string;
        retention_days: number;
        is_active: boolean;
        last_run_at: string | null;
      }>;
    },
  });

  async function upsertRetention(resource: string, retention_days: number, is_active: boolean) {
    if (!ws) return;
    try {
      const { error } = await anyFrom("data_retention_policies").upsert(
        {
          workspace_id: ws.id,
          resource,
          retention_days,
          is_active,
        },
        { onConflict: "workspace_id,resource" },
      );
      if (error) throw error;
      toast.success(
        t("settings:routes.data.toasts.retentionUpdated", { resource: resourceLabel(resource) }),
      );
      qc.invalidateQueries({ queryKey: ["retention", ws.id] });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t("settings:routes.data.toasts.updateFailed"),
      );
    }
  }

  // GDPR requests
  const [gdprType, setGdprType] = useState<string>("export");
  const [gdprSubjectId, setGdprSubjectId] = useState("");
  const [gdprSubjectIdentifier, setGdprSubjectIdentifier] = useState("");
  const [gdprReason, setGdprReason] = useState("");
  const gdpr = useQuery({
    queryKey: ["gdpr_requests", ws?.id],
    enabled: !!ws?.id,
    queryFn: async () => {
      const { data } = await anyFrom("gdpr_requests")
        .select(
          "id, request_type, status, subject_type, subject_identifier, requested_at, due_at, completed_at",
        )
        .eq("workspace_id", ws!.id)
        .order("requested_at", { ascending: false })
        .limit(30);
      return (data ?? []) as Array<{
        id: string;
        request_type: string;
        status: string;
        subject_type: string;
        subject_identifier: string | null;
        requested_at: string;
        due_at: string;
        completed_at: string | null;
      }>;
    },
  });

  async function submitGdpr() {
    if (!ws) return;
    if (!gdprSubjectId.trim()) {
      toast.error(t("settings:routes.data.toasts.subjectRequired"));
      return;
    }
    const { data: u } = await supabase.auth.getUser();
    try {
      const { error } = await anyFrom("gdpr_requests").insert({
        workspace_id: ws.id,
        subject_type: "contact",
        subject_id: gdprSubjectId.trim(),
        subject_identifier: gdprSubjectIdentifier.trim() || null,
        request_type: gdprType,
        reason: gdprReason.trim() || null,
        requested_by: u.user?.id ?? null,
      });
      if (error) throw error;
      toast.success(t("settings:routes.data.toasts.gdprSubmitted"));
      setGdprSubjectId("");
      setGdprSubjectIdentifier("");
      setGdprReason("");
      qc.invalidateQueries({ queryKey: ["gdpr_requests", ws.id] });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t("settings:routes.data.toasts.submitFailed"),
      );
    }
  }

  // Delete workspace
  const [confirmName, setConfirmName] = useState("");

  return (
    <>
      <AppTopbar
        title={t("settings:routes.data.title")}
        subtitle={t("settings:routes.data.subtitle")}
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <Card>
          <CardHeader className="flex flex-col gap-3 space-y-0 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1.5">
              <CardTitle>{t("settings:routes.data.exports.title")}</CardTitle>
              <CardDescription>{t("settings:routes.data.exports.description")}</CardDescription>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <Select value={exportDataset} onValueChange={setExportDataset}>
                <SelectTrigger className="sm:w-56">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DATASETS.map((d) => (
                    <SelectItem key={d} value={d}>
                      {datasetLabel(d)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={exportFormat} onValueChange={setExportFormat}>
                <SelectTrigger className="sm:w-32">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="csv">CSV</SelectItem>
                  <SelectItem value="json">JSON</SelectItem>
                </SelectContent>
              </Select>
              <Button onClick={createExport} disabled={!canManage}>
                {t("settings:routes.data.exports.queueButton")}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {exports.data && exports.data.length > 0 && (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("settings:routes.data.exports.table.name")}</TableHead>
                    <TableHead>{t("settings:routes.data.exports.table.format")}</TableHead>
                    <TableHead>{t("settings:routes.data.exports.table.status")}</TableHead>
                    <TableHead>{t("settings:routes.data.exports.table.rows")}</TableHead>
                    <TableHead>{t("settings:routes.data.exports.table.created")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {exports.data.map((j) => (
                    <TableRow key={j.id}>
                      <TableCell className="text-base">{j.name}</TableCell>
                      <TableCell className="uppercase text-[11px]">{j.format}</TableCell>
                      <TableCell>
                        <Badge variant={j.status === "completed" ? "default" : "outline"}>
                          {jobStatusLabel(j.status)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">{j.row_count ?? "—"}</TableCell>
                      <TableCell className="text-xs">
                        {formatZoned(new Date(j.created_at), {
                          dateStyle: "short",
                          timeStyle: "medium",
                        })}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("settings:routes.data.retention.title")}</CardTitle>
            <CardDescription>{t("settings:routes.data.retention.description")}</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("settings:routes.data.retention.table.resource")}</TableHead>
                  <TableHead>{t("settings:routes.data.retention.table.days")}</TableHead>
                  <TableHead>{t("settings:routes.data.retention.table.enabled")}</TableHead>
                  <TableHead>{t("settings:routes.data.retention.table.lastRun")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {RETENTION_RESOURCES.map((res) => {
                  const p = retention.data?.find((r) => r.resource === res);
                  return (
                    <RetentionRow
                      key={res}
                      resource={res}
                      label={resourceLabel(res)}
                      current={p}
                      disabled={!canManage}
                      onSave={upsertRetention}
                    />
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <CallRetentionCard canManage={canManage} />

        <Card>
          <CardHeader>
            <CardTitle>{t("settings:routes.data.gdpr.title")}</CardTitle>
            <CardDescription>{t("settings:routes.data.gdpr.description")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {canManage && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid gap-2">
                  <Label>{t("settings:routes.data.gdpr.typeLabel")}</Label>
                  <Select value={gdprType} onValueChange={setGdprType}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {GDPR_TYPES.map((tp) => (
                        <SelectItem key={tp} value={tp}>
                          {gdprTypeLabel(tp)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="sid">{t("settings:routes.data.gdpr.subjectIdLabel")}</Label>
                  <Input
                    id="sid"
                    value={gdprSubjectId}
                    onChange={(e) => setGdprSubjectId(e.target.value)}
                    placeholder="00000000-0000-0000-0000-000000000000"
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="sident">
                    {t("settings:routes.data.gdpr.subjectIdentifierLabel")}
                  </Label>
                  <Input
                    id="sident"
                    value={gdprSubjectIdentifier}
                    onChange={(e) => setGdprSubjectIdentifier(e.target.value)}
                  />
                </div>
                <div className="grid gap-2 sm:col-span-2">
                  <Label htmlFor="reason">{t("settings:routes.data.gdpr.reasonLabel")}</Label>
                  <Input
                    id="reason"
                    value={gdprReason}
                    onChange={(e) => setGdprReason(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Button onClick={submitGdpr}>
                    {t("settings:routes.data.gdpr.submitButton")}
                  </Button>
                </div>
              </div>
            )}
            {(gdpr.data ?? []).length === 0 ? (
              <p className="text-base text-muted-foreground">
                {t("settings:routes.data.gdpr.empty")}
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("settings:routes.data.gdpr.table.type")}</TableHead>
                    <TableHead>{t("settings:routes.data.gdpr.table.subject")}</TableHead>
                    <TableHead>{t("settings:routes.data.gdpr.table.status")}</TableHead>
                    <TableHead>{t("settings:routes.data.gdpr.table.requested")}</TableHead>
                    <TableHead>{t("settings:routes.data.gdpr.table.due")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {gdpr.data!.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>{gdprTypeLabel(r.request_type)}</TableCell>
                      <TableCell className="text-xs">
                        {r.subject_identifier ?? r.subject_type}
                      </TableCell>
                      <TableCell>
                        <Badge variant={r.status === "completed" ? "default" : "outline"}>
                          {jobStatusLabel(r.status)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">
                        {formatZoned(new Date(r.requested_at), { dateStyle: "short" })}
                      </TableCell>
                      <TableCell className="text-xs">
                        {formatZoned(new Date(r.due_at), { dateStyle: "short" })}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card className="border-destructive/40">
          <CardHeader>
            <CardTitle className="text-destructive">
              {t("settings:routes.data.dangerZone.title")}
            </CardTitle>
            <CardDescription>{t("settings:routes.data.dangerZone.description")}</CardDescription>
          </CardHeader>
          <CardContent>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" disabled={!isOwner}>
                  {t("settings:routes.data.dangerZone.deleteButton")}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>
                    {t("settings:routes.data.dangerZone.confirmTitle")}
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    <Trans
                      t={t}
                      i18nKey="settings:routes.data.dangerZone.confirmDescription"
                      values={{ name: ws?.name ?? "" }}
                      components={{ code: <span className="font-mono font-semibold" /> }}
                    />
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <Input
                  value={confirmName}
                  onChange={(e) => setConfirmName(e.target.value)}
                  placeholder={ws?.name ?? ""}
                />
                <AlertDialogFooter>
                  <AlertDialogCancel>{t("common:actions.cancel")}</AlertDialogCancel>
                  <AlertDialogAction
                    disabled={confirmName !== (ws?.name ?? "")}
                    onClick={async () => {
                      try {
                        await del.mutateAsync();
                        toast.success(t("settings:routes.data.toasts.workspaceDeleted"));
                        nav({ to: "/" });
                      } catch (err) {
                        toast.error(
                          err instanceof Error
                            ? err.message
                            : t("settings:routes.data.toasts.deleteFailed"),
                        );
                      }
                    }}
                  >
                    {t("settings:routes.data.dangerZone.deleteForever")}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            {!isOwner && (
              <p className="text-xs text-muted-foreground mt-2">
                {t("settings:routes.data.dangerZone.ownerOnly")}
              </p>
            )}
          </CardContent>
        </Card>
      </main>
    </>
  );
}

/**
 * Call recordings get their own card rather than another row in the table
 * above: unlike those resources, these policies are actually enforced (by the
 * nightly sweep and the button here), and deleting call audio is irreversible
 * enough to deserve the explanation.
 */
function CallRetentionCard({ canManage }: { canManage: boolean }) {
  const { t } = useTranslation("settings");
  const qc = useQueryClient();
  const formatZoned = useZonedDateFormatter();
  const [running, setRunning] = useState(false);

  const policies = useQuery({
    queryKey: ["call-retention"],
    queryFn: () => getCallRetention(),
  });

  const save = async (
    resource: "call_recordings" | "call_transcripts",
    retention_days: number,
    is_active: boolean,
  ) => {
    try {
      await saveCallRetention({ data: { resource, retention_days, is_active } });
      await qc.invalidateQueries({ queryKey: ["call-retention"] });
      toast.success(t("routes.data.callRetention.toasts.updated"));
    } catch (e) {
      toast.error(t("routes.data.callRetention.toasts.saveError"), {
        description: e instanceof Error ? e.message : undefined,
      });
    }
  };

  const runNow = async () => {
    setRunning(true);
    try {
      const { purged, errors } = await runCallRetentionNow();
      await qc.invalidateQueries({ queryKey: ["call-retention"] });
      if (errors.length) {
        toast.error(
          t("routes.data.callRetention.toasts.purgedWithErrors", {
            purged,
            failed: errors.length,
          }),
          { description: errors[0] },
        );
      } else {
        toast.success(
          purged > 0
            ? t("routes.data.callRetention.toasts.purgedCount", { count: purged })
            : t("routes.data.callRetention.toasts.nothingDue"),
        );
      }
    } catch (e) {
      toast.error(t("routes.data.callRetention.toasts.purgeFailed"), {
        description: e instanceof Error ? e.message : undefined,
      });
    } finally {
      setRunning(false);
    }
  };

  const find = (r: string) => policies.data?.find((p) => p.resource === r);

  const rows = [
    {
      resource: "call_recordings" as const,
      label: t("routes.data.callRetention.recordings.label"),
      help: t("routes.data.callRetention.recordings.help"),
      fallbackDays: 90,
    },
    {
      resource: "call_transcripts" as const,
      label: t("routes.data.callRetention.transcripts.label"),
      help: t("routes.data.callRetention.transcripts.help"),
      fallbackDays: 365,
    },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("routes.data.callRetention.title")}</CardTitle>
        <CardDescription>{t("routes.data.callRetention.description")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("routes.data.callRetention.table.data")}</TableHead>
              <TableHead>{t("routes.data.callRetention.table.keepDays")}</TableHead>
              <TableHead>{t("routes.data.callRetention.table.enabled")}</TableHead>
              <TableHead>{t("routes.data.callRetention.table.lastRun")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <CallRetentionRow
                key={row.resource}
                label={row.label}
                help={row.help}
                current={find(row.resource)}
                fallbackDays={row.fallbackDays}
                disabled={!canManage}
                onSave={(days, active) => void save(row.resource, days, active)}
                formatZoned={formatZoned}
              />
            ))}
          </TableBody>
        </Table>
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" disabled={!canManage || running} onClick={runNow}>
            {running
              ? t("routes.data.callRetention.purging")
              : t("routes.data.callRetention.runPurgeNow")}
          </Button>
          <p className="text-xs text-muted-foreground">
            {t("routes.data.callRetention.purgeHint")}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

function CallRetentionRow({
  label,
  help,
  current,
  fallbackDays,
  disabled,
  onSave,
  formatZoned,
}: {
  label: string;
  help: string;
  current: CallRetentionPolicy | undefined;
  fallbackDays: number;
  disabled: boolean;
  onSave: (days: number, active: boolean) => void;
  formatZoned: ReturnType<typeof useZonedDateFormatter>;
}) {
  const [days, setDays] = useState<number>(current?.retention_days ?? fallbackDays);
  const [active, setActive] = useState<boolean>(current?.is_active ?? false);
  // The server rejects anything under 7 days; clamp here so the user sees why
  // rather than getting a validation error on blur.
  const commit = (nextDays: number, nextActive: boolean) => {
    const safe = Math.min(3650, Math.max(7, nextDays));
    if (safe !== nextDays) setDays(safe);
    onSave(safe, nextActive);
  };

  return (
    <TableRow>
      <TableCell className="text-base">
        <div className="font-medium">{label}</div>
        <div className="text-xs text-muted-foreground">{help}</div>
      </TableCell>
      <TableCell>
        <Input
          type="number"
          min={7}
          max={3650}
          value={days}
          disabled={disabled}
          onChange={(e) => setDays(Number(e.target.value) || 7)}
          onBlur={() => commit(days, active)}
          className="h-8 w-24"
        />
      </TableCell>
      <TableCell>
        <Switch
          checked={active}
          disabled={disabled}
          onCheckedChange={(v) => {
            setActive(v);
            commit(days, v);
          }}
        />
      </TableCell>
      <TableCell className="text-xs text-muted-foreground">
        {current?.last_run_at
          ? formatZoned(new Date(current.last_run_at), { dateStyle: "short", timeStyle: "short" })
          : "—"}
      </TableCell>
    </TableRow>
  );
}

function RetentionRow({
  resource,
  label,
  current,
  disabled,
  onSave,
}: {
  resource: string;
  label: string;
  current: { retention_days: number; is_active: boolean; last_run_at: string | null } | undefined;
  disabled: boolean;
  onSave: (r: string, days: number, active: boolean) => void;
}) {
  const formatZoned = useZonedDateFormatter();
  const [days, setDays] = useState<number>(current?.retention_days ?? 365);
  const [active, setActive] = useState<boolean>(current?.is_active ?? false);
  return (
    <TableRow>
      <TableCell className="text-base">{label}</TableCell>
      <TableCell>
        <Input
          type="number"
          min={1}
          max={3650}
          value={days}
          disabled={disabled}
          onChange={(e) => setDays(Number(e.target.value) || 1)}
          onBlur={() => onSave(resource, days, active)}
          className="w-24 h-8"
        />
      </TableCell>
      <TableCell>
        <Switch
          checked={active}
          disabled={disabled}
          onCheckedChange={(v) => {
            setActive(v);
            onSave(resource, days, v);
          }}
        />
      </TableCell>
      <TableCell className="text-xs text-muted-foreground">
        {current?.last_run_at
          ? formatZoned(new Date(current.last_run_at), { dateStyle: "short", timeStyle: "medium" })
          : "—"}
      </TableCell>
    </TableRow>
  );
}
