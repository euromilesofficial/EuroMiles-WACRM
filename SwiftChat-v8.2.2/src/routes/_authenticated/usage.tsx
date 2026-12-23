import { confirmDialog } from "@/components/ui/confirm-dialog-host";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Activity,
  AlertTriangle,
  Bell,
  Bot,
  Code2,
  Contact,
  Database,
  Infinity as InfinityIcon,
  Megaphone,
  MessageSquare,
  Phone,
  Plus,
  RefreshCw,
  Trash2,
  Users,
  Workflow,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";

import { AppTopbar } from "@/components/app/app-topbar";
import { useOrganizations } from "@/hooks/use-organization";
import {
  getUsageSummary,
  listUsageAlerts,
  upsertUsageAlert,
  deleteUsageAlert,
  evaluateUsageAlerts,
  type UsageMeterRow,
} from "@/lib/billing/usage.functions";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/usage")({
  staticData: { breadcrumb: "Usage" },
  head: () => ({
    meta: [
      { title: "Usage & Metering" },
      {
        name: "description",
        content: "Realtime usage across your workspace with billing alerts and thresholds.",
      },
    ],
  }),
  component: UsagePage,
});

function formatValue(value: number, unit: string): string {
  if (unit === "bytes") {
    const units = ["B", "KB", "MB", "GB", "TB"];
    let v = value;
    let i = 0;
    while (v >= 1024 && i < units.length - 1) {
      v /= 1024;
      i++;
    }
    return `${v.toFixed(v >= 100 ? 0 : 1)} ${units[i]}`;
  }
  if (unit === "tokens") return value.toLocaleString() + " tok";
  return value.toLocaleString();
}

function statusColor(percent: number | null): string {
  if (percent == null) return "text-foreground";
  if (percent >= 100) return "text-destructive";
  if (percent >= 80) return "text-orange-500";
  if (percent >= 50) return "text-yellow-500";
  return "text-foreground";
}

