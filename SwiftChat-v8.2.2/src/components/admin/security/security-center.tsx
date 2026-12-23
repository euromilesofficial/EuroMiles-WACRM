import { confirmDialog } from "@/components/ui/confirm-dialog-host";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  Fingerprint,
  Globe2,
  MonitorSmartphone,
  ShieldAlert,
  UserCog,
  Clock,
  Plus,
  Loader2,
  RefreshCw,
  Pencil,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  listActiveDevices,
  listTopIps,
  listSuspiciousActivity,
  listPermissionChanges,
  listRetentionPolicies,
  upsertRetentionPolicy,
  deleteRetentionPolicy,
} from "@/lib/admin/audit.functions";
import { toast } from "sonner";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { StatCard } from "@/shared/components/stat-card";
import { useTranslation } from "react-i18next";

export function SecurityCenter() {
  const { t } = useTranslation("admin");
  const [tab, setTab] = useState("overview");
  const formatZoned = useZonedDateFormatter();
  const runSuspicious = useServerFn(listSuspiciousActivity);
  const runDevices = useServerFn(listActiveDevices);
  const runIps = useServerFn(listTopIps);
  const runPerms = useServerFn(listPermissionChanges);
  const runRetention = useServerFn(listRetentionPolicies);

  const suspicious = useQuery({
    queryKey: ["admin-suspicious"],
    queryFn: () => runSuspicious({ data: { hours: 24, limit: 100 } }),
    refetchInterval: 20000,
  });
  const devices = useQuery({
    queryKey: ["admin-devices"],
    queryFn: () => runDevices({ data: { limit: 100 } }),
    refetchInterval: 30000,
  });
  const ips = useQuery({
    queryKey: ["admin-ips"],
    queryFn: () => runIps({ data: { hours: 24, limit: 25 } }),
    refetchInterval: 30000,
  });
  const perms = useQuery({
    queryKey: ["admin-perms"],
    queryFn: () => runPerms({ data: { limit: 100 } }),
    refetchInterval: 30000,
  });
  const retention = useQuery({ queryKey: ["admin-retention"], queryFn: () => runRetention() });

  const suspiciousRows = Array.isArray(suspicious.data) ? suspicious.data : [];
  const deviceRows = Array.isArray(devices.data) ? devices.data : [];
  const ipRows = Array.isArray(ips.data) ? ips.data : [];
  const permissionRows = Array.isArray(perms.data) ? perms.data : [];
  const retentionRows = Array.isArray(retention.data) ? retention.data : [];

  const criticalCount = suspiciousRows.filter((x) => x.severity === "critical").length;
  const errorCount = suspiciousRows.filter((x) => x.severity === "error").length;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard
          icon={<ShieldAlert className="h-4.5 w-4.5" />}
          label={t("securityCenter.critical24h")}
          value={criticalCount}
          tone={criticalCount > 0 ? "danger" : "neutral"}
          timeframe=""
        />
        <StatCard
          icon={<AlertTriangle className="h-4.5 w-4.5" />}
          label={t("securityCenter.errors24h")}
          value={errorCount}
          tone={errorCount > 0 ? "warning" : "neutral"}
          timeframe=""
        />
        <StatCard
          icon={<MonitorSmartphone className="h-4.5 w-4.5" />}
          label={t("securityCenter.activeSessions")}
          value={deviceRows.length}
          tone="neutral"
          timeframe=""
        />
        <StatCard
          icon={<Globe2 className="h-4.5 w-4.5" />}
          label={t("securityCenter.uniqueIps24h")}
          value={ipRows.length}
          tone="neutral"
          timeframe=""
        />
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="overview">
            <AlertTriangle className="w-3.5 h-3.5 mr-1.5" />
            {t("securityCenter.suspiciousActivity")}
          </TabsTrigger>
          <TabsTrigger value="ips">
            <Globe2 className="w-3.5 h-3.5 mr-1.5" />
            {t("securityCenter.ipTracking")}
          </TabsTrigger>
          <TabsTrigger value="devices">
            <Fingerprint className="w-3.5 h-3.5 mr-1.5" />
            {t("securityCenter.deviceTracking")}
          </TabsTrigger>
          <TabsTrigger value="permissions">
            <UserCog className="w-3.5 h-3.5 mr-1.5" />
            {t("securityCenter.permissionChanges")}
          </TabsTrigger>
          <TabsTrigger value="retention">
            <Clock className="w-3.5 h-3.5 mr-1.5" />
            {t("securityCenter.retentionPolicies")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-4">
          <Card className="overflow-hidden">
            <div className="p-3 flex items-center justify-between border-b border-[var(--hairline)]">
              <div className="text-base font-semibold">
                {t("securityCenter.suspiciousActivityLast24h")}
              </div>
              <Button variant="ghost" size="sm" onClick={() => suspicious.refetch()}>
                <RefreshCw className="w-3.5 h-3.5" />
              </Button>
            </div>
            <div className="max-h-[55vh] overflow-y-auto">
              <table className="w-full text-base">
                <thead className="bg-[var(--bg-group-header)] border-b border-[var(--hairline)] sticky top-0 z-10 uppercase text-[11px] text-muted-foreground">
                  <tr>
                    <th className="p-2 text-left">{t("securityCenter.time")}</th>
                    <th className="p-2 text-left">{t("securityCenter.severity")}</th>
                    <th className="p-2 text-left">{t("securityCenter.kind")}</th>
                    <th className="p-2 text-left">{t("securityCenter.actor")}</th>
                    <th className="p-2 text-left">{t("securityCenter.ip")}</th>
                    <th className="p-2 text-left">{t("securityCenter.detail")}</th>
                  </tr>
                </thead>
                <tbody>
                  {suspiciousRows.length === 0 && (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-muted-foreground">
                        {t("securityCenter.noSuspiciousActivityDetectedIn")}
                      </td>
                    </tr>
                  )}
                  {suspiciousRows.map((r) => (
                    <tr
                      key={r.id}
                      className="border-t border-[var(--hairline)] transition-colors hover:bg-[var(--bg-row-hover)]"
                    >
                      <td className="p-2 font-mono text-xs whitespace-nowrap">
                        {formatZoned(new Date(r.timestamp), {
                          dateStyle: "short",
                          timeStyle: "medium",
                        })}
                      </td>
                      <td className="p-2">
                        <Badge
                          variant={
                            r.severity === "critical" || r.severity === "error"
                              ? "danger"
                              : "warning"
                          }
                          appearance={r.severity === "critical" ? "solid" : "soft"}
                        >
                          {r.severity}
                        </Badge>
                      </td>
                      <td className="p-2 font-medium">{r.kind}</td>
                      <td className="p-2 font-mono text-xs text-muted-foreground truncate max-w-[160px]">
                        {r.actor ?? "—"}
                      </td>
                      <td className="p-2 font-mono text-xs text-muted-foreground">{r.ip ?? "—"}</td>
                      <td className="p-2 text-muted-foreground truncate max-w-[320px]">
                        {r.detail}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="ips" className="mt-4">
          <Card className="overflow-hidden">
            <div className="p-3 border-b border-[var(--hairline)] text-base font-medium">
              {t("securityCenter.topIpsByAuthActivity")}
            </div>
            <div className="max-h-[55vh] overflow-y-auto">
              <table className="w-full text-base">
                <thead className="bg-[var(--bg-group-header)] border-b border-[var(--hairline)] sticky top-0 z-10 uppercase text-[11px] text-muted-foreground">
                  <tr>
                    <th className="p-2 text-left">{t("securityCenter.ipAddress")}</th>
                    <th className="p-2 text-left">{t("securityCenter.events")}</th>
                    <th className="p-2 text-left">{t("securityCenter.distinctUsers")}</th>
                    <th className="p-2 text-left">{t("securityCenter.lastSeen")}</th>
                  </tr>
                </thead>
                <tbody>
                  {ipRows.length === 0 && (
                    <tr>
                      <td colSpan={4} className="p-8 text-center text-muted-foreground">
                        {t("securityCenter.noIpActivityRecorded")}
                      </td>
                    </tr>
                  )}
                  {ipRows.map((r) => (
                    <tr
                      key={r.ip}
                      className="border-t border-[var(--hairline)] transition-colors hover:bg-[var(--bg-row-hover)]"
                    >
                      <td className="p-2 font-mono text-xs">{r.ip}</td>
                      <td className="p-2">{r.count}</td>
                      <td className="p-2">
                        {r.distinct_users}{" "}
                        {r.distinct_users >= 5 && (
                          <Badge variant="warning" className="ml-1">
                            {t("securityCenter.shared")}
                          </Badge>
                        )}
                      </td>
                      <td className="p-2 font-mono text-xs text-muted-foreground">
                        {formatZoned(new Date(r.last_seen), {
                          dateStyle: "short",
                          timeStyle: "medium",
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="devices" className="mt-4">
          <Card className="overflow-hidden">
            <div className="p-3 border-b border-[var(--hairline)] text-base font-medium">
              {t("securityCenter.activeSessionsDevices")}
            </div>
            <div className="max-h-[55vh] overflow-y-auto">
              <table className="w-full text-base">
                <thead className="bg-[var(--bg-group-header)] border-b border-[var(--hairline)] sticky top-0 z-10 uppercase text-[11px] text-muted-foreground">
                  <tr>
                    <th className="p-2 text-left">{t("securityCenter.user")}</th>
                    <th className="p-2 text-left">{t("securityCenter.device")}</th>
                    <th className="p-2 text-left">{t("securityCenter.ip")}</th>
                    <th className="p-2 text-left">{t("securityCenter.location")}</th>
                    <th className="p-2 text-left">{t("securityCenter.lastSeen")}</th>
                  </tr>
                </thead>
                <tbody>
                  {deviceRows.length === 0 && (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-muted-foreground">
                        {t("securityCenter.noActiveSessions")}
                      </td>
                    </tr>
                  )}
                  {deviceRows.map((r) => (
                    <tr
                      key={r.session_id}
                      className="border-t border-[var(--hairline)] transition-colors hover:bg-[var(--bg-row-hover)]"
                    >
                      <td className="p-2 font-mono text-xs truncate max-w-[160px]">{r.user_id}</td>
                      <td className="p-2 text-xs">
                        <div className="font-medium">{r.device ?? "Unknown"}</div>
                        <div className="text-muted-foreground truncate max-w-[260px]">
                          {r.user_agent ?? ""}
                        </div>
                      </td>
                      <td className="p-2 font-mono text-xs text-muted-foreground">{r.ip ?? "—"}</td>
                      <td className="p-2 text-muted-foreground">{r.location ?? "—"}</td>
                      <td className="p-2 font-mono text-xs text-muted-foreground">
                        {r.last_seen_at
                          ? formatZoned(new Date(r.last_seen_at), {
                              dateStyle: "short",
                              timeStyle: "medium",
                            })
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="permissions" className="mt-4">
          <Card className="overflow-hidden">
            <div className="p-3 border-b border-[var(--hairline)] text-base font-medium">
              {t("securityCenter.rolePermissionChanges")}
            </div>
            <div className="max-h-[55vh] overflow-y-auto">
              <table className="w-full text-base">
                <thead className="bg-[var(--bg-group-header)] border-b border-[var(--hairline)] sticky top-0 z-10 uppercase text-[11px] text-muted-foreground">
                  <tr>
                    <th className="p-2 text-left">{t("securityCenter.time")}</th>
                    <th className="p-2 text-left">{t("securityCenter.action")}</th>
                    <th className="p-2 text-left">{t("securityCenter.resource")}</th>
                    <th className="p-2 text-left">{t("securityCenter.target")}</th>
                    <th className="p-2 text-left">{t("securityCenter.actor")}</th>
                  </tr>
                </thead>
                <tbody>
                  {permissionRows.length === 0 && (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-muted-foreground">
                        {t("securityCenter.noPermissionChangesRecorded")}
                      </td>
                    </tr>
                  )}
                  {permissionRows.map((r) => (
                    <tr
                      key={r.id}
                      className="border-t border-[var(--hairline)] transition-colors hover:bg-[var(--bg-row-hover)]"
                    >
                      <td className="p-2 font-mono text-xs whitespace-nowrap">
                        {formatZoned(new Date(r.timestamp), {
                          dateStyle: "short",
                          timeStyle: "medium",
                        })}
                      </td>
                      <td className="p-2 font-medium">{r.action}</td>
                      <td className="p-2">{r.resource}</td>
                      <td className="p-2 font-mono text-xs text-muted-foreground truncate max-w-[200px]">
                        {r.target ?? "—"}
                      </td>
                      <td className="p-2 font-mono text-xs text-muted-foreground truncate max-w-[160px]">
                        {r.actor ?? "system"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="retention" className="mt-4">
          <RetentionPoliciesPanel
            onChanged={() => retention.refetch()}
            rows={retentionRows}
            loading={retention.isLoading}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function RetentionPoliciesPanel({
  rows,
  loading,
  onChanged,
}: {
  rows: Awaited<ReturnType<typeof listRetentionPolicies>>;
  loading: boolean;
  onChanged: () => void;
}) {
  const { t } = useTranslation("admin");
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [workspaceId, setWorkspaceId] = useState("");
  const [resource, setResource] = useState("audit_logs");
  const [days, setDays] = useState(90);
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const upsert = useServerFn(upsertRetentionPolicy);
  const remove = useServerFn(deleteRetentionPolicy);
  const formatZoned = useZonedDateFormatter();

  function openCreate() {
    setEditingId(null);
    setWorkspaceId("");
    setResource("audit_logs");
    setDays(90);
    setActive(true);
    setOpen(true);
  }

  function openEdit(row: (typeof rows)[number]) {
    setEditingId(row.id);
    setWorkspaceId(row.workspace_id);
    setResource(row.resource);
    setDays(row.retention_days);
    setActive(row.is_active);
    setOpen(true);
  }

  async function save() {
    if (!workspaceId) {
      toast.error(t("retentionPoliciesPanel.toastWorkspaceIdRequired"));
      return;
    }
    if (days < 1) {
      toast.error(t("retentionPoliciesPanel.toastRetentionMustBeAtLeast"));
      return;
    }
    setSaving(true);
    try {
      await upsert({
        data: {
          id: editingId ?? undefined,
          workspace_id: workspaceId,
          resource,
          retention_days: days,
          is_active: active,
        },
      });
      toast.success(editingId ? "Retention policy updated" : "Retention policy saved");
      onChanged();
      setOpen(false);
      setEditingId(null);
      setWorkspaceId("");
      setDays(90);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function remove_(id: string) {
    if (!(await confirmDialog("Delete this retention policy? This cannot be undone."))) return;
    setDeletingId(id);
    try {
      await remove({ data: { id } });
      toast.success(t("retentionPoliciesPanel.toastRetentionPolicyDeleted"));
      onChanged();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Delete failed");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <Card className="overflow-hidden">
      <div className="p-3 flex items-center justify-between border-b border-[var(--hairline)]">
        <div className="text-base font-semibold">
          {t("retentionPoliciesPanel.dataRetentionPolicies")}
        </div>
        <Dialog
          open={open}
          onOpenChange={(v) => {
            setOpen(v);
            if (!v) setEditingId(null);
          }}
        >
          <DialogTrigger asChild>
            <Button size="sm" onClick={openCreate}>
              <Plus className="w-3.5 h-3.5 mr-1.5" />
              {t("retentionPoliciesPanel.newPolicy")}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {editingId ? "Edit retention policy" : "New retention policy"}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>{t("retentionPoliciesPanel.workspaceId")}</Label>
                <Input
                  value={workspaceId}
                  onChange={(e) => setWorkspaceId(e.target.value)}
                  placeholder={t("retentionPoliciesPanel.uuid")}
                  disabled={!!editingId}
                />
              </div>
              <div>
                <Label>{t("retentionPoliciesPanel.resource")}</Label>
                <Input
                  value={resource}
                  onChange={(e) => setResource(e.target.value)}
                  placeholder={t("retentionPoliciesPanel.auditLogsMessagesWebhookEvents")}
                />
              </div>
              <div>
                <Label>{t("retentionPoliciesPanel.retentionDays")}</Label>
                <Input
                  type="number"
                  min={1}
                  value={days}
                  onChange={(e) => setDays(Number(e.target.value))}
                />
              </div>
              <div className="flex items-center justify-between">
                <Label>{t("retentionPoliciesPanel.active")}</Label>
                <Switch checked={active} onCheckedChange={setActive} />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>
                {t("retentionPoliciesPanel.cancel")}
              </Button>
              <Button onClick={save} disabled={saving}>
                {saving && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
                {t("retentionPoliciesPanel.savePolicy")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
      <div className="max-h-[55vh] overflow-y-auto">
        <table className="w-full text-base">
          <thead className="bg-[var(--bg-group-header)] border-b border-[var(--hairline)] sticky top-0 z-10 uppercase text-[11px] text-muted-foreground">
            <tr>
              <th className="p-2 text-left">{t("retentionPoliciesPanel.resource")}</th>
              <th className="p-2 text-left">{t("retentionPoliciesPanel.workspace")}</th>
              <th className="p-2 text-left">{t("retentionPoliciesPanel.retention")}</th>
              <th className="p-2 text-left">{t("retentionPoliciesPanel.active")}</th>
              <th className="p-2 text-left">{t("retentionPoliciesPanel.lastRun")}</th>
              <th className="p-2 text-left">{t("retentionPoliciesPanel.lastDeleted")}</th>
              <th className="p-2 text-right">{t("retentionPoliciesPanel.actions")}</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={7} className="p-8 text-center text-muted-foreground">
                  <Loader2 className="w-4 h-4 mx-auto animate-spin" />
                </td>
              </tr>
            )}
            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={7} className="p-8 text-center text-muted-foreground">
                  {t("retentionPoliciesPanel.noRetentionPoliciesConfigured")}
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr
                key={r.id}
                className="border-t border-[var(--hairline)] transition-colors hover:bg-[var(--bg-row-hover)]"
              >
                <td className="p-2 font-medium">{r.resource}</td>
                <td className="p-2 font-mono text-xs text-muted-foreground truncate max-w-[220px]">
                  {r.workspace_id}
                </td>
                <td className="p-2">
                  {t("retentionPoliciesPanel.days", { retention_days: r.retention_days })}
                </td>
                <td className="p-2">
                  <Badge variant={r.is_active ? "success" : "neutral"} dot>
                    {r.is_active ? "Active" : "Paused"}
                  </Badge>
                </td>
                <td className="p-2 font-mono text-xs text-muted-foreground">
                  {r.last_run_at
                    ? formatZoned(new Date(r.last_run_at), {
                        dateStyle: "short",
                        timeStyle: "medium",
                      })
                    : "—"}
                </td>
                <td className="p-2 text-muted-foreground">{r.last_deleted_count ?? 0}</td>
                <td className="p-2 text-right">
                  <div className="flex items-center justify-end gap-1">
                    <Button variant="outline" size="icon" onClick={() => openEdit(r)}>
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      className="text-destructive hover:text-destructive"
                      disabled={deletingId === r.id}
                      onClick={() => remove_(r.id)}
                    >
                      {deletingId === r.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
