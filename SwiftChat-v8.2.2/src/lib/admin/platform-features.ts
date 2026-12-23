/**
 * Platform feature flags → app surfaces.
 *
 * Super Admin → Platform Settings → Feature toggles turns whole modules on
 * or off for the entire platform. This module is the single place that maps
 * a flag to the routes it governs, so navigation, the command palette and
 * route guards all agree.
 *
 * Client-safe: no server imports.
 */
import { PLATFORM_FEATURE_DEFAULTS } from "@/lib/admin/platform-runtime.functions";
import { PLAN_MODULES, planModulesForRoute, type PlanModule } from "@/lib/billing/plan-modules";

/** Route prefixes governed by each feature flag. */
export const FEATURE_ROUTE_PREFIXES: Record<string, string[]> = {
  ai_assistant: ["/ai-studio", "/sales-ai", "/ai-"],
  sales_crm: ["/deals", "/sales", "/products", "/quotes", "/invoices", "/activities"],
  marketing: [
    "/marketing",
    "/campaigns",
    "/broadcasts",
    "/campaign-templates",
    "/drip",
    "/scheduling",
    "/audience",
    "/segments",
    "/contact-lists",
    "/social",
  ],
  automations: ["/automations", "/workflows"],
  bi: ["/bi", "/reports", "/analytics", "/insights"],
  kb_rag: ["/knowledge"],
  project_management: ["/projects"],
  commerce: ["/commerce"],
  booking: ["/booking"],
  helpdesk: ["/helpdesk", "/satisfaction"],
  live_chat: ["/livechat"],
  chatbots: ["/chatbots", "/wa-chatbot"],
};

/** Flags that only affect in-page behaviour (no dedicated routes). */
export const NON_ROUTE_FEATURES = ["voice_notes", "beta_features"] as const;

export type SubFeature = { k: string; label: string; prefixes: string[] };

/**
 * Finer-grained toggles nested under a parent module. Stored in the same
 * `feature_flags` settings blob under the dotted key `${parent}.${sub}`, so
 * turning the whole module off still wins — a sub-toggle only matters while
 * its parent is on.
 */
export const FEATURE_SUB_FEATURES: Record<string, SubFeature[]> = {
  ai_assistant: [
    { k: "ai_studio", label: "AI Studio", prefixes: ["/ai-studio"] },
    { k: "sales_ai", label: "Sales AI", prefixes: ["/sales-ai"] },
  ],
  sales_crm: [
    { k: "deals_pipeline", label: "Deals & pipeline", prefixes: ["/deals", "/sales"] },
    { k: "products", label: "Products", prefixes: ["/products"] },
    { k: "quotes_invoices", label: "Quotes & invoices", prefixes: ["/quotes", "/invoices"] },
    { k: "activities", label: "Activities", prefixes: ["/activities"] },
  ],
  marketing: [
    {
      k: "campaigns",
      label: "Campaigns & broadcasts",
      prefixes: ["/campaigns", "/broadcasts", "/campaign-templates"],
    },
    { k: "drip", label: "Drip sequences & scheduling", prefixes: ["/drip", "/scheduling"] },
    {
      k: "audience",
      label: "Audience & segments",
      prefixes: ["/audience", "/segments", "/contact-lists"],
    },
    { k: "social", label: "Social inbox", prefixes: ["/social"] },
  ],
  automations: [
    { k: "workflow_builder", label: "Workflow builder", prefixes: ["/automations", "/workflows"] },
    { k: "webhooks", label: "Webhook automations", prefixes: ["/webhook-automation"] },
    { k: "billing_automation", label: "Billing automation", prefixes: ["/billing-automation"] },
  ],
  bi: [
    { k: "reports", label: "Reports", prefixes: ["/reports"] },
    { k: "analytics", label: "Analytics dashboards", prefixes: ["/analytics"] },
    { k: "forecasting", label: "Forecasting", prefixes: ["/forecasting"] },
  ],
  project_management: [
    { k: "tasks", label: "Tasks", prefixes: ["/projects/tasks"] },
    { k: "board", label: "Kanban board", prefixes: ["/projects/board"] },
    { k: "team", label: "Team workload", prefixes: ["/projects/team"] },
  ],
  commerce: [
    { k: "catalog", label: "WhatsApp catalog", prefixes: ["/commerce/wa-catalog"] },
    { k: "payment_links", label: "Payment links", prefixes: ["/commerce/payment-links"] },
    { k: "inventory", label: "Inventory", prefixes: ["/commerce/inventory"] },
    { k: "shipping", label: "Shipping", prefixes: ["/commerce/shipping"] },
  ],
  helpdesk: [
    { k: "tickets", label: "Support tickets", prefixes: ["/helpdesk"] },
    { k: "satisfaction", label: "Satisfaction surveys", prefixes: ["/satisfaction"] },
  ],
  live_chat: [
    { k: "widget", label: "Chat widget", prefixes: ["/livechat"] },
    { k: "bots", label: "Live chat bots", prefixes: ["/livechat/bots"] },
  ],
  chatbots: [
    { k: "whatsapp_bot", label: "WhatsApp bot", prefixes: ["/wa-chatbot"] },
    { k: "website_bot", label: "Website chatbot", prefixes: ["/chatbots"] },
  ],
};

