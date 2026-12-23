import { useMemo, useState } from "react";
import { FiltersPopover } from "@/components/ui/filters-popover";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  MessageSquare,
  Phone,
  Mail,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  ChevronDown,
  ArrowUpRight,
  ArrowDownLeft,
  AlarmClock,
  Sparkles,
  Activity,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { cn } from "@/lib/utils";
import { sbAny } from "@/lib/supabase/untyped";
import { useZonedDateFormatter } from "@/hooks/use-timezone";

/* eslint-disable @typescript-eslint/no-explicit-any */
const db = supabase as any;

type Kind = "message" | "call" | "email" | "meeting" | "task" | "followup";

type Event = {
  id: string;
  kind: Kind;
  at: string; // sort timestamp (ISO)
  isFuture: boolean; // scheduled / due in the future
  title: string;
  subtitle?: string;
  meta?: string;
  status?: string;
  direction?: "in" | "out";
  href?: { to: string; params?: Record<string, string> };
};

const META = {
  message: {
    labelKey: "customerTimeline.kinds.message",
    icon: MessageSquare,
    color: "bg-sky-500/15 text-sky-600",
  },
  call: {
    labelKey: "customerTimeline.kinds.call",
    icon: Phone,
    color: "bg-emerald-500/15 text-emerald-600",
  },
  email: {
    labelKey: "customerTimeline.kinds.email",
    icon: Mail,
    color: "bg-cyan-500/15 text-cyan-600",
  },
  meeting: {
    labelKey: "customerTimeline.kinds.meeting",
    icon: Calendar,
    color: "bg-violet-500/15 text-violet-600",
  },
  task: {
    labelKey: "customerTimeline.kinds.task",
    icon: CheckCircle2,
    color: "bg-orange-500/15 text-orange-600",
  },
  followup: {
    labelKey: "customerTimeline.kinds.followup",
    icon: AlarmClock,
    color: "bg-amber-500/15 text-amber-600",
  },
} as const satisfies Record<Kind, { labelKey: string; icon: any; color: string }>;
const ALL: Kind[] = ["message", "call", "email", "meeting", "task", "followup"];

const PRIORITY_KEYS = {
  low: "customerTimeline.priorities.low",
  normal: "customerTimeline.priorities.normal",
  medium: "customerTimeline.priorities.medium",
  high: "customerTimeline.priorities.high",
  urgent: "customerTimeline.priorities.urgent",
} as const;

const STATUS_KEYS = {
  open: "customerTimeline.statuses.open",
  in_progress: "customerTimeline.statuses.inProgress",
  completed: "customerTimeline.statuses.completed",
  cancelled: "customerTimeline.statuses.cancelled",
  done: "customerTimeline.statuses.done",
  sent: "customerTimeline.statuses.sent",
  delivered: "customerTimeline.statuses.delivered",
  read: "customerTimeline.statuses.read",
  failed: "customerTimeline.statuses.failed",
  pending: "customerTimeline.statuses.pending",
  scheduled: "customerTimeline.statuses.scheduled",
} as const;

function lookupKey<T extends Record<string, string>>(map: T, key: string): T[keyof T] | null {
  return Object.prototype.hasOwnProperty.call(map, key) ? map[key as keyof T] : null;
}

