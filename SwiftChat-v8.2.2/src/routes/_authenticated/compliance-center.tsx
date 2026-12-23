import { requireWorkspaceRole } from "@/lib/rbac";
import { KpiTile } from "@/components/ui/pro-patterns";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import {
  ShieldCheck,
  ShieldAlert,
  ScrollText,
  Cookie,
  FileText,
  UserCheck,
  UserX,
  Database,
  Download,
  Plus,
  Trash2,
  Save,
  RefreshCcw,
  AlertTriangle,
  CheckCircle2,
  Clock,
} from "lucide-react";
import { toast } from "sonner";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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

import {
  getComplianceOverview,
  saveComplianceSettings,
  listPrivacyRequests,
  createPrivacyRequest,
  updatePrivacyRequest,
  listRetentionPolicies,
  upsertRetentionPolicy,
  deleteRetentionPolicy,
  generateComplianceReport,
  type ComplianceSettings,
  type PrivacyRequest,
  type RetentionPolicy,
} from "@/lib/compliance/compliance-center.functions";
import { AppTopbar } from "@/components/app/app-topbar";

export const Route = createFileRoute("/_authenticated/compliance-center")({
  beforeLoad: requireWorkspaceRole("owner", "admin"),
  head: () => ({
    meta: [
      { title: "Compliance Center" },
      {
        name: "description",
        content: "GDPR & CCPA readiness, privacy requests, data retention, and consent management.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ComplianceCenterPage,
});

const RESOURCES = [
  "messages",
  "conversations",
  "media",
  "audit_logs",
  "webhook_events",
  "login_history",
  "activities",
  "notifications",
  "error_logs",
] as const;

const REQUEST_TYPES = ["export", "portability", "erasure", "rectification", "restriction"] as const;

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

function requestTypeLabel(t: TFunction<["settings", "common"]>, type: string): string {
  switch (type) {
    case "export":
      return t("settings:compliance.requestTypes.export");
    case "portability":
      return t("settings:compliance.requestTypes.portability");
    case "erasure":
      return t("settings:compliance.requestTypes.erasure");
    case "rectification":
      return t("settings:compliance.requestTypes.rectification");
    case "restriction":
      return t("settings:compliance.requestTypes.restriction");
    default:
      return type;
  }
}

function requestStatusLabel(t: TFunction<["settings", "common"]>, status: string): string {
  switch (status) {
    case "pending":
      return t("settings:compliance.requestStatuses.pending");
    case "processing":
      return t("settings:compliance.requestStatuses.processing");
    case "completed":
      return t("settings:compliance.requestStatuses.completed");
    case "rejected":
      return t("settings:compliance.requestStatuses.rejected");
    case "failed":
      return t("settings:compliance.requestStatuses.failed");
    default:
      return status;
  }
}

function resourceLabel(t: TFunction<["settings", "common"]>, resource: string): string {
  switch (resource) {
    case "messages":
      return t("settings:compliance.resources.messages");
    case "conversations":
      return t("settings:compliance.resources.conversations");
    case "media":
      return t("settings:compliance.resources.media");
    case "audit_logs":
      return t("settings:compliance.resources.auditLogs");
    case "webhook_events":
      return t("settings:compliance.resources.webhookEvents");
    case "login_history":
      return t("settings:compliance.resources.loginHistory");
    case "activities":
      return t("settings:compliance.resources.activities");
    case "notifications":
      return t("settings:compliance.resources.notifications");
    case "error_logs":
      return t("settings:compliance.resources.errorLogs");
    default:
      return resource;
  }
}

function ComplianceCenterPage() {
  const { t } = useTranslation(["settings", "common"]);
  const fetchOverview = useServerFn(getComplianceOverview);
  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["compliance-overview"],
    queryFn: () => fetchOverview(),
    refetchInterval: 60_000,
  });

  const score = data?.compliance_score ?? 0;
  const posture = data?.posture ?? "action-needed";
  const gradient = useMemo(() => {
    if (posture === "compliant") return "from-emerald-500/20 via-emerald-500/5 to-transparent";
    if (posture === "action-needed") return "from-amber-500/20 via-amber-500/5 to-transparent";
    return "from-destructive/25 via-destructive/5 to-transparent";
  }, [posture]);

  function postureLabel(p: string): string {
    switch (p) {
      case "compliant":
        return t("settings:compliance.posture.compliant");
      case "action-needed":
        return t("settings:compliance.posture.actionNeeded");
      default:
        return t("settings:compliance.posture.nonCompliant");
    }
  }

  return (
    <>
      <AppTopbar
        title={t("settings:compliance.title")}
        subtitle={t("settings:compliance.subtitle")}
        actions={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCcw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />{" "}
              {t("settings:compliance.actions.refresh")}
            </Button>
            <DownloadReportButton />
          </div>
        }
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        {/* Score hero */}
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
                      posture === "compliant"
                        ? "stroke-emerald-500"
                        : posture === "action-needed"
                          ? "stroke-amber-500"
                          : "stroke-destructive"
                    }
                    strokeLinecap="round"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <div className="text-4xl font-bold ">{isLoading ? "--" : score}</div>
                  <div className="text-xs text-muted-foreground ">
                    {t("settings:compliance.hero.score")}
                  </div>
                </div>
              </div>
              <Badge
                className="mt-3 uppercase text-[11px]"
                variant={
                  posture === "compliant"
                    ? "default"
                    : posture === "action-needed"
                      ? "secondary"
                      : "destructive"
                }
              >
                {posture === "compliant" ? (
                  <ShieldCheck className="h-3 w-3 " />
                ) : (
                  <ShieldAlert className="h-3 w-3 " />
                )}
                {postureLabel(posture)}
              </Badge>
              <div className="flex gap-2 mt-2">
                {data?.settings.gdpr_enabled && <Badge variant="outline">GDPR</Badge>}
                {data?.settings.ccpa_enabled && <Badge variant="outline">CCPA</Badge>}
              </div>
            </div>
            <div className="md:col-span-2 grid grid-cols-2 md:grid-cols-4 gap-3">
              <Stat
                icon={Clock}
                label={t("settings:compliance.stats.openRequests")}
                value={data?.metrics.open_requests}
              />
              <Stat
                icon={AlertTriangle}
                label={t("settings:compliance.stats.overdue")}
                value={data?.metrics.overdue_requests}
                tone="danger"
              />
              <Stat
                icon={CheckCircle2}
                label={t("settings:compliance.stats.completed30d")}
                value={data?.metrics.completed_requests_30d}
              />
              <Stat
                icon={UserCheck}
                label={t("settings:compliance.stats.optedInContacts")}
                value={data?.metrics.consented_contacts}
              />
              <Stat
                icon={UserX}
                label={t("settings:compliance.stats.revokedConsent")}
                value={data?.metrics.revoked_contacts}
              />
              <Stat
                icon={Database}
                label={
                  data &&
                  data.metrics.active_retention_policies > 0 &&
                  !data.metrics.retention_enforced
                    ? t("settings:compliance.stats.retentionNotRunning")
                    : t("settings:compliance.stats.activeRetention")
                }
                value={data?.metrics.active_retention_policies}
              />
              <Stat
                icon={ScrollText}
                label={t("settings:compliance.stats.auditEvents30d")}
                value={data?.metrics.audit_events_30d}
              />
              <Stat
                icon={ShieldAlert}
                label={t("settings:compliance.stats.breachSignals30d")}
                value={data?.metrics.breach_events_30d}
                tone="warn"
              />
            </div>
          </CardContent>
        </Card>

        <Tabs defaultValue="requests" className="space-y-4">
          <TabsList>
            <TabsTrigger value="requests">{t("settings:compliance.tabs.requests")}</TabsTrigger>
            <TabsTrigger value="consent">{t("settings:compliance.tabs.consent")}</TabsTrigger>
            <TabsTrigger value="retention">{t("settings:compliance.tabs.retention")}</TabsTrigger>
            <TabsTrigger value="cookies">{t("settings:compliance.tabs.cookies")}</TabsTrigger>
            <TabsTrigger value="processing">{t("settings:compliance.tabs.processing")}</TabsTrigger>
            <TabsTrigger value="settings">{t("settings:compliance.tabs.settings")}</TabsTrigger>
          </TabsList>

          <TabsContent value="requests">
            <RequestsPanel />
          </TabsContent>
          <TabsContent value="consent">
            <ConsentPanel data={data} />
          </TabsContent>
          <TabsContent value="retention">
            <RetentionPanel />
          </TabsContent>
          <TabsContent value="cookies">
            {data && <CookiePoliciesPanel settings={data.settings} />}
          </TabsContent>
          <TabsContent value="processing">
            <ProcessingPanel data={data} />
          </TabsContent>
          <TabsContent value="settings">
            {data && <SettingsPanel initial={data.settings} />}
          </TabsContent>
        </Tabs>
      </main>
    </>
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
  value: number | undefined;
  tone?: "warn" | "danger";
}) {
  const color =
    tone === "danger" && (value ?? 0) > 0
      ? "text-destructive"
      : tone === "warn" && (value ?? 0) > 0
        ? "text-amber-500"
        : "";
  return (
    <KpiTile
      label={label}
      value={<span className={color}>{value ?? "--"}</span>}
      icon={<Icon className="h-4 w-4" />}
      tone={tone === "danger" ? "rose" : tone === "warn" ? "amber" : "brand"}
    />
  );
}

/* -------- Requests -------- */

function RequestsPanel() {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const lang = i18n.language || "en";
  const dateFmt = new Intl.DateTimeFormat(lang, { dateStyle: "medium" });
  const listFn = useServerFn(listPrivacyRequests);
  const createFn = useServerFn(createPrivacyRequest);
  const updateFn = useServerFn(updatePrivacyRequest);
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["privacy-requests"], queryFn: () => listFn() });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    request_type: "export" as PrivacyRequest["request_type"],
    subject_type: "contact" as "contact" | "user",
    subject_identifier: "",
    reason: "",
  });

  const createMut = useMutation({
    mutationFn: (payload: typeof form) => createFn({ data: payload }),
    onSuccess: () => {
      toast.success(t("settings:compliance.requests.createdToast"));
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["privacy-requests"] });
      qc.invalidateQueries({ queryKey: ["compliance-overview"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const updateMut = useMutation({
    mutationFn: (payload: { id: string; status: PrivacyRequest["status"] }) =>
      updateFn({ data: payload }),
    onSuccess: () => {
      toast.success(t("settings:compliance.requests.statusUpdatedToast"));
      qc.invalidateQueries({ queryKey: ["privacy-requests"] });
      qc.invalidateQueries({ queryKey: ["compliance-overview"] });
    },
  });

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-base">{t("settings:compliance.requests.title")}</CardTitle>
          <CardDescription>{t("settings:compliance.requests.description")}</CardDescription>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 " /> {t("settings:compliance.requests.newButton")}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("settings:compliance.requests.dialogTitle")}</DialogTitle>
              <DialogDescription>{t("settings:compliance.requests.dialogDesc")}</DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>{t("settings:compliance.requests.requestTypeLabel")}</Label>
                <Select
                  value={form.request_type}
                  onValueChange={(v) =>
                    setForm({ ...form, request_type: v as PrivacyRequest["request_type"] })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {REQUEST_TYPES.map((reqType) => (
                      <SelectItem key={reqType} value={reqType}>
                        {requestTypeLabel(t, reqType)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{t("settings:compliance.requests.subjectTypeLabel")}</Label>
                <Select
                  value={form.subject_type}
                  onValueChange={(v) => setForm({ ...form, subject_type: v as "contact" | "user" })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="contact">
                      {t("settings:compliance.requests.subjectTypes.contact")}
                    </SelectItem>
                    <SelectItem value="user">
                      {t("settings:compliance.requests.subjectTypes.user")}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{t("settings:compliance.requests.subjectIdentifierLabel")}</Label>
                <Input
                  value={form.subject_identifier}
                  onChange={(e) => setForm({ ...form, subject_identifier: e.target.value })}
                  placeholder="user@example.com"
                />
              </div>
              <div>
                <Label>{t("settings:compliance.requests.reasonLabel")}</Label>
                <Textarea
                  value={form.reason}
                  onChange={(e) => setForm({ ...form, reason: e.target.value })}
                  rows={3}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>
                {t("common:actions.cancel")}
              </Button>
              <Button
                onClick={() => createMut.mutate(form)}
                disabled={!form.subject_identifier || createMut.isPending}
              >
                {t("common:actions.create")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {(data?.length ?? 0) === 0 ? (
          <p className="text-base text-muted-foreground py-8 text-center">
            {t("settings:compliance.requests.empty")}
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("settings:compliance.requests.table.type")}</TableHead>
                <TableHead>{t("settings:compliance.requests.table.subject")}</TableHead>
                <TableHead>{t("settings:compliance.requests.table.status")}</TableHead>
                <TableHead>{t("settings:compliance.requests.table.requested")}</TableHead>
                <TableHead>{t("settings:compliance.requests.table.due")}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {(data ?? []).map((r) => {
                const overdue =
                  ["pending", "processing"].includes(r.status) && new Date(r.due_at) < new Date();
                return (
                  <TableRow key={r.id}>
                    <TableCell>
                      <Badge variant="outline">{requestTypeLabel(t, r.request_type)}</Badge>
                    </TableCell>
                    <TableCell className="max-w-[240px] truncate">
                      {r.subject_identifier ??
                        (r.subject_type === "contact"
                          ? t("settings:compliance.requests.subjectTypes.contact")
                          : t("settings:compliance.requests.subjectTypes.user"))}
                    </TableCell>
                    <TableCell>
                      <Select
                        value={r.status}
                        onValueChange={(v) =>
                          updateMut.mutate({ id: r.id, status: v as PrivacyRequest["status"] })
                        }
                      >
                        <SelectTrigger className="w-[140px] h-9">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {["pending", "processing", "completed", "rejected", "failed"].map((s) => (
                            <SelectItem key={s} value={s}>
                              {requestStatusLabel(t, s)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatRelative(r.requested_at, lang)}
                    </TableCell>
                    <TableCell>
                      <span
                        className={
                          overdue ? "text-destructive font-medium" : "text-muted-foreground"
                        }
                      >
                        {dateFmt.format(new Date(r.due_at))}
                      </span>
                    </TableCell>
                    <TableCell />
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

/* -------- Consent -------- */

function ConsentPanel({
  data,
}: {
  data: ReturnType<typeof getComplianceOverview> extends Promise<infer R> ? R | undefined : never;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const rows = data?.consent_by_purpose ?? [];
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t("settings:compliance.consent.title")}</CardTitle>
        <CardDescription>{t("settings:compliance.consent.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-base text-muted-foreground py-6 text-center">
            {t("settings:compliance.consent.empty")}
          </p>
        ) : (
          <ul className="space-y-3">
            {rows.map((r) => {
              const total = r.opted_in + r.revoked;
              const pct = total > 0 ? (r.opted_in / total) * 100 : 0;
              return (
                <li key={r.purpose} className="space-y-1">
                  <div className="flex items-center justify-between text-base">
                    <span className="font-medium capitalize">{r.purpose}</span>
                    <span className="text-muted-foreground ">
                      {t("settings:compliance.consent.ratio", {
                        optedIn: r.opted_in,
                        revoked: r.revoked,
                      })}
                    </span>
                  </div>
                  <Progress value={pct} />
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

/* -------- Retention -------- */

function RetentionPanel() {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const lang = i18n.language || "en";
  const listFn = useServerFn(listRetentionPolicies);
  const upsertFn = useServerFn(upsertRetentionPolicy);
  const deleteFn = useServerFn(deleteRetentionPolicy);
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["retention-policies"], queryFn: () => listFn() });
  const [draft, setDraft] = useState<{ resource: (typeof RESOURCES)[number]; days: number }>({
    resource: "messages",
    days: 365,
  });

  const upsertMut = useMutation({
    mutationFn: (p: {
      resource: (typeof RESOURCES)[number];
      retention_days: number;
      is_active: boolean;
    }) => upsertFn({ data: p }),
    onSuccess: () => {
      toast.success(t("settings:compliance.retention.savedToast"));
      qc.invalidateQueries({ queryKey: ["retention-policies"] });
      qc.invalidateQueries({ queryKey: ["compliance-overview"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["retention-policies"] });
      qc.invalidateQueries({ queryKey: ["compliance-overview"] });
    },
  });

  const existing = new Set((data ?? []).map((p) => p.resource));
  const available = RESOURCES.filter((r) => !existing.has(r));

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("settings:compliance.retention.addTitle")}</CardTitle>
          <CardDescription>{t("settings:compliance.retention.addDesc")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col md:flex-row gap-3 items-end">
          <div className="flex-1">
            <Label>{t("settings:compliance.retention.resourceLabel")}</Label>
            <Select
              value={draft.resource}
              onValueChange={(v) =>
                setDraft({ ...draft, resource: v as (typeof RESOURCES)[number] })
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(available.length > 0 ? available : RESOURCES).map((r) => (
                  <SelectItem key={r} value={r}>
                    {resourceLabel(t, r)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="w-40">
            <Label>{t("settings:compliance.retention.daysLabel")}</Label>
            <Input
              type="number"
              min={1}
              max={3650}
              value={draft.days}
              onChange={(e) => setDraft({ ...draft, days: Number(e.target.value) })}
            />
          </div>
          <Button
            onClick={() =>
              upsertMut.mutate({
                resource: draft.resource,
                retention_days: draft.days,
                is_active: true,
              })
            }
            disabled={upsertMut.isPending}
          >
            <Plus className="h-4 w-4 " /> {t("settings:compliance.retention.addOrUpdate")}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {t("settings:compliance.retention.activeTitle")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {(data?.length ?? 0) === 0 ? (
            <p className="text-base text-muted-foreground py-6 text-center">
              {t("settings:compliance.retention.empty")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("settings:compliance.retention.resourceLabel")}</TableHead>
                  <TableHead>{t("settings:compliance.retention.daysLabel")}</TableHead>
                  <TableHead>{t("settings:compliance.retention.activeColumn")}</TableHead>
                  <TableHead>{t("settings:compliance.retention.lastRunColumn")}</TableHead>
                  <TableHead>{t("settings:compliance.retention.purgedColumn")}</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {(data ?? []).map((p: RetentionPolicy) => (
                  <TableRow key={p.id}>
                    <TableCell className="text-xs">{resourceLabel(t, p.resource)}</TableCell>
                    <TableCell className="">{p.retention_days}</TableCell>
                    <TableCell>
                      <Switch
                        checked={p.is_active}
                        onCheckedChange={(v) =>
                          upsertMut.mutate({
                            resource: p.resource as (typeof RESOURCES)[number],
                            retention_days: p.retention_days,
                            is_active: v,
                          })
                        }
                      />
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {p.last_run_at ? formatRelative(p.last_run_at, lang) : "—"}
                    </TableCell>
                    <TableCell className="">{p.last_deleted_count}</TableCell>
                    <TableCell>
                      <Button
                        size="iconSM"
                        variant="outline"
                        className="rounded-full"
                        onClick={() => deleteMut.mutate(p.id)}
                        aria-label={t("settings:compliance.retention.deleteAria")}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/* -------- Processing records -------- */

function ProcessingPanel({
  data,
}: {
  data: ReturnType<typeof getComplianceOverview> extends Promise<infer R> ? R | undefined : never;
}) {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const lang = i18n.language || "en";
  const rows = data?.data_processing_records ?? [];
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t("settings:compliance.processing.title")}</CardTitle>
        <CardDescription>{t("settings:compliance.processing.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-base text-muted-foreground py-6 text-center">
            {t("settings:compliance.processing.empty")}
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("settings:compliance.processing.categoryColumn")}</TableHead>
                <TableHead>{t("settings:compliance.processing.retentionColumn")}</TableHead>
                <TableHead>{t("settings:compliance.processing.lastPurgeColumn")}</TableHead>
                <TableHead>{t("settings:compliance.processing.purgedColumn")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.resource}>
                  <TableCell className="text-xs">{resourceLabel(t, r.resource)}</TableCell>
                  <TableCell className="">
                    {t("settings:compliance.processing.days", { count: r.retention_days })}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {r.last_run_at ? formatRelative(r.last_run_at, lang) : "—"}
                  </TableCell>
                  <TableCell className="">{r.deleted}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

/* -------- Cookies & Policies -------- */

function CookiePoliciesPanel({ settings }: { settings: ComplianceSettings }) {
  const { t } = useTranslation(["settings", "common"]);
  const saveFn = useServerFn(saveComplianceSettings);
  const qc = useQueryClient();
  const [s, setS] = useState<ComplianceSettings>(settings);
  const saveMut = useMutation({
    mutationFn: (payload: ComplianceSettings) => saveFn({ data: payload }),
    onSuccess: () => {
      toast.success(t("common:status.saved"));
      qc.invalidateQueries({ queryKey: ["compliance-overview"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function categoryLabel(k: "essential" | "functional" | "analytics" | "marketing"): string {
    switch (k) {
      case "essential":
        return t("settings:compliance.cookies.categories.essentialRequired");
      case "functional":
        return t("settings:compliance.cookies.categories.functional");
      case "analytics":
        return t("settings:compliance.cookies.categories.analytics");
      case "marketing":
        return t("settings:compliance.cookies.categories.marketing");
    }
  }

  return (
    <div className="grid md:grid-cols-2 gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Cookie className="h-4 w-4" /> {t("settings:compliance.cookies.title")}
          </CardTitle>
          <CardDescription>{t("settings:compliance.cookies.description")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <Label>{t("settings:compliance.cookies.bannerEnabled")}</Label>
            <Switch
              checked={s.cookie_banner_enabled}
              onCheckedChange={(v) => setS({ ...s, cookie_banner_enabled: v })}
            />
          </div>
          <div>
            <Label>{t("settings:compliance.cookies.bannerMessage")}</Label>
            <Textarea
              rows={3}
              value={s.cookie_banner_message}
              onChange={(e) => setS({ ...s, cookie_banner_message: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label>{t("settings:compliance.cookies.categoriesLabel")}</Label>
            {(["essential", "functional", "analytics", "marketing"] as const).map((k) => (
              <div key={k} className="flex items-center justify-between text-base">
                <span>{categoryLabel(k)}</span>
                <Switch
                  checked={s.cookie_categories[k]}
                  disabled={k === "essential"}
                  onCheckedChange={(v) =>
                    setS({ ...s, cookie_categories: { ...s.cookie_categories, [k]: v } })
                  }
                />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <FileText className="h-4 w-4" /> {t("settings:compliance.cookies.policiesTitle")}
          </CardTitle>
          <CardDescription>{t("settings:compliance.cookies.policiesDesc")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <Label>{t("settings:compliance.cookies.privacyPolicyUrl")}</Label>
            <Input
              value={s.privacy_policy_url}
              onChange={(e) => setS({ ...s, privacy_policy_url: e.target.value })}
              placeholder="https://example.com/privacy"
            />
          </div>
          <div>
            <Label>{t("settings:compliance.cookies.termsUrl")}</Label>
            <Input
              value={s.terms_url}
              onChange={(e) => setS({ ...s, terms_url: e.target.value })}
              placeholder="https://example.com/terms"
            />
          </div>
        </CardContent>
      </Card>

      <div className="md:col-span-2 flex justify-end">
        <Button onClick={() => saveMut.mutate(s)} disabled={saveMut.isPending}>
          <Save className="h-4 w-4 " /> {t("common:actions.saveChanges")}
        </Button>
      </div>
    </div>
  );
}

/* -------- Settings -------- */

function SettingsPanel({ initial }: { initial: ComplianceSettings }) {
  const { t } = useTranslation(["settings", "common"]);
  const saveFn = useServerFn(saveComplianceSettings);
  const qc = useQueryClient();
  const [s, setS] = useState<ComplianceSettings>(initial);
  const saveMut = useMutation({
    mutationFn: (payload: ComplianceSettings) => saveFn({ data: payload }),
    onSuccess: () => {
      toast.success(t("settings:compliance.settings.savedToast"));
      qc.invalidateQueries({ queryKey: ["compliance-overview"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="grid md:grid-cols-2 gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {t("settings:compliance.settings.regulationsTitle")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between">
            <Label>{t("settings:compliance.settings.gdprMode")}</Label>
            <Switch
              checked={s.gdpr_enabled}
              onCheckedChange={(v) => setS({ ...s, gdpr_enabled: v })}
            />
          </div>
          <div className="flex items-center justify-between">
            <Label>{t("settings:compliance.settings.ccpaMode")}</Label>
            <Switch
              checked={s.ccpa_enabled}
              onCheckedChange={(v) => setS({ ...s, ccpa_enabled: v })}
            />
          </div>
          <div>
            <Label>{t("settings:compliance.settings.responseWindow")}</Label>
            <Input
              type="number"
              min={1}
              max={365}
              value={s.request_response_days}
              onChange={(e) => setS({ ...s, request_response_days: Number(e.target.value) })}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("settings:compliance.settings.dpoTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <Label>{t("settings:compliance.settings.controllerName")}</Label>
            <Input
              value={s.controller_name}
              onChange={(e) => setS({ ...s, controller_name: e.target.value })}
            />
          </div>
          <div>
            <Label>{t("settings:compliance.settings.controllerAddress")}</Label>
            <Textarea
              rows={2}
              value={s.controller_address}
              onChange={(e) => setS({ ...s, controller_address: e.target.value })}
            />
          </div>
          <div>
            <Label>{t("settings:compliance.settings.dpoName")}</Label>
            <Input
              value={s.dpo_name}
              onChange={(e) => setS({ ...s, dpo_name: e.target.value })}
              placeholder={t("settings:compliance.settings.dpoNamePlaceholder")}
            />
          </div>
          <div>
            <Label>{t("settings:compliance.settings.dpoEmail")}</Label>
            <Input
              type="email"
              value={s.dpo_email}
              onChange={(e) => setS({ ...s, dpo_email: e.target.value })}
              placeholder="dpo@example.com"
            />
          </div>
        </CardContent>
      </Card>

      <Card className="md:col-span-2">
        <CardHeader>
          <CardTitle className="text-base">
            {t("settings:compliance.settings.notesTitle")}
          </CardTitle>
          <CardDescription>{t("settings:compliance.settings.notesDesc")}</CardDescription>
        </CardHeader>
        <CardContent>
          <Textarea
            rows={5}
            value={s.data_processing_notes}
            onChange={(e) => setS({ ...s, data_processing_notes: e.target.value })}
          />
        </CardContent>
      </Card>

      <div className="md:col-span-2 flex justify-end">
        <Button onClick={() => saveMut.mutate(s)} disabled={saveMut.isPending}>
          <Save className="h-4 w-4 " /> {t("settings:compliance.settings.saveSettings")}
        </Button>
      </div>
    </div>
  );
}

/* -------- Report download -------- */

function DownloadReportButton() {
  const { t } = useTranslation(["settings", "common"]);
  const reportFn = useServerFn(generateComplianceReport);
  const mut = useMutation({
    mutationFn: () => reportFn({ data: { days: 30 } }),
    onSuccess: (report) => {
      const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `compliance-report-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(t("settings:compliance.actions.reportGeneratedToast"));
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Button
      variant="light"
      size="sm"
      className="rounded-full"
      onClick={() => mut.mutate()}
      disabled={mut.isPending}
    >
      <Download className="h-4 w-4" /> {t("settings:compliance.actions.generateReport")}
    </Button>
  );
}
