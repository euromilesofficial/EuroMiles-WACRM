import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { AppTopbar } from "@/components/app/app-topbar";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sparkles,
  TrendingUp,
  ShieldCheck,
  Zap,
  RefreshCw,
  ExternalLink,
  AlertTriangle,
  ThumbsUp,
  Briefcase,
  ArrowRight,
  Users,
} from "lucide-react";
import {
  usePipelineHealth,
  useLeadPriority,
  useRevenuePrediction,
} from "@/hooks/use-sales-assistant";
import { useQueryClient } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { useCurrencyFormatter } from "@/hooks/use-currency";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/sales-ai")({
  staticData: { breadcrumb: "AI Sales Assistant" },
  head: () => ({
    meta: [
      { title: "AI Sales Assistant" },
      {
        name: "description",
        content:
          "AI-powered coaching, forecasts, priorities, and pipeline health for your sales team.",
      },
    ],
  }),
  component: SalesAIPage,
});

function SalesAIPage() {
  const { t } = useTranslation("features");
  const [period, setPeriod] = useState<"month" | "quarter" | "year">("quarter");
  const qc = useQueryClient();
  const health = usePipelineHealth();
  const priority = useLeadPriority();
  const revenue = useRevenuePrediction(period);

  const isRefreshing = health.isFetching || priority.isFetching || revenue.isFetching;
  const refreshAll = () => qc.invalidateQueries({ queryKey: ["ai-sales"] });

  return (
    <>
      <AppTopbar
        title={t("salesAIPage.aiSalesAssistant")}
        subtitle={t("salesAIPage.continuousAiCoachingAcrossYour")}
        actions={
          <Button
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={refreshAll}
            disabled={isRefreshing}
          >
            <RefreshCw className={cn("w-4 h-4", isRefreshing && "animate-spin")} />
            {t("salesAIPage.refreshInsights")}
          </Button>
        }
      />
      <div className="p-6 space-y-5 max-w-7xl w-full mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
          <PipelineHealthCard q={health} />
          <RevenueForecastCard q={revenue} period={period} setPeriod={setPeriod} />
          <QuickMetricsCard health={health} />
        </div>

        <LeadPriorityCard q={priority} />
      </div>
    </>
  );
}

