import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getTestingSnapshot } from "@/lib/testing/testing.functions";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Beaker,
  CheckCircle2,
  XCircle,
  MinusCircle,
  RefreshCw,
  Activity,
  ShieldCheck,
  Zap,
  Accessibility,
  History,
  FlaskConical,
} from "lucide-react";
import { useTranslation } from "react-i18next";

const CATEGORY_ICONS: Record<string, typeof Beaker> = {
  unit: FlaskConical,
  integration: Beaker,
  api: Activity,
  e2e: CheckCircle2,
  ui: CheckCircle2,
  a11y: Accessibility,
  perf: Zap,
  security: ShieldCheck,
  regression: History,
  smoke: Activity,
};

export const Route = createFileRoute("/_authenticated/testing-dashboard")({
  head: () => ({
    meta: [
      { title: "Testing Dashboard" },
      {
        name: "description",
        content:
          "Unified view of unit, integration, E2E, a11y, performance, and security test results.",
      },
    ],
  }),
  component: TestingDashboard,
  errorComponent: function RouteErrorComponent({ error, reset }) {
    const { t } = useTranslation("features");
    const router = useRouter();
    return (
      <div className="p-6">
        <Alert variant="destructive">
          <AlertTitle>{t("page.failedToLoadTestingDashboard")}</AlertTitle>
          <AlertDescription>{(error as Error).message}</AlertDescription>
        </Alert>
        <Button
          className="mt-4"
          onClick={() => {
            reset();
            router.invalidate();
          }}
        >
          {t("page.retry")}
        </Button>
      </div>
    );
  },
});

