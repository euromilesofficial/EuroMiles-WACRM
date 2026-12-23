import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import {
  Menu,
  LogOut,
  X,
  ShieldCheck,
  User,
  Settings,
  CreditCard,
  LifeBuoy,
  ChevronUp,
} from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { LanguageSubmenu } from "@/components/app/language-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { useLayout } from "@/shared/contexts/layout-context";
import { OrganizationSwitcherConnected } from "./organization-switcher-connected";
import { useTenantBrand } from "@/hooks/use-tenant-brand";
import { SwiftChatLogo } from "@/components/brand";
import {
  NAV_ITEMS,
  NAV_GROUPS,
  API_CONFIG_CHILDREN,
  nestSubcategories,
  isNavPathShadowed,
  type NavItem,
} from "./nav-config";
import { useEffectiveFeatures } from "@/hooks/use-platform-runtime";
import { isRouteEnabled } from "@/lib/admin/platform-features";
import { NestedNavItem, NestedNavGroup, type NestedNavNode } from "./nested-nav-item";
import { usePlatformRole } from "@/shared/hooks/use-platform-role";
import { usePermissions } from "@/hooks/use-permissions";
import { useConversationCounts } from "@/hooks/use-conversations";
import { useCurrentWorkspace, useWorkspaceRole } from "@/hooks/use-workspace";
import * as ScrollAreaPrimitive from "@radix-ui/react-scroll-area";
import { docsUrl } from "@/lib/docs/links";
import { useTranslation } from "react-i18next";
import { useNavLabel } from "@/lib/i18n/nav-label";