export function CustomerActivityTimeline({ customerId }: { customerId: string }) {
  const { t, i18n } = useTranslation("crm");
  const locale = i18n.language || "en";
  const [enabled, setEnabled] = useState<Set<Kind>>(new Set(ALL));

  const messagesQ = useQuery({
    queryKey: ["cust-tl-messages", customerId],
    queryFn: async () => {
      const conv = await sbAny(db).from("conversations").select("id").eq("contact_id", customerId);
      const ids = (conv.data ?? []).map((c: any) => c.id);
      if (!ids.length) return [];
      const { data } = await sbAny(db)
        .from("messages")
        .select("id, conversation_id, direction, body, message_type, status, created_at, provider")
        .in("conversation_id", ids)
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(200);
      return data ?? [];
    },
  });

  const salesQ = useQuery({
    queryKey: ["cust-tl-sales", customerId],
    queryFn: async () => {
      const { data } = await sbAny(db)
        .from("sales_activities")
        .select(
          "id, type, title, description, start_at, end_at, status, outcome, reminder_at, completed_at, created_at",
        )
        .in("entity_type", ["contact", "customer"])
        .eq("entity_id", customerId)
        .is("deleted_at", null)
        .order("start_at", { ascending: false, nullsFirst: false })
        .limit(200);
      return data ?? [];
    },
  });

  const tasksQ = useQuery({
    queryKey: ["cust-tl-tasks", customerId],
    queryFn: async () => {
      const { data } = await sbAny(db)
        .from("tasks")
        .select("id, title, status, priority, due_at, reminder_at, completed_at, created_at")
        .in("entity_type", ["contact", "customer"])
        .eq("entity_id", customerId)
        .is("deleted_at", null)
        .order("due_at", { ascending: true, nullsFirst: false })
        .limit(200);
      return data ?? [];
    },
  });

  const events = useMemo<Event[]>(() => {
    const now = Date.now();
    const out: Event[] = [];
    const tr = t as TFunction<"crm">;

    for (const m of messagesQ.data ?? []) {
      const statusKey = m.status ? lookupKey(STATUS_KEYS, String(m.status)) : null;
      const statusText = statusKey ? tr(statusKey) : (m.status ?? "");
      out.push({
        id: `msg-${m.id}`,
        kind: "message",
        at: m.created_at,
        isFuture: false,
        title:
          m.body?.slice(0, 140) || `${m.message_type ?? tr("customerTimeline.fallbacks.message")}`,
        subtitle: `${m.provider ?? "whatsapp"} · ${statusText}`,
        direction: m.direction === "outbound" ? "out" : "in",
        status: m.status,
      });
    }

    for (const a of salesQ.data ?? []) {
      const kind: Kind =
        a.type === "call"
          ? "call"
          : a.type === "email"
            ? "email"
            : a.type === "meeting"
              ? "meeting"
              : "task";
      const at = a.start_at ?? a.reminder_at ?? a.created_at;
      const isFuture = !a.completed_at && at && new Date(at).getTime() > now;
      const kindLabel = tr(META[kind].labelKey);
      const statusKey = a.status ? lookupKey(STATUS_KEYS, String(a.status)) : null;
      const statusText = statusKey ? tr(statusKey) : a.status;
      out.push({
        id: `sa-${a.id}`,
        kind,
        at,
        isFuture: !!isFuture,
        title: a.title || kindLabel,
        subtitle: a.description || undefined,
        meta: [statusText, a.outcome].filter(Boolean).join(" · ") || undefined,
        status: a.completed_at ? "completed" : a.status,
      });
      if (a.reminder_at && !a.completed_at && new Date(a.reminder_at).getTime() > now) {
        out.push({
          id: `sa-rem-${a.id}`,
          kind: "followup",
          at: a.reminder_at,
          isFuture: true,
          title: tr("customerTimeline.reminderTitle", { title: a.title || kindLabel }),
          subtitle: tr("customerTimeline.followupSubtitle", {
            kind: kindLabel.toLocaleLowerCase(locale),
          }),
        });
      }
    }

    for (const task of tasksQ.data ?? []) {
      const at = task.due_at ?? task.reminder_at ?? task.created_at;
      const isFuture = !task.completed_at && !!task.due_at && new Date(task.due_at).getTime() > now;
      const priorityKey = task.priority ? lookupKey(PRIORITY_KEYS, String(task.priority)) : null;
      const priorityText = priorityKey ? tr(priorityKey) : task.priority;
      const statusKey = task.status ? lookupKey(STATUS_KEYS, String(task.status)) : null;
      out.push({
        id: `task-${task.id}`,
        kind: task.completed_at ? "task" : isFuture ? "followup" : "task",
        at,
        isFuture,
        title: task.title,
        subtitle: task.priority
          ? tr("customerTimeline.priorityLabel", { priority: priorityText })
          : undefined,
        meta: statusKey ? tr(statusKey) : task.status,
        status: task.completed_at ? "completed" : task.status,
      });
    }

    return out.filter((e) => e.at).sort((a, b) => (a.at < b.at ? 1 : -1));
  }, [messagesQ.data, salesQ.data, tasksQ.data, t, locale]);

  const filtered = useMemo(() => events.filter((e) => enabled.has(e.kind)), [events, enabled]);

  const upcoming = useMemo(() => {
    return events
      .filter((e) => e.isFuture)
      .sort((a, b) => (a.at < b.at ? -1 : 1))
      .slice(0, 5);
  }, [events]);

  const formatZonedDate = useZonedDateFormatter();
  const grouped = useMemo(() => groupByDay(filtered, formatZonedDate), [filtered, formatZonedDate]);
  const isLoading = messagesQ.isLoading || salesQ.isLoading || tasksQ.isLoading;

  return (
    <div className="layer-2 overflow-hidden">
      <div className="p-4 border-b border-border flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-2 mr-auto">
          <Activity className="w-4 h-4 text-muted-foreground" />
          <h3 className="font-semibold text-base">{t("customerTimeline.title")}</h3>
          <Badge variant="outline" className="text-xs">
            {events.length}
          </Badge>
        </div>
        <FiltersPopover
          count={ALL.length - enabled.size}
          onClear={() => setEnabled(new Set(ALL))}
          label={t("customerTimeline.filter")}
          clearLabel={t("customerTimeline.showAll", { defaultValue: "Show all" })}
          className="w-80"
        >
          <div className="flex items-center justify-between">
            <span className="font-medium uppercase text-[11px] text-muted-foreground">
              {t("customerTimeline.eventTypes")}
            </span>
            <button
              type="button"
              className="text-xs text-muted-foreground hover:text-foreground"
              onClick={() => setEnabled(new Set())}
            >
              {t("customerTimeline.hideAll", { defaultValue: "Hide all" })}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {ALL.map((k) => {
              const meta = META[k];
              const KIcon = meta.icon;
              const on = enabled.has(k);
              return (
                <button
                  key={k}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    setEnabled((cur) => {
                      const n = new Set(cur);
                      if (on) n.delete(k);
                      else n.add(k);
                      return n;
                    })
                  }
                  className={cn(
                    "control-focus flex items-center gap-2 rounded-full border px-2.5 py-1.5 text-left text-xs font-medium transition-colors",
                    on
                      ? "border-transparent " + meta.color
                      : "border-border bg-background text-muted-foreground hover:text-foreground",
                  )}
                >
                  <KIcon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{t(meta.labelKey)}</span>
                </button>
              );
            })}
          </div>
        </FiltersPopover>
      </div>

      {upcoming.length > 0 && (
        <div className="p-4 border-b border-border bg-amber-500/5 space-y-2">
          <div className="flex items-center gap-1.5 font-medium text-amber-500 uppercase text-[11px]">
            <AlarmClock className="w-3 h-3" /> {t("customerTimeline.upcomingFollowups")}
          </div>
          <ul className="space-y-1.5">
            {upcoming.map((e) => {
              const Icon = META[e.kind].icon;
              return (
                <li key={e.id} className="flex items-center gap-2 text-xs">
                  <span
                    className={cn(
                      "w-6 h-6 rounded-full grid place-items-center shrink-0",
                      META[e.kind].color,
                    )}
                  >
                    <Icon className="w-3 h-3" />
                  </span>
                  <span className="flex-1 min-w-0 truncate">{e.title}</span>
                  <Badge variant="outline" className="text-xs">
                    {fmtRelative(e.at, locale)}
                  </Badge>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="relative">
        {isLoading && (
          <div className="p-6 text-xs text-muted-foreground">{t("customerTimeline.loading")}</div>
        )}
        {!isLoading && filtered.length === 0 && (
          <div className="p-8 text-center text-base text-muted-foreground">
            <Sparkles className="w-8 h-8 mx-auto mb-2 opacity-40" />
            {t("customerTimeline.empty")}
          </div>
        )}
        {grouped.map(([day, items]) => (
          <div key={day}>
            <div className="sticky top-0 z-10 bg-surface/95 backdrop-blur px-4 py-1.5 text-xs font-medium  text-muted-foreground border-b border-border">
              {day}
            </div>
            <ol className="relative">
              <div className="absolute bottom-6 left-[27px] top-6 w-px bg-border" aria-hidden />
              {items.map((e) => (
                <EventNode key={e.id} e={e} formatZonedDate={formatZonedDate} />
              ))}
            </ol>
          </div>
        ))}
      </div>
    </div>
  );
}

function EventNode({
  e,
  formatZonedDate,
}: {
  e: Event;
  formatZonedDate: (date: Date | string | number, options: Intl.DateTimeFormatOptions) => string;
}) {
  const { t } = useTranslation("crm");
  const meta = META[e.kind];
  const Icon = meta.icon;
  const [expanded, setExpanded] = useState(false);
  const toggle = () => setExpanded((v) => !v);
  return (
    <li className="relative py-1 pl-12 pr-3">
      {/* Solid disc under the tinted one so the connector line never shows through. */}
      <span className="absolute left-[15px] top-3.5 z-10 h-6 w-6 rounded-full bg-surface ring-4 ring-surface">
        <span
          className={cn(
            "grid h-full w-full place-items-center rounded-full ring-1 ring-inset ring-current/25",
            meta.color,
          )}
        >
          <Icon className="h-3 w-3" />
        </span>
      </span>
      <div
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
        onClick={toggle}
        onKeyDown={(ev) => {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            toggle();
          }
        }}
        className="group control-focus -ml-2 flex cursor-pointer items-start gap-2 rounded-xl px-2 py-1.5 text-base transition-colors hover:bg-muted/60"
      >
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-1.5 leading-tight">
            {e.kind === "message" &&
              e.direction &&
              (e.direction === "out" ? (
                <ArrowUpRight className="h-3 w-3 shrink-0 text-emerald-500" />
              ) : (
                <ArrowDownLeft className="h-3 w-3 shrink-0 text-sky-500" />
              ))}
            <span
              className={cn(
                "font-medium",
                expanded ? "whitespace-pre-wrap break-words" : "truncate",
              )}
            >
              {e.title}
            </span>
            {e.isFuture && (
              <Badge variant="warning" className="text-xs">
                {t("customerTimeline.badges.upcoming")}
              </Badge>
            )}
            {e.status === "completed" && (
              <Badge variant="outline" className="text-xs">
                {t("customerTimeline.badges.done")}
              </Badge>
            )}
          </p>
          {e.subtitle && (
            <p
              className={cn(
                "mt-0.5 text-xs text-muted-foreground",
                expanded ? "whitespace-pre-wrap break-words" : "truncate",
              )}
            >
              {e.subtitle}
            </p>
          )}
          <p className="mt-1 text-xs text-muted-foreground">
            <Clock className="-mt-0.5 mr-1 inline h-3 w-3" />
            {formatZonedDate(e.at, {
              hour: "numeric",
              minute: "2-digit",
              month: "short",
              day: "numeric",
            })}{" "}
            · {t(meta.labelKey)}
            {e.meta ? ` · ${e.meta}` : ""}
          </p>
          {expanded && e.href && (
            <Link
              to={e.href.to}
              params={e.href.params}
              onClick={(ev) => ev.stopPropagation()}
              className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              {t("customerTimeline.open", { defaultValue: "Open" })}
              <ExternalLink className="h-3 w-3" />
            </Link>
          )}
        </div>
        <ChevronDown
          className={cn(
            "mt-1 h-4 w-4 shrink-0 text-muted-foreground opacity-0 transition-all group-hover:opacity-70 group-focus-visible:opacity-70",
            expanded && "rotate-180 opacity-70",
          )}
          aria-hidden
        />
      </div>
    </li>
  );
}

/* ------------------------------- Helpers ------------------------------- */

function groupByDay(
  items: Event[],
  formatZonedDate: (date: Date | string | number, options: Intl.DateTimeFormatOptions) => string,
): [string, Event[]][] {
  const map = new Map<string, Event[]>();
  for (const it of items) {
    const key = formatZonedDate(it.at, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(it);
  }
  return Array.from(map.entries());
}

function fmtRelative(iso: string, locale: string): string {
  const diff = new Date(iso).getTime() - Date.now();
  const abs = Math.abs(diff);
  const mins = Math.round(abs / 60000);
  const hrs = Math.round(mins / 60);
  const days = Math.round(hrs / 24);
  const rtf = new Intl.RelativeTimeFormat(locale || "en", { numeric: "auto", style: "narrow" });
  if (mins < 60) return rtf.format(Math.round(diff / 60000), "minute");
  if (hrs < 24) return rtf.format(Math.round(diff / 3600000), "hour");
  return rtf.format(Math.round(diff / 86400000) || (diff >= 0 ? days : -days), "day");
}
