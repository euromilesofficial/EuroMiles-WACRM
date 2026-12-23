import {
  LayoutDashboard,
  BadgeCheck,
  MessagesSquare,
  Users,
  Building2,
  Handshake,
  Send,
  Zap,
  Sparkles,
  BarChart3,
  FileBarChart,
  Settings,
  UsersRound,
  CreditCard,
  ShieldCheck,
  KeyRound,
  UserCircle,
  Shield,
  ShieldAlert,
  Bell,
  Volume2,
  Target,
  Heart,
  Sliders,
  Tag,
  Activity,
  BookOpen,
  TrendingUp,
  Package,
  FileText,
  Receipt,
  CalendarClock,
  Download,
  Bot,
  Workflow,
  ListTodo,
  LifeBuoy,
  ListTree,
  Timer,
  Terminal,
  Tags,
  Star,
  LayoutGrid,
  MessageCircle,
  ShoppingCart,
  Store,
  Palette,
  Code2,
  Link2,
  Smile,
  Boxes,
  Search,
  Globe,
  Tags as TagsIcon,
  Wrench,
  Plus,
  BookUser,
  Webhook,
  Radio,
  PhoneCall,
  Plug,
  Share2,
  IdCard,
  Mail,
  Instagram,
  FolderKanban,
  Kanban,
} from "lucide-react";
import { docsUrl } from "@/lib/docs/links";
import { SHOW_RESOURCE_LINKS } from "@/lib/docs/visibility";

/** Returns true when a deeper sibling route anywhere in `items` matches `pathname`. */
export function isNavPathShadowed(
  to: string,
  pathname: string,
  items: ReadonlyArray<{ to?: string }> = NAV_ITEMS,
): boolean {
  if (pathname === to) return false;
  return items.some(
    (other) =>
      !!other.to &&
      other.to !== to &&
      other.to.startsWith(`${to}/`) &&
      (pathname === other.to || pathname.startsWith(`${other.to}/`)),
  );
}

export type NavItem = {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  badge?: number;
  shortcut?: string;
  group:
    | "inbox"
    | "workspace"
    | "communications"
    | "crm"
    | "projects"
    | "marketing"
    | "automation"
    | "insights"
    | "api"
    | "customization"
    | "settings"
    | "admin";
  /** Optional sub-group label used to nest items under the main nav group. */
  category?: string;
  /** Optional third level: groups items inside a `category` into a nested collapsible sub-group. */
  subcategory?: string;
  /** Permission required to see this menu item. Omit for public-in-app items. */
  permission?: string;
  /**
   * Feature permission for one area of a module (e.g. `social.approve`),
   * required IN ADDITION to `permission`, so turning the module off still
   * hides every area of it.
   */
  feature?: string;
  /** When true, `to` is an external URL and renders as <a target="_blank">. */
  external?: boolean;
  /** When true, active state requires an exact pathname match. */
  exact?: boolean;
  /** Optional hash (no "#") for in-page deep links, e.g. Social Studio tabs. */
  hash?: string;
  /** When true, also matches when the URL has no hash (default tab on the route). */
  defaultHash?: boolean;
};

/**
 * Flat navigation authority. Top-level `group`s organize related workflows;
 * depth is expressed through `category`, which the sidebar renders as a
 * collapsible sub-group.
 */
/**
 * Stable, unique React key for a nav item.
 *
 * `to` alone is NOT unique: 13 paths are reused by several entries that differ
 * only by `hash` or `label` (Social Studio alone has six `/social` rows, plus
 * /reports, /profile, /inbox, /dashboard, /contacts and others). Keying lists
 * by `to` produced dozens of "Encountered two children with the same key"
 * errors, and React warns that duplicate keys may duplicate or omit children —
 * so menu entries could silently render wrong.
 */
export function navKey(item: Pick<NavItem, "to" | "hash" | "label">): string {
  return `${item.to}#${item.hash ?? ""}|${item.label}`;
}

/**
 * Turns one category's items into sidebar nodes, nesting items that share a
 * `subcategory` under a sub-group (placed where its first item appears).
 */
export function nestSubcategories<T extends { children?: T[]; label: string }>(
  items: NavItem[],
  toLeaf: (item: NavItem) => T,
): T[] {
  const nodes: T[] = [];
  const subGroups = new Map<string, T>();
  for (const it of items) {
    if (!it.subcategory) {
      nodes.push(toLeaf(it));
      continue;
    }
    let sub = subGroups.get(it.subcategory);
    if (!sub) {
      sub = { label: it.subcategory, children: [] } as unknown as T;
      subGroups.set(it.subcategory, sub);
      nodes.push(sub);
    }
    sub.children!.push(toLeaf(it));
  }
  return nodes;
}

