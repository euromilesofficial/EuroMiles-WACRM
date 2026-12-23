import { useNow } from "@/hooks/use-inbox-utils";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Flag,
  Gauge,
  Loader2,
  Shuffle,
  Timer,
  UserCheck,
  UserPlus,
  Users2,
  Wand2,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SegmentedControl } from "@/shared/components/segmented-control";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import type { ConversationRow } from "@/hooks/use-conversations";
import { useWorkspaceMembers, useCurrentWorkspace } from "@/hooks/use-workspace";
import {
  formatCountdown,
  useAgentPerformance,
  useApplySla,
  useAssignConversation,
  useAutoAssign,
  useConversationSla,
  useSetConversationPriority,
  type ConversationPriority,
} from "@/hooks/use-assignment-sla";

/* ---------------------------------- Utils --------------------------------- */

const PRIORITY_META = {
  urgent: {
    labelKey: "sla.priority.urgent",
    badge: "danger",
    dot: "bg-red-500",
  },
  high: {
    labelKey: "sla.priority.high",
    badge: "warning",
    dot: "bg-orange-500",
  },
  normal: {
    labelKey: "sla.priority.normal",
    badge: "info",
    dot: "bg-blue-500",
  },
  low: {
    labelKey: "sla.priority.low",
    badge: "neutral",
    dot: "bg-muted-foreground",
  },
} as const satisfies Record<
  ConversationPriority,
  { labelKey: string; badge: "danger" | "warning" | "info" | "neutral"; dot: string }
>;

function formatCountdownDuration(ms: number, locale: string): string {
  const abs = Math.abs(ms);
  const h = Math.floor(abs / 3_600_000);
  const m = Math.floor((abs % 3_600_000) / 60_000);
  const s = Math.floor((abs % 60_000) / 1000);
  const loc = locale || "en";
  const fmt = (value: number, unit: "hour" | "minute" | "second") =>
    new Intl.NumberFormat(loc, {
      style: "unit",
      unit,
      unitDisplay: "narrow",
    }).format(value);
  if (h > 0) return `${fmt(h, "hour")} ${fmt(m, "minute")}`;
  if (m > 0) return `${fmt(m, "minute")} ${fmt(s, "second")}`;
  return fmt(s, "second");
}

/* --------------------------------- SLA Row -------------------------------- */

function SlaRow({
  icon: Icon,
  label,
  target,
  completedAt,
}: {
  icon: typeof Clock;
  label: string;
  target: string | null | undefined;
  completedAt?: string | null;
}) {
  const { t, i18n } = useTranslation("inbox");
  useNow(); // subscribe to the single shared 1Hz clock
  if (completedAt) {
    return (
      <div className="flex items-center justify-between rounded-control bg-[var(--bg-recessed)] bg-card border px-3 py-2 text-base">
        <div className="flex items-center gap-2 text-muted-foreground">
          <Icon className="h-3.5 w-3.5" />
          <span>{label}</span>
        </div>
        <span className="flex items-center gap-1 text-emerald-600 text-xs font-medium">
          <CheckCircle2 className="h-3.5 w-3.5" /> {t("sla.status.met")}
        </span>
      </div>
    );
  }
  if (!target) {
    return (
      <div className="flex items-center justify-between rounded-control bg-[var(--bg-recessed)] bg-card border px-3 py-2 text-base">
        <div className="flex items-center gap-2 text-muted-foreground">
          <Icon className="h-3.5 w-3.5" />
          <span>{label}</span>
        </div>
        <span className="text-xs text-muted-foreground">{t("sla.status.noTarget")}</span>
      </div>
    );
  }
  const c = formatCountdown(target);
  const duration = formatCountdownDuration(c.ms, i18n.language || "en");
  const countdownLabel = c.overdue
    ? t("sla.countdown.overdue", { duration })
    : t("sla.countdown.left", { duration });
  return (
    <div
      className={cn(
        "flex items-center justify-between rounded-control border px-3 py-2 text-base transition-colors",
        c.overdue
          ? "border-red-500/30 bg-red-500/10"
          : "border-transparent bg-[var(--bg-recessed)] bg-card border",
      )}
    >
      <div className="flex items-center gap-2">
        <Icon className={cn("h-3.5 w-3.5", c.overdue ? "text-red-600" : "text-muted-foreground")} />
        <span className={c.overdue ? "text-red-700 font-medium" : ""}>{label}</span>
      </div>
      <span
        className={cn(
          "font-mono text-xs ",
          c.overdue ? "text-red-600 font-semibold" : "text-foreground",
        )}
      >
        {countdownLabel}
      </span>
    </div>
  );
}

