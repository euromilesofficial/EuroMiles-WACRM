/**
 * App modules that a subscription plan can switch on or off.
 *
 * Super Admin → Plan Features shows one "Modules" row per entry (feature key
 * `modules.<key>`). Every module defaults to ON for every tier, so a plan only
 * loses a module when a super admin turns it off explicitly — existing
 * workspaces keep everything they have today.
 *
 * Enforcement is route-based, like the platform feature toggles: navigation,
 * the command palette and the route guard hide a module's pages for
 * workspaces whose plan has it off (see applyPlanGates in
 * src/lib/admin/platform-features.ts).
 *
 * Client-safe: no server imports, no icons.
 */

export type PlanModule = {
  key: string;
  label: string;
  description: string;
  prefixes: string[];
};

export const PLAN_MODULES: PlanModule[] = [
  {
    key: "ai_assistant",
    label: "AI Studio & Sales AI",
    description: "AI studio, sales AI and AI analytics pages.",
    prefixes: ["/ai-studio", "/sales-ai", "/ai-"],
  },
  {
    key: "omnichannel_ai",
    label: "Omnichannel AI",
    description: "AI agents across every connected channel.",
    prefixes: ["/omnichannel-ai"],
  },
  {
    key: "sales_crm",
    label: "Sales CRM",
    description: "Deals, pipelines, products, quotes, invoices and activities.",
    prefixes: ["/deals", "/sales", "/products", "/quotes", "/invoices", "/activities"],
  },
  {
    key: "forecasting",
    label: "Sales forecasting",
    description: "Revenue forecasts from the pipeline.",
    prefixes: ["/forecasting"],
  },
  {
    key: "marketing",
    label: "Marketing",
    description: "Campaigns, broadcasts, drip sequences, audiences and segments.",
    prefixes: [
      "/marketing",
      "/campaigns",
      "/broadcasts",
      "/campaign-templates",
      "/campaign-analytics",
      "/drip",
      "/scheduling",
      "/audience",
      "/segments",
      "/contact-lists",
    ],
  },
  {
    key: "social",
    label: "Social media",
    description: "Social inbox, publishing and insights.",
    prefixes: ["/social"],
  },
  {
    key: "automations",
    label: "Automations",
    description: "Workflow builder, automation flows and webhook automations.",
    prefixes: [
      "/automations",
      "/workflows",
      "/automation-flows",
      "/webhook-automation",
      "/billing-automation",
    ],
  },
  {
    key: "chatbots",
    label: "Chatbots",
    description: "WhatsApp and website chatbot builders.",
    prefixes: ["/chatbots", "/wa-chatbot"],
  },
  {
    key: "live_chat",
    label: "Live chat",
    description: "Website chat widget, bots and live chat analytics.",
    prefixes: ["/livechat", "/livechat-analytics"],
  },
  {
    key: "widgets",
    label: "Website widgets",
    description: "Embeddable website widgets.",
    prefixes: ["/widgets"],
  },
  {
    key: "messenger",
    label: "Messenger",
    description: "Facebook Messenger inbox channel.",
    prefixes: ["/messenger"],
  },
  {
    key: "telegram",
    label: "Telegram",
    description: "Telegram sessions and channel.",
    prefixes: ["/telegram-sessions"],
  },
  {
    key: "voice_calls",
    label: "Voice calls",
    description: "Calling and call analytics.",
    prefixes: ["/call-analytics"],
  },
  {
    key: "helpdesk",
    label: "Helpdesk",
    description: "Tickets, SLAs, macros and satisfaction surveys.",
    prefixes: ["/helpdesk", "/satisfaction"],
  },
  {
    key: "kb_rag",
    label: "Knowledge base",
    description: "Knowledge base articles used by AI answers.",
    prefixes: ["/knowledge"],
  },
  {
    key: "commerce",
    label: "Commerce",
    description: "WhatsApp catalog, payment links, inventory and shipping.",
    prefixes: ["/commerce"],
  },
  {
    key: "booking",
    label: "Appointment booking",
    description: "Booking pages and calendars.",
    prefixes: ["/booking"],
  },
  {
    key: "project_management",
    label: "Projects",
    description: "Projects, tasks, boards and team workload.",
    prefixes: ["/projects"],
  },
  {
    key: "bi",
    label: "BI & reports",
    description: "Reports, analytics dashboards and insights.",
    prefixes: ["/bi", "/reports", "/analytics", "/insights", "/omnichannel-analytics"],
  },
  {
    key: "vcards",
    label: "Digital business cards",
    description: "vCard pages for the team.",
    prefixes: ["/vcards"],
  },
  {
    key: "developer",
    label: "Developer tools",
    description: "API keys, developer portal and developer tools.",
    prefixes: ["/developer", "/developer-portal", "/developer-tools", "/api-config"],
  },
];

export const planModuleFeatureKey = (key: string) => `modules.${key}`;

function matchesPrefix(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(prefix.endsWith("-") ? prefix : `${prefix}/`);
}

/** Modules whose pages include this path. */
export function planModulesForRoute(path: string): PlanModule[] {
  return PLAN_MODULES.filter((m) => m.prefixes.some((p) => matchesPrefix(path, p)));
}
