import { lazy, Suspense } from "react";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { zodValidator } from "@tanstack/zod-adapter";
import {
  LayoutDashboard,
  FileBarChart,
  Clock,
  TrendingUp,
  Briefcase,
  MessageSquare,
  Megaphone,
  Sparkles,
  LayoutGrid,
  Download,
} from "lucide-react";
import { AppTopbar } from "@/components/app/app-topbar";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useBiRealtime } from "@/hooks/use-bi-realtime";
import { BiHealthStrip } from "@/components/app/bi/bi-health-strip";
import { listReports } from "@/lib/bi/bi.functions";

// Executive dashboard is the default tab — keep eager so first paint has real content.
import { ExecutiveDashboard } from "@/components/app/bi/executive-dashboard";

// Everything else is split so the initial BI bundle stays small.
const DashboardManager = lazy(() =>
  import("@/components/app/bi/dashboard-manager").then((m) => ({ default: m.DashboardManager })),
);
const WhatsAppAnalytics = lazy(() =>
  import("@/components/app/bi/whatsapp-analytics").then((m) => ({ default: m.WhatsAppAnalytics })),
);
const CrmSalesAnalytics = lazy(() =>
  import("@/components/app/bi/crm-sales-analytics").then((m) => ({ default: m.CrmSalesAnalytics })),
);
const MarketingAnalytics = lazy(() =>
  import("@/components/app/bi/marketing-analytics").then((m) => ({
    default: m.MarketingAnalytics,
  })),
);
const AiAutomationAnalytics = lazy(() =>
  import("@/components/app/bi/ai-automation-analytics").then((m) => ({
    default: m.AiAutomationAnalytics,
  })),
);
const CustomReportBuilder = lazy(() =>
  import("@/components/app/bi/custom-report-builder").then((m) => ({
    default: m.CustomReportBuilder,
  })),
);
const BiForecastWidget = lazy(() =>
  import("@/components/app/bi/bi-forecast-widget").then((m) => ({ default: m.BiForecastWidget })),
);
const BiScheduledReports = lazy(() =>
  import("@/components/app/bi/bi-scheduled-reports").then((m) => ({
    default: m.BiScheduledReports,
  })),
);
const DownloadCenter = lazy(() =>
  import("@/components/app/bi/download-center").then((m) => ({ default: m.DownloadCenter })),
);

const TAB_IDS = [
  "executive",
  "dashboards",
  "whatsapp",
  "crm-sales",
  "marketing",
  "ai-automation",
  "reports",
  "forecasts",
  "schedules",
  "downloads",
] as const;
type Tab = (typeof TAB_IDS)[number];

const searchSchema = z.object({
  tab: z.enum(TAB_IDS).catch("executive").default("executive"),
});

export const Route = createFileRoute("/_authenticated/bi")({
  staticData: { breadcrumb: "Business Intelligence" },
  validateSearch: zodValidator(searchSchema),
  head: () => ({
    meta: [
      { title: "Business Intelligence" },
      {
        name: "description",
        content:
          "Real-time BI: executive KPIs, dashboards, WhatsApp analytics, CRM & sales, marketing, AI, forecasts, and scheduled reports.",
      },
    ],
  }),
  component: BiHub,
});

const TABS: {
  id: Tab;
  labelKey:
    | "biHub.tabs.executive.label"
    | "biHub.tabs.dashboards.label"
    | "biHub.tabs.whatsapp.label"
    | "biHub.tabs.crmSales.label"
    | "biHub.tabs.marketing.label"
    | "biHub.tabs.aiAutomation.label"
    | "biHub.tabs.reports.label"
    | "biHub.tabs.forecasts.label"
    | "biHub.tabs.schedules.label"
    | "biHub.tabs.downloads.label";
  hintKey:
    | "biHub.tabs.executive.hint"
    | "biHub.tabs.dashboards.hint"
    | "biHub.tabs.whatsapp.hint"
    | "biHub.tabs.crmSales.hint"
    | "biHub.tabs.marketing.hint"
    | "biHub.tabs.aiAutomation.hint"
    | "biHub.tabs.reports.hint"
    | "biHub.tabs.forecasts.hint"
    | "biHub.tabs.schedules.hint"
    | "biHub.tabs.downloads.hint";
  icon: typeof LayoutDashboard;
}[] = [
  {
    id: "executive",
    labelKey: "biHub.tabs.executive.label",
    icon: LayoutDashboard,
    hintKey: "biHub.tabs.executive.hint",
  },
  {
    id: "dashboards",
    labelKey: "biHub.tabs.dashboards.label",
    icon: LayoutGrid,
    hintKey: "biHub.tabs.dashboards.hint",
  },
  {
    id: "whatsapp",
    labelKey: "biHub.tabs.whatsapp.label",
    icon: MessageSquare,
    hintKey: "biHub.tabs.whatsapp.hint",
  },
  {
    id: "crm-sales",
    labelKey: "biHub.tabs.crmSales.label",
    icon: Briefcase,
    hintKey: "biHub.tabs.crmSales.hint",
  },
  {
    id: "marketing",
    labelKey: "biHub.tabs.marketing.label",
    icon: Megaphone,
    hintKey: "biHub.tabs.marketing.hint",
  },
  {
    id: "ai-automation",
    labelKey: "biHub.tabs.aiAutomation.label",
    icon: Sparkles,
    hintKey: "biHub.tabs.aiAutomation.hint",
  },
  {
    id: "reports",
    labelKey: "biHub.tabs.reports.label",
    icon: FileBarChart,
    hintKey: "biHub.tabs.reports.hint",
  },
  {
    id: "forecasts",
    labelKey: "biHub.tabs.forecasts.label",
    icon: TrendingUp,
    hintKey: "biHub.tabs.forecasts.hint",
  },
  {
    id: "schedules",
    labelKey: "biHub.tabs.schedules.label",
    icon: Clock,
    hintKey: "biHub.tabs.schedules.hint",
  },
  {
    id: "downloads",
    labelKey: "biHub.tabs.downloads.label",
    icon: Download,
    hintKey: "biHub.tabs.downloads.hint",
  },
];

