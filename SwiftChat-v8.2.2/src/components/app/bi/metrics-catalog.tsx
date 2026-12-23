import type { MetricKey } from "@/lib/bi/types";

export type MetricCategory = "conversations" | "sales" | "marketing" | "ai" | "workflow" | "crm";

export type MetricLabelKey =
  | "metricsCatalog.conversationsTotal"
  | "metricsCatalog.conversationsOpen"
  | "metricsCatalog.conversationsResolved"
  | "metricsCatalog.messagesSent"
  | "metricsCatalog.messagesDelivered"
  | "metricsCatalog.messagesRead"
  | "metricsCatalog.messagesFailed"
  | "metricsCatalog.dealsCount"
  | "metricsCatalog.dealsWon"
  | "metricsCatalog.dealsRevenue"
  | "metricsCatalog.dealsPipelineValue"
  | "metricsCatalog.campaignsSent"
  | "metricsCatalog.campaignsDelivered"
  | "metricsCatalog.campaignsCtr"
  | "metricsCatalog.aiRequests"
  | "metricsCatalog.aiTokens"
  | "metricsCatalog.aiCost"
  | "metricsCatalog.workflowRuns"
  | "metricsCatalog.workflowErrors"
  | "metricsCatalog.contactsNew"
  | "metricsCatalog.leadsNew"
  | "metricsCatalog.leadsQualified";

export interface MetricCatalogItem {
  key: MetricKey;
  labelKey: MetricLabelKey;
  category: MetricCategory;
  unit: "count" | "currency" | "percent";
}

export const AVAILABLE_METRICS_UI: MetricCatalogItem[] = [
  {
    key: "conversations.total",
    labelKey: "metricsCatalog.conversationsTotal",
    category: "conversations",
    unit: "count",
  },
  {
    key: "conversations.open",
    labelKey: "metricsCatalog.conversationsOpen",
    category: "conversations",
    unit: "count",
  },
  {
    key: "conversations.resolved",
    labelKey: "metricsCatalog.conversationsResolved",
    category: "conversations",
    unit: "count",
  },
  {
    key: "messages.sent",
    labelKey: "metricsCatalog.messagesSent",
    category: "conversations",
    unit: "count",
  },
  {
    key: "messages.delivered",
    labelKey: "metricsCatalog.messagesDelivered",
    category: "conversations",
    unit: "count",
  },
  {
    key: "messages.read",
    labelKey: "metricsCatalog.messagesRead",
    category: "conversations",
    unit: "count",
  },
  {
    key: "messages.failed",
    labelKey: "metricsCatalog.messagesFailed",
    category: "conversations",
    unit: "count",
  },
  { key: "deals.count", labelKey: "metricsCatalog.dealsCount", category: "sales", unit: "count" },
  { key: "deals.won", labelKey: "metricsCatalog.dealsWon", category: "sales", unit: "count" },
  {
    key: "deals.revenue",
    labelKey: "metricsCatalog.dealsRevenue",
    category: "sales",
    unit: "currency",
  },
  {
    key: "deals.pipeline_value",
    labelKey: "metricsCatalog.dealsPipelineValue",
    category: "sales",
    unit: "currency",
  },
  {
    key: "campaigns.sent",
    labelKey: "metricsCatalog.campaignsSent",
    category: "marketing",
    unit: "count",
  },
  {
    key: "campaigns.delivered",
    labelKey: "metricsCatalog.campaignsDelivered",
    category: "marketing",
    unit: "count",
  },
  {
    key: "campaigns.ctr",
    labelKey: "metricsCatalog.campaignsCtr",
    category: "marketing",
    unit: "count",
  },
  { key: "ai.requests", labelKey: "metricsCatalog.aiRequests", category: "ai", unit: "count" },
  { key: "ai.tokens", labelKey: "metricsCatalog.aiTokens", category: "ai", unit: "count" },
  { key: "ai.cost", labelKey: "metricsCatalog.aiCost", category: "ai", unit: "currency" },
  {
    key: "workflow.runs",
    labelKey: "metricsCatalog.workflowRuns",
    category: "workflow",
    unit: "count",
  },
  {
    key: "workflow.errors",
    labelKey: "metricsCatalog.workflowErrors",
    category: "workflow",
    unit: "count",
  },
  { key: "contacts.new", labelKey: "metricsCatalog.contactsNew", category: "crm", unit: "count" },
  { key: "leads.new", labelKey: "metricsCatalog.leadsNew", category: "crm", unit: "count" },
  {
    key: "leads.qualified",
    labelKey: "metricsCatalog.leadsQualified",
    category: "crm",
    unit: "count",
  },
];