export const NAV_ITEMS: NavItem[] = [
  // ── Workspace ───────────────────────────────────────────────
  {
    to: "/dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    group: "workspace",
    permission: "page.dashboard",
  },
  {
    to: "/inbox",
    label: "Inbox",
    icon: MessagesSquare,
    group: "inbox",
    permission: "page.inbox",
  },
  { to: "/global-search", label: "Global Search", icon: Search, group: "workspace" },

  // ── Communications ──────────────────────────────────────────
  // One category per channel so every WhatsApp surface sits together and the
  // other providers are grouped by their own features. Channel *connection*
  // and bot settings (Instagram, Email, SMS, …) live only under API
  // Configurations — never link /api-config/* from here.
  {
    to: "/whatsapp-templates",
    label: "Templates",
    icon: FileText,
    group: "communications",
    category: "WhatsApp",
    exact: true,
    permission: "page.templates",
  },
  {
    to: "/whatsapp-templates/drafts",
    label: "Draft Templates",
    icon: FileText,
    group: "communications",
    category: "WhatsApp",
    permission: "page.templates",
  },
  {
    to: "/whatsapp-templates/create",
    label: "Create Meta Template",
    icon: Plus,
    group: "communications",
    category: "WhatsApp",
    permission: "page.templates",
  },
  {
    to: "/wa-chatbot",
    label: "WhatsApp Chatbot",
    icon: Bot,
    group: "communications",
    category: "WhatsApp",
    permission: "page.chatbots",
  },
  {
    to: "/commerce/wa-catalog",
    label: "WhatsApp Catalog",
    icon: Store,
    group: "communications",
    category: "WhatsApp",
    permission: "page.commerce",
    feature: "commerce.catalog",
  },

  {
    to: "/messenger/send",
    label: "Send Message",
    icon: Send,
    group: "communications",
    category: "Messenger",
    permission: "page.inbox",
  },

  {
    to: "/telegram-sessions",
    label: "Telegram Sessions",
    icon: Send,
    group: "communications",
    category: "Telegram",
    permission: "page.channels",
  },

  {
    to: "/livechat",
    label: "Live Chat",
    icon: MessageCircle,
    group: "communications",
    category: "Live Chat",
    exact: true,
    permission: "page.livechat",
  },
  {
    to: "/livechat/overview",
    label: "Overview",
    icon: LayoutGrid,
    group: "communications",
    category: "Live Chat",
    permission: "page.livechat",
  },
  {
    to: "/livechat/bots",
    label: "Live Chat Bots",
    icon: Bot,
    group: "communications",
    category: "Live Chat",
    permission: "page.livechat",
    feature: "livechat.setup",
  },
  {
    to: "/livechat/widget-sdk",
    label: "Widget SDK",
    icon: Code2,
    group: "communications",
    category: "Live Chat",
    permission: "page.livechat",
    feature: "livechat.setup",
  },

  {
    to: "/helpdesk",
    label: "Ticket Queue",
    icon: LifeBuoy,
    group: "communications",
    category: "Helpdesk",
    subcategory: "Tickets",
    exact: true,
    permission: "page.helpdesk",
  },
  {
    to: "/helpdesk/manage",
    label: "Manage Tickets",
    icon: ListTree,
    group: "communications",
    category: "Helpdesk",
    subcategory: "Tickets",
    permission: "page.helpdesk",
  },
  {
    to: "/helpdesk/organization",
    label: "Teams & Assignees",
    icon: Users,
    group: "communications",
    category: "Helpdesk",
    subcategory: "Tickets",
    permission: "page.helpdesk",
    feature: "helpdesk.setup",
  },
  {
    to: "/helpdesk/sla",
    label: "SLA Monitor",
    icon: Timer,
    group: "communications",
    category: "Helpdesk",
    subcategory: "SLA & Automation",
    permission: "page.helpdesk",
  },
  {
    to: "/helpdesk/sla-management",
    label: "SLA Setup",
    icon: Timer,
    group: "communications",
    category: "Helpdesk",
    subcategory: "SLA & Automation",
    permission: "page.helpdesk",
    feature: "helpdesk.setup",
  },
  {
    to: "/helpdesk/macros",
    label: "Macros",
    icon: Zap,
    group: "communications",
    category: "Helpdesk",
    subcategory: "SLA & Automation",
    permission: "page.helpdesk",
    feature: "helpdesk.setup",
  },
  {
    to: "/helpdesk/categories",
    label: "Categories",
    icon: Tags,
    group: "communications",
    category: "Helpdesk",
    subcategory: "SLA & Automation",
    permission: "page.helpdesk",
    feature: "helpdesk.setup",
  },
  {
    to: "/helpdesk/csat",
    label: "Ticket CSAT",
    icon: Star,
    group: "communications",
    category: "Helpdesk",
    subcategory: "Insights",
    permission: "page.helpdesk",
    feature: "helpdesk.insights",
  },
  {
    to: "/helpdesk/readiness",
    label: "Readiness",
    icon: ShieldCheck,
    group: "communications",
    category: "Helpdesk",
    subcategory: "Insights",
    permission: "page.helpdesk",
    feature: "helpdesk.insights",
  },

  {
    to: "/satisfaction",
    label: "Surveys",
    icon: Smile,
    group: "communications",
    category: "CSAT & Feedback",
    exact: true,
    permission: "page.satisfaction",
  },
  {
    to: "/satisfaction/templates",
    label: "Survey Templates",
    icon: FileText,
    group: "communications",
    category: "CSAT & Feedback",
    permission: "page.satisfaction",
    feature: "satisfaction.setup",
  },
  {
    to: "/satisfaction/automations",
    label: "Survey Automations",
    icon: Zap,
    group: "communications",
    category: "CSAT & Feedback",
    permission: "page.satisfaction",
    feature: "satisfaction.setup",
  },
  {
    to: "/satisfaction/analytics",
    label: "Feedback Analytics",
    icon: BarChart3,
    group: "communications",
    category: "CSAT & Feedback",
    permission: "page.satisfaction",
    feature: "satisfaction.insights",
  },
  {
    to: "/satisfaction/agents",
    label: "Agent Ratings",
    icon: Users,
    group: "communications",
    category: "CSAT & Feedback",
    permission: "page.satisfaction",
    feature: "satisfaction.insights",
  },
  {
    to: "/satisfaction/departments",
    label: "Department Ratings",
    icon: Building2,
    group: "communications",
    category: "CSAT & Feedback",
    permission: "page.satisfaction",
    feature: "satisfaction.insights",
  },

  // Pages found unlinked by the 2026-10-26 nav audit.
  {
    to: "/crm",
    label: "CRM Hub",
    icon: LayoutGrid,
    group: "crm",
    category: "Customers",
    permission: "page.contacts",
  },
  {
    to: "/identity",
    label: "Customer Info",
    icon: Users,
    group: "crm",
    category: "Customers",
    permission: "page.contacts",
  },
  {
    to: "/marketing",
    label: "Marketing Overview",
    icon: LayoutGrid,
    group: "marketing",
    category: "Campaigns",
    permission: "page.campaigns",
  },

  // ── CRM & Sales ─────────────────────────────────────────────
  {
    to: "/leads",
    label: "Leads",
    icon: Target,
    group: "crm",
    category: "Customers",
    permission: "page.leads",
  },
  {
    to: "/contacts",
    label: "Contacts",
    icon: Users,
    group: "crm",
    category: "Customers",
    permission: "page.contacts",
  },
  {
    to: "/customers",
    label: "Customers",
    icon: Heart,
    group: "crm",
    category: "Customers",
    permission: "page.contacts",
  },
  {
    to: "/companies",
    label: "Companies",
    icon: Building2,
    group: "crm",
    category: "Customers",
    permission: "page.companies",
  },
  {
    to: "/vcards",
    label: "Digital Cards",
    icon: IdCard,
    group: "crm",
    category: "Customers",
    permission: "page.contacts",
  },

  {
    to: "/deals",
    label: "Deals",
    icon: Handshake,
    group: "crm",
    category: "Sales",
    permission: "page.deals",
  },
  {
    to: "/sales",
    label: "Sales",
    icon: TrendingUp,
    group: "crm",
    category: "Sales",
    permission: "page.deals",
  },
  {
    to: "/products",
    label: "Products",
    icon: Package,
    group: "crm",
    category: "Sales",
    permission: "page.products",
  },
  {
    to: "/quotes",
    label: "Quotes",
    icon: FileText,
    group: "crm",
    category: "Sales",
    permission: "page.sales_docs",
  },
  {
    to: "/invoices",
    label: "Invoices",
    icon: Receipt,
    group: "crm",
    category: "Sales",
    permission: "page.sales_docs",
  },
  {
    to: "/activities",
    label: "Activities",
    icon: CalendarClock,
    group: "crm",
    category: "Sales",
    permission: "page.tasks",
  },
  {
    to: "/booking",
    label: "Appointments",
    icon: CalendarClock,
    group: "crm",
    category: "Sales",
    exact: true,
    permission: "page.bookings",
  },
  {
    to: "/tasks",
    label: "CRM Tasks",
    icon: ListTodo,
    group: "crm",
    category: "Sales",
    permission: "page.tasks",
  },
  {
    to: "/sales-ai",
    label: "AI Sales Assistant",
    icon: Sparkles,
    group: "crm",
    category: "Sales",
    permission: "page.deals",
  },

  // Project work has its own workspace-scoped roles and task lifecycle.
  {
    to: "/projects",
    label: "Projects",
    icon: FolderKanban,
    group: "projects",
    exact: true,
    permission: "page.projects",
  },
  {
    to: "/projects/tasks",
    label: "Project Tasks",
    icon: ListTodo,
    group: "projects",
    exact: true,
    permission: "page.projects",
  },
  {
    to: "/projects/board",
    label: "Kanban Board",
    icon: Kanban,
    group: "projects",
    exact: true,
    permission: "page.projects",
  },
  {
    to: "/projects/team",
    label: "Project Team",
    icon: UsersRound,
    group: "projects",
    exact: true,
    permission: "page.projects",
  },

  {
    to: "/commerce",
    label: "Commerce",
    icon: ShoppingCart,
    group: "crm",
    category: "Commerce",
    exact: true,
    permission: "page.commerce",
  },
  {
    to: "/commerce/orders",
    label: "Orders",
    icon: Receipt,
    group: "crm",
    category: "Commerce",
    permission: "page.commerce",
  },
  {
    to: "/commerce/inventory",
    label: "Inventory",
    icon: Boxes,
    group: "crm",
    category: "Commerce",
    permission: "page.commerce",
    feature: "commerce.catalog",
  },
  {
    to: "/commerce/brands",
    label: "Brands",
    icon: TagsIcon,
    group: "crm",
    category: "Commerce",
    permission: "page.commerce",
    feature: "commerce.catalog",
  },
  {
    to: "/commerce/promotions",
    label: "Promotions",
    icon: Sparkles,
    group: "crm",
    category: "Commerce",
    permission: "page.commerce",
    feature: "commerce.promotions",
  },
  {
    to: "/commerce/payment-links",
    label: "Payment Links",
    icon: Link2,
    group: "crm",
    category: "Commerce",
    permission: "page.commerce",
    feature: "commerce.payments",
  },
  {
    to: "/commerce/shipping",
    label: "Shipping",
    icon: Package,
    group: "crm",
    category: "Commerce",
    permission: "page.commerce",
    feature: "commerce.setup",
  },
  {
    to: "/commerce/integrations",
    label: "Store Integrations",
    icon: Plug,
    group: "crm",
    category: "Commerce",
    permission: "page.commerce",
    feature: "commerce.setup",
  },

  // ── Marketing ───────────────────────────────────────────────
  {
    to: "/campaigns",
    label: "Campaigns",
    icon: Send,
    group: "marketing",
    category: "Campaigns",
    exact: true,
    permission: "page.campaigns",
  },
  {
    to: "/campaigns/dashboard",
    label: "Campaign Dashboard",
    icon: BarChart3,
    group: "marketing",
    category: "Campaigns",
    permission: "page.campaigns",
  },
  {
    to: "/broadcasts",
    label: "Broadcasts",
    icon: Send,
    group: "marketing",
    category: "Campaigns",
    permission: "page.campaigns",
    feature: "campaigns.send",
  },
  {
    to: "/campaign-templates",
    label: "Campaign Presets",
    icon: FileText,
    group: "marketing",
    category: "Campaigns",
    permission: "page.campaigns",
    feature: "campaigns.create",
  },
  {
    to: "/drip",
    label: "Drip Sequences",
    icon: Zap,
    group: "marketing",
    category: "Campaigns",
    permission: "page.automations",
  },
  {
    to: "/scheduling",
    label: "Scheduling",
    icon: CalendarClock,
    group: "marketing",
    category: "Campaigns",
    permission: "page.campaigns",
    feature: "campaigns.send",
  },

  {
    to: "/audience",
    label: "Audience",
    icon: UsersRound,
    group: "marketing",
    category: "Audience",
    permission: "page.audiences",
  },
  {
    to: "/segments",
    label: "Segments",
    icon: UsersRound,
    group: "marketing",
    category: "Audience",
    permission: "page.audiences",
  },
  {
    to: "/contact-lists",
    label: "Contact Lists",
    icon: UsersRound,
    group: "marketing",
    category: "Audience",
    permission: "page.audiences",
  },
  {
    to: "/phonebook",
    label: "Phonebook",
    icon: BookUser,
    group: "marketing",
    category: "Audience",
    permission: "page.audiences",
  },
  {
    to: "/consent",
    label: "Consent Center",
    icon: ShieldCheck,
    group: "marketing",
    category: "Audience",
    permission: "page.audiences",
  },

  {
    to: "/social",
    label: "Posts",
    icon: Share2,
    group: "marketing",
    category: "Social Studio",
    subcategory: "Publishing",
    hash: "posts",
    defaultHash: true,
    permission: "page.social",
    feature: "social.publish",
  },
  {
    to: "/social",
    label: "Timeline",
    icon: CalendarClock,
    group: "marketing",
    category: "Social Studio",
    subcategory: "Publishing",
    hash: "timeline",
    permission: "page.social",
    feature: "social.publish",
  },
  {
    to: "/social",
    label: "Scheduled Queue",
    icon: CalendarClock,
    group: "marketing",
    category: "Social Studio",
    subcategory: "Publishing",
    hash: "scheduled",
    permission: "page.social",
    feature: "social.publish",
  },
  {
    to: "/social",
    label: "Approval Queue",
    icon: ShieldCheck,
    group: "marketing",
    category: "Social Studio",
    subcategory: "Publishing",
    hash: "approvals",
    permission: "page.social",
    feature: "social.approve",
  },
  {
    to: "/social",
    label: "Post History",
    icon: BookOpen,
    group: "marketing",
    category: "Social Studio",
    subcategory: "Insights & Library",
    hash: "history",
    permission: "page.social",
    feature: "social.insights",
  },
  {
    to: "/social",
    label: "Post Performance",
    icon: BarChart3,
    group: "marketing",
    category: "Social Studio",
    subcategory: "Insights & Library",
    hash: "performance",
    permission: "page.social",
    feature: "social.insights",
  },
  {
    to: "/social",
    label: "Content Library",
    icon: BookOpen,
    group: "marketing",
    category: "Social Studio",
    subcategory: "Insights & Library",
    hash: "library",
    permission: "page.social",
    feature: "social.insights",
  },
  {
    to: "/social",
    label: "Instagram Feed",
    icon: Instagram,
    group: "marketing",
    category: "Social Studio",
    subcategory: "Channels & Feeds",
    hash: "feed",
    permission: "page.social",
    feature: "social.channels",
  },
  {
    to: "/social",
    label: "Social Channels",
    icon: Plug,
    group: "marketing",
    category: "Social Studio",
    subcategory: "Channels & Feeds",
    hash: "channels",
    permission: "page.social",
    feature: "social.channels",
  },
  {
    to: "/social",
    label: "Meta Accounts",
    icon: Globe,
    group: "marketing",
    category: "Social Studio",
    subcategory: "Channels & Feeds",
    hash: "meta",
    permission: "page.social",
    feature: "social.channels",
  },

  // ── Automation & Bots ───────────────────────────────────────
  {
    to: "/automation-flows",
    label: "Flow Builder",
    icon: Workflow,
    group: "automation",
    category: "Automations",
    permission: "page.automations",
  },
  {
    to: "/webhook-automation",
    label: "Webhook Triggers",
    icon: Webhook,
    group: "automation",
    category: "Automations",
    permission: "page.automations",
    feature: "automations.setup",
  },
  {
    to: "/billing-automation",
    label: "Billing Rules",
    icon: Bell,
    group: "automation",
    category: "Automations",
    permission: "page.billing",
  },
  {
    to: "/automations",
    hash: "workflows",
    defaultHash: "workflows",
    label: "All Workflows",
    icon: Zap,
    group: "automation",
    category: "Automations",
    subcategory: "Automation Hub",
    permission: "page.automations",
  },
  {
    to: "/automations",
    hash: "marketplace",
    label: "Workflow Templates",
    icon: Store,
    group: "automation",
    category: "Automations",
    subcategory: "Automation Hub",
    permission: "page.automations",
  },
  {
    to: "/automations",
    hash: "monitoring",
    label: "Run Logs",
    icon: Activity,
    group: "automation",
    category: "Automations",
    subcategory: "Automation Hub",
    permission: "page.automations",
  },
  {
    to: "/automations",
    hash: "ai",
    label: "AI Automations",
    icon: Sparkles,
    group: "automation",
    category: "Automations",
    subcategory: "Automation Hub",
    permission: "page.automations",
  },
  {
    to: "/automations",
    hash: "variables",
    label: "Variables",
    icon: Sliders,
    group: "automation",
    category: "Automations",
    subcategory: "Automation Hub",
    permission: "page.automations",
    feature: "automations.setup",
  },
  {
    to: "/chatbots",
    label: "AI Chatbots",
    icon: Bot,
    group: "automation",
    category: "Chatbots & AI",
    exact: true,
    permission: "page.chatbots",
  },
  {
    to: "/chatbots/channels",
    label: "Channel Routing",
    icon: Radio,
    group: "automation",
    category: "Chatbots & AI",
    permission: "page.chatbots",
    feature: "chatbots.setup",
  },
  {
    to: "/chatbots/webhooks",
    label: "Chatbot Webhooks",
    icon: Webhook,
    group: "automation",
    category: "Chatbots & AI",
    permission: "page.chatbots",
    feature: "chatbots.setup",
  },
  {
    to: "/widgets",
    label: "Chat Widgets",
    icon: Code2,
    group: "automation",
    category: "Chatbots & AI",
    permission: "page.livechat",
    feature: "livechat.setup",
  },
  {
    to: "/omnichannel-ai",
    label: "Omnichannel AI",
    icon: Sparkles,
    group: "automation",
    category: "Chatbots & AI",
    permission: "page.chatbots",
  },

  // ── Insights ────────────────────────────────────────────────
  {
    to: "/analytics",
    label: "Analytics",
    icon: BarChart3,
    group: "insights",
    category: "Analytics",
    subcategory: "Core & AI",
    permission: "page.analytics",
  },
  {
    to: "/ai-analytics",
    label: "AI Analytics",
    icon: Sparkles,
    group: "insights",
    category: "Analytics",
    subcategory: "Core & AI",
    permission: "page.analytics",
  },
  {
    to: "/omnichannel-analytics",
    label: "Omnichannel Analytics",
    icon: BarChart3,
    group: "insights",
    category: "Analytics",
    subcategory: "Core & AI",
    permission: "page.analytics",
  },
  {
    to: "/helpdesk/analytics",
    label: "Helpdesk Analytics",
    icon: BarChart3,
    group: "insights",
    category: "Analytics",
    subcategory: "Support & Calls",
    permission: "page.helpdesk",
    feature: "helpdesk.insights",
  },
  {
    to: "/livechat-analytics",
    label: "Live Chat Analytics",
    icon: BarChart3,
    group: "insights",
    category: "Analytics",
    subcategory: "Support & Calls",
    permission: "page.livechat",
    feature: "livechat.insights",
  },
  {
    to: "/call-analytics",
    label: "Call Analytics",
    icon: PhoneCall,
    group: "insights",
    category: "Analytics",
    subcategory: "Support & Calls",
    permission: "page.analytics",
  },
  {
    to: "/campaign-analytics",
    label: "Campaign Analytics",
    icon: BarChart3,
    group: "insights",
    category: "Analytics",
    subcategory: "Revenue & Campaigns",
    permission: "page.analytics",
  },
  {
    to: "/commerce/analytics",
    label: "Commerce Analytics",
    icon: BarChart3,
    group: "insights",
    category: "Analytics",
    subcategory: "Revenue & Campaigns",
    permission: "page.commerce",
    feature: "commerce.insights",
  },
  {
    to: "/booking/analytics",
    label: "Booking Analytics",
    icon: BarChart3,
    group: "insights",
    category: "Analytics",
    subcategory: "Revenue & Campaigns",
    permission: "page.bookings",
  },

  {
    to: "/reports",
    label: "Reports",
    icon: FileBarChart,
    group: "insights",
    category: "Reporting",
    permission: "page.reports",
  },
  {
    to: "/bi",
    label: "Business Intelligence",
    icon: BarChart3,
    group: "insights",
    category: "Reporting",
    permission: "page.reports",
  },
  {
    to: "/forecasting",
    label: "Forecasting",
    icon: TrendingUp,
    group: "insights",
    category: "Reporting",
    permission: "page.reports",
  },
  {
    to: "/monitoring",
    label: "Monitoring",
    icon: Activity,
    group: "insights",
    category: "Reporting",
    permission: "page.reports",
  },
  {
    to: "/exports",
    label: "Export Center",
    icon: Download,
    group: "insights",
    category: "Reporting",
    permission: "page.reports",
    feature: "reports.export",
  },

  // ── API Configurations — top-level parent ───────────────────
  {
    to: "/api-config",
    label: "API Configurations",
    icon: Settings,
    group: "api",
    permission: "page.settings",
  },

  // ── Settings ────────────────────────────────────────────────
  // Ordered by user scope and frequency: personal Account → Organization &
  // Billing → Workspace & Team → Security → Data Protection → Customization →
  // Content & AI → Extensions → Developer tools.
  { to: "/profile", label: "My Profile", icon: UserCircle, group: "settings", category: "Account" },
  {
    to: "/notifications",
    label: "Notifications",
    icon: Bell,
    group: "settings",
    category: "Account",
  },
  {
    to: "/settings/sounds",
    label: "Notification sounds",
    icon: Volume2,
    group: "settings",
    category: "Account",
  },

  {
    to: "/organization",
    label: "Organization",
    icon: ShieldCheck,
    group: "settings",
    category: "Organization",
    permission: "page.organization",
  },
  {
    to: "/billing",
    label: "Plan & Billing",
    icon: CreditCard,
    group: "settings",
    category: "Organization",
    permission: "page.billing",
  },
  {
    to: "/portal",
    label: "Billing Portal",
    icon: CreditCard,
    group: "settings",
    category: "Organization",
    permission: "page.billing",
  },
  {
    to: "/billing-documents",
    label: "Billing Documents",
    icon: FileText,
    group: "settings",
    category: "Organization",
    permission: "page.billing",
  },
  {
    to: "/usage",
    label: "Usage & Metering",
    icon: Activity,
    group: "settings",
    category: "Organization",
    permission: "page.billing",
  },

  {
    to: "/settings/general",
    label: "Workspace",
    icon: Sliders,
    group: "settings",
    category: "Workspace",
    permission: "page.workspace",
  },
  // Custom Domain is parked: verification works, but nothing serves the app on a
  // tenant's domain yet (needs Cloudflare for SaaS + Host→workspace branding).
  // Uncomment, and drop the redirect in settings.domain.tsx, once that exists.
  // {
  //   to: "/settings/domain",
  //   label: "Custom Domain",
  //   icon: Globe,
  //   group: "settings",
  //   category: "Workspace",
  //   permission: "page.workspace",
  // },
  {
    to: "/team",
    label: "Team",
    icon: UsersRound,
    group: "settings",
    category: "Workspace",
    permission: "page.team",
  },
  {
    to: "/invitations",
    label: "Invitations",
    icon: Mail,
    group: "settings",
    category: "Workspace",
    permission: "page.team",
  },
  {
    to: "/roles",
    label: "Roles & Permissions",
    icon: KeyRound,
    group: "settings",
    category: "Workspace",
    permission: "page.roles",
  },

  {
    // Password, 2FA, idle auto sign-out and "Trust this device".
    to: "/settings/security",
    label: "Sign-in & Session",
    icon: Shield,
    group: "settings",
    category: "Security",
  },
  {
    to: "/security",
    label: "Security Center",
    icon: Shield,
    group: "settings",
    category: "Security",
    permission: "page.security",
  },
  {
    to: "/security-issues",
    label: "Security Issues",
    icon: ShieldAlert,
    group: "settings",
    category: "Security",
    permission: "page.security",
  },

  {
    to: "/backup-management",
    label: "Backup",
    icon: Download,
    group: "settings",
    category: "Data Protection",
    permission: "page.data_protection",
  },
  {
    to: "/settings/data",
    label: "Data & Privacy",
    icon: Shield,
    group: "settings",
    category: "Data Protection",
    permission: "page.data_protection",
  },
  {
    to: "/compliance-center",
    label: "Compliance",
    icon: ShieldCheck,
    group: "settings",
    category: "Data Protection",
    permission: "page.data_protection",
  },

  {
    to: "/settings/brand",
    label: "Brand",
    icon: BadgeCheck,
    group: "customization",
    permission: "page.settings",
  },
  {
    to: "/settings/themes",
    label: "Themes",
    icon: Palette,
    group: "customization",
    permission: "page.settings",
  },
  {
    to: "/tags",
    label: "Tags & Segments",
    icon: Tag,
    group: "customization",
    permission: "page.settings",
  },
  {
    to: "/custom-fields",
    label: "Custom Fields",
    icon: Sliders,
    group: "customization",
    permission: "page.settings",
  },

  // Knowledge Base and AI Studio sit here rather than under Marketing: they
  // ground every AI feature in the app, not just campaigns.
  {
    to: "/ai-studio",
    label: "AI Studio",
    icon: Sparkles,
    group: "settings",
    category: "Content & AI",
    permission: "page.ai_studio",
  },
  {
    to: "/knowledge",
    label: "Knowledge Base",
    icon: BookOpen,
    group: "settings",
    category: "Content & AI",
    permission: "page.knowledge_base",
  },

  {
    to: "/developer/plugins",
    label: "My Plugins",
    icon: Package,
    group: "settings",
    category: "Extensions",
    permission: "page.developer",
  },
  {
    to: "/marketplace/plugins",
    label: "Plugin Marketplace",
    icon: Store,
    group: "settings",
    category: "Extensions",
    permission: "page.integrations",
  },
  {
    to: "/settings/plugin-management",
    label: "Plugin Management",
    icon: Wrench,
    group: "settings",
    category: "Extensions",
    permission: "page.integrations",
  },
  {
    to: "/developer/vendor-dashboard",
    label: "Vendor Dashboard",
    icon: BarChart3,
    group: "settings",
    category: "Extensions",
    permission: "page.developer",
  },
  {
    to: "/integrations/marketplace",
    label: "Browse Integrations",
    icon: Store,
    group: "settings",
    category: "Extensions",
    permission: "page.integrations",
  },
  {
    to: "/integrations/installed",
    label: "Connected Integrations",
    icon: Plug,
    group: "settings",
    category: "Extensions",
    permission: "page.integrations",
  },
  {
    to: "/settings/connected-apps",
    label: "Connected Apps",
    icon: Link2,
    group: "settings",
    category: "Extensions",
    permission: "page.security",
  },
  {
    to: "/integrations/settings",
    label: "Integration Settings",
    icon: Sliders,
    group: "settings",
    category: "Extensions",
    permission: "page.integrations",
  },
  // ── Developer (3rd-level entries directly under Settings → Developer) ──
  {
    to: "/developer",
    label: "Developer Center",
    icon: Code2,
    group: "settings",
    category: "Developer",
    exact: true,
    permission: "page.developer",
  },
  {
    to: "/developer-portal",
    label: "API Portal",
    icon: Globe,
    group: "settings",
    category: "Developer",
    permission: "page.developer",
  },
  {
    to: "/developer/webhooks",
    label: "Webhooks",
    icon: Zap,
    group: "settings",
    category: "Developer",
    permission: "page.developer",
  },
  {
    to: "/developer/oauth",
    label: "OAuth Apps",
    icon: KeyRound,
    group: "settings",
    category: "Developer",
    permission: "page.developer",
  },
  {
    to: "/developer/api-analytics",
    label: "API Analytics",
    icon: Activity,
    group: "settings",
    category: "Developer",
    permission: "page.developer",
  },
  {
    to: "/developer/api-security",
    label: "API Security",
    icon: Shield,
    group: "settings",
    category: "Developer",
    permission: "page.developer",
  },
  {
    to: "/developer/platform-health",
    label: "Platform Health",
    icon: ShieldCheck,
    group: "settings",
    category: "Developer",
    permission: "page.developer",
  },
  {
    to: "/developer-tools",
    label: "Developer Tools",
    icon: Terminal,
    group: "settings",
    category: "Developer",
    permission: "page.developer",
  },
  ...(SHOW_RESOURCE_LINKS
    ? [
        {
          to: docsUrl(),
          label: "Documentation",
          icon: BookOpen,
          group: "settings" as const,
          category: "Developer",
          external: true,
        },
      ]
    : []),

  { to: "/admin", label: "Super Admin", icon: ShieldCheck, group: "admin" },
];

