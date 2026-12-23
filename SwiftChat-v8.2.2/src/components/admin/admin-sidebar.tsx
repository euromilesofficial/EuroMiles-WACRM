import { Link, useRouterState } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import * as AccordionPrimitive from "@radix-ui/react-accordion";
import {
  Blocks,
  Building2,
  ChevronRight,
  CreditCard,
  Gauge,
  Handshake,
  LifeBuoy,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PlugZap,
  Search,
  Server,
  ShieldCheck,
  Wrench,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Accordion, AccordionContent, AccordionItem } from "@/components/ui/accordion";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { SidebarResizeHandle } from "@/shared/components/sidebar-resize-handle";
import { useTranslation } from "react-i18next";
import { APP_VERSION } from "@/lib/app-version";
import { useNavLabel } from "@/lib/i18n/nav-label";

const ADMIN_SIDEBAR_COLLAPSED_KEY = "swiftchat:admin-sidebar-collapsed";
const ADMIN_SIDEBAR_WIDTH_KEY = "swiftchat:admin-sidebar-width";
const ADMIN_SIDEBAR_WIDTH_DEFAULT = 256;
const ADMIN_SIDEBAR_WIDTH_MIN = 220;
const ADMIN_SIDEBAR_WIDTH_MAX = 420;

function clampAdminSidebarWidth(width: number): number {
  return Math.min(ADMIN_SIDEBAR_WIDTH_MAX, Math.max(ADMIN_SIDEBAR_WIDTH_MIN, Math.round(width)));
}

function readInitialCollapsed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(ADMIN_SIDEBAR_COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

function readInitialWidth(): number | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(ADMIN_SIDEBAR_WIDTH_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return null;
    return clampAdminSidebarWidth(parsed);
  } catch {
    return null;
  }
}

type Item = { to: string; label: string };
type Group = { label: string; section: string; icon: LucideIcon; items: Item[] };

const GROUPS: Group[] = [
  {
    section: "Command",
    label: "Overview",
    icon: Gauge,
    items: [
      { to: "/admin", label: "Dashboard" },
      { to: "/admin/global-search", label: "Global Search" },
      { to: "/admin/analytics", label: "Platform Analytics" },
      { to: "/admin/monitoring", label: "System Health" },
    ],
  },
  {
    section: "Tenants & Business",
    label: "Tenants & Access",
    icon: Building2,
    items: [
      { to: "/admin/workspaces", label: "Workspaces" },
      { to: "/admin/users", label: "Users & Roles" },
    ],
  },
  {
    section: "Tenants & Business",
    label: "CRM & Operations",
    icon: Handshake,
    items: [
      { to: "/admin/crm", label: "CRM & Sales" },
      { to: "/admin/projects", label: "Projects" },
      { to: "/admin/marketing", label: "Marketing Hub" },
      { to: "/admin/automation", label: "Automation & Bots" },
    ],
  },
  {
    section: "Tenants & Business",
    label: "Billing & Revenue",
    icon: CreditCard,
    items: [
      { to: "/admin/plans", label: "Subscription Plans" },
      { to: "/admin/subscriptions", label: "Subscriptions" },
      { to: "/admin/billing", label: "Billing & Invoices" },
      { to: "/admin/gateways", label: "Payment Gateways" },
      { to: "/admin/revenue", label: "Revenue Analytics" },
    ],
  },
  {
    section: "Channels & Ecosystem",
    label: "Messaging & AI",
    icon: PlugZap,
    items: [
      { to: "/admin/ai-providers", label: "AI Providers" },
      { to: "/admin/whatsapp", label: "WhatsApp Platform" },
      { to: "/admin/whatsapp-status", label: "WhatsApp Status" },
      { to: "/admin/channel-providers", label: "Channels & Apps" },
      { to: "/admin/developer", label: "API & Developer" },
    ],
  },
  {
    section: "Channels & Ecosystem",
    label: "Marketplace",
    icon: Blocks,
    items: [
      { to: "/admin/marketplace-ops", label: "Marketplace Ops" },
      { to: "/admin/extension-readiness", label: "Extension Readiness" },
    ],
  },
  {
    section: "Support & Comms",
    label: "Comms & Support",
    icon: LifeBuoy,
    items: [
      { to: "/admin/support", label: "Support Center" },
      { to: "/admin/announcements", label: "Announcements" },
      { to: "/admin/communications", label: "Communications" },
      { to: "/admin/template-preview", label: "Template Preview" },
    ],
  },
  {
    section: "System & Governance",
    label: "Security & Compliance",
    icon: ShieldCheck,
    items: [
      { to: "/admin/security", label: "Security Policies" },
      { to: "/security-center", label: "Security Center" },
      { to: "/compliance-center", label: "Compliance Center" },
      { to: "/admin/audit-logs", label: "Audit Logs" },
    ],
  },
  {
    section: "System & Governance",
    label: "Infrastructure",
    icon: Server,
    items: [
      { to: "/backup-management", label: "Backup Management" },
      { to: "/performance-center", label: "Performance Center" },
      { to: "/monitoring-center", label: "Monitoring Center" },
      { to: "/admin/system", label: "System Ops" },
      { to: "/release-center", label: "Release Center" },
      { to: "/release-readiness", label: "Release Readiness" },
    ],
  },
  {
    section: "System & Governance",
    label: "Platform Config",
    icon: Wrench,
    items: [
      { to: "/admin/customization", label: "Customization" },
      { to: "/admin/features", label: "Plan Features" },
      { to: "/admin/marketing-pages", label: "Marketing Pages" },
      { to: "/admin/pwa", label: "PWA (Install App)" },
      { to: "/admin/settings", label: "Platform Settings" },
    ],
  },
];