function BiHub() {
  const { t: tr } = useTranslation("dashboard");
  const { active } = useCurrentWorkspace();
  const workspaceId = active?.id ?? "";
  const { tab } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });

  useBiRealtime(workspaceId);

  const list = useServerFn(listReports);
  const { data: reports } = useQuery(
    queryOptions({
      queryKey: ["bi.reports.min", workspaceId],
      enabled: !!workspaceId,
      queryFn: () => list({ data: { workspaceId } }),
      staleTime: 60_000,
    }),
  );

  const setTab = (id: Tab) => navigate({ search: (prev: { tab: Tab }) => ({ ...prev, tab: id }) });

  return (
    <>
      <AppTopbar title={tr("biHub.title")} subtitle={tr("biHub.subtitle")} />
      <div className="px-6 pt-5 max-w-7xl w-full mx-auto">
        <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
          <TabsList aria-label={tr("biHub.sectionsAria")}>
            {TABS.map((t) => {
              const Icon = t.icon;
              return (
                <TabsTrigger
                  key={t.id}
                  value={t.id}
                  id={`bi-tab-${t.id}`}
                  aria-controls={`bi-panel-${t.id}`}
                  title={tr(t.hintKey)}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                  {tr(t.labelKey)}
                </TabsTrigger>
              );
            })}
          </TabsList>
        </Tabs>
      </div>
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        {workspaceId && <BiHealthStrip workspaceId={workspaceId} />}

        <section
          role="tabpanel"
          id={`bi-panel-${tab}`}
          aria-labelledby={`bi-tab-${tab}`}
          tabIndex={0}
          className="focus-visible:outline-none"
        >
          {!workspaceId ? (
            <p className="text-base text-muted-foreground">{tr("biHub.workspaceRequired")}</p>
          ) : (
            <Suspense fallback={<TabSkeleton />}>
              {tab === "executive" && <ExecutiveDashboard workspaceId={workspaceId} />}
              {tab === "dashboards" && <DashboardManager workspaceId={workspaceId} />}
              {tab === "whatsapp" && <WhatsAppAnalytics workspaceId={workspaceId} />}
              {tab === "crm-sales" && <CrmSalesAnalytics workspaceId={workspaceId} />}
              {tab === "marketing" && <MarketingAnalytics workspaceId={workspaceId} />}
              {tab === "ai-automation" && <AiAutomationAnalytics workspaceId={workspaceId} />}
              {tab === "reports" && <CustomReportBuilder workspaceId={workspaceId} />}
              {tab === "forecasts" && (
                <div className="grid gap-4 lg:grid-cols-2">
                  <BiForecastWidget
                    workspaceId={workspaceId}
                    metric="deals.revenue"
                    title={tr("biHub.forecasts.revenue")}
                  />
                  <BiForecastWidget
                    workspaceId={workspaceId}
                    metric="conversations.total"
                    title={tr("biHub.forecasts.conversations")}
                  />
                  <BiForecastWidget
                    workspaceId={workspaceId}
                    metric="leads.new"
                    title={tr("biHub.forecasts.newLeads")}
                  />
                  <BiForecastWidget
                    workspaceId={workspaceId}
                    metric="ai.cost"
                    title={tr("biHub.forecasts.aiCost")}
                  />
                </div>
              )}
              {tab === "schedules" && (
                <BiScheduledReports
                  workspaceId={workspaceId}
                  reports={(reports ?? []).map((r) => ({ id: r.id, name: r.name }))}
                />
              )}
              {tab === "downloads" && <DownloadCenter workspaceId={workspaceId} />}
            </Suspense>
          )}
        </section>
      </main>
    </>
  );
}

function TabSkeleton() {
  return (
    <div className="space-y-4" aria-hidden="true">
      <div className="grid gap-3 md:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <Skeleton className="h-72" />
      <div className="grid gap-3 md:grid-cols-2">
        <Skeleton className="h-56" />
        <Skeleton className="h-56" />
      </div>
    </div>
  );
}
