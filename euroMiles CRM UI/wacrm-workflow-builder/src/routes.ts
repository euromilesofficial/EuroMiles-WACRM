/* Single source of truth for routes, links, nav and breadcrumbs.
   Every in-app link is built with `href` below, so paths cannot drift. Query parameters carry filters (for example #/workflows?status=Paused). */

export type Scope = "My" | "Team";
export type Route =
  | { name: "welcome" }
  | { name: "hub" }
  | { name: "workflows"; status: string; scope: Scope; q: string }
  | { name: "canvas"; id: string; tab: "canvas" | "versions" | "settings"; ai: boolean }
  | { name: "executions"; runId: string | null }
  | { name: "analytics"; tab: string; wf: string | null }
  | { name: "templates" }
  | { name: "connections" }
  | { name: "settings"; id: string | null }
  | { name: "account"; section: string }
  | { name: "states" }
  | { name: "notFound"; path: string };

export const ACCOUNT_SECTIONS = ["profile", "workspace", "billing", "team", "api", "help"] as const;

export function parseRoute(hash: string): Route {
  const [pathPart = "", query = ""] = hash.replace(/^#/, "").split("?");
  const qs = new URLSearchParams(query);
  const seg = pathPart.split("/").filter(Boolean).map((s) => decodeURIComponent(s));
  const [a, b, c] = seg;
  switch (a) {
    case undefined: return { name: "hub" };
    case "welcome": return { name: "welcome" };
    case "workflows": return { name: "workflows", status: qs.get("status") ?? "All Status", scope: qs.get("scope") === "Team" ? "Team" : "My", q: qs.get("q") ?? "" };
    case "canvas": return { name: "canvas", id: b ?? "new", tab: c === "versions" || c === "settings" ? c : "canvas", ai: c === "ai" };
    case "ai": return { name: "canvas", id: "new", tab: "canvas", ai: true };
    case "executions": return { name: "executions", runId: b ?? null };
    case "analytics": return { name: "analytics", tab: qs.get("tab") ?? "Node Funnel", wf: qs.get("wf") };
    case "health": return { name: "analytics", tab: "Portfolio Health", wf: null };
    case "templates": return { name: "templates" };
    case "connections": return { name: "connections" };
    case "settings": return { name: "settings", id: b ?? null };
    case "account": return { name: "account", section: ACCOUNT_SECTIONS.includes(b as (typeof ACCOUNT_SECTIONS)[number]) ? (b as string) : "profile" };
    case "states": return { name: "states" };
    default: return { name: "notFound", path: pathPart };
  }
}

function qs(o: Record<string, string | undefined>): string {
  const p = new URLSearchParams();
  Object.entries(o).forEach(([k, v]) => { if (v) p.set(k, v); });
  const s = p.toString();
  return s ? `?${s}` : "";
}

export const href = {
  hub: () => "#/",
  welcome: () => "#/welcome",
  workflows: (o: { status?: string; scope?: Scope; q?: string } = {}) => `#/workflows${qs({ status: o.status && o.status !== "All Status" ? o.status : undefined, scope: o.scope === "Team" ? "Team" : undefined, q: o.q })}`,
  canvas: (id: string, tab: "canvas" | "versions" | "settings" = "canvas", ai = false) => `#/canvas/${encodeURIComponent(id)}${tab !== "canvas" ? `/${tab}` : ai ? "/ai" : ""}`,
  aiBuilder: () => "#/ai",
  executions: (runId?: string) => (runId ? `#/executions/${encodeURIComponent(runId)}` : "#/executions"),
  analytics: (o: { tab?: string; wf?: string } = {}) => `#/analytics${qs({ tab: o.tab, wf: o.wf })}`,
  templates: () => "#/templates",
  connections: () => "#/connections",
  settings: (id?: string) => (id ? `#/settings/${encodeURIComponent(id)}` : "#/settings"),
  account: (section = "profile") => `#/account/${section}`,
  states: () => "#/states"
};

export interface NavItem { key: Route["name"]; label: string; icon: string; href: string; match: (r: Route) => boolean }
export const NAV: NavItem[] = [
  { key: "hub", label: "Workflow Builder", icon: "flow", href: href.hub(), match: (r) => r.name === "hub" || r.name === "welcome" },
  { key: "workflows", label: "Workflows", icon: "grid", href: href.workflows(), match: (r) => r.name === "workflows" || (r.name === "canvas" && r.id !== "new") },
  { key: "executions", label: "Executions", icon: "play", href: href.executions(), match: (r) => r.name === "executions" },
  { key: "templates", label: "Templates", icon: "template", href: href.templates(), match: (r) => r.name === "templates" },
  { key: "connections", label: "Connections", icon: "link", href: href.connections(), match: (r) => r.name === "connections" },
  { key: "analytics", label: "Analytics", icon: "chart", href: href.analytics(), match: (r) => r.name === "analytics" },
  { key: "settings", label: "Settings", icon: "settings", href: href.settings(), match: (r) => r.name === "settings" || r.name === "account" }
];

export interface Crumb { label: string; href?: string }
export function crumbsFor(r: Route, wfName?: string): Crumb[] {
  const base: Crumb[] = [{ label: "Automation" }, { label: "Workflow Builder", href: href.hub() }];
  switch (r.name) {
    case "hub": return [...base];
    case "welcome": return [...base, { label: "Welcome" }];
    case "workflows": return [...base, { label: "Workflows" }];
    case "canvas": return r.id === "new" ? [...base, { label: "New workflow" }] : [...base, { label: "Workflows", href: href.workflows() }, { label: wfName ?? "Workflow", href: href.canvas(r.id) }, ...(r.tab !== "canvas" ? [{ label: r.tab === "versions" ? "Versions" : "Settings" }] : [])];
    case "executions": return [...base, { label: "Executions", href: href.executions() }, ...(r.runId ? [{ label: r.runId }] : [])];
    case "analytics": return [...base, { label: "Analytics", href: href.analytics() }, { label: r.tab }];
    case "templates": return [...base, { label: "Templates" }];
    case "connections": return [...base, { label: "Integrations" }];
    case "settings": return [...base, { label: "Settings", href: href.settings() }, ...(r.id ? [{ label: wfName ?? "Workflow" }] : [])];
    case "account": return [{ label: "Account", href: href.account() }, { label: r.section[0].toUpperCase() + r.section.slice(1) }];
    case "states": return [...base, { label: "UI states" }];
    default: return [...base];
  }
}
