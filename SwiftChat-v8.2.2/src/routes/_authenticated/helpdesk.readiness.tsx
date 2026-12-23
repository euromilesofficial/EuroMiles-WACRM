import { Brand } from "@/components/brand";
import * as React from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { ArrowLeft, CheckCircle2, AlertTriangle, XCircle, Info, RefreshCw } from "lucide-react";
import { getHelpdeskReadiness, type CheckStatus } from "@/lib/helpdesk/readiness.functions";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/helpdesk/readiness")({
  head: () => ({
    meta: [
      { title: "Helpdesk Readiness" },
      {
        name: "description",
        content:
          "Production readiness review across tickets, SLA, escalations, AI, KB, analytics, and integrations.",
      },
    ],
  }),
  component: ReadinessPage,
});

const ICONS: Record<CheckStatus, React.ReactNode> = {
  pass: <CheckCircle2 className="size-4 text-emerald-600" />,
  warn: <AlertTriangle className="size-4 text-amber-600" />,
  fail: <XCircle className="size-4 text-red-600" />,
  info: <Info className="size-4 text-sky-600" />,
};

const BADGE_VARIANT: Record<CheckStatus, "success" | "warning" | "danger" | "info"> = {
  pass: "success",
  warn: "warning",
  fail: "danger",
  info: "info",
};

/** Bar / legend colour per status. */
const SEGMENT: Record<CheckStatus, string> = {
  pass: "bg-emerald-500",
  warn: "bg-amber-500",
  fail: "bg-red-500",
  info: "bg-sky-500",
};

const categoryAnchor = (name: string) =>
  `readiness-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

function ReadinessPage() {
  const { t } = useTranslation("helpdesk");
  const fmtZoned = useZonedDateFormatter();
  const run = useServerFn(getHelpdeskReadiness);
  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["helpdesk-readiness"],
    queryFn: () => run({}),
  });

  const categories = data ? Object.entries(data.by_category) : [];
  const totals = categories.reduce(
    (acc, [, s]) => ({
      pass: acc.pass + s.pass,
      warn: acc.warn + s.warn,
      fail: acc.fail + s.fail,
      info: acc.info + s.info,
    }),
    { pass: 0, warn: 0, fail: 0, info: 0 },
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link to="/helpdesk">
            <ArrowLeft className="mr-1 size-4" />
            {t("readinessPage.back")}
          </Link>
        </Button>
        <div className="flex-1">
          <h1 className="text-2xl font-semibold">
            {t("readinessPage.helpdeskProductionReadiness")}
          </h1>
          <p className="text-base text-muted-foreground">{t("readinessPage.endToEndReviewAcross")}</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => refetch()}
          disabled={isFetching}
          aria-label={t("readinessPage.reScan")}
        >
          <RefreshCw className={`mr-1 size-4 ${isFetching ? "animate-spin" : ""}`} />
          {t("readinessPage.reScan")}
        </Button>
      </div>

      {isLoading && (
        <div className="py-16 text-center text-muted-foreground">
          {t("readinessPage.runningChecks")}
        </div>
      )}

      {data && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>{t("readinessPage.overallScore")}</CardTitle>
              <CardDescription>
                {t("readinessPage.checksLastScan", { length: data.checks.length })}{" "}
                {fmtZoned(new Date(data.generated_at), { timeStyle: "short" })}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
                <div className="flex items-baseline gap-2">
                  <span
                    className={`text-5xl font-semibold ${
                      data.score >= 85
                        ? "text-emerald-600"
                        : data.score >= 60
                          ? "text-amber-600"
                          : "text-red-600"
                    }`}
                  >
                    {data.score}
                  </span>
                  <span className="text-muted-foreground">/ 100</span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  {(["pass", "warn", "fail", "info"] as const).map((k) => (
                    <span key={k} className="inline-flex items-center gap-1.5 capitalize">
                      <span className={`size-2 rounded-full ${SEGMENT[k]}`} />
                      {totals[k]} {k}
                    </span>
                  ))}
                </div>
              </div>
              <Progress value={data.score} />

              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
                {categories.map(([name, s]) => {
                  const total = s.pass + s.warn + s.fail + s.info;
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() =>
                        document
                          .getElementById(categoryAnchor(name))
                          ?.scrollIntoView({ behavior: "smooth", block: "start" })
                      }
                      className="control-focus rounded-[12px] bg-(--bg-recessed) p-3 text-left transition-colors hover:bg-(--bg-row-hover)"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-base font-medium">{name}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {s.pass}/{total}
                        </span>
                      </div>
                      <div className="mt-2 flex h-1.5 gap-px overflow-hidden rounded-full bg-border/60">
                        {(["pass", "warn", "fail", "info"] as const).map((k) =>
                          s[k] > 0 ? (
                            <span
                              key={k}
                              className={SEGMENT[k]}
                              style={{ width: `${(s[k] / total) * 100}%` }}
                            />
                          ) : null,
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {categories.map(([category]) => {
              const items = data.checks.filter((c) => c.category === category);
              return (
                <Card key={category} id={categoryAnchor(category)} className="scroll-mt-24">
                  <CardHeader>
                    <CardTitle className="text-base">{category}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {items.map((c) => (
                      <div key={c.id} className="flex items-start gap-2 rounded-control border p-3">
                        <div className="mt-0.5">{ICONS[c.status]}</div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-base font-semibold">{c.label}</span>
                            <Badge variant={BADGE_VARIANT[c.status]} className="capitalize">
                              {c.status}
                            </Badge>
                          </div>
                          <p className="mt-0.5 text-xs text-muted-foreground">{c.detail}</p>
                        </div>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("readinessPage.integrations")}</CardTitle>
              <CardDescription>
                {t("readinessPage.verifiedLinksToTheRest")} <Brand />.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Link
                to="/customers"
                className=" layer-2 pro-control hover:bg-[var(--bg-row-hover)]"
              >
                <div className="text-base font-semibold">CRM</div>
                <div className="text-xs text-muted-foreground">
                  {t("readinessPage.contactsDeals")}
                </div>
              </Link>
              <Link
                to="/inbox"
                className=" layer-2 pro-control hover:bg-[var(--bg-row-hover)]"
              >
                <div className="text-base font-semibold">{t("readinessPage.omnichannelInbox")}</div>
                <div className="text-xs text-muted-foreground">
                  {t("readinessPage.unifiedTimeline")}
                </div>
              </Link>
              <Link
                to="/knowledge"
                className=" layer-2 pro-control hover:bg-[var(--bg-row-hover)]"
              >
                <div className="text-base font-semibold">{t("readinessPage.knowledgeBase")}</div>
                <div className="text-xs text-muted-foreground">
                  {t("readinessPage.ragSuggestions")}
                </div>
              </Link>
              <Link
                to="/automations"
                className=" layer-2 pro-control hover:bg-[var(--bg-row-hover)]"
              >
                <div className="text-base font-semibold">{t("readinessPage.workflows")}</div>
                <div className="text-xs text-muted-foreground">
                  {t("readinessPage.escalationsAutomation")}
                </div>
              </Link>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
