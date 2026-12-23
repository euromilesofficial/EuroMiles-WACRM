import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { AppTopbar } from "@/components/app/app-topbar";
import { KpiTile } from "@/components/ui/pro-patterns";
import { formatRate, formatSeconds, useAnalyticsSummary } from "@/hooks/use-analytics-summary";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

export const Route = createFileRoute("/_authenticated/analytics")({
  component: AnalyticsPage,
});

const DAYS = 14;

function AnalyticsPage() {
  const { t } = useTranslation("dashboard");
  const { rows, totals, isLoading, isError, error } = useAnalyticsSummary(DAYS);
  const empty = !isLoading && !isError && totals.messages === 0;

  const kpis = [
    {
      key: "deliveryRate",
      l: t("analyticsPage.kpis.deliveryRate"),
      v: formatRate(totals.deliveryRate),
    },
    { key: "readRate", l: t("analyticsPage.kpis.readRate"), v: formatRate(totals.readRate) },
    {
      key: "avgFirstResponse",
      l: t("analyticsPage.kpis.avgFirstResponse"),
      v: formatSeconds(totals.avgFirstResponseSec),
    },
    {
      key: "csat",
      l: t("analyticsPage.kpis.csat"),
      v:
        totals.csat == null ? "—" : t("analyticsPage.csatValue", { score: totals.csat.toFixed(1) }),
    },
  ];

  return (
    <>
      <AppTopbar title={t("analyticsPage.title")} subtitle={t("analyticsPage.subtitle")} />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        {isError && (
          <div
            role="alert"
            className="rounded-control border border-destructive/40 bg-destructive/5 p-4 text-base"
          >
            {t("analyticsPage.loadError", {
              message: error instanceof Error ? error.message : t("common.unknownError"),
            })}
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {kpis.map((s) => (
            <KpiTile key={s.key} className="p-4" label={s.l} value={isLoading ? "" : s.v} />
          ))}
        </div>

        {empty && (
          <div className="layer-2 p-6 text-center text-base text-muted-foreground">
            {t("analyticsPage.empty", { days: DAYS })}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="layer-2 p-5">
            <h3 className="pro-section-title">{t("analyticsPage.volumeTitle")}</h3>
            <p className="text-xs text-muted-foreground mb-4">
              {t("analyticsPage.volumeSubtitle", { days: DAYS })}
            </p>
            <div className="h-64">
              <ResponsiveContainer>
                <AreaChart data={rows}>
                  <defs>
                    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--color-accent)" stopOpacity={0.4} />
                      <stop offset="100%" stopColor="var(--color-accent)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                  <XAxis dataKey="day" stroke="var(--color-muted-foreground)" fontSize={11} />
                  <YAxis
                    stroke="var(--color-muted-foreground)"
                    fontSize={11}
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "var(--color-surface-elevated)",
                      border: "1px solid var(--color-border)",
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="sent"
                    name={t("analyticsPage.series.sent")}
                    stroke="var(--color-accent)"
                    strokeWidth={2}
                    fill="url(#g)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="layer-2 p-5">
            <h3 className="pro-section-title">{t("analyticsPage.deliveryTitle")}</h3>
            <p className="text-xs text-muted-foreground mb-4">
              {t("analyticsPage.deliverySubtitle")}
            </p>
            <div className="h-64">
              <ResponsiveContainer>
                <BarChart data={rows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                  <XAxis dataKey="day" stroke="var(--color-muted-foreground)" fontSize={11} />
                  <YAxis
                    stroke="var(--color-muted-foreground)"
                    fontSize={11}
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "var(--color-surface-elevated)",
                      border: "1px solid var(--color-border)",
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Bar
                    dataKey="delivered"
                    name={t("analyticsPage.series.delivered")}
                    fill="var(--color-primary)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="read"
                    name={t("analyticsPage.series.read")}
                    fill="var(--color-accent)"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
