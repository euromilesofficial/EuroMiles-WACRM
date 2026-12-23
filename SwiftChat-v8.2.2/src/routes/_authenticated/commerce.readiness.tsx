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
import { getCommerceReadiness, type CheckStatus } from "@/lib/commerce/readiness.functions";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/commerce/readiness")({
  head: () => ({
    meta: [
      { title: "Commerce Readiness" },
      {
        name: "description",
        content:
          "Production readiness review across catalog, WhatsApp, checkout, payments, orders, AI, analytics, and security.",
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

const BADGE_VARIANT: Record<CheckStatus, "default" | "secondary" | "destructive" | "outline"> = {
  pass: "default",
  warn: "secondary",
  fail: "destructive",
  info: "outline",
};

function ReadinessPage() {
  const { t } = useTranslation("commerce");
  const zonedDate = useZonedDateFormatter();
  const run = useServerFn(getCommerceReadiness);
  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["commerce-readiness"],
    queryFn: () => run({}),
  });

  const categories = data ? Object.entries(data.by_category) : [];

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link to="/commerce">
            <ArrowLeft className="mr-1 size-4" />
            {t("readinessPage.back")}
          </Link>
        </Button>
        <div className="flex-1">
          <h1 className="text-2xl font-semibold">
            {t("readinessPage.commerceProductionReadiness")}
          </h1>
          <p className="text-base text-muted-foreground">{t("readinessPage.endToEndReviewAcross")}</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => refetch()}
          disabled={isFetching}
          aria-label={t("readinessPage.reScanCommerceReadiness")}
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
                {zonedDate(data.generated_at, { hour: "2-digit", minute: "2-digit" })}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-baseline gap-3">
                <span className="text-5xl font-semibold ">{data.score}</span>
                <span className="text-muted-foreground">/ 100</span>
              </div>
              <Progress value={data.score} />
              <div className="flex flex-wrap gap-4 text-base text-muted-foreground">
                {categories.map(([name, s]) => (
                  <span key={name} className="flex items-center gap-1.5">
                    <strong className="text-foreground">{name}:</strong>
                    {s.pass > 0 && (
                      <Badge variant="default">{t("readinessPage.pass", { pass: s.pass })}</Badge>
                    )}
                    {s.warn > 0 && (
                      <Badge variant="secondary">{t("readinessPage.warn", { warn: s.warn })}</Badge>
                    )}
                    {s.fail > 0 && (
                      <Badge variant="destructive">
                        {t("readinessPage.fail", { fail: s.fail })}
                      </Badge>
                    )}
                    {s.info > 0 && (
                      <Badge variant="outline">{t("readinessPage.info", { info: s.info })}</Badge>
                    )}
                  </span>
                ))}
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {categories.map(([category]) => {
              const items = data.checks.filter((c) => c.category === category);
              return (
                <Card key={category}>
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
            <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <Link to="/customers" className="rounded-control border p-3 hover:bg-muted">
                <div className="text-base font-semibold">CRM</div>
                <div className="text-xs text-muted-foreground">
                  {t("readinessPage.contactsDeals")}
                </div>
              </Link>
              <Link to="/inbox" className="rounded-control border p-3 hover:bg-muted">
                <div className="text-base font-semibold">{t("readinessPage.inbox")}</div>
                <div className="text-xs text-muted-foreground">
                  {t("readinessPage.omnichannel")}
                </div>
              </Link>
              <Link to="/commerce/ai" className="rounded-control border p-3 hover:bg-muted">
                <div className="text-base font-semibold">{t("readinessPage.aiCommerce")}</div>
                <div className="text-xs text-muted-foreground">
                  {t("readinessPage.recsForecasts")}
                </div>
              </Link>
              <Link to="/automations" className="rounded-control border p-3 hover:bg-muted">
                <div className="text-base font-semibold">{t("readinessPage.workflows")}</div>
                <div className="text-xs text-muted-foreground">{t("readinessPage.automation")}</div>
              </Link>
              <Link to="/billing" className="rounded-control border p-3 hover:bg-muted">
                <div className="text-base font-semibold">{t("readinessPage.billing")}</div>
                <div className="text-xs text-muted-foreground">
                  {t("readinessPage.invoicesSubs")}
                </div>
              </Link>
              <Link to="/client/billing" className="rounded-control border p-3 hover:bg-muted">
                <div className="text-base font-semibold">{t("readinessPage.customerPortal")}</div>
                <div className="text-xs text-muted-foreground">
                  {t("readinessPage.selfService")}
                </div>
              </Link>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
