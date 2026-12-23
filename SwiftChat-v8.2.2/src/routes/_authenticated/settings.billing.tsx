import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Trans, useTranslation } from "react-i18next";
import { AppTopbar } from "@/components/app/app-topbar";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentWorkspace, useWorkspaceRole } from "@/hooks/use-workspace";
import { WorkspaceGatewaysPanel } from "@/components/app/billing/workspace-gateways-panel";
import { PlanCheckoutPanel } from "@/components/app/billing/plan-checkout-panel";
import { GatewayHealthWidget } from "@/components/app/billing/gateway-health-widget";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { sbAny } from "@/lib/supabase/untyped";
import { useCurrencyFormatter } from "@/hooks/use-currency";
import { useZonedDateFormatter } from "@/hooks/use-timezone";

export const Route = createFileRoute("/_authenticated/settings/billing")({
  component: BillingSettings,
  staticData: { breadcrumb: "Billing" },
  head: () => ({
    meta: [
      { title: "Billing — Workspace Settings" },
      {
        name: "description",
        content: "Review your current plan, subscription status, and past invoices.",
      },
    ],
  }),
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const anyFrom = (t: string) => sbAny(supabase).from(t as any) as any;

/**
 * `null` stays an em dash rather than becoming a zero, so the hook is wrapped
 * instead of used directly — "no amount" and "nothing owed" are not the same.
 */
function useMoney(): (cents?: number | null, currency?: string | null) => string {
  const format = useCurrencyFormatter({ fromCents: true });
  return (cents, currency) => (cents == null ? "—" : format(cents, currency));
}

function BillingSettings() {
  const { t } = useTranslation(["settings", "common"]);
  const fmtMoney = useMoney();
  const zonedDate = useZonedDateFormatter();
  const { data: ws } = useCurrentWorkspace();
  const { data: myRole } = useWorkspaceRole(ws?.id);
  const canManageGateways = myRole === "owner" || myRole === "admin";
  const orgId = ws?.organization_id ?? null;

  const formatInterval = (interval: string) => {
    if (interval === "month") return t("settings:billing.planChange.unitInterval.month");
    if (interval === "year") return t("settings:billing.planChange.unitInterval.year");
    return interval;
  };

  const subStatusLabel = (status: string) => {
    if (status === "active") return t("settings:routes.billing.subStatuses.active");
    if (status === "trialing") return t("settings:routes.billing.subStatuses.trialing");
    if (status === "past_due") return t("settings:routes.billing.subStatuses.past_due");
    if (status === "canceled") return t("settings:routes.billing.subStatuses.canceled");
    if (status === "paused") return t("settings:routes.billing.subStatuses.paused");
    if (status === "suspended") return t("settings:routes.billing.subStatuses.suspended");
    return status;
  };

  const invoiceStatusLabel = (status: string) => {
    if (status === "paid") return t("settings:routes.billing.invoiceStatuses.paid");
    if (status === "open") return t("settings:routes.billing.invoiceStatuses.open");
    if (status === "void") return t("settings:routes.billing.invoiceStatuses.void");
    if (status === "draft") return t("settings:routes.billing.invoiceStatuses.draft");
    if (status === "uncollectible")
      return t("settings:routes.billing.invoiceStatuses.uncollectible");
    return status;
  };

  const sub = useQuery({
    queryKey: ["subscription", orgId],
    enabled: !!orgId,
    queryFn: async () => {
      const { data } = await anyFrom("subscriptions")
        .select("*, plan:plan_id(id, name, code, price_cents, currency, interval, tier)")
        .eq("organization_id", orgId)
        .maybeSingle();
      return data as null | {
        status: string;
        seats: number;
        current_period_start: string | null;
        current_period_end: string | null;
        trial_ends_at: string | null;
        cancel_at: string | null;
        provider: string | null;
        plan: {
          name: string;
          code: string;
          price_cents: number;
          currency: string;
          interval: string;
          tier: string;
        } | null;
      };
    },
  });

  // Invoices are billed per organization — `billing_invoices` has no
  // workspace_id column, so scope by the workspace's organization.
  const invoices = useQuery({
    queryKey: ["billing_invoices", "org", orgId],
    enabled: !!orgId,
    queryFn: async () => {
      const { data, error } = await anyFrom("billing_invoices")
        .select("id, number, status, total_cents, currency, issued_at, due_at, paid_at, pdf_url")
        .eq("organization_id", orgId)
        .order("issued_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as Array<{
        id: string;
        number: string | null;
        status: string;
        total_cents: number;
        currency: string;
        issued_at: string | null;
        due_at: string | null;
        paid_at: string | null;
        pdf_url: string | null;
      }>;
    },
  });

  // Subscription history: lifecycle events recorded from gateway webhooks
  // and in-app plan changes, scoped to the workspace's organization.
  const history = useQuery({
    queryKey: ["billing_events", "org", orgId],
    enabled: !!orgId,
    queryFn: async () => {
      const { data, error } = await anyFrom("billing_events")
        .select("id, event_type, provider, created_at, processed_at, error")
        .eq("organization_id", orgId)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as Array<{
        id: string;
        event_type: string;
        provider: string | null;
        created_at: string;
        processed_at: string | null;
        error: string | null;
      }>;
    },
  });

  return (
    <>
      <AppTopbar
        title={t("settings:routes.billing.title")}
        subtitle={t("settings:routes.billing.subtitle")}
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <Card>
          <CardHeader>
            <CardTitle>{t("settings:routes.billing.currentPlan.title")}</CardTitle>
            <CardDescription>
              {t("settings:routes.billing.currentPlan.description")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!orgId ? (
              <p className="text-base text-muted-foreground">{t("settings:routes.billing.noOrg")}</p>
            ) : sub.isLoading ? (
              <p className="text-base text-muted-foreground">
                {t("settings:routes.billing.currentPlan.loading")}
              </p>
            ) : !sub.data ? (
              <p className="text-base text-muted-foreground">
                <Trans
                  t={t}
                  i18nKey="settings:routes.billing.currentPlan.noActive"
                  values={{ plan: ws?.plan ?? "" }}
                  components={{
                    planBadge: <span className="capitalize font-medium text-foreground" />,
                  }}
                />
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <Row
                  label={t("settings:routes.billing.currentPlan.fields.plan")}
                  value={<span className="font-medium">{sub.data.plan?.name ?? "—"}</span>}
                />
                <Row
                  label={t("settings:routes.billing.currentPlan.fields.status")}
                  value={
                    <Badge variant={sub.data.status === "active" ? "default" : "outline"}>
                      {subStatusLabel(sub.data.status)}
                    </Badge>
                  }
                />
                <Row
                  label={t("settings:routes.billing.currentPlan.fields.price")}
                  value={
                    sub.data.plan
                      ? `${fmtMoney(sub.data.plan.price_cents, sub.data.plan.currency)} / ${formatInterval(sub.data.plan.interval)}`
                      : "—"
                  }
                />
                <Row
                  label={t("settings:routes.billing.currentPlan.fields.seats")}
                  value={String(sub.data.seats)}
                />
                <Row
                  label={t("settings:routes.billing.currentPlan.fields.currentPeriod")}
                  value={
                    sub.data.current_period_end
                      ? t("settings:routes.billing.currentPlan.untilDate", {
                          date: zonedDate(sub.data.current_period_end, { dateStyle: "short" }),
                        })
                      : "—"
                  }
                />
                {sub.data.trial_ends_at && (
                  <Row
                    label={t("settings:routes.billing.currentPlan.fields.trialEnds")}
                    value={zonedDate(sub.data.trial_ends_at, { dateStyle: "short" })}
                  />
                )}
                {sub.data.cancel_at && (
                  <Row
                    label={t("settings:routes.billing.currentPlan.fields.cancelsAt")}
                    value={zonedDate(sub.data.cancel_at, { dateStyle: "short" })}
                  />
                )}
                <Row
                  label={t("settings:routes.billing.currentPlan.fields.provider")}
                  value={sub.data.provider ?? "—"}
                />
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("settings:routes.billing.invoices.title")}</CardTitle>
          </CardHeader>
          <CardContent>
            {invoices.isLoading ? (
              <p className="text-base text-muted-foreground">{t("common:actions.loading")}</p>
            ) : (invoices.data ?? []).length === 0 ? (
              <p className="text-base text-muted-foreground">
                {t("settings:routes.billing.invoices.empty")}
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("settings:routes.billing.invoices.table.number")}</TableHead>
                    <TableHead>{t("settings:routes.billing.invoices.table.issued")}</TableHead>
                    <TableHead>{t("settings:routes.billing.invoices.table.status")}</TableHead>
                    <TableHead className="text-right">
                      {t("settings:routes.billing.invoices.table.total")}
                    </TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoices.data!.map((i) => (
                    <TableRow key={i.id}>
                      <TableCell className="font-mono text-xs">
                        {i.number ?? i.id.slice(0, 8)}
                      </TableCell>
                      <TableCell className="text-xs">
                        {i.issued_at ? zonedDate(i.issued_at, { dateStyle: "short" }) : "—"}
                      </TableCell>
                      <TableCell>
                        <Badge variant={i.status === "paid" ? "default" : "outline"}>
                          {invoiceStatusLabel(i.status)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {fmtMoney(i.total_cents, i.currency)}
                      </TableCell>
                      <TableCell className="text-right">
                        {i.pdf_url && (
                          <a
                            href={i.pdf_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs text-primary hover:underline"
                          >
                            {t("settings:routes.billing.invoices.pdf")}
                          </a>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("settings:routes.billing.history.title")}</CardTitle>
            <CardDescription>{t("settings:routes.billing.history.description")}</CardDescription>
          </CardHeader>
          <CardContent>
            {!orgId ? (
              <p className="text-base text-muted-foreground">{t("settings:routes.billing.noOrg")}</p>
            ) : history.isLoading ? (
              <p className="text-base text-muted-foreground">{t("common:actions.loading")}</p>
            ) : (history.data ?? []).length === 0 ? (
              <p className="text-base text-muted-foreground">
                {t("settings:routes.billing.history.empty")}
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("settings:routes.billing.history.table.event")}</TableHead>
                    <TableHead>{t("settings:routes.billing.history.table.source")}</TableHead>
                    <TableHead>{t("settings:routes.billing.history.table.date")}</TableHead>
                    <TableHead className="text-right">
                      {t("settings:routes.billing.history.table.result")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {history.data!.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="text-base">
                        {e.event_type.replace(/[._]/g, " ")}
                      </TableCell>
                      <TableCell className="text-xs capitalize text-muted-foreground">
                        {e.provider ?? t("settings:routes.billing.history.systemSource")}
                      </TableCell>
                      <TableCell className="text-xs">
                        {zonedDate(e.created_at, { dateStyle: "medium", timeStyle: "short" })}
                      </TableCell>
                      <TableCell className="text-right">
                        <Badge
                          variant={e.error ? "destructive" : e.processed_at ? "default" : "outline"}
                        >
                          {e.error
                            ? t("settings:routes.billing.history.results.failed")
                            : e.processed_at
                              ? t("settings:routes.billing.history.results.processed")
                              : t("settings:routes.billing.history.results.pending")}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {orgId && (
          <PlanCheckoutPanel
            organizationId={orgId}
            workspaceId={ws?.id ?? null}
            currentPlanCode={sub.data?.plan?.code ?? null}
            canManage={canManageGateways}
          />
        )}

        {ws?.id && <GatewayHealthWidget workspaceId={ws.id} />}

        {ws?.id && <WorkspaceGatewaysPanel workspaceId={ws.id} canManage={canManageGateways} />}
      </main>
    </>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-control border p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-base mt-1">{value}</div>
    </div>
  );
}