export function MobileNav() {
  const { mobileNavOpen, setMobileNavOpen, navMode } = useLayout();
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useTranslation(["shell", "common"]);
  const navLabel = useNavLabel();
  const translateNode = (node: NestedNavNode): NestedNavNode => ({
    ...node,
    label: navLabel(node.label),
    children: node.children?.map(translateNode),
  });

  // Close drawer on route change.
  useEffect(() => {
    setMobileNavOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  const qc = useQueryClient();
  const { role } = usePlatformRole();
  const brand = useTenantBrand();
  const [failedLogoSrc, setFailedLogoSrc] = useState<string | null>(null);
  const { can, isSuperAdmin, loading: permsLoading } = usePermissions();
  const { active: activeWorkspace } = useCurrentWorkspace();
  const { data: workspaceRole } = useWorkspaceRole(activeWorkspace?.id);
  // Platform toggles plus plugin install gating for this workspace.
  const { features: effectiveFeatures } = useEffectiveFeatures();
  const { data: convCounts } = useConversationCounts();
  const liveBadge = (to: string): number | undefined =>
    to === "/inbox" ? (convCounts?.badges?.unread ?? convCounts?.unread) : undefined;

  const groups = [
    ...NAV_GROUPS,
    ...(role === "superadmin"
      ? [{ id: "admin" as const, label: "Platform", icon: ShieldCheck }]
      : []),
  ];

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    setMobileNavOpen(false);
    navigate({ to: "/auth", replace: true });
  }

  return (
    <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
      <SheetTrigger asChild>
        <Button
          variant="tactile"
          size="icon"
          data-hidden={navMode !== "mobile" || undefined}
          className="data-[hidden]:hidden"
          aria-label={t("mobileNav.openMenu")}
        >
          <Menu className="h-4 w-4" />
        </Button>
      </SheetTrigger>

      <SheetContent
        side="left"
        style={{ borderColor: "var(--sidebar-border)" }}
        className="w-[88vw] max-w-sm sm:w-80 bg-sidebar text-sidebar-foreground border-sidebar-border p-0 flex flex-col"
      >
        <SheetHeader className="border-b border-sidebar-border px-3 h-header flex-row items-center space-y-0 justify-between shrink-0">
          <div className="flex items-center gap-2">
            <div className="grid place-items-center w-8 h-8 rounded-control overflow-hidden">
              {brand.logoUrl && failedLogoSrc !== brand.logoUrl ? (
                <img
                  src={brand.logoUrl}
                  alt={t("mobileNav.logoAlt", { brand: brand.name })}
                  className="size-6 object-contain"
                  onError={() => setFailedLogoSrc(brand.logoUrl)}
                />
              ) : (
                <SwiftChatLogo
                  className="size-6"
                  alt={t("mobileNav.logoAlt", { brand: brand.name })}
                />
              )}
            </div>
            <SheetTitle className="font-display text-sidebar-accent-foreground truncate">
              {brand.name}
            </SheetTitle>
          </div>
          <Button
            type="button"
            variant="close"
            size="iconXS"
            onClick={() => setMobileNavOpen(false)}
            aria-label={t("common:actions.close")}
          >
            <X className="h-4 w-4" />
          </Button>
        </SheetHeader>

        <div className="px-3 pt-4">
          <OrganizationSwitcherConnected />
        </div>

        <ScrollAreaPrimitive.Root className="relative flex-1 min-h-0 overflow-hidden">
          <ScrollAreaPrimitive.Viewport className="h-full w-full">
            <nav
              className="px-3 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-1"
              onClick={(e) => {
                const target = e.target as HTMLElement;
                if (target.closest("a[href]")) setMobileNavOpen(false);
              }}
            >
              <NestedNavGroup>
                {groups.map((group) => {
                  const items = NAV_ITEMS.filter((n) => n.group === group.id)
                    .filter(
                      (n) =>
                        (n.to !== "/settings/brand" && n.to !== "/settings/themes") ||
                        workspaceRole === "owner" ||
                        workspaceRole === "admin",
                    )
                    .filter(
                      (n) =>
                        permsLoading ||
                        isSuperAdmin ||
                        ((!n.permission || can(n.permission)) && (!n.feature || can(n.feature))),
                    )
                    .filter((n) => isRouteEnabled(effectiveFeatures, n.to));
                  if (!items.length) return null;
                  const toLeaf = (it: NavItem) => ({
                    to: it.to,
                    label: it.label,
                    icon: it.icon,
                    badge: liveBadge(it.to) ?? it.badge,
                    external: it.external,
                    exact: it.exact || isNavPathShadowed(it.to, location.pathname),
                    hash: it.hash,
                    defaultHash: it.defaultHash,
                  });
                  const categories = Array.from(
                    new Set(items.map((it) => it.category).filter(Boolean) as string[]),
                  );
                  const node: NestedNavNode = translateNode(
                    group.id === "api"
                      ? { label: group.label, icon: group.icon, children: API_CONFIG_CHILDREN }
                      : {
                          label: group.label,
                          icon: group.icon,
                          children: categories.length
                            ? categories.map((category) => ({
                                label: category,
                                children: nestSubcategories(
                                  items.filter((it) => it.category === category),
                                  toLeaf,
                                ),
                              }))
                            : items.map(toLeaf),
                        },
                  );
                  return <NestedNavItem key={group.id} node={node} itemKey={group.id} touch />;
                })}
              </NestedNavGroup>
            </nav>
          </ScrollAreaPrimitive.Viewport>
          <ScrollAreaPrimitive.Scrollbar
            orientation="vertical"
            className="flex touch-none select-none transition-colors h-full w-2 border-l border-l-transparent p-[1px]"
          >
            <ScrollAreaPrimitive.Thumb className="relative flex-1 rounded-full bg-sidebar-border hover:bg-sidebar-accent-foreground/40 transition-colors" />
          </ScrollAreaPrimitive.Scrollbar>
          <ScrollAreaPrimitive.Corner />
        </ScrollAreaPrimitive.Root>

        {/*
         * Five stacked rows ate ~250px of a phone screen for links that are
         * used once in a while. They live behind one trigger now; the nav
         * itself gets that height back.
         */}
        <div className="border-t border-sidebar-border p-3">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                className="atlas-select-trigger control-focus flex h-11 w-full items-center gap-3 rounded-[12px] px-3.5 text-base"
                aria-label={t("mobileNav.accountMenuAriaLabel")}
              >
                <User className="h-4 w-4" />
                <span className="flex-1 text-left">{t("mobileNav.account")}</span>
                <ChevronUp className="select-chevron h-4 w-4 opacity-60" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              side="top"
              align="start"
              sideOffset={8}
              collisionPadding={12}
              className="w-[calc(88vw-1.5rem)] max-w-[20rem] sm:w-72"
            >
              <DropdownMenuItem asChild>
                <Link to="/profile">
                  <User className="h-4 w-4 mr-2" /> {t("mobileNav.profile")}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/settings">
                  <Settings className="h-4 w-4 mr-2" /> {t("mobileNav.settings")}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/billing">
                  <CreditCard className="h-4 w-4 mr-2" /> {t("mobileNav.billing")}
                </Link>
              </DropdownMenuItem>
              <LanguageSubmenu />
              <DropdownMenuItem asChild>
                <a href={docsUrl("support")} target="_blank" rel="noreferrer">
                  <LifeBuoy className="h-4 w-4 mr-2" /> {t("mobileNav.help")}
                </a>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => void signOut()}>
                <LogOut className="h-4 w-4 mr-2" /> {t("mobileNav.signOut")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </SheetContent>
    </Sheet>
  );
}