export function isFeatureEnabled(
  features: Record<string, boolean> | undefined,
  key: string,
): boolean {
  if (!features) return PLATFORM_FEATURE_DEFAULTS[key] ?? true;
  return features[key] ?? PLATFORM_FEATURE_DEFAULTS[key] ?? true;
}

/** Is a sub-feature on? False whenever its parent module is off. */
export function isSubFeatureEnabled(
  features: Record<string, boolean> | undefined,
  parentKey: string,
  subKey: string,
): boolean {
  if (!isFeatureEnabled(features, parentKey)) return false;
  return (features?.[`${parentKey}.${subKey}`] as boolean | undefined) ?? true;
}

function matchesRoutePrefix(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(prefix.endsWith("-") ? prefix : `${prefix}/`);
}

/**
 * Is a given app path allowed by the current platform feature flags?
 * Paths not governed by any flag are always allowed.
 */
export function isRouteEnabled(
  features: Record<string, boolean> | undefined,
  path: string,
): boolean {
  for (const [flag, prefixes] of Object.entries(FEATURE_ROUTE_PREFIXES)) {
    if (!isFeatureEnabled(features, flag)) {
      if (prefixes.some((p) => matchesRoutePrefix(path, p))) return false;
      continue;
    }
    for (const sub of FEATURE_SUB_FEATURES[flag] ?? []) {
      if (sub.prefixes.some((p) => matchesRoutePrefix(path, p))) {
        if (!isSubFeatureEnabled(features, flag, sub.k)) return false;
      }
    }
  }
  // A module the workspace's plan turns off (see applyPlanGates).
  if (planModuleForRoute(features, path)) return false;
  // A required plugin that is not installed in this workspace (see applyPluginGates).
  if (pluginForRoute(features, path)) return false;
  return true;
}

/**
 * Plugin install gating. Super Admin → Feature toggles → "Require plugin
 * install" sets `plugin_required.<slug>` per plugin (off by default). For a
 * required plugin, its routes need an active install in the workspace:
 * applyPluginGates marks a missing one as `plugin:<slug>: false`, which
 * isRouteEnabled then honours, so navigation, the command palette and the
 * route guard all agree. WhatsApp Cloud API is core and never gated.
 * Note: this hides surfaces in the app; server functions are not gated.
 */