export const NAV_GROUPS: {
  id: NavItem["group"];
  label: string;
  icon: typeof LayoutDashboard;
  flat?: boolean;
}[] = [
  // Inbox is a top-level entry, not nested under Workspace, so it is one click away.
  { id: "inbox", label: "Inbox", icon: MessagesSquare, flat: true },
  { id: "workspace", label: "Dashboard", icon: LayoutDashboard },
  { id: "communications", label: "Communications", icon: MessagesSquare },
  { id: "crm", label: "CRM & Sales", icon: Users },
  { id: "projects", label: "Project Management", icon: FolderKanban },
  { id: "marketing", label: "Marketing", icon: Send },
  { id: "automation", label: "Automation & Bots", icon: Workflow },
  { id: "insights", label: "Insights", icon: BarChart3 },
  { id: "api", label: "API Configurations", icon: KeyRound },
  { id: "customization", label: "Customization", icon: Palette },
  { id: "settings", label: "Settings", icon: Settings },
];

import type { NestedNavNode } from "./nested-nav-item";
import {
  API_CONFIG_NAV_GROUPS,
  API_CONFIG_SECTIONS,
  getApiConfigGroupIds,
} from "./settings/api-config-sections";

function sectionNode(id: string): NestedNavNode | null {
  const section = API_CONFIG_SECTIONS.find((s) => s.id === id);
  if (!section) return null;
  return { to: `/api-config/${section.id}`, label: section.label, icon: section.icon, exact: true };
}