function UsagePage() {
  const { t } = useTranslation("features");
  const orgs = useOrganizations();
  const orgId = orgs.data?.[0]?.id;
  const qc = useQueryClient();

  const summaryFn = useServerFn(getUsageSummary);
  const alertsFn = useServerFn(listUsageAlerts);
  const upsertFn = useServerFn(upsertUsageAlert);
  const deleteFn = useServerFn(deleteUsageAlert);
  const evalFn = useServerFn(evaluateUsageAlerts);

  const summaryQ = useQuery({
    queryKey: ["usage-summary", orgId],
    queryFn: () => summaryFn({ data: { organization_id: orgId! } }),
    enabled: !!orgId,
    refetchInterval: 30_000,
    staleTime: 15_000,
  });

  const alertsQ = useQuery({
    queryKey: ["usage-alerts", orgId],
    queryFn: () => alertsFn({ data: { organization_id: orgId! } }),
    enabled: !!orgId,
  });

  // Realtime invalidation on new usage events
  useEffect(() => {
    if (!orgId) return;
    const channel = supabase
      .channel(`usage-${orgId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "usage_events",
          filter: `organization_id=eq.${orgId}`,
        },
        () => qc.invalidateQueries({ queryKey: ["usage-summary", orgId] }),
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "tenant_quotas",
          filter: `organization_id=eq.${orgId}`,
        },
        () => qc.invalidateQueries({ queryKey: ["usage-summary", orgId] }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [orgId, qc]);

  const evalMut = useMutation({
    mutationFn: () => evalFn({ data: { organization_id: orgId! } }),
    onSuccess: (r) => {
      toast.success(`${r.triggered_count} alert${r.triggered_count === 1 ? "" : "s"} evaluated`);
      qc.invalidateQueries({ queryKey: ["usage-alerts", orgId] });
    },
  });

  const meters = summaryQ.data?.meters ?? [];
  const critical = meters.filter((m) => (m.percent ?? 0) >= 80);

  return (
    <div className="flex min-h-screen w-full flex-col">
      <AppTopbar
        title={t("usagePage.usageMetering")}
        subtitle={t("usagePage.realtimeWorkspaceUsageWithBilling")}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => summaryQ.refetch()}
              disabled={summaryQ.isFetching}
            >
              <RefreshCw className={`h-4 w-4 ${summaryQ.isFetching ? "animate-spin" : ""}`} />
              {t("usagePage.refresh")}
            </Button>
            <Button
              size="sm"
              onClick={() => evalMut.mutate()}
              disabled={evalMut.isPending || !orgId}
            >
              <Zap className="h-4 w-4" />
              {t("usagePage.evaluateAlerts")}
            </Button>
          </div>
        }
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        {critical.length > 0 && (
          <Card className="border-orange-500/40 bg-orange-500/5">
            <CardContent className="flex items-start gap-3 py-4">
              <AlertTriangle className="mt-0.5 h-5 w-5 text-orange-500" />
              <div className="flex-1 text-base">
                <p className="font-medium">
                  {t("usagePage.meter", { length: critical.length })}
                  {critical.length === 1 ? "" : "s"} {t("usagePage.nearOrOverYourLimit")}
                </p>
                <p className="text-muted-foreground">{critical.map((c) => c.name).join(", ")}</p>
              </div>
            </CardContent>
          </Card>
        )}

        <Tabs defaultValue="realtime" className="w-full">
          <TabsList>
            <TabsTrigger value="realtime">
              <Activity className="h-4 w-4" /> {t("usagePage.realtime")}
            </TabsTrigger>
            <TabsTrigger value="alerts">
              <Bell className="h-4 w-4" /> {t("usagePage.alerts")}
              {alertsQ.data?.length ?? 0})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="realtime" className="mt-4">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {summaryQ.isLoading &&
                Array.from({ length: 6 }).map((_, i) => (
                  <Card key={i} className="h-28 animate-pulse bg-muted/30" />
                ))}
              {meters.map((m) => (
                <MeterCard key={m.code} meter={m} />
              ))}
            </div>
            {summaryQ.data && (
              <p className="mt-4 text-xs text-muted-foreground">
                Period: {new Date(summaryQ.data.period_start).toLocaleDateString()} →{" "}
                {new Date(summaryQ.data.period_end).toLocaleDateString()}
              </p>
            )}
          </TabsContent>

          <TabsContent value="alerts" className="mt-4">
            <AlertsSection
              orgId={orgId}
              meters={meters}
              alerts={(alertsQ.data ?? []) as AlertRow[]}
              onSaved={() => qc.invalidateQueries({ queryKey: ["usage-alerts", orgId] })}
              upsertFn={upsertFn}
              deleteFn={deleteFn}
            />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

function meterIcon(code: string): LucideIcon {
  const c = code.toLowerCase();
  if (c.includes("ai")) return Bot;
  if (c.includes("storage")) return Database;
  if (c.includes("automation") || c.includes("flow")) return Workflow;
  if (c.includes("campaign") || c.includes("broadcast")) return Megaphone;
  if (c.includes("phone") || c.includes("number")) return Phone;
  if (c.includes("contact")) return Contact;
  if (c.includes("api")) return Code2;
  if (c.includes("seat") || c.includes("user") || c.includes("member")) return Users;
  if (c.includes("message")) return MessageSquare;
  return Activity;
}

function MeterCard({ meter }: { meter: UsageMeterRow }) {
  const { t } = useTranslation("features");
  const cap = meter.hard_limit ?? meter.included;
  const Icon = meterIcon(meter.code);
  const unlimited = meter.percent == null && (cap == null || cap <= 0);
  return (
    <Card className="group p-4 transition hover:border-accent/40 hover:shadow-sm">
      <div className="flex items-center gap-3">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-control bg-(--brand-soft) text-accent">
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1 truncate text-sm font-medium text-muted-foreground">
          {meter.name}
        </div>
        {unlimited ? (
          <Badge variant="secondary" className="gap-1 text-xs font-normal">
            <InfinityIcon className="h-3 w-3" /> {t("meterCard.unlimited")}
          </Badge>
        ) : (
          meter.hard_limit != null && (
            <Badge variant="outline" className="text-xs font-normal">
              {t("meterCard.hardLimit")}
            </Badge>
          )
        )}
      </div>
      <div className="mt-3 flex items-baseline gap-1.5">
        <span className={`font-display text-2xl font-semibold ${statusColor(meter.percent)}`}>
          {formatValue(meter.used, meter.unit)}
        </span>
        {cap != null && cap > 0 && (
          <span className="text-xs text-muted-foreground">
            {t("meterCard.of")} {formatValue(cap, meter.unit)}
          </span>
        )}
      </div>
      {meter.percent != null && (
        <div className="mt-3 space-y-1">
          <Progress value={meter.percent} className="h-1.5" />
          <div className="text-xs text-muted-foreground">
            {meter.percent.toFixed(1)}
            {t("meterCard.used")}
          </div>
        </div>
      )}
    </Card>
  );
}

type AlertPayload = {
  id?: string;
  organization_id: string;
  meter_code: string;
  threshold_type: "percent" | "absolute";
  threshold_value: number;
  notify_emails: string[];
  notify_in_app: boolean;
  block_on_exceed: boolean;
  is_active: boolean;
};

type AlertRow = {
  id: string;
  meter_code: string;
  threshold_type: "percent" | "absolute";
  threshold_value: number;
  notify_emails: string[];
  notify_in_app: boolean;
  block_on_exceed: boolean;
  is_active: boolean;
  last_triggered_at: string | null;
  last_triggered_value: number | null;
};

function AlertsSection({
  orgId,
  meters,
  alerts,
  onSaved,
  upsertFn,
  deleteFn,
}: {
  orgId: string | undefined;
  meters: UsageMeterRow[];
  alerts: AlertRow[];
  onSaved: () => void;
  upsertFn: ReturnType<typeof useServerFn<typeof upsertUsageAlert>>;
  deleteFn: ReturnType<typeof useServerFn<typeof deleteUsageAlert>>;
}) {
  const { t } = useTranslation("features");
  const [editing, setEditing] = useState<AlertRow | null>(null);
  const [open, setOpen] = useState(false);

  const saveMut = useMutation({
    mutationFn: (input: AlertPayload) => upsertFn({ data: input }),
    onSuccess: () => {
      toast.success(t("alertsSection.toastAlertSaved"));
      setOpen(false);
      setEditing(null);
      onSaved();
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Save failed"),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { id } }),
    onSuccess: () => {
      toast.success(t("alertsSection.toastAlertDeleted"));
      onSaved();
    },
  });

  const meterName = (code: string) => meters.find((m) => m.code === code)?.name ?? code;

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Dialog
          open={open}
          onOpenChange={(v) => {
            setOpen(v);
            if (!v) setEditing(null);
          }}
        >
          <DialogTrigger asChild>
            <Button size="sm">
              <Plus className="h-4 w-4" /> {t("alertsSection.newAlert")}
            </Button>
          </DialogTrigger>
          <AlertDialog
            editing={editing}
            meters={meters}
            orgId={orgId}
            onSubmit={(payload) => saveMut.mutate(payload)}
            pending={saveMut.isPending}
          />
        </Dialog>
      </div>

      {alerts.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-10 text-center text-base text-muted-foreground">
            <Bell className="h-8 w-8 opacity-40" />
            <p>{t("alertsSection.noUsageAlertsYet")}</p>
            <p className="text-xs">{t("alertsSection.getNotifiedWhenYouApproach")}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {alerts.map((a) => (
            <Card key={a.id}>
              <CardContent className="flex flex-wrap items-center gap-4 py-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{meterName(a.meter_code)}</span>
                    {!a.is_active && <Badge variant="outline">{t("alertsSection.paused")}</Badge>}
                    {a.block_on_exceed && (
                      <Badge variant="destructive">{t("alertsSection.blocksOnExceed")}</Badge>
                    )}
                  </div>
                  <div className="mt-1 text-base text-muted-foreground">
                    {t("alertsSection.triggerWhenUsage")}{" "}
                    <span className="font-medium text-foreground">
                      {a.threshold_type === "percent"
                        ? `${a.threshold_value}%`
                        : a.threshold_value.toLocaleString()}
                    </span>
                    {a.last_triggered_at && (
                      <>
                        {" "}
                        {t("alertsSection.lastTriggered")}{" "}
                        {new Date(a.last_triggered_at).toLocaleString()}
                      </>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setEditing(a);
                      setOpen(true);
                    }}
                  >
                    {t("alertsSection.edit")}
                  </Button>
                  <Button
                    variant="outline"
                    size="iconSM"
                    className="rounded-full"
                    onClick={async () => {
                      if (await confirmDialog("Delete this alert?")) deleteMut.mutate(a.id);
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function AlertDialog({
  editing,
  meters,
  orgId,
  onSubmit,
  pending,
}: {
  editing: AlertRow | null;
  meters: UsageMeterRow[];
  orgId: string | undefined;
  onSubmit: (payload: {
    id?: string;
    organization_id: string;
    meter_code: string;
    threshold_type: "percent" | "absolute";
    threshold_value: number;
    notify_emails: string[];
    notify_in_app: boolean;
    block_on_exceed: boolean;
    is_active: boolean;
  }) => void;
  pending: boolean;
}) {
  const { t } = useTranslation("features");
  const [meterCode, setMeterCode] = useState(editing?.meter_code ?? meters[0]?.code ?? "");
  const [thresholdType, setThresholdType] = useState<"percent" | "absolute">(
    editing?.threshold_type ?? "percent",
  );
  const [thresholdValue, setThresholdValue] = useState<string>(
    String(editing?.threshold_value ?? 80),
  );
  const [notifyEmails, setNotifyEmails] = useState<string>(
    (editing?.notify_emails ?? []).join(", "),
  );
  const [notifyInApp, setNotifyInApp] = useState(editing?.notify_in_app ?? true);
  const [blockOnExceed, setBlockOnExceed] = useState(editing?.block_on_exceed ?? false);
  const [isActive, setIsActive] = useState(editing?.is_active ?? true);

  useEffect(() => {
    if (editing) {
      setMeterCode(editing.meter_code);
      setThresholdType(editing.threshold_type);
      setThresholdValue(String(editing.threshold_value));
      setNotifyEmails(editing.notify_emails.join(", "));
      setNotifyInApp(editing.notify_in_app);
      setBlockOnExceed(editing.block_on_exceed);
      setIsActive(editing.is_active);
    }
  }, [editing]);

  const canSave = orgId && meterCode && Number(thresholdValue) > 0;

  return (
    <DialogContent className="max-w-lg">
      <DialogHeader>
        <DialogTitle>{editing ? "Edit alert" : "New usage alert"}</DialogTitle>
        <DialogDescription>{t("alertDialog.getNotifiedWhenAMeter")}</DialogDescription>
      </DialogHeader>
      <div className="space-y-4">
        <div>
          <Label>{t("alertDialog.meter")}</Label>
          <Select value={meterCode} onValueChange={setMeterCode}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {meters.map((m) => (
                <SelectItem key={m.code} value={m.code}>
                  {m.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>{t("alertDialog.thresholdType")}</Label>
            <Select
              value={thresholdType}
              onValueChange={(v) => setThresholdType(v as "percent" | "absolute")}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="percent">{t("alertDialog.ofLimit")}</SelectItem>
                <SelectItem value="absolute">{t("alertDialog.absoluteValue")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>{t("alertDialog.value")}</Label>
            <Input
              type="number"
              value={thresholdValue}
              onChange={(e) => setThresholdValue(e.target.value)}
              min={1}
            />
          </div>
        </div>
        <div>
          <Label>{t("alertDialog.notifyEmailsCommaSeparated")}</Label>
          <Input
            value={notifyEmails}
            onChange={(e) => setNotifyEmails(e.target.value)}
            placeholder={t("alertDialog.adminCompanyComBillingCompany")}
          />
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="in-app">{t("alertDialog.inAppNotification")}</Label>
            <Switch id="in-app" checked={notifyInApp} onCheckedChange={setNotifyInApp} />
          </div>
          <div className="flex items-center justify-between">
            <Label htmlFor="block">{t("alertDialog.blockOperationsWhenExceeded")}</Label>
            <Switch id="block" checked={blockOnExceed} onCheckedChange={setBlockOnExceed} />
          </div>
          <div className="flex items-center justify-between">
            <Label htmlFor="active">{t("alertDialog.active")}</Label>
            <Switch id="active" checked={isActive} onCheckedChange={setIsActive} />
          </div>
        </div>
      </div>
      <DialogFooter>
        <Button
          disabled={!canSave || pending}
          onClick={() =>
            onSubmit({
              id: editing?.id,
              organization_id: orgId!,
              meter_code: meterCode,
              threshold_type: thresholdType,
              threshold_value: Number(thresholdValue),
              notify_emails: notifyEmails
                .split(",")
                .map((e) => e.trim())
                .filter(Boolean),
              notify_in_app: notifyInApp,
              block_on_exceed: blockOnExceed,
              is_active: isActive,
            })
          }
        >
          {pending ? "Saving" : editing ? "Save changes" : "Create alert"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
