/**
 * Handoff timeline panel — shows the transfer history for a conversation.
 * Rendered inside the customer profile / collaboration sidebar.
 */
import type { ComponentType } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowRightLeft, Bot, Hand, ListOrdered, PlayCircle,
  ShieldCheck, Users, XCircle, MoonStar,
} from "lucide-react";
import { useHandoffHistory } from "@/hooks/use-handoff";
import { useWorkspaceMembers, useCurrentWorkspace } from "@/hooks/use-workspace";
import { useDepartments } from "@/hooks/use-handoff";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import type { HandoffEvent } from "@/lib/handoff/handoff.functions";

const KIND_META = {
  transfer_agent:      { icon: ArrowRightLeft, labelKey: "handoff.timeline.kinds.transferAgent",      color: "text-blue-500" },
  transfer_department: { icon: ListOrdered,    labelKey: "handoff.timeline.kinds.transferDepartment", color: "text-blue-500" },
  takeover:            { icon: Hand,           labelKey: "handoff.timeline.kinds.takeover",           color: "text-amber-500" },
  resume_ai:           { icon: PlayCircle,     labelKey: "handoff.timeline.kinds.resumeAi",           color: "text-emerald-500" },
  queue_enter:         { icon: Users,          labelKey: "handoff.timeline.kinds.queueEnter",         color: "text-muted-foreground" },
  queue_leave:         { icon: XCircle,        labelKey: "handoff.timeline.kinds.queueLeave",         color: "text-muted-foreground" },
  queue_assigned:      { icon: ShieldCheck,    labelKey: "handoff.timeline.kinds.queueAssigned",      color: "text-emerald-500" },
  fallback_assigned:   { icon: ShieldCheck,    labelKey: "handoff.timeline.kinds.fallbackAssigned",   color: "text-amber-500" },
  offline_bounced:     { icon: MoonStar,       labelKey: "handoff.timeline.kinds.offlineBounced",     color: "text-muted-foreground" },
} as const satisfies Record<HandoffEvent["kind"], { icon: ComponentType<{ className?: string }>; labelKey: string; color: string }>;

function formatRelativeTime(iso: string, locale: string): string {
  const date = new Date(iso);
  const diffSeconds = Math.round((date.getTime() - Date.now()) / 1000);
  if (!Number.isFinite(diffSeconds)) return "";
  const absSeconds = Math.abs(diffSeconds);
  const rtf = new Intl.RelativeTimeFormat(locale || "en", { numeric: "auto" });
  if (absSeconds < 60) return rtf.format(diffSeconds, "second");
  const diffMinutes = Math.round(diffSeconds / 60);
  if (Math.abs(diffMinutes) < 60) return rtf.format(diffMinutes, "minute");
  const diffHours = Math.round(diffSeconds / 3600);
  if (Math.abs(diffHours) < 24) return rtf.format(diffHours, "hour");
  const diffDays = Math.round(diffSeconds / 86400);
  if (Math.abs(diffDays) < 30) return rtf.format(diffDays, "day");
  const diffMonths = Math.round(diffDays / 30);
  if (Math.abs(diffMonths) < 12) return rtf.format(diffMonths, "month");
  return rtf.format(Math.round(diffDays / 365), "year");
}

export function HandoffTimeline({ conversationId }: { conversationId: string }) {
  const { t, i18n } = useTranslation("inbox");
  const { active } = useCurrentWorkspace();
  const historyQ = useHandoffHistory(conversationId);
  const membersQ = useWorkspaceMembers(active?.id);
  const deptQ = useDepartments();

  const memberName = (id: string | null) =>
    id
      ? (membersQ.data?.find((m) => m.user_id === id)?.display_name ??
          t("handoff.timeline.fallbackSomeone"))
      : null;
  const deptName = (id: string | null) =>
    id
      ? (deptQ.data?.find((d) => d.id === id)?.name ??
          t("handoff.timeline.fallbackDepartment"))
      : null;

  return (
    <div className="layer-2">
      <div className="flex items-center gap-2 px-3 py-2 border-b">
        <Bot className="h-4 w-4 text-muted-foreground" />
        <h3 className="text-md font-semibold">{t("handoff.timeline.title")}</h3>
      </div>
      <ScrollArea className="max-h-72">
        <ol className="p-2 space-y-1">
          {historyQ.isLoading ? (
            <>
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </>
          ) : (historyQ.data ?? []).length === 0 ? (
            <li className="py-6 text-center text-base text-muted-foreground">
              {t("handoff.timeline.empty")}
            </li>
          ) : (
            (historyQ.data ?? []).map((e) => {
              const meta = KIND_META[e.kind];
              const Icon = meta.icon;
              const to = memberName(e.to_user_id) ?? deptName(e.to_department_id);
              const from = memberName(e.from_user_id) ?? deptName(e.from_department_id);
              return (
                <li key={e.id} className="flex gap-3 rounded-control px-2 py-2 hover:bg-muted/50">
                  <Icon className={`h-4 w-4 mt-0.5 shrink-0 ${meta.color}`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-base">
                      <span className="font-medium">{t(meta.labelKey)}</span>
                      {to ? <> → <span className="font-medium">{to}</span></> : null}
                      {from && !to ? <> {t("handoff.timeline.fromActor", { from })}</> : null}
                    </p>
                    {e.reason ? <p className="text-xs text-muted-foreground truncate">{e.reason}</p> : null}
                    {e.note ? <p className="text-xs text-muted-foreground italic mt-0.5">"{e.note}"</p> : null}
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {formatRelativeTime(e.created_at, i18n.language || "en")}
                    </p>
                  </div>
                </li>
              );
            })
          )}
        </ol>
      </ScrollArea>
    </div>
  );
}
