import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ShieldCheck,
  Network,
  Trash2,
  FileText,
  Activity,
  RefreshCw,
  Plus,
  Copy,
  AlertTriangle,
  Clock,
  Download,
  Ban,
} from "lucide-react";
import { toast } from "sonner";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

import {
  useIPAllowlists,
  useUpsertIPAllowlist,
  useDeleteIPAllowlist,
  useRetentionPolicies,
  useUpsertRetentionPolicy,
  useGdprRequests,
  useCreateGdprRequest,
  useUpdateGdprRequestStatus,
  useSecurityEvents,
  useWebhookSigningSecrets,
  useRotateWebhookSecret,
  type RetentionResource,
} from "@/hooks/use-enterprise-security";

function formatRelativeTime(iso: string, language: string, justNowLabel: string) {
  const diffSec = Math.round((new Date(iso).getTime() - Date.now()) / 1000);
  if (Math.abs(diffSec) < 30) return justNowLabel;
  const rtf = new Intl.RelativeTimeFormat(language || "en", { numeric: "auto" });
  const absMin = Math.round(Math.abs(diffSec) / 60);
  if (absMin < 60) return rtf.format(Math.round(diffSec / 60), "minute");
  const absHr = Math.round(absMin / 60);
  if (absHr < 24) return rtf.format(Math.round(diffSec / 3600), "hour");
  return rtf.format(Math.round(diffSec / 86400), "day");
}

const RESOURCE_LABEL_KEYS: Record<RetentionResource, string> = {
  messages: "settings:enterpriseSecurity.retention.resources.messages",
  conversations: "settings:enterpriseSecurity.retention.resources.conversations",
  media: "settings:enterpriseSecurity.retention.resources.media",
  audit_logs: "settings:enterpriseSecurity.retention.resources.audit_logs",
  webhook_events: "settings:enterpriseSecurity.retention.resources.webhook_events",
  login_history: "settings:enterpriseSecurity.retention.resources.login_history",
  activities: "settings:enterpriseSecurity.retention.resources.activities",
  notifications: "settings:enterpriseSecurity.retention.resources.notifications",
  error_logs: "settings:enterpriseSecurity.retention.resources.error_logs",
};

const DEFAULT_RESOURCES: RetentionResource[] = [
  "messages",
  "media",
  "audit_logs",
  "webhook_events",
  "login_history",
  "notifications",
];

export function EnterpriseSecurityPanel() {
  return (
    <div className="space-y-6">
      <SecurityPostureCard />
      <div className="grid gap-6 lg:grid-cols-2">
        <IPAllowlistCard />
        <WebhookRotationCard />
      </div>
      <RetentionPoliciesCard />
      <GdprRequestsCard />
      <SecurityEventsCard />
    </div>
  );
}