function TestingDashboard() {
  const { t } = useTranslation("features");
  const fetchSnapshot = useServerFn(getTestingSnapshot);
  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["testing-snapshot"],
    queryFn: () => fetchSnapshot({ data: undefined }),
    refetchInterval: 60_000,
    staleTime: 30_000,
  });

  const overall = data?.overall;
  const passRate = overall?.pass_rate ?? 0;

  return (
    <main className="mx-auto max-w-7xl w-full space-y-6 p-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{t("testingDashboard.testingDashboard")}</h1>
          <p className="text-base text-muted-foreground">
            {t("testingDashboard.liveSnapshotOfEveryTest")}
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => refetch()}
          disabled={isFetching}
          aria-label={t("testingDashboard.refreshTestData")}
        >
          <RefreshCw className={"size-4 " + (isFetching ? "animate-spin" : "")} />
          {t("testingDashboard.refresh")}
        </Button>
      </header>

      {/* Overall summary */}
      <section className="grid gap-4 md:grid-cols-4">
        <SummaryCard
          label={t("testingDashboard.totalTests")}
          value={overall?.total ?? 0}
          loading={isLoading}
          icon={Beaker}
        />
        <SummaryCard
          label={t("testingDashboard.passing")}
          value={overall?.passed ?? 0}
          loading={isLoading}
          icon={CheckCircle2}
          tone="success"
        />
        <SummaryCard
          label={t("testingDashboard.failing")}
          value={overall?.failed ?? 0}
          loading={isLoading}
          icon={XCircle}
          tone="destructive"
        />
        <SummaryCard
          label={t("testingDashboard.skipped")}
          value={overall?.skipped ?? 0}
          loading={isLoading}
          icon={MinusCircle}
          tone="muted"
        />
      </section>

      {/* Pass rate + coverage */}
      <section className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("testingDashboard.overallPassRate")}</CardTitle>
            <CardDescription>{t("testingDashboard.aggregatedAcrossEverySuiteIn")}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="mb-2 flex items-baseline justify-between">
              <span className="text-3xl font-semibold ">{passRate}%</span>
              <Badge
                variant={passRate >= 95 ? "default" : passRate >= 80 ? "secondary" : "destructive"}
              >
                {passRate >= 95 ? "Healthy" : passRate >= 80 ? "At risk" : "Failing"}
              </Badge>
            </div>
            <Progress value={passRate} aria-label={`Overall pass rate ${passRate}%`} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("testingDashboard.codeCoverage")}</CardTitle>
            <CardDescription>{t("testingDashboard.vitestV8ProviderTarget70")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {data?.coverage ? (
              (["lines", "statements", "functions", "branches"] as const).map((k) => (
                <div key={k}>
                  <div className="mb-1 flex justify-between text-base">
                    <span className="capitalize text-muted-foreground">{k}</span>
                    <span className="">{data.coverage![k]}%</span>
                  </div>
                  <Progress
                    value={data.coverage![k]}
                    aria-label={`${k} coverage ${data.coverage![k]}%`}
                  />
                </div>
              ))
            ) : (
              <p className="text-base text-muted-foreground">
                {t("testingDashboard.run")}{" "}
                <code className="rounded bg-muted px-1 py-0.5">
                  {t("testingDashboard.npmRunTestCoverage")}
                </code>{" "}
                {t("testingDashboard.toPopulateThisPanel")}
              </p>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Suites */}
      <section>
        <h2 className="mb-3 text-lg font-semibold">{t("testingDashboard.suites")}</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {(data?.suites ?? []).map((s) => (
            <Card key={s.name}>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">{s.name}</CardTitle>
                <CardDescription>
                  {t("testingDashboard.tests", { total: s.total })}{" "}
                  {(s.duration_ms / 1000).toFixed(1)}s
                  {s.updated_at ? ` · updated ${new Date(s.updated_at).toLocaleString()}` : ""}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex gap-2">
                  <Badge variant="default">
                    {t("testingDashboard.passed", { passed: s.passed })}
                  </Badge>
                  {s.failed > 0 && (
                    <Badge variant="destructive">
                      {t("testingDashboard.failed", { failed: s.failed })}
                    </Badge>
                  )}
                  {s.skipped > 0 && (
                    <Badge variant="secondary">
                      {t("testingDashboard.skipped2", { skipped: s.skipped })}
                    </Badge>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
          {!isLoading && (data?.suites?.length ?? 0) === 0 && (
            <Alert className="md:col-span-2">
              <AlertTitle>{t("testingDashboard.noTestArtifactsFound")}</AlertTitle>
              <AlertDescription>
                {t("testingDashboard.run")}{" "}
                <code className="rounded bg-muted px-1 py-0.5">
                  {t("testingDashboard.npmRunTest")}
                </code>{" "}
                {t("testingDashboard.and")}{" "}
                <code className="rounded bg-muted px-1 py-0.5">
                  {t("testingDashboard.npmRunTestE2e")}
                </code>{" "}
                {t("testingDashboard.toPopulateTheDashboard")}
              </AlertDescription>
            </Alert>
          )}
        </div>
      </section>

      {/* Categories */}
      <section>
        <h2 className="mb-3 text-lg font-semibold">{t("testingDashboard.testCategories")}</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(data?.categories ?? []).map((c) => {
            const Icon = CATEGORY_ICONS[c.key] ?? Beaker;
            return (
              <Card key={c.key}>
                <CardHeader className="flex-row items-center gap-3 space-y-0 pb-2">
                  <Icon className="size-5 text-muted-foreground" aria-hidden />
                  <CardTitle className="text-base">{c.label}</CardTitle>
                </CardHeader>
                <CardContent>
                  <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{c.hint}</code>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>
    </main>
  );
}

function SummaryCard({
  label,
  value,
  loading,
  icon: Icon,
  tone,
}: {
  label: string;
  value: number;
  loading: boolean;
  icon: typeof Beaker;
  tone?: "success" | "destructive" | "muted";
}) {
  const toneClass =
    tone === "success"
      ? "text-emerald-600 dark:text-emerald-400"
      : tone === "destructive"
        ? "text-destructive"
        : tone === "muted"
          ? "text-muted-foreground"
          : "text-foreground";
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-base font-medium text-muted-foreground">{label}</CardTitle>
        <Icon className={"size-4 " + toneClass} aria-hidden />
      </CardHeader>
      <CardContent>
        <div className={"text-3xl font-semibold  " + toneClass}>
          {loading ? "" : value.toLocaleString()}
        </div>
      </CardContent>
    </Card>
  );
}