/* ------------------------------- Main panel ------------------------------- */

type AssignmentSlaPanelProps = {
  conversation: ConversationRow;
  onClose?: () => void;
};

export function AssignmentSlaPanel({ conversation, onClose }: AssignmentSlaPanelProps) {
  const { t } = useTranslation("inbox");
  const { active: workspace } = useCurrentWorkspace();
  const { data: members = [] } = useWorkspaceMembers(workspace?.id);
  const { data: sla } = useConversationSla(conversation.id);
  const { data: performance = [] } = useAgentPerformance();

  const formatZoned = useZonedDateFormatter();
  const assign = useAssignConversation();
  const autoAssign = useAutoAssign();
  const setPriority = useSetConversationPriority();
  const applySla = useApplySla();

  const priority = (conversation.priority ?? "normal") as ConversationPriority;
  const meta = PRIORITY_META[priority];

  return (
    <div className="w-full min-w-0 shrink-0 border-l border-border bg-background flex flex-col min-h-0">
      <div className="px-4 py-3 border-b border-border">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Gauge className="h-4 w-4 text-primary" />
              <h3 className="text-md font-semibold">{t("sla.title")}</h3>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">{t("sla.subtitle")}</p>
          </div>
          {onClose && (
            <Button
              type="button"
              variant="close"
              size="iconXS"
              className="shrink-0"
              onClick={onClose}
              aria-label={t("sla.closeAria")}
              title={t("sla.closeTitle")}
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      <Tabs defaultValue="ownership" className="flex-1 flex flex-col min-h-0">
        <TabsList className="mx-3 mt-3 grid grid-cols-3">
          <TabsTrigger value="ownership" className="text-xs">
            {t("sla.tabs.ownership")}
          </TabsTrigger>
          <TabsTrigger value="sla" className="text-xs">
            {t("sla.tabs.sla")}
          </TabsTrigger>
          <TabsTrigger value="team" className="text-xs">
            {t("sla.tabs.team")}
          </TabsTrigger>
        </TabsList>

        {/* ------------------------------ OWNERSHIP ------------------------------ */}
        <TabsContent value="ownership" className="flex-1 min-h-0 m-0">
          <ScrollArea className="h-full">
            <div className="p-4 space-y-4">
              <section className="space-y-2">
                <div className="flex items-center gap-2 font-medium text-muted-foreground uppercase text-[11px]">
                  <UserCheck className="h-3.5 w-3.5" /> {t("sla.assignedAgent")}
                </div>
                <Select
                  value={conversation.assigned_to ?? "unassigned"}
                  onValueChange={(v) =>
                    assign.mutate({
                      conversationId: conversation.id,
                      userId: v === "unassigned" ? null : v,
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t("sla.unassigned")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unassigned">{t("sla.unassigned")}</SelectItem>
                    {members.map((m) => (
                      <SelectItem key={m.user_id} value={m.user_id}>
                        <div className="flex items-center gap-2">
                          <Avatar className="h-5 w-5">
                            <AvatarImage src={m.avatar_url ?? undefined} />
                            <AvatarFallback className="text-xs">
                              {(m.display_name ?? m.email ?? "?").slice(0, 1)}
                            </AvatarFallback>
                          </Avatar>
                          <span>{m.display_name ?? m.email ?? t("sla.unnamed")}</span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    className="flex-1"
                    disabled={autoAssign.isPending}
                    onClick={() => autoAssign.mutate(conversation.id)}
                  >
                    {autoAssign.isPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Shuffle className="h-3.5 w-3.5" />
                    )}
                    {t("sla.autoAssign")}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1"
                    onClick={() =>
                      assign.mutate({
                        conversationId: conversation.id,
                        userId: null,
                      })
                    }
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    {t("sla.queue")}
                  </Button>
                </div>
              </section>

              <Separator />

              <section className="space-y-2">
                <div className="flex items-center gap-2 font-medium text-muted-foreground uppercase text-[11px]">
                  <Flag className="h-3.5 w-3.5" /> {t("sla.priorityLabel")}
                </div>
                <SegmentedControl<ConversationPriority>
                  ariaLabel={t("sla.priorityAria")}
                  size="sm"
                  fullWidth
                  value={priority}
                  onChange={(p) =>
                    setPriority.mutate({
                      conversationId: conversation.id,
                      priority: p,
                    })
                  }
                  options={(["low", "normal", "high", "urgent"] as ConversationPriority[]).map(
                    (p) => ({
                      value: p,
                      label: t(PRIORITY_META[p].labelKey),
                      icon: (
                        <span className={cn("h-1.5 w-1.5 rounded-full", PRIORITY_META[p].dot)} />
                      ),
                    }),
                  )}
                />
                <Badge variant={meta.badge} dot>
                  {t("sla.currentPriority", { priority: t(meta.labelKey) })}
                </Badge>
              </section>
            </div>
          </ScrollArea>
        </TabsContent>

        {/* --------------------------------- SLA --------------------------------- */}
        <TabsContent value="sla" className="flex-1 min-h-0 m-0">
          <ScrollArea className="h-full">
            <div className="p-4 space-y-3">
              {!sla ? (
                <div className="rounded-control border border-dashed border-border p-4 text-center">
                  <Timer className="h-6 w-6 mx-auto text-muted-foreground mb-2" />
                  <p className="text-base font-semibold">{t("sla.noSlaTitle")}</p>
                  <p className="text-xs text-muted-foreground mt-1">{t("sla.noSlaDescription")}</p>
                  <Button
                    size="sm"
                    className="mt-3"
                    disabled={applySla.isPending}
                    onClick={() => applySla.mutate(conversation.id)}
                  >
                    {applySla.isPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Wand2 className="h-3.5 w-3.5" />
                    )}
                    {t("sla.applySla")}
                  </Button>
                </div>
              ) : (
                <>
                  <div className="rounded-control bg-[var(--bg-recessed)] bg-card border px-3 py-2">
                    <div className="text-muted-foreground uppercase text-[11px]">
                      {t("sla.started")}
                    </div>
                    <div className="text-xs font-medium mt-0.5">
                      {formatZoned(new Date(sla.started_at), {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </div>
                  </div>

                  <SlaRow
                    icon={Clock}
                    label={t("sla.metrics.firstResponse")}
                    target={sla.first_response_due_at}
                    completedAt={sla.first_response_at}
                  />
                  <SlaRow
                    icon={Timer}
                    label={t("sla.metrics.nextResponse")}
                    target={sla.next_response_due_at}
                  />
                  <SlaRow
                    icon={CheckCircle2}
                    label={t("sla.metrics.resolution")}
                    target={sla.resolution_due_at}
                    completedAt={sla.is_paused && !sla.resolution_due_at ? sla.paused_at : null}
                  />

                  {(sla.first_response_breached_at ||
                    sla.response_breached_at ||
                    sla.resolution_breached_at) && (
                    <div className="flex items-start gap-2 rounded-control border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-700">
                      <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                      <div>
                        <div className="text-base font-semibold">{t("sla.breachedTitle")}</div>
                        <div className="text-red-600/80">{t("sla.breachedDescription")}</div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </ScrollArea>
        </TabsContent>

        {/* -------------------------------- TEAM --------------------------------- */}
        <TabsContent value="team" className="flex-1 min-h-0 m-0">
          <ScrollArea className="h-full">
            <div className="p-4 space-y-2">
              <div className="flex items-center gap-2 font-medium text-muted-foreground uppercase text-[11px]">
                <Users2 className="h-3.5 w-3.5" /> {t("sla.agentLoad")}
              </div>
              {performance
                .slice()
                .sort((a, b) => a.open_count - b.open_count)
                .map((a) => (
                  <div key={a.user_id} className="layer-2 flex items-center gap-2 px-2.5 py-2">
                    <Avatar className="h-7 w-7">
                      <AvatarImage src={a.avatar_url ?? undefined} />
                      <AvatarFallback className="text-xs">
                        {(a.display_name ?? "?").slice(0, 1)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="text-base font-medium truncate">
                        {a.display_name ?? t("sla.unnamed")}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {t("sla.agentStats", { open: a.open_count, resolved: a.resolved_today })}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-xs"
                      onClick={() =>
                        assign.mutate({
                          conversationId: conversation.id,
                          userId: a.user_id,
                        })
                      }
                    >
                      {t("sla.assign")}
                    </Button>
                  </div>
                ))}
              {performance.length === 0 && (
                <p className="text-xs text-muted-foreground text-center py-4">
                  {t("sla.noMembers")}
                </p>
              )}
            </div>
          </ScrollArea>
        </TabsContent>
      </Tabs>
    </div>
  );
}
