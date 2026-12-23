import { useTranslation } from "react-i18next";
import {
  Sparkles,
  Flame,
  Snowflake,
  Sun,
  Target,
  TrendingUp,
  DollarSign,
  ShieldAlert,
  CalendarClock,
  ChevronRight,
  RefreshCw,
  Wand2,
  AlertTriangle,
  Lightbulb,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import {
  useLeadQualification,
  type LeadQualification,
  type RecommendedAction,
} from "@/hooks/use-lead-qualification";
import type {
  BuyingStage,
  LeadPriority,
  LeadTemperature,
} from "@/lib/ai/lead-qualification.functions";
import { useTenantCurrency } from "@/hooks/use-currency";

type Props = { leadId: string };

const TEMP_META: Record<
  LeadTemperature,
  {
    icon: React.ComponentType<{ className?: string }>;
    className: string;
    labelKey:
      | "leadQualification.temperature.hot"
      | "leadQualification.temperature.warm"
      | "leadQualification.temperature.cold";
  }
> = {
  hot: {
    icon: Flame,
    className: "text-red-500 bg-red-500/10 border-red-500/30",
    labelKey: "leadQualification.temperature.hot",
  },
  warm: {
    icon: Sun,
    className: "text-amber-500 bg-amber-500/10 border-amber-500/30",
    labelKey: "leadQualification.temperature.warm",
  },
  cold: {
    icon: Snowflake,
    className: "text-sky-500 bg-sky-500/10 border-sky-500/30",
    labelKey: "leadQualification.temperature.cold",
  },
};

const PRIORITY_META: Record<LeadPriority, string> = {
  low: "bg-muted text-muted-foreground",
  medium: "bg-blue-500/15 text-blue-600 border-blue-500/30",
  high: "bg-amber-500/15 text-amber-600 border-amber-500/30",
  urgent: "bg-red-500/15 text-red-600 border-red-500/30",
};

const PRIORITY_LABEL_KEYS: Record<
  LeadPriority,
  | "leadQualification.priorities.low"
  | "leadQualification.priorities.medium"
  | "leadQualification.priorities.high"
  | "leadQualification.priorities.urgent"
> = {
  low: "leadQualification.priorities.low",
  medium: "leadQualification.priorities.medium",
  high: "leadQualification.priorities.high",
  urgent: "leadQualification.priorities.urgent",
};

const STAGE_LABEL_KEYS: Record<
  BuyingStage,
  | "leadQualification.stages.awareness"
  | "leadQualification.stages.consideration"
  | "leadQualification.stages.decision"
  | "leadQualification.stages.purchase"
  | "leadQualification.stages.retention"
  | "leadQualification.stages.unknown"
> = {
  awareness: "leadQualification.stages.awareness",
  consideration: "leadQualification.stages.consideration",
  decision: "leadQualification.stages.decision",
  purchase: "leadQualification.stages.purchase",
  retention: "leadQualification.stages.retention",
  unknown: "leadQualification.stages.unknown",
};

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

function formatDueInDays(days: number, locale: string): string {
  return new Intl.RelativeTimeFormat(locale || "en", {
    numeric: "always",
    style: "narrow",
  }).format(days, "day");
}

function fmtPercent(value: number | null, locale: string): string {
  if (value == null) return "—";
  return new Intl.NumberFormat(locale || "en", {
    style: "percent",
    maximumFractionDigits: 0,
  }).format(value / 100);
}

/** `fallback` is required so a lead without a currency cannot quietly mean dollars. */
function fmtMoney(n: number | null, cur: string | null, fallback: string, locale: string) {
  if (n == null || Number.isNaN(n)) return "—";
  try {
    return new Intl.NumberFormat(locale || "en", {
      style: "currency",
      currency: cur || fallback,
      maximumFractionDigits: 0,
    }).format(n);
  } catch {
    return `${cur || "$"}${Math.round(n).toLocaleString(locale || "en")}`;
  }
}

function pct(n: number | null) {
  if (n == null) return null;
  return Math.round(Math.max(0, Math.min(1, n)) * 100);
}

export function LeadQualificationPanel({ leadId }: Props) {
  const { t, i18n } = useTranslation("crm");
  const locale = i18n.language || "en";
  const { data, isLoading, isFetching, analyze, isAnalyzing } = useLeadQualification(leadId);

  return (
    <section className="layer-2 overflow-hidden">
      <header className="flex items-center justify-between px-4 py-3 border-b border-border bg-gradient-to-r from-accent/5 via-transparent to-transparent">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-control bg-(--brand-soft) flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-accent" />
          </div>
          <div>
            <h3 className="text-md font-semibold flex items-center gap-2">
              {t("leadQualification.title")}
              {data?.needsReanalysis && (
                <Badge variant="warning" className="text-xs">
                  {t("leadQualification.stale")}
                </Badge>
              )}
            </h3>
            <p className="text-xs text-muted-foreground">
              {data?.analyzedAt
                ? t("leadQualification.updatedAt", {
                    time: formatRelativeTime(data.analyzedAt, locale),
                  })
                : t("leadQualification.notAnalyzed")}
            </p>
          </div>
        </div>
        <Button
          size="sm"
          variant={data ? "outline" : "default"}
          onClick={() => analyze()}
          disabled={isAnalyzing}
        >
          {isAnalyzing ? (
            <RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin" />
          ) : data ? (
            <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
          ) : (
            <Wand2 className="w-3.5 h-3.5 mr-1.5" />
          )}
          {isAnalyzing
            ? t("leadQualification.actions.analyzing")
            : data
              ? t("leadQualification.actions.reanalyze")
              : t("leadQualification.actions.analyze")}
        </Button>
      </header>

      {isLoading || (isFetching && !data) ? (
        <div className="p-4 space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : !data ? (
        <div className="p-6 text-center text-base text-muted-foreground">
          <Target className="w-8 h-8 mx-auto mb-2 opacity-40" />
          <p className="mb-1">{t("leadQualification.empty.title")}</p>
          <p className="text-xs">{t("leadQualification.empty.description")}</p>
        </div>
      ) : (
        <QualificationContent data={data} />
      )}
    </section>
  );
}

function QualificationContent({ data }: { data: LeadQualification }) {
  const { t, i18n } = useTranslation("crm");
  const locale = i18n.language || "en";
  const tenantCurrency = useTenantCurrency();
  const temp = data.temperature ? TEMP_META[data.temperature] : null;
  const TempIcon = temp?.icon ?? Target;
  const score = data.leadScore ?? 0;
  const interest = pct(data.customerInterest);
  const intent = pct(data.purchaseIntent);
  const dealProb = pct(data.dealProbability);
  const risk = pct(data.riskScore);

  return (
    <div className="p-4 space-y-4">
      {/* Hero: score + temperature */}
      <div className="flex items-stretch gap-3">
        <div className="flex-1 rounded-control bg-[var(--bg-recessed)] bg-card border p-3">
          <div className="flex items-center justify-between mb-1">
            <span className="font-medium text-muted-foreground uppercase text-[11px]">
              {t("leadQualification.leadScore")}
            </span>
            {data.leadPriority && (
              <Badge variant="outline" className={cn("text-xs", PRIORITY_META[data.leadPriority])}>
                {t(PRIORITY_LABEL_KEYS[data.leadPriority])}
              </Badge>
            )}
          </div>
          <div className="flex items-baseline gap-1">
            <span className="text-3xl font-display font-bold ">{score}</span>
            <span className="text-base text-muted-foreground">
              {t("leadQualification.scoreDenominator")}
            </span>
          </div>
          <Progress value={score} className="mt-2 h-1.5" />
          {data.scoreRationale && (
            <p className="text-xs text-muted-foreground mt-2 line-clamp-2">{data.scoreRationale}</p>
          )}
        </div>
        <div
          className={cn(
            "w-28 rounded-control border p-3 flex flex-col items-center justify-center text-center",
            temp?.className ?? "bg-muted",
          )}
        >
          <TempIcon className="w-6 h-6 mb-1" />
          <div className="text-base font-semibold">
            {temp ? t(temp.labelKey) : t("leadQualification.temperature.unrated")}
          </div>
          <div className="text-xs opacity-75 mt-0.5">
            {data.buyingStage
              ? t(STAGE_LABEL_KEYS[data.buyingStage])
              : t("leadQualification.stageEmpty")}
          </div>
        </div>
      </div>

      {/* Signal grid */}
      <div className="grid grid-cols-2 gap-2">
        <SignalTile
          icon={Target}
          label={t("leadQualification.signals.purchaseIntent")}
          value={fmtPercent(intent, locale)}
          sublabel={data.purchaseIntentLabel ?? undefined}
          progress={intent}
          tone="accent"
        />
        <SignalTile
          icon={TrendingUp}
          label={t("leadQualification.signals.customerInterest")}
          value={fmtPercent(interest, locale)}
          progress={interest}
          tone="accent"
        />
        <SignalTile
          icon={CheckCircle2}
          label={t("leadQualification.signals.dealProbability")}
          value={fmtPercent(dealProb, locale)}
          progress={dealProb}
          tone="success"
        />
        <SignalTile
          icon={ShieldAlert}
          label={t("leadQualification.signals.risk")}
          value={fmtPercent(risk, locale)}
          progress={risk}
          tone="danger"
        />
      </div>

      {/* Revenue predictions */}
      {(data.revenuePrediction != null || data.clvPrediction != null) && (
        <div className="grid grid-cols-2 gap-2">
          <div className="layer-2 p-3">
            <div className="flex items-center gap-1.5 text-muted-foreground uppercase text-[11px]">
              <DollarSign className="w-3 h-3" /> {t("leadQualification.revenue")}
            </div>
            <div className="text-lg font-semibold mt-0.5">
              {fmtMoney(data.revenuePrediction, data.revenueCurrency, tenantCurrency, locale)}
            </div>
          </div>
          <div className="layer-2 p-3">
            <div className="flex items-center gap-1.5 text-muted-foreground uppercase text-[11px]">
              <TrendingUp className="w-3 h-3" /> {t("leadQualification.lifetimeValue")}
            </div>
            <div className="text-lg font-semibold mt-0.5">
              {fmtMoney(data.clvPrediction, data.revenueCurrency, tenantCurrency, locale)}
            </div>
          </div>
        </div>
      )}

      {/* Next best action */}
      {data.nextBestAction && (
        <div className="rounded-control border border-accent/40 bg-accent/5 p-3">
          <div className="flex items-center gap-1.5 font-medium text-accent uppercase text-[11px] mb-1">
            <Sparkles className="w-3 h-3" /> {t("leadQualification.nextBestAction")}
          </div>
          <p className="text-base font-semibold">{data.nextBestAction}</p>
          {data.recommendedFollowUpAt && (
            <div className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
              <CalendarClock className="w-3 h-3" />
              {t("leadQualification.followUpAt", {
                time: formatRelativeTime(data.recommendedFollowUpAt, locale),
              })}
              {data.recommendedFollowUp ? ` — ${data.recommendedFollowUp}` : ""}
            </div>
          )}
        </div>
      )}

      {/* Recommended actions */}
      {data.recommendedActions.length > 0 && (
        <div>
          <h4 className="font-medium text-muted-foreground uppercase text-[11px] mb-2">
            {t("leadQualification.recommendedActions")}
          </h4>
          <ul className="space-y-1.5">
            {data.recommendedActions.map((a, i) => (
              <ActionItem key={i} action={a} />
            ))}
          </ul>
        </div>
      )}

      {/* Interest signals */}
      {data.interestSignals.length > 0 && (
        <>
          <Separator />
          <div>
            <h4 className="font-medium text-muted-foreground uppercase text-[11px] mb-2">
              {t("leadQualification.interestSignals")}
            </h4>
            <div className="flex flex-wrap gap-1">
              {data.interestSignals.map((s, i) => (
                <Badge key={i} variant="outline" className="text-xs font-normal">
                  {s}
                </Badge>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Risk reasons */}
      {data.riskReasons.length > 0 && (
        <div className="rounded-control border border-destructive/30 bg-destructive/5 p-3">
          <div className="flex items-center gap-1.5 font-medium text-destructive uppercase text-[11px] mb-1.5">
            <AlertTriangle className="w-3 h-3" /> {t("leadQualification.riskFactors")}
          </div>
          <ul className="space-y-1 text-xs">
            {data.riskReasons.map((r, i) => (
              <li key={i} className="flex gap-1.5">
                <span className="text-destructive">•</span>
                <span>{r}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Insights */}
      {data.insights.length > 0 && (
        <div className="rounded-control bg-[var(--bg-recessed)] bg-card border p-3">
          <div className="flex items-center gap-1.5 font-medium uppercase text-[11px] mb-1.5">
            <Lightbulb className="w-3 h-3 text-amber-500" />{" "}
            {t("leadQualification.actionableInsights")}
          </div>
          <ul className="space-y-1 text-xs">
            {data.insights.map((s, i) => (
              <li key={i} className="flex gap-1.5">
                <span className="text-accent">•</span>
                <span>{s}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {data.model && (
        <p className="text-xs text-muted-foreground text-right">
          {t("leadQualification.generatedBy", { model: data.model })}
        </p>
      )}
    </div>
  );
}

function SignalTile({
  icon: Icon,
  label,
  value,
  sublabel,
  progress,
  tone,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  sublabel?: string;
  progress: number | null;
  tone: "accent" | "success" | "danger";
}) {
  const barColor =
    tone === "success" ? "bg-emerald-500" : tone === "danger" ? "bg-red-500" : "bg-accent";
  return (
    <div className="rounded-control border border-border p-2.5">
      <div className="flex items-center gap-1.5 text-muted-foreground uppercase text-[11px]">
        <Icon className="w-3 h-3" /> {label}
      </div>
      <div className="text-base font-semibold mt-0.5 ">{value}</div>
      {sublabel && <div className="text-xs text-muted-foreground truncate">{sublabel}</div>}
      {progress != null && (
        <div className="mt-1.5 h-1 w-full bg-muted rounded overflow-hidden">
          <div
            className={cn("h-full transition-all", barColor)}
            style={{ width: `${progress}%` }}
          />
        </div>
      )}
    </div>
  );
}

function ActionItem({ action }: { action: RecommendedAction }) {
  const { t, i18n } = useTranslation("crm");
  const locale = i18n.language || "en";
  return (
    <li className="rounded-control border border-border p-2.5 hover:bg-muted/40 transition-colors">
      <div className="flex items-start gap-2">
        <ChevronRight className="w-3.5 h-3.5 mt-0.5 text-accent shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-base font-semibold">{action.title}</span>
            {action.priority && (
              <Badge variant="outline" className={cn("text-xs", PRIORITY_META[action.priority])}>
                {t(PRIORITY_LABEL_KEYS[action.priority])}
              </Badge>
            )}
            {typeof action.due_in_days === "number" && (
              <span className="text-xs text-muted-foreground">
                {formatDueInDays(action.due_in_days, locale)}
              </span>
            )}
          </div>
          {action.detail && <p className="text-xs text-muted-foreground mt-0.5">{action.detail}</p>}
        </div>
      </div>
    </li>
  );
}
