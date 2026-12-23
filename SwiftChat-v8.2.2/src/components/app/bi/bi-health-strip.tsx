import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import { Activity, AlertTriangle, CheckCircle2, Clock, Database } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { getBiHealth } from "@/lib/bi/bi.functions";
import { cn } from "@/lib/utils";

interface Props {
  workspaceId: string;
}

function formatRelativeTime(iso: string, locale: string): string {
  const diffSec = Math.round((new Date(iso).getTime() - Date.now()) / 1000);
  const abs = Math.abs(diffSec);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  if (abs < 60) return rtf.format(diffSec, "second");
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), "hour");
  if (abs < 2592000) return rtf.format(Math.round(diffSec / 86400), "day");
  if (abs < 31536000) return rtf.format(Math.round(diffSec / 2592000), "month");
  return rtf.format(Math.round(diffSec / 31536000), "year");
}

export function BiHealthStrip({ workspaceId }: Props) {
  const { t, i18n } = useTranslation("dashboard");
  const locale = i18n.language || "en";
  const fn = useServerFn(getBiHealth);
  const { data } = useQuery({
    queryKey: ["bi.health", workspaceId],
    enabled: !!workspaceId,
    queryFn: () => fn({ data: { workspaceId } }),
    refetchInterval: 30_000,
    staleTime: 15_000,
  });

  const queuedRunning = (data?.queue.queued ?? 0) + (data?.queue.running ?? 0);
  const failures24h = data?.failuresLast24h ?? 0;
  const successRate = data?.recentSuccessRate;
  const snapshotAge = data?.lastSnapshotAt
    ? formatRelativeTime(data.lastSnapshotAt, locale)
    : t("healthStrip.noSnapshots");

  const health: { label: string; tone: "ok" | "warn" | "error" } =
    failures24h > 3
      ? { label: t("healthStrip.status.degraded"), tone: "error" }
      : failures24h > 0 || queuedRunning > 20
        ? { label: t("healthStrip.status.watching"), tone: "warn" }
        : { label: t("healthStrip.status.healthy"), tone: "ok" };

  const stats: { icon: typeof Activity; label: string; value: string; hint?: string }[] = [
    {
      icon: Activity,
      label: t("healthStrip.pipeline"),
      value: health.label,
      hint: t("healthStrip.jobsInFlight", { count: queuedRunning }),
    },
    {
      icon: Database,
      label: t("healthStrip.lastSnapshot"),
      value: snapshotAge,
      hint: data?.lastSnapshotAt
        ? new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "medium" }).format(
            new Date(data.lastSnapshotAt),
          )
        : undefined,
    },
    {
      icon: CheckCircle2,
      label: t("healthStrip.recentSuccessRate"),
      value: successRate == null ? "—" : `${successRate}%`,
      hint: t("healthStrip.overRuns", { count: data?.recentRunCount ?? 0 }),
    },
    {
      icon: Clock,
      label: t("healthStrip.schedulesDue"),
      value: new Intl.NumberFormat(locale).format(data?.dueSchedules ?? 0),
      hint: t("healthStrip.awaitingTick"),
    },
    {
      icon: AlertTriangle,
      label: t("healthStrip.failures24h"),
      value: new Intl.NumberFormat(locale).format(failures24h),
      hint: failures24h > 0 ? t("healthStrip.checkDownloads") : t("healthStrip.allClear"),
    },
  ];

  return (
    <div
      className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
      role="region"
      aria-label={t("healthStrip.ariaLabel")}
      aria-live="polite"
    >
      {stats.map((s, i) => (
        <Card key={s.label} className={cn("border-border/60", i === 0 && toneRing(health.tone))}>
          <CardContent className="flex items-start gap-3 p-4">
            <div className={cn("rounded-control p-2", toneBg(i === 0 ? health.tone : "muted"))}>
              <s.icon
                className={cn("h-4 w-4", toneText(i === 0 ? health.tone : "muted"))}
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <p className="uppercase text-[11px] text-muted-foreground">{s.label}</p>
              <p className="mt-0.5 truncate text-base font-semibold">{s.value}</p>
              {s.hint && <p className="mt-0.5 truncate text-base text-muted-foreground">{s.hint}</p>}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function toneRing(t: "ok" | "warn" | "error") {
  return t === "ok"
    ? "ring-1 ring-emerald-500/20"
    : t === "warn"
      ? "ring-1 ring-amber-500/30"
      : "ring-1 ring-destructive/30";
}
function toneBg(t: "ok" | "warn" | "error" | "muted") {
  return t === "ok"
    ? "bg-(--brand-soft)"
    : t === "warn"
      ? "bg-amber-500/10"
      : t === "error"
        ? "bg-destructive/10"
        : "bg-muted";
}
function toneText(t: "ok" | "warn" | "error" | "muted") {
  return t === "ok"
    ? "text-emerald-600 dark:text-emerald-400"
    : t === "warn"
      ? "text-amber-600 dark:text-amber-400"
      : t === "error"
        ? "text-destructive"
        : "text-muted-foreground";
}