/**
 * Sub-items shown under the "API Configurations" sidebar group, nested up to
 * 3 levels (Category -> Subcategory -> Section) directly from
 * `API_CONFIG_NAV_GROUPS` so the main sidebar, the `/api-config/$section`
 * inner rail, and breadcrumbs can never drift.
 */
export const API_CONFIG_CHILDREN: NestedNavNode[] = (() => {
  const mapped = new Set(API_CONFIG_NAV_GROUPS.flatMap(getApiConfigGroupIds));
  const groups: NestedNavNode[] = [];

  for (const group of API_CONFIG_NAV_GROUPS) {
    if (group.subgroups) {
      const subChildren: NestedNavNode[] = group.subgroups
        .map((sg) => ({
          label: sg.label,
          children: sg.sectionIds.map(sectionNode).filter((n): n is NestedNavNode => n !== null),
        }))
        .filter((sg) => (sg.children?.length ?? 0) > 0);
      if (subChildren.length > 0) {
        groups.push({ label: group.label, children: subChildren });
      }
    } else {
      const leafChildren = (group.sectionIds ?? [])
        .map(sectionNode)
        .filter((n): n is NestedNavNode => n !== null);
      if (leafChildren.length > 0) {
        groups.push({ label: group.label, children: leafChildren });
      }
    }
  }

  const rest = API_CONFIG_SECTIONS.filter((s) => !mapped.has(s.id)).map((s) => sectionNode(s.id)!);
  if (rest.length > 0) groups.push({ label: "Other", children: rest });
  return groups;
})();