function PipelineHealthCard({ q }: { q: ReturnType<typeof usePipelineHealth> }) {
  const { t } = useTranslation("features");
  const statusMap = {
    healthy: {
      cls: "text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/25",
      label: t("pipelineHealthCard.healthy", "Healthy"),
    },
    watch: {
      cls: "text-amber-700 dark:text-amber-400 bg-amber-500/10 border-amber-500/25",
      label: t("pipelineHealthCard.watch", "Watch"),
    },
    at_risk: {
      cls: "text-red-700 dark:text-red-400 bg-red-500/10 border-red-500/25",
      label: t("pipelineHealthCard.atRisk", "At risk"),
    },
  } as const;
  return (
    <Card className="p-5 flex flex-col">
      <div className="flex items-center gap-2 mb-4">
        <span className="h-7 w-7 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
          <ShieldCheck className="w-4 h-4" />
        </span>
        <h3 className="text-md font-semibold">{t("pipelineHealthCard.pipelineHealth")}</h3>
      </div>
      {q.isLoading ? (
        <Skeleton className="h-36 w-full" />
      ) : q.isError ? (
        <p className="text-xs text-destructive">{(q.error as Error)?.message}</p>
      ) : q.data ? (
        <div className="space-y-4 flex-1 flex flex-col">
          <div className="space-y-2.5">
            <div className="flex items-center gap-3">
              <span className="text-4xl font-bold tabular-nums leading-none">{q.data.score}</span>
              <Badge
                className={cn(
                  "border rounded-full px-2.5 py-0.5 text-xs",
                  statusMap[q.data.status]?.cls,
                )}
              >
                {statusMap[q.data.status]?.label}
              </Badge>
            </div>
            <Progress value={q.data.score} className="h-2" />
          </div>

          {q.data.highlights?.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium uppercase  text-muted-foreground">
                {t("pipelineHealthCard.highlights")}
              </p>
              <ul className="space-y-1.5">
                {q.data.highlights.slice(0, 3).map((h, i) => (
                  <li
                    key={i}
                    className="text-xs text-foreground/90 flex items-start gap-2 leading-relaxed"
                  >
                    <ThumbsUp className="w-3.5 h-3.5 mt-0.5 text-emerald-500 shrink-0" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {q.data.concerns?.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium uppercase  text-muted-foreground">
                {t("pipelineHealthCard.concerns")}
              </p>
              <ul className="space-y-1.5">
                {q.data.concerns.slice(0, 3).map((h, i) => (
                  <li
                    key={i}
                    className="text-xs text-foreground/90 flex items-start gap-2 leading-relaxed"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 mt-0.5 text-amber-500 shrink-0" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {q.data.recommendations?.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium uppercase  text-muted-foreground">
                {t("pipelineHealthCard.recommendations")}
              </p>
              <ul className="space-y-1.5">
                {q.data.recommendations.slice(0, 3).map((h, i) => (
                  <li
                    key={i}
                    className="text-xs text-foreground/90 flex items-start gap-2 leading-relaxed"
                  >
                    <Zap className="w-3.5 h-3.5 mt-0.5 text-violet-500 shrink-0" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : null}
    </Card>
  );
}

function RevenueForecastCard({
  q,
  period,
  setPeriod,
}: {
  q: ReturnType<typeof useRevenuePrediction>;
  period: "month" | "quarter" | "year";
  setPeriod: (v: "month" | "quarter" | "year") => void;
}) {
  const { t } = useTranslation("features");
  return (
    <Card className="p-5 flex flex-col">
      <div className="flex items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2 min-w-0">
          <span className="h-7 w-7 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <TrendingUp className="w-4 h-4" />
          </span>
          <h3 className="text-md font-semibold truncate">
            {t("revenueForecastCard.revenuePrediction")}
          </h3>
        </div>
        <Select value={period} onValueChange={(v) => setPeriod(v as typeof period)}>
          <SelectTrigger className="h-8 w-[108px] rounded-full shrink-0">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="month">{t("revenueForecastCard.month")}</SelectItem>
            <SelectItem value="quarter">{t("revenueForecastCard.quarter")}</SelectItem>
            <SelectItem value="year">{t("revenueForecastCard.year")}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {q.isLoading ? (
        <Skeleton className="h-36 w-full" />
      ) : q.isError ? (
        <p className="text-xs text-destructive">{(q.error as Error)?.message}</p>
      ) : q.data ? (
        <div className="space-y-4 flex-1 flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <Badge variant="outline" className="rounded-full text-xs font-medium">
              {q.data.periodLabel}
            </Badge>
            <span className="text-[11px] uppercase  text-muted-foreground font-medium">
              {q.data.currency}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2.5 text-center">
            <ForecastBox
              label={t("revenueForecastCard.worst")}
              value={q.data.worstCase}
              currency={q.data.currency}
              tint="red"
            />
            <ForecastBox
              label={t("revenueForecastCard.commit")}
              value={q.data.commit}
              currency={q.data.currency}
              tint="blue"
            />
            <ForecastBox
              label={t("revenueForecastCard.best")}
              value={q.data.bestCase}
              currency={q.data.currency}
              tint="emerald"
            />
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed rounded-control bg-muted/35 border border-border/60 p-3 mt-auto">
            {q.data.narrative}
          </p>
        </div>
      ) : null}
    </Card>
  );
}

function ForecastBox({
  label,
  value,
  currency,
  tint,
}: {
  label: string;
  value: number;
  currency: string;
  tint: "red" | "blue" | "emerald";
}) {
  const money = useCurrencyFormatter({ maximumFractionDigits: 0 });
  const cls = {
    red: "text-red-600 dark:text-red-400",
    blue: "text-blue-600 dark:text-blue-400",
    emerald: "text-emerald-600 dark:text-emerald-400",
  }[tint];
  return (
    <div className="border border-border/70 bg-muted/30 rounded-control p-2.5 space-y-0.5">
      <div className="text-[11px] font-medium uppercase  text-muted-foreground">{label}</div>
      <div className={cn("text-base font-semibold tabular-nums", cls)}>
        {money(value ?? 0, currency)}
      </div>
    </div>
  );
}

function QuickMetricsCard({ health }: { health: ReturnType<typeof usePipelineHealth> }) {
  const { t } = useTranslation("features");
  const money = useCurrencyFormatter({ maximumFractionDigits: 0 });
  const metrics = health.data?.metrics;

  return (
    <Card className="p-5 flex flex-col">
      <div className="flex items-center gap-2 mb-4">
        <span className="h-7 w-7 rounded-full bg-violet-500/10 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
          <Sparkles className="w-4 h-4" />
        </span>
        <h3 className="text-md font-semibold">{t("quickMetricsCard.continuousAssistance")}</h3>
      </div>

      <div className="space-y-4 flex-1 flex flex-col">
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-control border border-border/70 bg-muted/30 p-2.5">
            <div className="text-[11px] font-medium uppercase  text-muted-foreground">
              {t("quickMetricsCard.openDeals", "Open deals")}
            </div>
            <div className="text-base font-semibold tabular-nums mt-0.5">
              {metrics ? metrics.openDeals : "—"}
            </div>
          </div>
          <div className="rounded-control border border-border/70 bg-muted/30 p-2.5">
            <div className="text-[11px] font-medium uppercase  text-muted-foreground">
              {t("quickMetricsCard.pipelineValue", "Pipeline value")}
            </div>
            <div className="text-base font-semibold tabular-nums mt-0.5">
              {metrics ? money(metrics.pipelineValue, metrics.currency) : "—"}
            </div>
          </div>
          <div className="rounded-control border border-border/70 bg-muted/30 p-2.5">
            <div className="text-[11px] font-medium uppercase  text-muted-foreground">
              {t("quickMetricsCard.avgWinProb", "Avg win prob.")}
            </div>
            <div className="text-base font-semibold tabular-nums mt-0.5">
              {metrics ? `${metrics.avgProbability}%` : "—"}
            </div>
          </div>
          <div className="rounded-control border border-border/70 bg-muted/30 p-2.5">
            <div className="text-[11px] font-medium uppercase  text-muted-foreground">
              {t("quickMetricsCard.stalledDeals", "Stalled (14d+)")}
            </div>
            <div className="text-base font-semibold tabular-nums mt-0.5">
              {metrics ? metrics.stalledCount : "—"}
            </div>
          </div>
        </div>

        <ul className="space-y-1.5 text-xs text-muted-foreground">
          <li className="flex items-start gap-2">
            <Sparkles className="w-3.5 h-3.5 mt-0.5 text-violet-500 shrink-0" />
            <span>{t("quickMetricsCard.aiMonitorsEveryDealAnd")}</span>
          </li>
          <li className="flex items-start gap-2">
            <Zap className="w-3.5 h-3.5 mt-0.5 text-amber-500 shrink-0" />
            <span>{t("quickMetricsCard.nextBestActionSuggestionsUpdate")}</span>
          </li>
          <li className="flex items-start gap-2">
            <AlertTriangle className="w-3.5 h-3.5 mt-0.5 text-orange-500 shrink-0" />
            <span>{t("quickMetricsCard.riskDetectionAlertsYouBefore")}</span>
          </li>
        </ul>

        <div className="flex flex-wrap items-center gap-2 pt-2 mt-auto border-t border-border/60">
          <Button asChild size="sm" variant="outline" className="h-8 rounded-full flex-1 text-xs">
            <Link to="/deals">
              <Briefcase className="w-3.5 h-3.5" />
              {t("quickMetricsCard.openDealsBtn", "Manage deals")}
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline" className="h-8 rounded-full flex-1 text-xs">
            <Link to="/customers">
              <Users className="w-3.5 h-3.5" />
              {t("quickMetricsCard.customersBtn", "Customers")}
            </Link>
          </Button>
        </div>
      </div>
    </Card>
  );
}

function LeadPriorityCard({ q }: { q: ReturnType<typeof useLeadPriority> }) {
  const { t } = useTranslation("features");
  const money = useCurrencyFormatter({ maximumFractionDigits: 0 });
  const priorityCls = {
    urgent: "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20",
    high: "bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20",
    medium: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20",
    low: "bg-muted text-muted-foreground border-border",
  } as const;
  const ranking = q.data?.ranking ?? [];

  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2">
          <span className="h-7 w-7 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Zap className="w-4 h-4" />
          </span>
          <h3 className="text-md font-semibold">{t("leadPriorityCard.leadPriorityRanking")}</h3>
        </div>
        {q.data && (
          <Badge variant="secondary" className="rounded-full text-xs tabular-nums">
            {ranking.length}
          </Badge>
        )}
      </div>

      {q.isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full rounded-control" />
          ))}
        </div>
      ) : q.isError ? (
        <p className="text-xs text-destructive">{(q.error as Error)?.message}</p>
      ) : ranking.length === 0 ? (
        <div className="rounded-control border border-dashed border-border/80 bg-muted/20 px-4 py-8 text-center space-y-2.5">
          <p className="text-base font-medium text-foreground">
            {t("leadPriorityCard.emptyTitle", "No open deals to rank yet")}
          </p>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            {t(
              "leadPriorityCard.emptySubtitle",
              "Create deals in your sales pipeline so AI can prioritize your highest-value and most urgent leads automatically.",
            )}
          </p>
          <div className="pt-1">
            <Button asChild size="sm" className="rounded-full px-4">
              <Link to="/deals">
                {t("leadPriorityCard.createDeals", "Go to Deals")}
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </Button>
          </div>
        </div>
      ) : (
        <ul className="space-y-2">
          {ranking.map((r, i) => (
            <li
              key={r.dealId}
              className="flex flex-wrap sm:flex-nowrap items-center gap-3 border border-border/70 rounded-control p-3 hover:bg-muted/30 transition-colors"
            >
              <div className="w-7 h-7 rounded-full bg-muted flex items-center justify-center text-xs font-semibold tabular-nums shrink-0">
                {i + 1}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <p className="text-base font-medium truncate">{r.title}</p>
                  {typeof r.amount === "number" && r.currency && (
                    <span className="text-xs font-medium text-muted-foreground tabular-nums shrink-0">
                      · {money(r.amount, r.currency)}
                      {typeof r.probability === "number" ? ` (${r.probability}%)` : ""}
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">{r.reason}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Badge
                  className={cn("border rounded-full capitalize text-xs", priorityCls[r.priority])}
                >
                  {r.priority}
                </Badge>
                <Button asChild size="iconSM" variant="ghost" className="rounded-full">
                  <Link to="/deals/$dealId" params={{ dealId: r.dealId }} aria-label={r.title}>
                    <ExternalLink className="w-4 h-4" />
                  </Link>
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