const TOTAL_ITEMS = GROUPS.reduce((sum, g) => sum + g.items.length, 0);

function matchesItem(pathname: string, to: string) {
  return pathname === to || (to !== "/admin" && pathname.startsWith(`${to}/`));
}

export function AdminSidebar() {
  const { t } = useTranslation("admin");
  // Group/item labels stay English (stable ids); translate at render.
  const navLabel = useNavLabel();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(readInitialCollapsed);
  const [sidebarWidth, setSidebarWidthState] = useState<number | null>(readInitialWidth);
  const [isResizing, setIsResizing] = useState(false);
  const asideRef = useRef<HTMLElement | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const [q, setQ] = useState("");
  const activeGroup =
    GROUPS.find((group) => group.items.some((item) => matchesItem(pathname, item.to)))?.label ??
    "Overview";

  const [openGroup, setOpenGroup] = useState<string>(activeGroup);

  useEffect(() => {
    setOpenGroup(activeGroup);
  }, [activeGroup]);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
    };
  }, []);

  const persistCollapsed = useCallback((next: boolean) => {
    setCollapsed(next);
    try {
      window.localStorage.setItem(ADMIN_SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
    } catch {
      // Ignore storage errors in restricted environments.
    }
  }, []);

  const setSidebarWidth = useCallback(
    (nextWidth: number | null, options?: { persist?: boolean }) => {
      const normalized = nextWidth == null ? null : clampAdminSidebarWidth(nextWidth);
      setSidebarWidthState(normalized);
      if (options?.persist === false) return;
      try {
        if (normalized == null) {
          window.localStorage.removeItem(ADMIN_SIDEBAR_WIDTH_KEY);
        } else {
          window.localStorage.setItem(ADMIN_SIDEBAR_WIDTH_KEY, String(normalized));
        }
      } catch {
        // Ignore storage errors in restricted environments.
      }
    },
    [],
  );

  const currentExpandedWidth =
    (sidebarWidth ??
      (asideRef.current ? Math.round(asideRef.current.getBoundingClientRect().width) : 0)) ||
    ADMIN_SIDEBAR_WIDTH_DEFAULT;

  const startResize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || collapsed) return;
    e.preventDefault();
    const startX = e.clientX;
    const measured = asideRef.current?.getBoundingClientRect().width;
    const startWidth = measured || sidebarWidth || ADMIN_SIDEBAR_WIDTH_DEFAULT;
    let latestWidth = clampAdminSidebarWidth(startWidth);
    setIsResizing(true);

    const onMove = (ev: PointerEvent) => {
      latestWidth = clampAdminSidebarWidth(startWidth + (ev.clientX - startX));
      setSidebarWidth(latestWidth, { persist: false });
    };
    const stop = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      dragCleanupRef.current = null;
      setIsResizing(false);
      setSidebarWidth(latestWidth);
    };
    dragCleanupRef.current = stop;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  };

  const query = q.trim().toLowerCase();
  const filteredGroups = query
    ? GROUPS.map((g) => ({
        ...g,
        items:
          g.label.toLowerCase().includes(query) ||
          navLabel(g.label).toLowerCase().includes(query) ||
          g.section.toLowerCase().includes(query)
            ? g.items
            : g.items.filter(
                (it) =>
                  it.label.toLowerCase().includes(query) ||
                  navLabel(it.label).toLowerCase().includes(query),
              ),
      })).filter((g) => g.items.length > 0)
    : GROUPS;

  const search = (
    <div className="px-3 pt-4 pb-1 shrink-0">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-sidebar-foreground/65"
          aria-hidden
        />
        <input
          type="search"
          value={q}
          onChange={(e) => {
            const next = e.target.value;
            setQ(next);
            if (query && !next.trim()) {
              setOpenGroup(activeGroup);
            }
          }}
          placeholder={t("adminSidebar.searchAdminPages")}
          aria-label={t("adminSidebar.searchAdminPages2")}
          className="pro-input h-9 w-full rounded-full py-1.5 pl-8 pr-8 text-xs placeholder:text-sidebar-foreground/65 outline-none [&::-webkit-search-cancel-button]:appearance-none"
        />
        {q && (
          <button
            type="button"
            aria-label={t("adminSidebar.clearAdminSearch")}
            onClick={(event) => {
              setQ("");
              setOpenGroup(activeGroup);
              event.currentTarget.parentElement?.querySelector("input")?.focus();
            }}
            className="absolute right-1 top-1/2 grid size-7 -translate-y-1/2 cursor-pointer place-items-center rounded-full text-sidebar-foreground/65 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground control-focus"
          >
            <X className="size-3.5" aria-hidden />
          </button>
        )}
      </div>
    </div>
  );

  const accordionProps = query
    ? { type: "multiple" as const, value: filteredGroups.map((group) => group.label) }
    : {
        type: "single" as const,
        collapsible: true,
        value: openGroup,
        onValueChange: setOpenGroup,
      };

  const nav = (
    <ScrollArea
      type="hover"
      className="flex-1 basis-0 min-h-0 min-w-0 [&>[data-radix-scroll-area-viewport]]:h-full"
      viewportClassName="[&>div]:!block [&>div]:w-full"
      scrollBarClassName="z-40 mr-2 w-2"
      scrollThumbClassName="bg-sidebar-foreground/25 hover:bg-sidebar-foreground/45 active:bg-sidebar-foreground/60"
    >
      <nav className="w-full min-w-0 px-3 py-3" aria-label={t("adminSidebar.superAdminNavigation")}>
        {filteredGroups.length === 0 && (
          <p className="px-3.5 py-4 text-xs text-sidebar-foreground/70">
            {t("adminSidebar.noMatchingPages")}
          </p>
        )}
        <Accordion
          key={query ? "search" : "navigation"}
          {...accordionProps}
          className="flex w-full min-w-0 flex-col space-y-0.5 motion-reduce:[&_[data-state]]:animate-none"
        >
          {filteredGroups.map((g) => {
            const GroupIcon = g.icon;
            const isGroupActive = activeGroup === g.label;
            const isGroupOpen = query ? true : openGroup === g.label;
            return (
              <AccordionItem key={g.label} value={g.label} className="w-full min-w-0 border-0">
                <AccordionPrimitive.Header className="flex w-full min-w-0">
                  <AccordionPrimitive.Trigger
                    data-nav-row=""
                    className={cn(
                      "group relative flex min-h-[38px] w-full min-w-0 cursor-pointer items-center gap-3 rounded-[8px] px-3.5 text-left text-base font-medium transition-colors duration-150 control-focus",
                      isGroupActive && !isGroupOpen
                        ? "bg-sidebar-accent text-sidebar-accent-foreground"
                        : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                    )}
                  >
                    <GroupIcon
                      className={cn(
                        "h-4.5 w-4.5 shrink-0 opacity-50 transition-opacity duration-200 group-hover:opacity-90",
                        isGroupActive && !isGroupOpen && "opacity-90",
                      )}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1 truncate">{navLabel(g.label)}</span>
                    <ChevronRight
                      className="h-3.5 w-3.5 shrink-0 opacity-50 transition-transform duration-200 group-hover:opacity-90 group-data-[state=open]:rotate-90 group-data-[state=open]:opacity-100 motion-reduce:transition-none"
                      aria-hidden="true"
                    />
                  </AccordionPrimitive.Trigger>
                </AccordionPrimitive.Header>
                <AccordionContent className="p-0 motion-reduce:animate-none">
                  <div className="relative ml-[28px] mt-0.5 mb-1 space-y-0.5 min-w-0">
                    {g.items.map((it, itemIdx) => {
                      const active = matchesItem(pathname, it.to);
                      const isLast = itemIdx === g.items.length - 1;
                      return (
                        <div key={it.to} className="relative pl-3.5" data-nav-branch="1">
                          {!isLast && (
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute top-[10px] bottom-[-2px] left-0 w-px bg-sidebar-border/80"
                            />
                          )}
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute top-0 left-0 h-[16px] w-2.5 rounded-bl-[7px] border-b border-l border-sidebar-border/80"
                          />
                          <Link
                            to={it.to}
                            activeOptions={{ exact: it.to === "/admin" }}
                            onClick={() => {
                              setMobileOpen(false);
                              setQ("");
                              setOpenGroup(g.label);
                            }}
                            title={navLabel(it.label)}
                            aria-current={active ? "page" : undefined}
                            data-nav-row=""
                            data-active={active || undefined}
                            className={cn(
                              "group relative flex h-8 w-full min-w-0 items-center gap-2 rounded-[6px] pl-2 pr-1.5 text-[13.5px] font-normal transition-colors duration-150 control-focus",
                              active
                                ? "bg-sidebar-accent text-sidebar-accent-foreground !text-sidebar-accent-foreground"
                                : "text-sidebar-foreground/90 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                            )}
                          >
                            <span
                              aria-hidden="true"
                              className={cn(
                                "h-1 w-1 shrink-0 rounded-full transition-colors",
                                active
                                  ? "bg-accent"
                                  : "bg-sidebar-foreground/25 group-hover:bg-sidebar-foreground/60",
                              )}
                            />
                            <span className="min-w-0 flex-1 truncate">{navLabel(it.label)}</span>
                          </Link>
                        </div>
                      );
                    })}
                  </div>
                </AccordionContent>
              </AccordionItem>
            );
          })}
        </Accordion>
      </nav>
    </ScrollArea>
  );

  const footer = (
    <div className="shrink-0 border-t border-sidebar-border px-4 py-2.5 flex items-center justify-between text-2xs tabular-nums text-sidebar-foreground/70">
      <span>{t("adminSidebar.footerCount", { groups: GROUPS.length, modules: TOTAL_ITEMS })}</span>
      <Link
        to="/release-center"
        className="inline-flex items-center rounded-full border border-sidebar-border bg-sidebar-accent/70 px-2 py-0.5 font-mono text-2xs font-medium tabular-nums text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors control-focus"
      >
        {`v${APP_VERSION}`}
      </Link>
    </div>
  );

  const headerContent = (
    <div className="flex min-w-0 flex-1 items-center gap-2.5">
      <div className="grid place-items-center w-9 h-9 rounded-[10px] bg-destructive/15 text-destructive shrink-0">
        <ShieldCheck className="w-4 h-4" aria-hidden />
      </div>
      <div className="min-w-0 space-y-0.5">
        <div className="font-display text-base font-semibold leading-none text-sidebar-accent-foreground truncate">
          {t("adminSidebar.superAdmin")}
        </div>
        <div className="text-2xs leading-tight text-sidebar-foreground/70 truncate">
          {t("adminSidebar.controlPlane")}
        </div>
      </div>
    </div>
  );

  return (
    <TooltipProvider delayDuration={200}>
      {/* Mobile trigger */}
      <Button
        type="button"
        variant="tactile"
        size="iconMD"
        onClick={() => setMobileOpen(true)}
        aria-label={t("adminSidebar.openAdminNavigation")}
        className="md:hidden fixed top-2 left-3 z-40"
      >
        <Menu className="w-4 h-4" />
      </Button>

      {/* Desktop sidebar — flows inside the flex shell below any top banners
          (such as AnnouncementBanner / UnsupportedProviderBanner) while
          stretching to the remaining viewport height for ScrollArea. */}
      <aside
        ref={asideRef}
        data-collapsed={collapsed || undefined}
        data-resizing={isResizing || undefined}
        style={!collapsed && sidebarWidth != null ? { width: `${sidebarWidth}px` } : undefined}
        className={cn(
          "hidden md:flex relative h-full min-h-0 shrink-0 flex-col overflow-hidden bg-sidebar text-sidebar-foreground border-r border-sidebar-border",
          isResizing
            ? "transition-none select-none"
            : "transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
          collapsed ? "w-[60px]" : sidebarWidth == null ? "w-64" : "",
        )}
      >
        {!collapsed && (
          <SidebarResizeHandle
            ariaLabel={t("adminSidebar.resizeSidebar")}
            title={t("adminSidebar.resizeSidebarHint")}
            minWidth={ADMIN_SIDEBAR_WIDTH_MIN}
            maxWidth={ADMIN_SIDEBAR_WIDTH_MAX}
            currentWidth={currentExpandedWidth}
            isResizing={isResizing}
            onPointerDown={startResize}
            onResizeBy={(delta) => setSidebarWidth(currentExpandedWidth + delta)}
            onResetWidth={() => setSidebarWidth(null)}
          />
        )}

        {collapsed ? (
          <>
            <div className="flex shrink-0 flex-col items-center justify-center gap-1.5 py-2.5 border-b border-sidebar-border">
              <div
                className="grid place-items-center w-8 h-8 rounded-[10px] bg-destructive/15 text-destructive shrink-0"
                title={t("adminSidebar.superAdmin")}
              >
                <ShieldCheck className="w-4 h-4" aria-hidden />
              </div>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="iconXS"
                    onClick={() => persistCollapsed(false)}
                    aria-expanded={false}
                    aria-label={t("adminSidebar.expandSidebar")}
                    className="text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                  >
                    <PanelLeftOpen className="h-4 w-4" aria-hidden />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="right">{t("adminSidebar.expandSidebar")}</TooltipContent>
              </Tooltip>
            </div>

            <ScrollArea
              type="hover"
              className="flex-1 basis-0 min-h-0 min-w-0 [&>[data-radix-scroll-area-viewport]]:h-full"
              viewportClassName="[&>div]:!block [&>div]:w-full"
            >
              <nav
                className="flex w-full min-w-0 flex-col items-center gap-1 px-1.5 py-3"
                aria-label={t("adminSidebar.superAdminNavigation")}
              >
                {GROUPS.map((group) => {
                  const Icon = group.icon;
                  const isActiveGroup = group.label === activeGroup;
                  return (
                    <Tooltip key={group.label}>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenGroup(group.label);
                            persistCollapsed(false);
                          }}
                          aria-label={navLabel(group.label)}
                          aria-current={isActiveGroup ? "true" : undefined}
                          className={cn(
                            "flex h-9 w-9 cursor-pointer items-center justify-center rounded-md transition-colors control-focus",
                            isActiveGroup
                              ? "bg-sidebar-accent text-sidebar-accent-foreground"
                              : "text-sidebar-foreground/75 hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground",
                          )}
                        >
                          <Icon className="h-4 w-4 shrink-0" aria-hidden />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="right">{navLabel(group.label)}</TooltipContent>
                    </Tooltip>
                  );
                })}
              </nav>
            </ScrollArea>

            <div className="shrink-0 border-t border-sidebar-border px-1.5 py-2.5 flex justify-center">
              <Link
                to="/release-center"
                title={`v${APP_VERSION}`}
                className="inline-flex items-center rounded-full border border-sidebar-border bg-sidebar-accent/70 px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors control-focus"
              >
                v{APP_VERSION}
              </Link>
            </div>
          </>
        ) : (
          <>
            <div className="flex shrink-0 items-center justify-between gap-2 h-header pl-5 pr-3 border-b border-sidebar-border">
              {headerContent}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="iconXS"
                    onClick={() => persistCollapsed(true)}
                    aria-expanded={true}
                    aria-label={t("adminSidebar.collapseSidebar")}
                    className="shrink-0 text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                  >
                    <PanelLeftClose className="h-4 w-4" aria-hidden />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="right">{t("adminSidebar.collapseSidebar")}</TooltipContent>
              </Tooltip>
            </div>
            {search}
            {nav}
            {footer}
          </>
        )}
      </aside>

      {/* Mobile drawer */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side="left"
          aria-label={t("adminSidebar.adminNavigation")}
          aria-describedby={undefined}
          className="md:hidden flex w-64 max-w-[85vw] flex-col gap-0 overflow-hidden bg-sidebar p-0 text-sidebar-foreground"
        >
          <SheetTitle className="sr-only">{t("adminSidebar.adminNavigation")}</SheetTitle>
          <div className="flex shrink-0 items-center justify-between gap-2 h-header pl-5 pr-3 border-b border-sidebar-border">
            {headerContent}
            <Button
              type="button"
              variant="close"
              size="iconXS"
              onClick={() => setMobileOpen(false)}
              aria-label={t("adminSidebar.closeAdminNavigation")}
              className="shrink-0"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
          {search}
          {nav}
          {footer}
        </SheetContent>
      </Sheet>
    </TooltipProvider>
  );
}
