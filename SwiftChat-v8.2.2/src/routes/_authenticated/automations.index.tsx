import { createFileRoute, useLocation, useNavigate } from "@tanstack/react-router";
import * as React from "react";
import { AppTopbar } from "@/components/app/app-topbar";
import { Bot, Workflow, Variable, Activity, Store } from "lucide-react";
import { AiAutomationsPanel } from "@/components/app/automations/ai-automations-panel";
import { WorkflowsList } from "@/components/app/automations/workflows-list";
import { VariableManager } from "@/components/app/automations/variable-manager";
import { WorkflowMonitoring } from "@/components/app/automations/workflow-monitoring";
import { TemplateMarketplace } from "@/components/app/automations/template-marketplace";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTranslation } from "react-i18next";
import { useCanAct } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated/automations/")({
  head: () => ({
    meta: [
      { title: "Automations" },
      {
        name: "description",
        content:
          "Build no-code workflows, AI automations and shared variables for WhatsApp, CRM and integrations.",
      },
      { property: "og:title", content: "Automations" },
      {
        property: "og:description",
        content:
          "Build no-code workflows, AI automations and shared variables for WhatsApp, CRM and integrations.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AutomationsPage,
});

type Tab = "ai" | "workflows" | "marketplace" | "variables" | "monitoring";

const TAB_IDS: readonly Tab[] = ["workflows", "marketplace", "monitoring", "ai", "variables"];

function normalizeTab(hash: string | undefined): Tab {
  const clean = (hash ?? "").replace(/^#/, "");
  return TAB_IDS.includes(clean as Tab) ? (clean as Tab) : "workflows";
}

function AutomationsPage() {
  const { t } = useTranslation("automations");
  const location = useLocation();
  const navigate = useNavigate();
  // Variables need automations.setup on top of page.automations (migration 20261129190000).
  const canSetup = useCanAct("automations.setup");
  const requested = normalizeTab(location.hash);
  const tab: Tab = requested === "variables" && !canSetup ? "workflows" : requested;

  const handleTabChange = (value: string) => {
    const next = normalizeTab(value);
    void navigate({ to: "/automations", hash: next, replace: true });
  };

  return (
    <>
      <AppTopbar
        title={t("automationsPage.automations")}
        subtitle={t("automationsPage.aiActionsWorkflowsAndShared")}
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <ScrollArea orientation="horizontal" type="hover" className="w-full">
          <Tabs value={tab} onValueChange={handleTabChange}>
            <TabsList className="w-max">
              {[
                { value: "workflows", label: t("automationsPage.tabs.workflows"), icon: Workflow },
                {
                  value: "marketplace",
                  label: t("automationsPage.tabs.marketplace"),
                  icon: Store,
                },
                {
                  value: "monitoring",
                  label: t("automationsPage.tabs.monitoring"),
                  icon: Activity,
                },
                { value: "ai", label: t("automationsPage.tabs.ai"), icon: Bot },
                { value: "variables", label: t("automationsPage.tabs.variables"), icon: Variable },
              ]
                .filter(({ value }) => value !== "variables" || canSetup)
                .map(({ value, label, icon: Icon }) => (
                  <TabsTrigger key={value} value={value} className="gap-1.5">
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </TabsTrigger>
                ))}
            </TabsList>
          </Tabs>
        </ScrollArea>
        {tab === "ai" && <AiAutomationsPanel />}
        {tab === "workflows" && <WorkflowsList />}
        {tab === "marketplace" && <TemplateMarketplace />}
        {tab === "variables" && <VariableManager />}
        {tab === "monitoring" && <WorkflowMonitoring />}
      </main>
    </>
  );
}