export const PLUGIN_ROUTE_PREFIXES: Record<string, { label: string; prefixes: string[] }> = {
  "ai-assistant": { label: "AI Assistant", prefixes: FEATURE_ROUTE_PREFIXES.ai_assistant },
  "appointment-booking": { label: "Appointment Booking", prefixes: FEATURE_ROUTE_PREFIXES.booking },
  "bi-analytics": { label: "BI & Analytics", prefixes: FEATURE_ROUTE_PREFIXES.bi },
  "client-portal": { label: "Client Portal", prefixes: ["/portal", "/client-portal"] },
  helpdesk: { label: "Helpdesk & Ticketing", prefixes: FEATURE_ROUTE_PREFIXES.helpdesk },
  "live-chat-widget": { label: "Live Chat Widget", prefixes: FEATURE_ROUTE_PREFIXES.live_chat },
  "social-studio": { label: "Social Studio Scheduler", prefixes: ["/social"] },
  "whatsapp-commerce": { label: "WhatsApp Commerce", prefixes: FEATURE_ROUTE_PREFIXES.commerce },
  "workflow-builder": {
    label: "No-Code Workflow Builder",
    prefixes: FEATURE_ROUTE_PREFIXES.automations,
  },
};

export const pluginRequiredKey = (slug: string) => `plugin_required.${slug}`;
const pluginMissingKey = (slug: string) => `plugin:${slug}`;

/** Plugins the platform currently requires an install for. */
export function requiredPluginSlugs(features: Record<string, boolean> | undefined): string[] {
  return Object.keys(PLUGIN_ROUTE_PREFIXES).filter(
    (slug) => features?.[pluginRequiredKey(slug)] === true,
  );
}

/** Features with every required-but-not-installed plugin switched off. */
export function applyPluginGates(
  features: Record<string, boolean>,
  installedSlugs: readonly string[],
): Record<string, boolean> {
  const out = { ...features };
  for (const slug of requiredPluginSlugs(features)) {
    if (!installedSlugs.includes(slug)) out[pluginMissingKey(slug)] = false;
  }
  return out;
}

/** The required plugin that blocks a path in this workspace, if any. */
export function pluginForRoute(
  features: Record<string, boolean> | undefined,
  path: string,
): string | null {
  for (const [slug, { prefixes }] of Object.entries(PLUGIN_ROUTE_PREFIXES)) {
    if (features?.[pluginMissingKey(slug)] !== false) continue;
    if (prefixes.some((p) => matchesRoutePrefix(path, p))) return slug;
  }
  return null;
}

/** The flag that governs a path, if any (used for the "module disabled" screen). */
export function featureForRoute(path: string): string | null {
  for (const [flag, prefixes] of Object.entries(FEATURE_ROUTE_PREFIXES)) {
    if (prefixes.some((p) => matchesRoutePrefix(path, p))) return flag;
  }
  return null;
}

/**
 * Plan module gating. Super Admin → Plan Features → Modules turns a module
 * off per subscription plan (`modules.<key>` in plans.features). The active
 * workspace's plan is merged into the effective features as
 * `plan:<module>: false`, which isRouteEnabled honours, so navigation, the
 * command palette and the route guard all agree.
 * Note: this hides surfaces in the app; server functions are not gated.
 */
const planBlockedKey = (moduleKey: string) => `plan:${moduleKey}`;

/** Features with every module the plan turns off marked as blocked. */
export function applyPlanGates(
  features: Record<string, boolean>,
  moduleOn: (moduleKey: string) => boolean,
): Record<string, boolean> {
  let out: Record<string, boolean> | null = null;
  for (const m of PLAN_MODULES) {
    if (moduleOn(m.key)) continue;
    out ??= { ...features };
    out[planBlockedKey(m.key)] = false;
  }
  return out ?? features;
}

/** The plan module that blocks a path in this workspace, if any. */
export function planModuleForRoute(
  features: Record<string, boolean> | undefined,
  path: string,
): PlanModule | null {
  if (!features) return null;
  return planModulesForRoute(path).find((m) => features[planBlockedKey(m.key)] === false) ?? null;
}
