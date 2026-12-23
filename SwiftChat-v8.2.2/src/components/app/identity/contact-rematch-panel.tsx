import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PlayCircle, RefreshCw, CheckCircle2, XCircle, Loader2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { toast } from "sonner";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import {
  useContactRematchJobs,
  useStartContactRematch,
  type ContactRematchJob,
} from "@/hooks/use-contact-rematch";

export function ContactRematchPanel() {
  const { t } = useTranslation(["settings", "common"]);
  const ws = useCurrentWorkspace();
  const workspaceId = ws.active?.id;
  const { data: jobs, isLoading, refetch } = useContactRematchJobs(workspaceId);
  const start = useStartContactRematch(workspaceId);

  const [scope, setScope] = useState<"whatsapp" | "all">("whatsapp");
  const [unlinkedOnly, setUnlinkedOnly] = useState(false);
  const [sinceDays, setSinceDays] = useState<string>("");
  const [maxConversations, setMaxConversations] = useState<number>(1000);

  const running = jobs?.some((j) => j.status === "running" || j.status === "queued") ?? false;

  const onStart = async () => {
    if (!workspaceId) return;
    const since = sinceDays
      ? new Date(Date.now() - Number(sinceDays) * 86_400_000).toISOString()
      : null;
    try {
      const job = await start.mutateAsync({
        workspaceId,
        scope,
        unlinkedOnly,
        since,
        maxConversations,
      });
      if (job.status === "failed") {
        toast.error(job.error ?? t("settings:identity.rematch.toasts.failed"));
      } else {
        toast.success(
          t("settings:identity.rematch.toasts.done", {
            scanned: job.total_scanned,
            relinked: job.total_relinked,
          }),
        );
      }
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : t("settings:identity.rematch.toasts.startError"),
      );
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Users className="h-4 w-4" />
            {t("settings:identity.rematch.title")}
          </CardTitle>
          <CardDescription>{t("settings:identity.rematch.description")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs">{t("settings:identity.rematch.scopeLabel")}</Label>
              <Select value={scope} onValueChange={(v) => setScope(v as "whatsapp" | "all")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="whatsapp">
                    {t("settings:identity.rematch.scopeOptions.whatsapp")}
                  </SelectItem>
                  <SelectItem value="all">
                    {t("settings:identity.rematch.scopeOptions.all")}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">{t("settings:identity.rematch.maxConversations")}</Label>
              <Input
                type="number"
                min={1}
                max={20000}
                value={maxConversations}
                onChange={(e) => setMaxConversations(Number(e.target.value) || 1000)}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">{t("settings:identity.rematch.sinceDaysLabel")}</Label>
              <Input
                type="number"
                min={0}
                value={sinceDays}
                onChange={(e) => setSinceDays(e.target.value)}
                placeholder={t("settings:identity.rematch.sinceDaysPlaceholder")}
              />
            </div>
            <div className="flex items-center gap-3 pt-6">
              <Switch checked={unlinkedOnly} onCheckedChange={setUnlinkedOnly} id="unlinked" />
              <Label htmlFor="unlinked" className="text-base cursor-pointer">
                {t("settings:identity.rematch.unlinkedOnly")}
              </Label>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isLoading}>
              <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
              {t("settings:identity.rematch.refresh")}
            </Button>
            <Button
              size="sm"
              onClick={onStart}
              disabled={!workspaceId || running || start.isPending}
            >
              {start.isPending || running ? (
                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
              ) : (
                <PlayCircle className="h-3.5 w-3.5 mr-1.5" />
              )}
              {running
                ? t("settings:identity.rematch.status.running")
                : t("settings:identity.rematch.start")}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold">
            {t("settings:identity.rematch.recentRuns")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-base text-muted-foreground">{t("common:actions.loading")}</p>
          ) : !jobs || jobs.length === 0 ? (
            <p className="text-base text-muted-foreground">{t("settings:identity.rematch.empty")}</p>
          ) : (
            <div className="space-y-2">
              {jobs.map((j) => (
                <JobRow key={j.id} job={j} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function JobRow({ job }: { job: ContactRematchJob }) {
  const { t, i18n } = useTranslation("settings");
  const started = job.started_at ? new Date(job.started_at) : new Date(job.created_at);
  const finished = job.completed_at ? new Date(job.completed_at) : null;
  const duration = finished
    ? Math.max(0, Math.round((finished.getTime() - started.getTime()) / 1000))
    : null;
  const loc = i18n.language || "en";

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-control border p-3">
      <StatusBadge status={job.status} />
      <div className="flex-1 min-w-0">
        <p className="text-base">
          <span>
            {job.scope === "whatsapp" ? "WhatsApp" : t("identity.rematch.scopeOptions.all")}
          </span>
          {job.unlinked_only && (
            <span className="text-muted-foreground">
              {" "}
              · {t("identity.rematch.jobUnlinkedOnly")}
            </span>
          )}
          {job.since && (
            <span className="text-muted-foreground">
              {" · "}
              {t("identity.rematch.jobSince", {
                date: new Date(job.since).toLocaleDateString(loc),
              })}
            </span>
          )}
        </p>
        <p className="text-xs text-muted-foreground">
          {started.toLocaleString(loc)}
          {duration !== null && ` · ${duration}s`}
        </p>
        {job.error && (
          <p className="text-xs text-destructive mt-1 truncate" title={job.error}>
            {job.error}
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <Metric label={t("identity.rematch.metrics.scanned")} value={job.total_scanned} />
        <Metric
          label={t("identity.rematch.metrics.relinked")}
          value={job.total_relinked}
          tone="primary"
        />
        <Metric label={t("identity.rematch.metrics.unchanged")} value={job.total_unchanged} />
        <Metric label={t("identity.rematch.metrics.skipped")} value={job.total_skipped} />
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: ContactRematchJob["status"] }) {
  const { t } = useTranslation("settings");
  if (status === "running" || status === "queued") {
    return (
      <Badge variant="secondary" className="gap-1">
        <Loader2 className="h-3 w-3 animate-spin" />
        {status === "queued"
          ? t("identity.rematch.status.queued")
          : t("identity.rematch.status.running")}
      </Badge>
    );
  }
  if (status === "failed") {
    return (
      <Badge variant="destructive" className="gap-1">
        <XCircle className="h-3 w-3" />
        {t("identity.rematch.status.failed")}
      </Badge>
    );
  }
  return (
    <Badge className="gap-1">
      <CheckCircle2 className="h-3 w-3" />
      {t("identity.rematch.status.completed")}
    </Badge>
  );
}

function Metric({ label, value, tone }: { label: string; value: number; tone?: "primary" }) {
  return (
    <div
      className={`rounded-control border px-2 py-1 text-center ${
        tone === "primary" ? "border-primary/40 bg-primary/5" : ""
      }`}
    >
      <p className="uppercase text-[11px] text-muted-foreground leading-none">{label}</p>
      <p className="text-base font-medium  leading-tight mt-0.5">{value}</p>
    </div>
  );
}