/* ---------------- Posture summary ---------------- */
function SecurityPostureCard() {
  const { t } = useTranslation("settings");
  const { data: ips = [] } = useIPAllowlists();
  const { data: retention = [] } = useRetentionPolicies();
  const { data: events = [] } = useSecurityEvents(50);
  const critical = events.filter((e) => e.severity === "critical").length;

  const items = [
    {
      ok: ips.filter((i) => i.is_active).length > 0,
      label: t("enterpriseSecurity.posture.items.ipAllowlist"),
    },
    {
      ok: retention.filter((r) => r.is_active).length > 0,
      label: t("enterpriseSecurity.posture.items.dataRetention"),
    },
    {
      ok: critical === 0,
      label: t("enterpriseSecurity.posture.items.noCriticalEvents"),
    },
    { ok: true, label: t("enterpriseSecurity.posture.items.webhookSignatures") },
    { ok: true, label: t("enterpriseSecurity.posture.items.tokensHashed") },
    { ok: true, label: t("enterpriseSecurity.posture.items.mediaSignedUrls") },
    { ok: true, label: t("enterpriseSecurity.posture.items.rlsEnforced") },
    { ok: true, label: t("enterpriseSecurity.posture.items.owaspValidation") },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-emerald-600" />{" "}
          {t("enterpriseSecurity.posture.title")}
        </CardTitle>
        <CardDescription>{t("enterpriseSecurity.posture.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="grid gap-2 md:grid-cols-2">
          {items.map((it) => (
            <li key={it.label} className="flex items-center gap-2 text-base">
              <span
                className={`h-2 w-2 rounded-full ${it.ok ? "bg-emerald-500" : "bg-amber-500"}`}
              />
              <span className={it.ok ? "" : "text-amber-700 dark:text-amber-400"}>{it.label}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

/* ---------------- IP Allowlist ---------------- */
function IPAllowlistCard() {
  const { t } = useTranslation(["settings", "common"]);
  const { data: rows = [], isLoading } = useIPAllowlists();
  const upsert = useUpsertIPAllowlist();
  const del = useDeleteIPAllowlist();
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [cidr, setCidr] = useState("");
  const [applies, setApplies] = useState<"api" | "ui" | "all">("api");

  const save = async () => {
    if (!label.trim() || !cidr.trim()) {
      toast.error(t("settings:enterpriseSecurity.ipAllowlist.toasts.required"));
      return;
    }
    // Loose CIDR / IP validation.
    if (!/^([0-9a-f.:]+)(\/\d+)?$/i.test(cidr.trim())) {
      toast.error(t("settings:enterpriseSecurity.ipAllowlist.toasts.invalidCidr"));
      return;
    }
    try {
      await upsert.mutateAsync({
        label: label.trim(),
        cidr: cidr.trim(),
        applies_to: applies,
        is_active: true,
      });
      toast.success(t("settings:enterpriseSecurity.ipAllowlist.toasts.added"));
      setOpen(false);
      setLabel("");
      setCidr("");
    } catch (e) {
      toast.error(
        e instanceof Error
          ? e.message
          : t("settings:enterpriseSecurity.ipAllowlist.toasts.saveError"),
      );
    }
  };

  const scopeLabel = (s: string) => {
    if (s === "api") return t("settings:enterpriseSecurity.ipAllowlist.scopes.api");
    if (s === "ui") return t("settings:enterpriseSecurity.ipAllowlist.scopes.ui");
    if (s === "all") return t("settings:enterpriseSecurity.ipAllowlist.scopes.all");
    return s;
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Network className="h-5 w-5" /> {t("settings:enterpriseSecurity.ipAllowlist.title")}
          </CardTitle>
          <CardDescription>
            {t("settings:enterpriseSecurity.ipAllowlist.description")}
          </CardDescription>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" className="rounded-full">
              <Plus className="h-4 w-4 " /> {t("settings:enterpriseSecurity.ipAllowlist.addRange")}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("settings:enterpriseSecurity.ipAllowlist.dialogTitle")}</DialogTitle>
              <DialogDescription>
                {t("settings:enterpriseSecurity.ipAllowlist.dialogDescription")}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>{t("settings:enterpriseSecurity.ipAllowlist.labelField")}</Label>
                <Input
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder={t("settings:enterpriseSecurity.ipAllowlist.labelPlaceholder")}
                />
              </div>
              <div>
                <Label>{t("settings:enterpriseSecurity.ipAllowlist.cidrField")}</Label>
                <Input
                  value={cidr}
                  onChange={(e) => setCidr(e.target.value)}
                  placeholder="203.0.113.0/24"
                />
              </div>
              <div>
                <Label>{t("settings:enterpriseSecurity.ipAllowlist.appliesToField")}</Label>
                <Select value={applies} onValueChange={(v) => setApplies(v as typeof applies)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="api">
                      {t("settings:enterpriseSecurity.ipAllowlist.scopes.api")}
                    </SelectItem>
                    <SelectItem value="ui">
                      {t("settings:enterpriseSecurity.ipAllowlist.scopes.ui")}
                    </SelectItem>
                    <SelectItem value="all">
                      {t("settings:enterpriseSecurity.ipAllowlist.scopes.all")}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>
                {t("common:actions.cancel")}
              </Button>
              <Button onClick={save} disabled={upsert.isPending}>
                {t("settings:enterpriseSecurity.ipAllowlist.addRange")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <p className="text-base text-muted-foreground">{t("common:actions.loading")}</p>
        ) : rows.length === 0 ? (
          <p className="text-base text-muted-foreground">
            {t("settings:enterpriseSecurity.ipAllowlist.empty")}
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("settings:enterpriseSecurity.ipAllowlist.table.label")}</TableHead>
                <TableHead>{t("settings:enterpriseSecurity.ipAllowlist.table.cidr")}</TableHead>
                <TableHead>{t("settings:enterpriseSecurity.ipAllowlist.table.scope")}</TableHead>
                <TableHead className="w-20" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{r.label}</TableCell>
                  <TableCell className="font-mono text-xs">{r.cidr}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{scopeLabel(r.applies_to)}</Badge>
                  </TableCell>
                  <TableCell>
                    <Button
                      size="icon"
                      variant="outline"
                      onClick={() => del.mutate(r.id)}
                      aria-label={t("settings:enterpriseSecurity.ipAllowlist.deleteAria")}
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
  );
}

/* ---------------- Webhook Rotation ---------------- */
function WebhookRotationCard() {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const { data: secrets = [] } = useWebhookSigningSecrets();
  const rotate = useRotateWebhookSecret();
  const [revealed, setRevealed] = useState<string | null>(null);

  const doRotate = async () => {
    try {
      const { secret } = await rotate.mutateAsync();
      setRevealed(secret);
      toast.success(t("settings:enterpriseSecurity.webhookRotation.toasts.rotated"));
    } catch (e) {
      toast.error(
        e instanceof Error
          ? e.message
          : t("settings:enterpriseSecurity.webhookRotation.toasts.rotateError"),
      );
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <RefreshCw className="h-5 w-5" />{" "}
            {t("settings:enterpriseSecurity.webhookRotation.title")}
          </CardTitle>
          <CardDescription>
            {t("settings:enterpriseSecurity.webhookRotation.description")}
          </CardDescription>
        </div>
        <Button size="sm" onClick={doRotate} disabled={rotate.isPending}>
          {t("settings:enterpriseSecurity.webhookRotation.rotateNow")}
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        {revealed && (
          <Alert>
            <AlertTitle className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4" />{" "}
              {t("settings:enterpriseSecurity.webhookRotation.copyTitle")}
            </AlertTitle>
            <AlertDescription>
              <p className="mb-2 text-base">
                {t("settings:enterpriseSecurity.webhookRotation.copyDescription")}
              </p>
              <div className="flex items-center gap-2">
                <code className="flex-1 rounded border bg-background px-2 py-1 text-xs break-all">
                  {revealed}
                </code>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    navigator.clipboard.writeText(revealed);
                    toast.success(t("common:actions.copied"));
                  }}
                >
                  <Copy className="h-4 w-4 " /> {t("common:actions.copy")}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setRevealed(null)}>
                  {t("settings:enterpriseSecurity.webhookRotation.iveSavedIt")}
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        )}
        {secrets.length === 0 ? (
          <p className="text-base text-muted-foreground">
            {t("settings:enterpriseSecurity.webhookRotation.empty")}
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>
                  {t("settings:enterpriseSecurity.webhookRotation.table.prefix")}
                </TableHead>
                <TableHead>
                  {t("settings:enterpriseSecurity.webhookRotation.table.status")}
                </TableHead>
                <TableHead>
                  {t("settings:enterpriseSecurity.webhookRotation.table.activated")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {secrets.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-mono text-xs">{s.secret_prefix}</TableCell>
                  <TableCell>
                    {s.is_primary ? (
                      <Badge>{t("settings:enterpriseSecurity.webhookRotation.primary")}</Badge>
                    ) : (
                      <Badge variant="secondary">
                        {t("settings:enterpriseSecurity.webhookRotation.retired")}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-base">
                    {formatRelativeTime(
                      s.activated_at,
                      i18n.language,
                      t("settings:enterpriseSecurity.justNow"),
                    )}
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

/* ---------------- Retention Policies ---------------- */
function RetentionPoliciesCard() {
  const { t, i18n } = useTranslation("settings");
  const { data: rows = [] } = useRetentionPolicies();
  const upsert = useUpsertRetentionPolicy();
  const byResource = new Map(rows.map((r) => [r.resource, r]));

  const setDays = async (resource: RetentionResource, days: number, active: boolean) => {
    try {
      await upsert.mutateAsync({ resource, retention_days: days, is_active: active });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("enterpriseSecurity.retention.saveError"));
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Clock className="h-5 w-5" /> {t("enterpriseSecurity.retention.title")}
        </CardTitle>
        <CardDescription>{t("enterpriseSecurity.retention.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("enterpriseSecurity.retention.table.resource")}</TableHead>
              <TableHead className="w-32">{t("enterpriseSecurity.retention.table.days")}</TableHead>
              <TableHead className="w-24">
                {t("enterpriseSecurity.retention.table.active")}
              </TableHead>
              <TableHead>{t("enterpriseSecurity.retention.table.lastRun")}</TableHead>
              <TableHead className="text-right">
                {t("enterpriseSecurity.retention.table.lastDeleted")}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {DEFAULT_RESOURCES.map((r) => {
              const existing = byResource.get(r);
              const days = existing?.retention_days ?? 365;
              const active = existing?.is_active ?? false;
              return (
                <TableRow key={r}>
                  <TableCell className="font-medium">
                    {t(RESOURCE_LABEL_KEYS[r] as "enterpriseSecurity.retention.resources.messages")}
                  </TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      min={1}
                      max={3650}
                      defaultValue={days}
                      onBlur={(e) => {
                        const n = Number(e.target.value);
                        if (n > 0 && n !== days) setDays(r, n, active);
                      }}
                    />
                  </TableCell>
                  <TableCell>
                    <Switch checked={active} onCheckedChange={(v) => setDays(r, days, v)} />
                  </TableCell>
                  <TableCell className="text-base text-muted-foreground">
                    {existing?.last_run_at
                      ? formatRelativeTime(
                          existing.last_run_at,
                          i18n.language,
                          t("enterpriseSecurity.justNow"),
                        )
                      : "—"}
                  </TableCell>
                  <TableCell className="text-right ">{existing?.last_deleted_count ?? 0}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

/* ---------------- GDPR Requests ---------------- */
function GdprRequestsCard() {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const { data: rows = [] } = useGdprRequests();
  const create = useCreateGdprRequest();
  const update = useUpdateGdprRequestStatus();
  const [open, setOpen] = useState(false);
  const [subjectId, setSubjectId] = useState("");
  const [subjectIdentifier, setSubjectIdentifier] = useState("");
  const [type, setType] = useState<
    "export" | "erasure" | "restriction" | "rectification" | "portability"
  >("export");
  const [notes, setNotes] = useState("");

  const submit = async () => {
    if (!subjectId.trim()) {
      toast.error(t("settings:enterpriseSecurity.gdpr.toasts.subjectRequired"));
      return;
    }
    try {
      await create.mutateAsync({
        subject_type: "contact",
        subject_id: subjectId.trim(),
        subject_identifier: subjectIdentifier.trim() || undefined,
        request_type: type,
        notes: notes.trim() || undefined,
      });
      toast.success(t("settings:enterpriseSecurity.gdpr.toasts.logged"));
      setOpen(false);
      setSubjectId("");
      setSubjectIdentifier("");
      setNotes("");
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : t("settings:enterpriseSecurity.gdpr.toasts.createError"),
      );
    }
  };

  const requestTypeLabel = (reqType: string) => {
    if (reqType === "export") return t("settings:enterpriseSecurity.gdpr.typesShort.export");
    if (reqType === "erasure") return t("settings:enterpriseSecurity.gdpr.typesShort.erasure");
    if (reqType === "restriction")
      return t("settings:enterpriseSecurity.gdpr.typesShort.restriction");
    if (reqType === "rectification")
      return t("settings:enterpriseSecurity.gdpr.typesShort.rectification");
    if (reqType === "portability")
      return t("settings:enterpriseSecurity.gdpr.typesShort.portability");
    return reqType;
  };

  const statusLabel = (st: string) => {
    if (st === "pending") return t("settings:enterpriseSecurity.gdpr.statuses.pending");
    if (st === "completed") return t("settings:enterpriseSecurity.gdpr.statuses.completed");
    if (st === "rejected") return t("settings:enterpriseSecurity.gdpr.statuses.rejected");
    if (st === "failed") return t("settings:enterpriseSecurity.gdpr.statuses.failed");
    return st;
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" /> {t("settings:enterpriseSecurity.gdpr.title")}
          </CardTitle>
          <CardDescription>{t("settings:enterpriseSecurity.gdpr.description")}</CardDescription>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" className="rounded-full">
              <Plus className="h-4 w-4 " /> {t("settings:enterpriseSecurity.gdpr.newRequest")}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("settings:enterpriseSecurity.gdpr.dialogTitle")}</DialogTitle>
              <DialogDescription>
                {t("settings:enterpriseSecurity.gdpr.dialogDescription")}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>{t("settings:enterpriseSecurity.gdpr.contactIdLabel")}</Label>
                <Input
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  placeholder="00000000-0000-0000-0000-000000000000"
                />
              </div>
              <div>
                <Label>{t("settings:enterpriseSecurity.gdpr.identifierLabel")}</Label>
                <Input
                  value={subjectIdentifier}
                  onChange={(e) => setSubjectIdentifier(e.target.value)}
                />
              </div>
              <div>
                <Label>{t("settings:enterpriseSecurity.gdpr.typeLabel")}</Label>
                <Select value={type} onValueChange={(v) => setType(v as typeof type)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="export">
                      {t("settings:enterpriseSecurity.gdpr.types.export")}
                    </SelectItem>
                    <SelectItem value="erasure">
                      {t("settings:enterpriseSecurity.gdpr.types.erasure")}
                    </SelectItem>
                    <SelectItem value="restriction">
                      {t("settings:enterpriseSecurity.gdpr.types.restriction")}
                    </SelectItem>
                    <SelectItem value="rectification">
                      {t("settings:enterpriseSecurity.gdpr.types.rectification")}
                    </SelectItem>
                    <SelectItem value="portability">
                      {t("settings:enterpriseSecurity.gdpr.types.portability")}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{t("settings:enterpriseSecurity.gdpr.notesLabel")}</Label>
                <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>
                {t("common:actions.cancel")}
              </Button>
              <Button onClick={submit} disabled={create.isPending}>
                {t("settings:enterpriseSecurity.gdpr.logRequest")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-base text-muted-foreground">
            {t("settings:enterpriseSecurity.gdpr.empty")}
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("settings:enterpriseSecurity.gdpr.table.subject")}</TableHead>
                <TableHead>{t("settings:enterpriseSecurity.gdpr.table.type")}</TableHead>
                <TableHead>{t("settings:enterpriseSecurity.gdpr.table.status")}</TableHead>
                <TableHead>{t("settings:enterpriseSecurity.gdpr.table.due")}</TableHead>
                <TableHead className="text-right">
                  {t("settings:enterpriseSecurity.gdpr.table.actions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => {
                const overdue =
                  r.status !== "completed" &&
                  r.status !== "rejected" &&
                  new Date(r.due_at) < new Date();
                return (
                  <TableRow key={r.id}>
                    <TableCell>
                      <div className="font-medium">{r.subject_identifier ?? "—"}</div>
                      <div className="text-xs text-muted-foreground font-mono">
                        {r.subject_id.slice(0, 8)}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">{requestTypeLabel(r.request_type)}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          r.status === "completed"
                            ? "default"
                            : r.status === "failed"
                              ? "destructive"
                              : "secondary"
                        }
                      >
                        {statusLabel(r.status)}
                      </Badge>
                    </TableCell>
                    <TableCell className={overdue ? "text-destructive text-base" : "text-base"}>
                      {formatRelativeTime(
                        r.due_at,
                        i18n.language,
                        t("settings:enterpriseSecurity.justNow"),
                      )}
                    </TableCell>
                    <TableCell className="text-right space-x-1">
                      {r.status === "pending" && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => update.mutate({ id: r.id, status: "completed" })}
                          >
                            <Download className="h-3 w-3 " />{" "}
                            {t("settings:enterpriseSecurity.gdpr.complete")}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => update.mutate({ id: r.id, status: "rejected" })}
                            aria-label={t("settings:enterpriseSecurity.gdpr.rejectAria")}
                          >
                            <Ban className="h-3 w-3" />
                          </Button>
                        </>
                      )}
                    </TableCell>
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

/* ---------------- Security Events ---------------- */
function SecurityEventsCard() {
  const { t, i18n } = useTranslation("settings");
  const { data: events = [] } = useSecurityEvents(50);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Activity className="h-5 w-5" /> {t("enterpriseSecurity.events.title")}
        </CardTitle>
        <CardDescription>{t("enterpriseSecurity.events.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        {events.length === 0 ? (
          <p className="text-base text-muted-foreground">{t("enterpriseSecurity.events.empty")}</p>
        ) : (
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {events.map((e) => (
              <div key={e.id} className="layer-2 flex items-start gap-3 p-3">
                <span
                  className={`mt-1 h-2 w-2 rounded-full ${
                    e.severity === "critical"
                      ? "bg-destructive"
                      : e.severity === "warning"
                        ? "bg-amber-500"
                        : "bg-emerald-500"
                  }`}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-base">{e.event_type}</span>
                    <Badge variant="outline" className="text-xs">
                      {e.severity}
                    </Badge>
                  </div>
                  {e.resource_type && (
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {e.resource_type} {e.resource_id?.slice(0, 12)}
                    </div>
                  )}
                </div>
                <span className="text-xs text-muted-foreground whitespace-nowrap">
                  {formatRelativeTime(e.created_at, i18n.language, t("enterpriseSecurity.justNow"))}
                </span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
