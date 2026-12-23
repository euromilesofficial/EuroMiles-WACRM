import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { MessageSquare, Clock, Timer, Activity } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { sbAny } from "@/lib/supabase/untyped";

/* eslint-disable @typescript-eslint/no-explicit-any */
const db = supabase as any;

type Msg = {
  id: string;
  conversation_id: string;
  direction: "inbound" | "outbound" | string;
  created_at: string;
};
type Conv = { id: string; status: string | null; last_message_at: string | null };

const STATUS_COLORS: Record<string, string> = {
  open: "bg-(--brand-soft) text-emerald-500 border-emerald-500/30",
  pending: "bg-amber-500/10 text-amber-500 border-amber-500/30",
  on_hold: "bg-slate-500/10 text-slate-400 border-slate-500/30",
  resolved: "bg-sky-500/10 text-sky-500 border-sky-500/30",
  closed: "bg-muted text-muted-foreground",
};

const STATUS_KEYS = {
  open: "engagementMetrics.statuses.open",
  pending: "engagementMetrics.statuses.pending",
  on_hold: "engagementMetrics.statuses.onHold",
  resolved: "engagementMetrics.statuses.resolved",
  closed: "engagementMetrics.statuses.closed",
  unknown: "engagementMetrics.statuses.unknown",
} as const;

function statusLabelKey(s: string): (typeof STATUS_KEYS)[keyof typeof STATUS_KEYS] | null {
  return Object.prototype.hasOwnProperty.call(STATUS_KEYS, s)
    ? STATUS_KEYS[s as keyof typeof STATUS_KEYS]
    : null;
}

