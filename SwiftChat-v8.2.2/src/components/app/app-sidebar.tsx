import { Link, useLocation } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  LogOut,
  ShieldCheck,
  MoreHorizontal,
  ChevronsUpDown,
  LayoutDashboard,
  User,
  Settings,
  CreditCard,
  LifeBuoy,
  Bell,
  Building2,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  clampSidebarWidthPx,
  SIDEBAR_WIDTH_MAX,
  SIDEBAR_WIDTH_MIN,
  useLayout,
} from "@/shared/contexts/layout-context";
import { OrganizationSwitcherConnected } from "./organization-switcher-connected";
import { LanguageSubmenu } from "./language-menu";
import { useTenantBrand } from "@/hooks/use-tenant-brand";
import { SwiftChatLogo } from "@/components/brand";
import {
  nestSubcategories,
  NAV_ITEMS,
  NAV_GROUPS,
  API_CONFIG_CHILDREN,
  navKey,
  type NavItem,
} from "./nav-config";
import { NestedNavItem, NestedNavGroup, type NestedNavNode } from "./nested-nav-item";
import { isNavTargetActive, type NavMatchTarget } from "./nav-active";
import { SidebarGroupFlyout, type SidebarFlyoutSection } from "./sidebar-group-flyout";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { SidebarResizeHandle } from "@/shared/components/sidebar-resize-handle";
import * as ScrollAreaPrimitive from "@radix-ui/react-scroll-area";
import { usePlatformRole } from "@/shared/hooks/use-platform-role";
import { usePermissions } from "@/hooks/use-permissions";
import { useConversationCounts } from "@/hooks/use-conversations";
import { useCurrentWorkspace, useWorkspaceRole } from "@/hooks/use-workspace";
import { useEffectiveFeatures } from "@/hooks/use-platform-runtime";
import { isRouteEnabled } from "@/lib/admin/platform-features";
import { docsUrl } from "@/lib/docs/links";
import { Button, buttonVariants } from "../ui/button";
import { useTranslation } from "react-i18next";
import { useNavLabel } from "@/lib/i18n/nav-label";

