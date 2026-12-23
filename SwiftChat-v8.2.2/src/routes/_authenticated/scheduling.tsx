import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { AppTopbar } from "@/components/app/app-topbar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { KpiTile } from "@/components/ui/pro-patterns";
import { FilterChip } from "@/components/ui/filter-chip";
import { EmptyState as SharedEmptyState } from "@/shared/components/empty-state";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  DateTimePicker,
  fromLocalDateTimeString,
  toLocalDateTimeString,
} from "@/shared/components";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import {
  Calendar,
  Clock,
  Repeat,
  Zap,
  Activity,
  Pause,
  Play,
  X,
  Plus,
  Gauge,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Cake,
  PartyPopper,
  Sparkles,
  Rocket,
  MessageSquareReply,
  UserPlus,
  TrendingDown,
} from "lucide-react";
import { toast } from "sonner";
import {
  DRIP_PRESETS,
  useAllCampaigns,
  useCampaignAction,
  useCreateDripFromPreset,
  useQueueHealth,
  useRecurringCampaigns,
  useScheduleCampaign,
  useScheduledCampaigns,
  useSchedulingRealtime,
  type DripPreset,
} from "@/hooks/use-scheduling";
import { SelectMenu } from "@/components/ui/select-menu";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/scheduling")({
  component: SchedulingPage,
});

const PRESET_ICONS: Record<DripPreset, typeof Cake> = {
  welcome: UserPlus,
  followup: MessageSquareReply,
  abandoned: TrendingDown,
  promotional: Rocket,
  birthday: Cake,
  anniversary: PartyPopper,
};

type Tab = "scheduled" | "recurring" | "drip" | "queue";

function SchedulingPage() {
  const { t: tx } = useTranslation("booking");
  useSchedulingRealtime();
  const [tab, setTab] = useState<Tab>("scheduled");
  const [scheduleFor, setScheduleFor] = useState<string | null>(null);

  const tabs: Array<{ id: Tab; label: string; icon: typeof Calendar }> = [
    { id: "scheduled", label: "Scheduled", icon: Calendar },
    { id: "recurring", label: "Recurring", icon: Repeat },
    { id: "drip", label: "Drip Templates", icon: Zap },
    { id: "queue", label: "Queue Health", icon: Activity },
  ];

  return (
    <>
      <AppTopbar
        title={tx("schedulingPage.campaignScheduling")}
        subtitle={tx("schedulingPage.scheduleThrottleAndOrchestrateCampai")}
        actions={
          <Button size="sm" onClick={() => setScheduleFor("__new__")}>
            <Plus className="w-4 h-4" /> {tx("schedulingPage.scheduleCampaign")}
          </Button>
        }
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)} className="space-y-6">
          <TabsList>
            {tabs.map((t) => {
              const Icon = t.icon;
              return (
                <TabsTrigger key={t.id} value={t.id}>
                  <Icon className="w-4 h-4" />
                  {t.label}
                </TabsTrigger>
              );
            })}
          </TabsList>
          {tab === "scheduled" && <ScheduledTab onSchedule={setScheduleFor} />}
          {tab === "recurring" && <RecurringTab />}
          {tab === "drip" && <DripTab />}
          {tab === "queue" && <QueueTab />}
        </Tabs>
      </main>

      {scheduleFor && (
        <ScheduleDialog
          campaignId={scheduleFor === "__new__" ? null : scheduleFor}
          onClose={() => setScheduleFor(null)}
        />
      )}
    </>
  );
}

/* --------------------- Scheduled tab --------------------- */