export function EngagementMetrics({ customerId }: { customerId: string }) {
  const { t, i18n } = useTranslation(["crm", "common"]);
  const locale = i18n.language || "en";
  const nf = new Intl.NumberFormat(locale);
  const dtf = new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" });

  const q = useQuery({
    queryKey: ["engagement-metrics", customerId],
    enabled: !!customerId,
    queryFn: async () => {
      const conv = await sbAny(db)
        .from("conversations")
        .select("id, status, last_message_at")
        .eq("contact_id", customerId);
      const conversations: Conv[] = conv.data ?? [];
      const ids = conversations.map((c) => c.id);
      let messages: Msg[] = [];
      if (ids.length) {
        const { data } = await sbAny(db)
          .from("messages")
          .select("id, conversation_id, direction, created_at")
          .in("conversation_id", ids)
          .is("deleted_at", null)
          .order("created_at", { ascending: true })
          .limit(2000);
        messages = data ?? [];
      }
      return { conversations, messages };
    },
  });

  const metrics = useMemo(() => {
    const conversations = q.data?.conversations ?? [];
    const messages = q.data?.messages ?? [];

    // Last contact = latest message timestamp
    const lastMsg = messages.length ? messages[messages.length - 1].created_at : null;
    const lastContact =
      lastMsg ??
      conversations
        .map((c) => c.last_message_at)
        .filter(Boolean)
        .sort()
        .slice(-1)[0] ??
      null;

    // Average first-response time: time from inbound → next outbound within same conversation
    const byConv = new Map<string, Msg[]>();
    for (const m of messages) {
      if (!byConv.has(m.conversation_id)) byConv.set(m.conversation_id, []);
      byConv.get(m.conversation_id)!.push(m);
    }
    const gaps: number[] = [];
    for (const arr of byConv.values()) {
      for (let i = 0; i < arr.length - 1; i++) {
        if (arr[i].direction === "inbound" && arr[i + 1].direction === "outbound") {
          gaps.push(
            new Date(arr[i + 1].created_at).getTime() - new Date(arr[i].created_at).getTime(),
          );
        }
      }
    }
    const avgMs = gaps.length ? gaps.reduce((s, x) => s + x, 0) / gaps.length : null;

    // Status breakdown
    const status = new Map<string, number>();
    for (const c of conversations) {
      const k = c.status ?? "unknown";
      status.set(k, (status.get(k) ?? 0) + 1);
    }

    return {
      lastContact,
      totalConversations: conversations.length,
      totalMessages: messages.length,
      avgResponseMs: avgMs,
      statusBreakdown: Array.from(status.entries()).sort((a, b) => b[1] - a[1]),
    };
  }, [q.data]);

  return (
    <div className="layer-2 p-4">
      <div className="flex items-center gap-2 mb-3">
        <Activity className="w-4 h-4 text-muted-foreground" />
        <h3 className="text-md font-semibold">{t("engagementMetrics.title")}</h3>
        {q.isLoading && (
          <span className="text-xs text-muted-foreground">{t("common:actions.loading")}</span>
        )}
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat
          icon={<Clock className="w-4 h-4 text-sky-500" />}
          label={t("engagementMetrics.lastContact")}
          value={metrics.lastContact ? fmtRelative(metrics.lastContact, locale) : "—"}
          hint={metrics.lastContact ? dtf.format(new Date(metrics.lastContact)) : undefined}
        />
        <Stat
          icon={<MessageSquare className="w-4 h-4 text-emerald-500" />}
          label={t("engagementMetrics.conversations")}
          value={nf.format(metrics.totalConversations)}
          hint={t("engagementMetrics.messagesCount", { count: metrics.totalMessages })}
        />
        <Stat
          icon={<Timer className="w-4 h-4 text-amber-500" />}
          label={t("engagementMetrics.avgResponseTime")}
          value={metrics.avgResponseMs != null ? fmtDuration(metrics.avgResponseMs, locale) : "—"}
          hint={t(
            metrics.avgResponseMs != null
              ? "engagementMetrics.inboundToOutbound"
              : "engagementMetrics.noReplies",
          )}
        />
        <div className="layer-2 p-3">
          <div className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1.5">
            <Activity className="w-4 h-4 text-violet-500" />{" "}
            {t("engagementMetrics.statusBreakdown")}
          </div>
          {metrics.statusBreakdown.length ? (
            <div className="flex flex-wrap gap-1">
              {metrics.statusBreakdown.map(([s, n]) => {
                const sKey = statusLabelKey(s);
                return (
                  <Badge
                    key={s}
                    variant="outline"
                    className={cn("capitalize text-xs", STATUS_COLORS[s] ?? "")}
                  >
                    {sKey ? t(sKey) : s.replace(/_/g, " ")} · {nf.format(n)}
                  </Badge>
                );
              })}
            </div>
          ) : (
            <span className="text-xs text-muted-foreground">
              {t("engagementMetrics.noConversations")}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function Stat({
  icon,
  label,
  value,
  hint,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="layer-2 p-3">
      <div className="text-xs text-muted-foreground flex items-center gap-1.5">
        {icon} {label}
      </div>
      <div className="text-lg font-display font-semibold mt-1  truncate">{value}</div>
      {hint && <div className="text-xs text-muted-foreground mt-0.5 truncate">{hint}</div>}
    </div>
  );
}

function fmtRelative(iso: string, locale: string): string {
  const diff = new Date(iso).getTime() - Date.now();
  const rtf = new Intl.RelativeTimeFormat(locale || "en", { numeric: "auto", style: "narrow" });
  const m = Math.round(diff / 60000);
  if (Math.abs(m) < 60) return rtf.format(m, "minute");
  const h = Math.round(diff / 3600000);
  if (Math.abs(h) < 24) return rtf.format(h, "hour");
  const d = Math.round(diff / 86400000);
  if (Math.abs(d) < 30) return rtf.format(d, "day");
  const mo = Math.round(diff / (86400000 * 30));
  return rtf.format(mo, "month");
}

function fmtDuration(ms: number, locale: string): string {
  const loc = locale || "en";
  const fmt = (value: number, unit: "second" | "minute" | "hour" | "day") =>
    new Intl.NumberFormat(loc, { style: "unit", unit, unitDisplay: "narrow" }).format(value);
  const s = Math.round(ms / 1000);
  if (s < 60) return fmt(s, "second");
  const m = Math.round(s / 60);
  if (m < 60) return fmt(m, "minute");
  const h = Math.round(m / 60);
  if (h < 24) return fmt(h, "hour");
  const d = Math.round(h / 24);
  return fmt(d, "day");
}