/**
 * Sub-items shown under the "Account" sidebar group.
 * Every entry links to a dedicated /settings/* route — no hash deep links.
 */
export const ACCOUNT_CHILDREN: NestedNavNode[] = [
  { to: "/profile", label: "My Profile", icon: UserCircle },
  { to: "/organization", label: "Organization", icon: ShieldCheck },
  { to: "/settings/general", label: "Workspace", icon: Building2, permission: "page.team" },
  { to: "/settings/security", label: "Security", icon: Shield, permission: "page.roles" },
  { to: "/billing", label: "Plan & Billing", icon: CreditCard, permission: "page.billing" },
  { to: "/settings/birthdays", label: "Birthday reminders", icon: Heart },
  { to: "/settings/task-reminders", label: "Task reminders", icon: Bell },
  { to: "/settings/sounds", label: "Notification sounds", icon: Volume2 },
  { to: "/settings/notifications", label: "Notifications", icon: Bell },
];

/**
 * Filter Account children by the current user's effective permissions.
 * - Items without a `permission` are always visible (personal panels).
 * - While permissions are still loading, show everything to avoid a flash
 *   of an empty menu; the sidebar re-renders once the query settles.
 * - Super admins bypass all checks.
 */
export function filterAccountChildrenByPermission(
  children: NestedNavNode[],
  ctx: { can: (key: string) => boolean; isSuperAdmin: boolean; loading: boolean },
): NestedNavNode[] {
  return children.filter(
    (c) => !c.permission || ctx.loading || ctx.isSuperAdmin || ctx.can(c.permission),
  );
}