function ScheduledTab({ onSchedule }: { onSchedule: (id: string) => void }) {
  const { t: tx } = useTranslation("booking");
  const { data, isLoading } = useScheduledCampaigns();
  const action = useCampaignAction();
  const fmtZoned = useZonedDateFormatter();

  if (isLoading) return <EmptyState loading />;
  if (!data || data.length === 0)
    return (
      <EmptyState
        icon={Calendar}
        title={tx("scheduledTab.nothingScheduled")}
        hint={tx("scheduledTab.scheduleACampaignToSee")}
      />
    );

  return (
    <div className="rounded-control border border-[var(--hairline)] bg-[var(--bg-layer-2)] overflow-hidden">
      <table className="w-full text-base">
        <thead className="bg-[var(--bg-layer-1)] dark:bg-[var(--bg-group-header)] border-b border-[var(--hairline)] text-xs text-muted-foreground">
          <tr>
            <th className="text-left px-4 py-2.5 font-medium">{tx("scheduledTab.campaign")}</th>
            <th className="text-left px-4 py-2.5 font-medium">{tx("scheduledTab.status")}</th>
            <th className="text-left px-4 py-2.5 font-medium">{tx("scheduledTab.scheduled")}</th>
            <th className="text-left px-4 py-2.5 font-medium">{tx("scheduledTab.timezone")}</th>
            <th className="text-left px-4 py-2.5 font-medium">{tx("scheduledTab.rate")}</th>
            <th className="text-right px-4 py-2.5 font-medium">{tx("scheduledTab.actions")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--hairline)]">
          {data.map((c: any) => (
            <tr key={c.id} className="hover:bg-muted/30 transition-colors">
              <td className="px-4 py-3 font-medium">{c.name}</td>
              <td className="px-4 py-3">
                <StatusPill status={c.status} />
              </td>
              <td className="px-4 py-3 text-muted-foreground">
                {c.scheduled_at
                  ? fmtZoned(new Date(c.scheduled_at), { dateStyle: "medium", timeStyle: "short" })
                  : "—"}
              </td>
              <td className="px-4 py-3 text-muted-foreground">{c.timezone ?? "UTC"}</td>
              <td className="px-4 py-3 text-muted-foreground">{c.throttle_per_minute}/min</td>
              <td className="px-4 py-3">
                <div className="flex items-center gap-1 justify-end">
                  <Button
                    variant="ghost"
                    size="iconSM"
                    className="rounded-full"
                    onClick={() => onSchedule(c.id)}
                    title={tx("scheduledTab.reschedule")}
                  >
                    <Clock className="w-4 h-4" />
                  </Button>
                  {c.status === "paused" ? (
                    <Button
                      variant="ghost"
                      size="iconSM"
                      className="rounded-full"
                      onClick={() =>
                        action.mutate(
                          { campaignId: c.id, action: "resume" },
                          {
                            onSuccess: () => toast.success(tx("scheduledTab.toastCampaignResumed")),
                            onError: (e) => toast.error((e as Error).message),
                          },
                        )
                      }
                      title={tx("scheduledTab.resume")}
                    >
                      <Play className="w-4 h-4" />
                    </Button>
                  ) : (
                    <Button
                      variant="ghost"
                      size="iconSM"
                      className="rounded-full"
                      onClick={() =>
                        action.mutate(
                          { campaignId: c.id, action: "pause" },
                          {
                            onSuccess: () => toast.success(tx("scheduledTab.toastCampaignPaused")),
                            onError: (e) => toast.error((e as Error).message),
                          },
                        )
                      }
                      title={tx("scheduledTab.pause")}
                    >
                      <Pause className="w-4 h-4" />
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="iconSM"
                    onClick={() =>
                      action.mutate(
                        { campaignId: c.id, action: "cancel" },
                        {
                          onSuccess: () => toast.success(tx("scheduledTab.toastCampaignCancelled")),
                          onError: (e) => toast.error((e as Error).message),
                        },
                      )
                    }
                    className="rounded-full text-destructive"
                    title={tx("scheduledTab.cancel")}
                  >
                    <X className="w-4 h-4" />
                  </Button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* --------------------- Recurring tab --------------------- */

function RecurringTab() {
  const { t: tx } = useTranslation("booking");
  const { data, isLoading } = useRecurringCampaigns();
  if (isLoading) return <EmptyState loading />;
  if (!data || data.length === 0)
    return (
      <EmptyState
        icon={Repeat}
        title={tx("recurringTab.noRecurringCampaigns")}
        hint={tx("recurringTab.scheduleACampaignWithA")}
      />
    );
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
      {data.map((c: any) => (
        <div
          key={c.id}
          className="rounded-control border border-[var(--hairline)] bg-[var(--bg-layer-2)] p-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-medium">{c.name}</div>
              <div className="text-xs text-muted-foreground mt-0.5">
                {c.recurrence_rule?.freq ?? "—"} {tx("recurringTab.every")}{" "}
                {c.recurrence_rule?.interval ?? 1}
              </div>
            </div>
            <StatusPill status={c.status} />
          </div>
          <div className="text-xs text-muted-foreground mt-3 space-y-1">
            <div className="flex items-center gap-1.5">
              <Clock className="w-3 h-3" /> {c.timezone ?? "UTC"}
            </div>
            <div className="flex items-center gap-1.5">
              <Gauge className="w-3 h-3" />{" "}
              {tx("recurringTab.minThrottle", { throttle_per_minute: c.throttle_per_minute })}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/* --------------------- Drip templates tab --------------------- */

function DripTab() {
  const { t: tx } = useTranslation("booking");
  const create = useCreateDripFromPreset();
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
      {DRIP_PRESETS.map((p) => {
        const Icon = PRESET_ICONS[p.id];
        return (
          <div
            key={p.id}
            className="rounded-control border border-[var(--hairline)] bg-[var(--bg-layer-2)] p-4 flex flex-col gap-3"
          >
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-full bg-[var(--brand-soft)] text-primary flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4" />
              </div>
              <div className="flex-1">
                <div className="font-medium">{p.label}</div>
                <div className="text-xs text-muted-foreground mt-0.5">{p.description}</div>
              </div>
            </div>
            <div className="text-xs text-muted-foreground space-y-1">
              {p.steps.map((s, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Sparkles className="w-3 h-3 shrink-0" />
                  <span className="truncate">
                    +{s.delayHours}h · {s.name}
                  </span>
                </div>
              ))}
            </div>
            <Button
              size="sm"
              disabled={create.isPending}
              onClick={() =>
                create.mutate(
                  { preset: p.id },
                  {
                    onSuccess: () => toast.success(`${p.label} created`),
                    onError: (e) => toast.error((e as Error).message),
                  },
                )
              }
              className="mt-auto h-9 rounded-full"
            >
              {create.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              {tx("dripTab.createSequence")}
            </Button>
          </div>
        );
      })}
    </div>
  );
}

/* --------------------- Queue tab --------------------- */

function QueueTab() {
  const { t: tx } = useTranslation("booking");
  const { data, isLoading } = useQueueHealth();
  const fmtZoned = useZonedDateFormatter();
  const stats = [
    { label: "Pending", value: data?.pending ?? 0, icon: Clock, tone: "amber" },
    { label: "Processing", value: data?.processing ?? 0, icon: Loader2, tone: "brand" },
    { label: "Sent", value: data?.sent ?? 0, icon: CheckCircle2, tone: "emerald" },
    { label: "Failed", value: data?.failed ?? 0, icon: AlertTriangle, tone: "rose" },
    { label: "Skipped", value: data?.skipped ?? 0, icon: X, tone: "neutral" },
  ] as const;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <KpiTile
              key={s.label}
              label={s.label}
              value={isLoading ? "" : s.value.toLocaleString()}
              icon={<Icon className="w-4 h-4" />}
              tone={s.tone}
            />
          );
        })}
      </div>
      <div className="rounded-control border border-[var(--hairline)] bg-[var(--bg-layer-2)] p-4 text-base">
        <div className="flex items-center gap-2 font-medium mb-2">
          <Activity className="w-4 h-4" /> {tx("queueTab.dispatcher")}
        </div>
        <div className="text-xs text-muted-foreground space-y-1">
          <div>{tx("queueTab.queueIsDrainedEveryMinute")}</div>
          {data?.oldestPending && (
            <div>
              {tx("queueTab.oldestPendingJob")}{" "}
              <span className="font-mono">
                {fmtZoned(new Date(data.oldestPending), {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* --------------------- Schedule dialog --------------------- */

function ScheduleDialog({
  campaignId,
  onClose,
}: {
  campaignId: string | null;
  onClose: () => void;
}) {
  const { t: tx } = useTranslation("booking");
  const { data: campaigns } = useAllCampaigns();
  const schedule = useScheduleCampaign();

  const [selectedId, setSelectedId] = useState(campaignId ?? "");
  const [scheduledAt, setScheduledAt] = useState(() =>
    toLocalDateTimeString(new Date(Date.now() + 60 * 60 * 1000)),
  );
  const [timezone, setTimezone] = useState(
    Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  );
  const [throttle, setThrottle] = useState(60);
  const [respectHours, setRespectHours] = useState(true);
  const [startHour, setStartHour] = useState(9);
  const [endHour, setEndHour] = useState(18);
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [isRecurring, setIsRecurring] = useState(false);
  const [freq, setFreq] = useState<"DAILY" | "WEEKLY" | "MONTHLY">("WEEKLY");
  const [interval, setInterval] = useState(1);

  const draftCampaigns = useMemo(
    () => (campaigns ?? []).filter((c: any) => c.status !== "completed"),
    [campaigns],
  );

  const submit = () => {
    if (!selectedId) {
      toast.error(tx("scheduleDialog.toastSelectACampaign"));
      return;
    }
    schedule.mutate(
      {
        campaignId: selectedId,
        scheduledAt: new Date(scheduledAt).toISOString(),
        timezone,
        throttlePerMinute: throttle,
        sendWindow: respectHours ? { startHour, endHour, days, respect: true } : null,
        isRecurring,
        recurrenceRule: isRecurring ? { freq, interval } : null,
      },
      {
        onSuccess: () => {
          toast.success(tx("scheduleDialog.toastCampaignScheduled"));
          onClose();
        },
        onError: (e) => toast.error((e as Error).message),
      },
    );
  };

  const DAY_LABELS = ["S", "M", "T", "W", "T", "F", "S"];

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{tx("scheduleDialog.scheduleCampaign")}</DialogTitle>
          <DialogDescription>
            {tx("scheduleDialog.deliveryUsesQueueProcessingWith")}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Field label={tx("scheduleDialog.campaign")}>
            <SelectMenu
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="w-full"
            >
              <option value="">{tx("scheduleDialog.toastSelectACampaign")}</option>
              {draftCampaigns.map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.status}
                </option>
              ))}
            </SelectMenu>
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label={tx("scheduleDialog.sendAt")}>
              <DateTimePicker
                value={fromLocalDateTimeString(scheduledAt)}
                onChange={(d) => setScheduledAt(toLocalDateTimeString(d))}
              />
            </Field>
            <Field label={tx("scheduleDialog.timezone")}>
              <Input value={timezone} onChange={(e) => setTimezone(e.target.value)} />
            </Field>
          </div>

          <Field label={`Rate limit — ${throttle} messages/minute`}>
            <Slider
              aria-label={`Rate limit — ${throttle} messages/minute`}
              min={10}
              max={600}
              step={10}
              value={[throttle]}
              onValueChange={([v]) => {
                if (typeof v === "number") setThrottle(v);
              }}
              className="py-2"
            />
          </Field>

          <div className="rounded-control border border-[var(--hairline)] bg-[var(--bg-layer-2)] p-3 space-y-3">
            <div className="flex items-center gap-2 text-base">
              <Checkbox
                id="respect-business-hours"
                checked={respectHours}
                onCheckedChange={(v) => setRespectHours(v === true)}
              />
              <Label htmlFor="respect-business-hours" className="font-normal">
                {tx("scheduleDialog.respectBusinessHours")}
              </Label>
            </div>
            {respectHours && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <Field label={tx("scheduleDialog.startHour")}>
                    <Input
                      type="number"
                      min={0}
                      max={23}
                      value={startHour}
                      onChange={(e) => setStartHour(Number(e.target.value))}
                    />
                  </Field>
                  <Field label={tx("scheduleDialog.endHour")}>
                    <Input
                      type="number"
                      min={1}
                      max={24}
                      value={endHour}
                      onChange={(e) => setEndHour(Number(e.target.value))}
                    />
                  </Field>
                </div>
                <div className="flex items-center gap-1">
                  {DAY_LABELS.map((d, i) => {
                    const active = days.includes(i);
                    return (
                      <FilterChip
                        key={i}
                        active={active}
                        variant="solid"
                        onClick={() =>
                          setDays((prev) =>
                            prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i].sort(),
                          )
                        }
                        className="w-8 justify-center px-0"
                      >
                        {d}
                      </FilterChip>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          <div className="rounded-control border border-[var(--hairline)] bg-[var(--bg-layer-2)] p-3 space-y-3">
            <div className="flex items-center gap-2 text-base">
              <Checkbox
                id="recurring-campaign"
                checked={isRecurring}
                onCheckedChange={(v) => setIsRecurring(v === true)}
              />
              <Label htmlFor="recurring-campaign" className="font-normal">
                {tx("scheduleDialog.recurringCampaign")}
              </Label>
            </div>
            {isRecurring && (
              <div className="grid grid-cols-2 gap-3">
                <Field label={tx("scheduleDialog.frequency")}>
                  <SelectMenu
                    value={freq}
                    onChange={(e) => setFreq(e.target.value as "DAILY" | "WEEKLY" | "MONTHLY")}
                    className="w-full"
                  >
                    <option value="DAILY">{tx("scheduleDialog.daily")}</option>
                    <option value="WEEKLY">{tx("scheduleDialog.weekly")}</option>
                    <option value="MONTHLY">{tx("scheduleDialog.monthly")}</option>
                  </SelectMenu>
                </Field>
                <Field label={tx("scheduleDialog.every")}>
                  <Input
                    type="number"
                    min={1}
                    max={30}
                    value={interval}
                    onChange={(e) => setInterval(Number(e.target.value))}
                  />
                </Field>
              </div>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" className="rounded-full" onClick={onClose}>
            {tx("scheduleDialog.cancel")}
          </Button>
          <Button className="rounded-full" onClick={submit} disabled={schedule.isPending}>
            {schedule.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
            {tx("scheduleDialog.schedule")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* --------------------- Bits --------------------- */

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

function StatusPill({ status }: { status: string }) {
  const map: Record<string, "brand" | "success" | "warning" | "neutral" | "danger"> = {
    scheduled: "brand",
    running: "success",
    paused: "warning",
    completed: "neutral",
    failed: "danger",
    draft: "neutral",
  };
  return (
    <Badge variant={map[status] ?? "neutral"} dot>
      {status}
    </Badge>
  );
}

function EmptyState({
  icon: Icon,
  title,
  hint,
  loading,
}: {
  icon?: typeof Calendar;
  title?: string;
  hint?: string;
  loading?: boolean;
}) {
  const { t: tx } = useTranslation("booking");
  if (loading)
    return (
      <div className="rounded-control border border-[var(--hairline)] bg-[var(--bg-layer-2)] p-10 text-center text-base text-muted-foreground">
        {tx("emptyState.loading")}
      </div>
    );
  return (
    <div className="rounded-control border border-[var(--hairline)] bg-[var(--bg-layer-2)]">
      <SharedEmptyState icon={Icon ?? Calendar} title={title ?? ""} description={hint} />
    </div>
  );
}