export function AppSidebar() {
  const {
    effectiveCollapsed,
    sidebarLockedMini,
    navMode,
    toggleSidebar,
    sidebarWidth,
    setSidebarWidth,
  } = useLayout();
  const sidebarRef = useRef<HTMLElement>(null);
  const [isResizing, setIsResizing] = useState(false);
  const [failedLogoSrc, setFailedLogoSrc] = useState<string | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  useEffect(() => () => dragCleanupRef.current?.(), []);
  const location = useLocation();
  const sidebarCollapsed = effectiveCollapsed;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { role } = usePlatformRole();
  const { can, isSuperAdmin, loading: permsLoading, orgRole, platformRole } = usePermissions();
  const { active: activeWorkspace } = useCurrentWorkspace();
  const { data: workspaceRole } = useWorkspaceRole(activeWorkspace?.id);
  const brand = useTenantBrand();
  const { data: convCounts } = useConversationCounts();
  // Platform toggles plus plugin install gating for this workspace.
  const { features: effectiveFeatures } = useEffectiveFeatures();
  const liveBadge = (to: string): number | undefined =>
    to === "/inbox" ? (convCounts?.badges?.unread ?? convCounts?.unread) : undefined;
  // Labels in nav-config stay English (stable ids); translate at render.
  const { t } = useTranslation(["nav", "common"]);
  const navLabel = useNavLabel();
  const translateNode = (node: NestedNavNode): NestedNavNode => ({
    ...node,
    label: navLabel(node.label),
    children: node.children?.map(translateNode),
  });

  const matchesPath = (to: string, exact?: boolean) =>
    exact
      ? location.pathname === to
      : location.pathname === to || location.pathname.startsWith(to + "/");

  const isShadowedByDeeper = (to: string, candidates: Array<{ to?: string }>) =>
    location.pathname !== to &&
    candidates.some(
      (other) =>
        !!other.to && other.to !== to && other.to.startsWith(to + "/") && matchesPath(other.to),
    );

  const isActive = (
    target: NavMatchTarget | string,
    exact?: boolean,
    siblings: readonly NavMatchTarget[] = [],
  ) =>
    isNavTargetActive(
      typeof target === "string" ? { to: target, exact } : target,
      location.pathname,
      location.hash,
      siblings,
    );

  function buildGroupNode(
    group: { id: NavItem["group"]; label: string; icon: typeof LayoutDashboard },
    items: NavItem[],
  ): NestedNavNode {
    if (group.id === "api") {
      return translateNode({ label: group.label, icon: group.icon, children: API_CONFIG_CHILDREN });
    }
    const byCategory = items.reduce(
      (acc, it) => {
        const key = it.category ?? "Other";
        if (!acc[key]) acc[key] = [];
        acc[key].push(it);
        return acc;
      },
      {} as Record<string, NavItem[]>,
    );

    const hasCategories = items.some((it) => it.category);
    const children = hasCategories
      ? Object.entries(byCategory).map(([category, catItems]) => {
          const toLeaf = (it: NavItem): NestedNavNode => ({
            to: it.to,
            label: it.label,
            icon: it.icon,
            badge: liveBadge(it.to) ?? it.badge,
            external: it.external,
            exact: it.exact || isShadowedByDeeper(it.to, NAV_ITEMS),
            hash: it.hash,
            defaultHash: it.defaultHash,
          });
          return { label: category, children: nestSubcategories(catItems, toLeaf) };
        })
      : items.map((it) => ({
          to: it.to,
          label: it.label,
          icon: it.icon,
          badge: liveBadge(it.to) ?? it.badge,
          external: it.external,
          exact: it.exact || isShadowedByDeeper(it.to, NAV_ITEMS),
          hash: it.hash,
          defaultHash: it.defaultHash,
        }));

    return translateNode({ label: group.label, icon: group.icon, children });
  }

  function buildFlyoutSections(node: NestedNavNode): SidebarFlyoutSection[] {
    const children = node.children ?? [];
    const direct = children.filter((child) => child.to);
    const grouped = children.filter((child) => !child.to && child.children?.length);
    const allGroupTargets = [
      ...direct,
      ...grouped.flatMap((section) => [
        ...(section.children ?? []),
        ...(section.children ?? []).flatMap((sub) => sub.children ?? []),
      ]),
    ];
    const sections: SidebarFlyoutSection[] = [];

    if (direct.length) {
      sections.push({
        items: direct.map((child) => ({
          to: child.to!,
          label: child.label,
          icon: child.icon ?? node.icon ?? LayoutDashboard,
          active: isActive(child, child.exact, allGroupTargets),
          badge: child.badge,
          external: child.external,
          hash: child.hash,
        })),
      });
    }

    const toFlyoutItem = (child: NestedNavNode & { to: string }) => ({
      to: child.to,
      label: child.label,
      icon: child.icon ?? node.icon ?? LayoutDashboard,
      active: isActive(child, child.exact, allGroupTargets),
      badge: child.badge,
      external: child.external,
      hash: child.hash,
    });
    const hasTo = (child: NestedNavNode): child is NestedNavNode & { to: string } => !!child.to;

    grouped.forEach((section) => {
      const kids = section.children ?? [];
      sections.push({ label: section.label, items: kids.filter(hasTo).map(toFlyoutItem) });
      // Third level (sub-groups) become their own labelled flyout sections.
      kids
        .filter((kid) => !kid.to && kid.children?.length)
        .forEach((sub) => {
          sections.push({
            label: `${section.label} · ${sub.label}`,
            items: (sub.children ?? []).filter(hasTo).map(toFlyoutItem),
          });
        });
    });

    return sections.filter((section) => section.items.length > 0);
  }

  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [moreTooltipOpen, setMoreTooltipOpen] = useState(false);

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  const groups = [
    ...NAV_GROUPS,
    ...(role === "superadmin"
      ? [{ id: "admin" as const, label: "Platform", icon: ShieldCheck }]
      : []),
  ];

  const currentExpandedWidth =
    sidebarWidth ??
    (sidebarRef.current ? Math.round(sidebarRef.current.getBoundingClientRect().width) : 256);

  const startResize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || sidebarCollapsed || navMode !== "full") return;
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = sidebarRef.current?.getBoundingClientRect().width || sidebarWidth || 256;
    let latestWidth = clampSidebarWidthPx(startWidth);
    setIsResizing(true);

    const onMove = (ev: PointerEvent) => {
      latestWidth = clampSidebarWidthPx(startWidth + (ev.clientX - startX));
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

  if (navMode === "mobile") return null;

  return (
    <TooltipProvider delayDuration={200}>
      <aside
        ref={sidebarRef}
        data-area="sidebar"
        data-collapsed={sidebarCollapsed || undefined}
        data-nav-mode={navMode}
        data-resizing={isResizing || undefined}
        style={
          !sidebarCollapsed && sidebarWidth != null ? { width: `${sidebarWidth}px` } : undefined
        }
        className={cn(
          // Edge-to-edge rail: keep only the right divider (border-r border-sidebar-border)
          // so .side-nav-shell doesn't draw left/bottom/top viewport-edge rims or
          // push row 1 down relative to the topbar's border-b boundary.
          "group/sidebar side-nav-shell flex shrink-0 flex-col rounded-none border-0 border-r border-sidebar-border text-sidebar-foreground",
          isResizing
            ? "transition-none select-none"
            : "transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
          "sticky top-0 h-dvh self-start",
          sidebarCollapsed
            ? "w-[var(--sidebar-width-collapsed,60px)]"
            : sidebarWidth == null
              ? "w-[var(--sidebar-width,16rem)]"
              : "",
        )}
      >
        <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
          {/* Brand */}
          <a
            href="/"
            data-sidebar-divider=""
            className={cn(
              "flex items-center h-header border-b border-sidebar-border transition-all",
              sidebarCollapsed ? "justify-center px-2" : "gap-2 px-5",
            )}
          >
            <div className="grid place-items-center shrink-0 overflow-hidden">
              {brand.logoUrl && failedLogoSrc !== brand.logoUrl ? (
                <img
                  src={brand.logoUrl}
                  alt={t("logoAlt", { brand: brand.name })}
                  className="size-6 object-contain"
                  onError={() => {
                    // A tenant logo URL can 404 (deleted asset / expired signed
                    // URL). Fall back to the dynamic SVG mark instead of
                    // rendering a broken-image icon in the rail.
                    setFailedLogoSrc(brand.logoUrl);
                  }}
                />
              ) : (
                <SwiftChatLogo className="size-6" alt={t("logoAlt", { brand: brand.name })} />
              )}
            </div>

            {!sidebarCollapsed && (
              <div className="leading-tight animate-fade-in min-w-0">
                <div
                  className="font-display font-bold text-xl text-sidebar-foreground truncate"
                  title={brand.name}
                >
                  {brand.name}
                </div>
              </div>
            )}
          </a>

          {/* Organization + Workspace switcher (merged) */}
          <div className={cn("pt-4", sidebarCollapsed ? "px-2" : "px-3")}>
            <OrganizationSwitcherConnected collapsed={sidebarCollapsed} />
          </div>

          {/* Navigation */}
          <ScrollAreaPrimitive.Root className="relative flex-1 min-h-0 overflow-hidden">
            <ScrollAreaPrimitive.Viewport className="h-full w-full">
              <nav className={cn("py-4", sidebarCollapsed ? "px-2 space-y-2" : "px-3 space-y-0.5")}>
                <NestedNavGroup>
                  {groups.map((group) => {
                    const items = NAV_ITEMS.filter((n) => n.group === group.id)
                      .filter((n) => {
                        if (
                          (n.to === "/settings/brand" || n.to === "/settings/themes") &&
                          workspaceRole !== "owner" &&
                          workspaceRole !== "admin"
                        )
                          return false;
                        // Developer Center items are group: 'settings', category: 'Developer'
                        // Navigation to /developer requires 'owner' or 'admin' org role.
                        if (n.to.startsWith("/developer") || n.to === "/developer") {
                          const isAuthorized =
                            orgRole === "owner" ||
                            orgRole === "admin" ||
                            platformRole === "superadmin";
                          if (!isAuthorized) return false;
                        }
                        if (permsLoading || isSuperAdmin) return true;
                        return (
                          (!n.permission || can(n.permission)) && (!n.feature || can(n.feature))
                        );
                      })
                      .filter((n) => isRouteEnabled(effectiveFeatures, n.to));
                    if (!items.length) return null;

                    if (sidebarCollapsed) {
                      if (group.flat && items.length === 1) {
                        const item = items[0];
                        return (
                          <SidebarLink
                            key={navKey(item)}
                            item={{
                              ...item,
                              label: navLabel(item.label),
                              badge: liveBadge(item.to) ?? item.badge,
                            }}
                            active={isActive(item, item.exact, items)}
                            collapsed
                          />
                        );
                      }

                      const node = buildGroupNode(group, items);
                      return (
                        <SidebarGroupFlyout
                          key={group.id}
                          label={navLabel(group.label)}
                          icon={group.icon}
                          active={items.some((item) => isActive(item, item.exact, items))}
                          sections={buildFlyoutSections(node)}
                          testId={`sidebar-group-${group.id}`}
                        />
                      );
                    }

                    // Flat groups (e.g. Inbox) render as plain links, not a collapsible section.
                    if (group.flat) {
                      return (
                        <div key={group.id} className="space-y-1">
                          {items.map((item) => (
                            <SidebarLink
                              key={navKey(item)}
                              item={{
                                ...item,
                                label: navLabel(item.label),
                                badge: liveBadge(item.to) ?? item.badge,
                              }}
                              active={isActive(item, item.exact, items)}
                              collapsed={false}
                            />
                          ))}
                        </div>
                      );
                    }

                    const node = buildGroupNode(group, items);
                    return <NestedNavItem key={group.id} node={node} itemKey={group.id} />;
                  })}
                </NestedNavGroup>
              </nav>
            </ScrollAreaPrimitive.Viewport>
            <ScrollAreaPrimitive.Scrollbar
              orientation="vertical"
              className="z-40 mr-2 flex h-full w-2 touch-none select-none border-l border-l-transparent p-[1px] transition-colors"
            >
              <ScrollAreaPrimitive.Thumb className="relative flex-1 rounded-full bg-sidebar-foreground/25 hover:bg-sidebar-foreground/45 active:bg-sidebar-foreground/60 transition-colors" />
            </ScrollAreaPrimitive.Scrollbar>
            <ScrollAreaPrimitive.Corner />
          </ScrollAreaPrimitive.Root>

          {/* Footer actions */}
          <div
            data-sidebar-divider=""
            className={cn(
              "h-header flex items-center border-t border-sidebar-border",
              sidebarCollapsed ? "px-2" : "px-3",
            )}
          >
            <DropdownMenu open={moreMenuOpen} onOpenChange={setMoreMenuOpen}>
              <Tooltip
                open={sidebarCollapsed && moreTooltipOpen && !moreMenuOpen}
                onOpenChange={setMoreTooltipOpen}
              >
                <TooltipTrigger asChild>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      size={sidebarCollapsed ? "iconMD" : "default"}
                      variant="ghost"
                      className={cn(
                        "flex items-center",
                        sidebarCollapsed
                          ? // Same ghost icon button as every other collapsed-rail item.
                            "mx-auto text-[var(--text-main)] [&_svg]:size-5.5"
                          : "w-full gap-3 px-3.5 ",
                      )}
                      aria-label={t("menu.ariaLabel")}
                      aria-haspopup="menu"
                      aria-expanded={moreMenuOpen}
                    >
                      <MoreHorizontal
                        className={cn(sidebarCollapsed ? "h-5.5 w-5.5" : "h-4 w-4")}
                        aria-hidden="true"
                      />
                      {!sidebarCollapsed && (
                        <>
                          <span className="flex-1 text-left">{t("menu.more")}</span>
                          <ChevronsUpDown
                            className="h-3.5 w-3.5 shrink-0 opacity-60"
                            aria-hidden="true"
                          />
                        </>
                      )}
                    </Button>
                  </DropdownMenuTrigger>
                </TooltipTrigger>
                {sidebarCollapsed && <TooltipContent side="right">{t("menu.more")}</TooltipContent>}
              </Tooltip>
              <DropdownMenuContent
                side={sidebarCollapsed ? "right" : "top"}
                align="start"
                className="w-64"
                loop
                onCloseAutoFocus={(e) => {
                  // Let AlertDialog take focus when opening; otherwise return focus to trigger (Radix default).
                  if (confirmSignOut) e.preventDefault();
                }}
              >
                {navMode === "full" && !sidebarLockedMini && (
                  <>
                    <DropdownMenuItem onSelect={toggleSidebar}>
                      {sidebarCollapsed ? (
                        <PanelLeftOpen className="h-4 w-4" />
                      ) : (
                        <PanelLeftClose className="h-4 w-4" />
                      )}
                      <span>
                        {sidebarCollapsed ? t("menu.expandSidebar") : t("menu.collapseSidebar")}
                      </span>
                    </DropdownMenuItem>
                    {!sidebarCollapsed && sidebarWidth != null && (
                      <DropdownMenuItem onSelect={() => setSidebarWidth(null)}>
                        <RotateCcw className="h-4 w-4" />
                        <span>{t("menu.resetSidebarWidth")}</span>
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuSeparator />
                  </>
                )}

                <DropdownMenuItem asChild>
                  <Link to="/profile" className="gap-2">
                    <User className="h-4 w-4" />
                    <span>{t("menu.profile")}</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/settings" className="gap-2">
                    <Settings className="h-4 w-4" />
                    <span>{t("menu.settings")}</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/billing" className="gap-2">
                    <CreditCard className="h-4 w-4" />
                    <span>{t("menu.billing")}</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/organization" className="gap-2">
                    <Building2 className="h-4 w-4" />
                    <span>{t("menu.organization")}</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/settings/notifications" className="gap-2">
                    <Bell className="h-4 w-4" />
                    <span>{t("menu.notifications")}</span>
                  </Link>
                </DropdownMenuItem>
                {role === "superadmin" && (
                  <DropdownMenuItem asChild>
                    <Link to="/admin" className="gap-2">
                      <ShieldCheck className="h-4 w-4" />
                      <span>{t("menu.superAdmin")}</span>
                    </Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                {/* Same language picker as the top-bar user menu. */}
                <LanguageSubmenu />
                <DropdownMenuItem asChild>
                  <a href={docsUrl("support")} target="_blank" rel="noreferrer" className="gap-2">
                    <LifeBuoy className="h-4 w-4" />
                    <span>{t("menu.help")}</span>
                  </a>
                </DropdownMenuItem>
                <DropdownMenuSeparator />

                <DropdownMenuItem
                  onSelect={(e) => {
                    e.preventDefault();
                    setConfirmSignOut(true);
                  }}
                >
                  <LogOut className="h-4 w-4" />
                  <span>{t("menu.signOut")}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        {!sidebarCollapsed && navMode === "full" && (
          <SidebarResizeHandle
            ariaLabel={t("menu.resizeSidebar")}
            title={t("menu.resizeSidebarHint")}
            minWidth={SIDEBAR_WIDTH_MIN}
            maxWidth={SIDEBAR_WIDTH_MAX}
            currentWidth={currentExpandedWidth}
            isResizing={isResizing}
            onPointerDown={startResize}
            onResizeBy={(delta) => setSidebarWidth(currentExpandedWidth + delta)}
            onResetWidth={() => setSidebarWidth(null)}
            style={{ right: "calc(-1 * var(--sidebar-border-right-width, 1px))" }}
          />
        )}
      </aside>
      <AlertDialog open={confirmSignOut} onOpenChange={setConfirmSignOut}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("signOutDialog.title")}</AlertDialogTitle>
            <AlertDialogDescription>{t("signOutDialog.description")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common:actions.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                void signOut();
              }}
            >
              {t("signOutDialog.confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </TooltipProvider>
  );
}

function SidebarLink({
  item,
  active,
  collapsed,
}: {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
}) {
  const Icon = item.icon;
  const linkClass = cn(
    "group relative flex items-center text-base font-medium",
    collapsed
      ? // Collapsed rail: a ghost icon button, same as every other ghost Button.
        cn(
          buttonVariants({ variant: "ghost", size: "iconMD" }),
          "relative mx-auto text-[var(--text-main)] [&_svg]:size-5.5",
        )
      : cn(
          "side-nav-btn gap-3 min-h-[38px]",
          active
            ? "active"
            : "text-sidebar-foreground/75 hover:bg-[var(--bg-row-active)] hover:text-sidebar-accent-foreground",
        ),
  );
  const inner = (
    <>
      <Icon
        className={cn(
          "shrink-0 transition-transform",
          collapsed ? "h-5.5 w-5.5" : "h-6 w-6",
          active && "text-[var(--brand-primary)]",
        )}
      />
      {!collapsed && (
        <>
          <span className="flex-1 truncate">{item.label}</span>
          {item.badge ? (
            <span
              data-testid={`sidebar-badge-${item.to}`}
              className="min-w-[24px] h-5 px-1 shrink-0 grid place-items-center shrink-0 min-w-[20px] h-5 rounded-full bg-primary px-1.5 text-xs font-semibold leading-5 text-center text-primary-foreground"
            >
              {item.badge}
            </span>
          ) : item.group === "admin" ? (
            <ShieldCheck className="h-3 w-3 text-accent/70" />
          ) : null}
        </>
      )}
      {collapsed && item.badge ? (
        // Same count the expanded row shows, instead of an unlabeled dot.
        <span
          data-testid={`sidebar-badge-${item.to}`}
          className="absolute -right-0.5 -top-0.5 shrink-0 min-w-[20px] h-5 rounded-full bg-primary border border-[var(--sidebar)] px-1.5 text-xs font-semibold leading-5 text-center text-primary-foreground"
        >
          {typeof item.badge === "number" && item.badge > 99 ? "99+" : item.badge}
        </span>
      ) : null}
    </>
  );
  const content = item.external ? (
    <a
      href={item.to}
      target="_blank"
      rel="noopener noreferrer"
      className={linkClass}
      data-active={collapsed && active ? "true" : undefined}
    >
      {inner}
    </a>
  ) : (
    // `hash` carries the in-page deep link (Social Studio tabs etc). Without
    // it every Social Studio entry rendered as a bare /social link, so all six
    // sub-items navigated to the same place.
    <Link
      to={item.to}
      hash={item.hash}
      className={linkClass}
      data-active={collapsed && active ? "true" : undefined}
    >
      {inner}
    </Link>
  );

  if (!collapsed) return content;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{content}</TooltipTrigger>
      <TooltipContent side="right" className="flex items-center gap-2">
        {item.label}
        {item.shortcut && (
          <kbd className="rounded bg-muted px-1 text-xs font-mono text-muted-foreground">
            {item.shortcut}
          </kbd>
        )}
        {item.badge ? (
          <span className="grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1.5 text-xs font-semibold leading-none text-accent-foreground">
            {typeof item.badge === "number" && item.badge > 99 ? "99+" : item.badge}
          </span>
        ) : null}
      </TooltipContent>
    </Tooltip>
  );
}