/**
 * Nested nav tree — optional companion to `NAV_ITEMS`. Consumers that want
 * a hierarchical rail (Settings → Team, Billing, API keys ) render this
 * tree via `<NestedNavItem>`. `NAV_ITEMS` remains the flat authority.
 */
export const NESTED_NAV: NestedNavNode[] = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/inbox", label: "Inbox", icon: MessagesSquare },
  { to: "/contacts", label: "Contacts", icon: Users },
  { to: "/deals", label: "Deals", icon: Handshake },
  { to: "/campaigns", label: "Campaigns", icon: Send },
  { to: "/automations", label: "Automations", icon: Zap },
  { to: "/ai-studio", label: "AI Studio", icon: Sparkles },
  { to: "/knowledge", label: "Knowledge Base", icon: BookOpen },
  { to: "/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/reports", label: "Reports", icon: FileBarChart },
  { to: "/settings", label: "Settings", icon: Settings },
];

import { MessagesSquare as _MobileInbox } from "lucide-react";
import {
  Home as _MobileHome,
  User as _MobileMe,
  Search as _MobileSearch,
  Bell as _MobileBell,
} from "lucide-react";

/**
 * Default primary destinations for the mobile bottom nav. Cap at 5.
 */
export const MOBILE_BOTTOM_NAV = [
  { to: "/dashboard", label: "Home", icon: _MobileHome },
  { to: "/inbox", label: "Inbox", icon: _MobileInbox },
  { to: "/contacts", label: "Contacts", icon: Users },
  { to: "/reports", label: "Reports", icon: FileBarChart },
  { to: "/profile", label: "Me", icon: _MobileMe },
];
