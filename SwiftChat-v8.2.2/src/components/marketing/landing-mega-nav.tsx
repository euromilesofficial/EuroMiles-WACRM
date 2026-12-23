import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import {
  ArrowRight,
  ArrowUpRight,
  Book,
  BookOpen,
  Bot,
  Building2,
  CalendarClock,
  ChevronDown,
  GitBranch,
  GraduationCap,
  HeartPulse,
  Inbox,
  Layers,
  LifeBuoy,
  Megaphone,
  Menu,
  MessagesSquare,
  Monitor,
  Moon,
  Plane,
  Plug,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Sun,
  Tag,
  TrendingUp,
  Users,
  Workflow,
  X,
  type LucideIcon,
} from "lucide-react";
import { BrandWordmark, PlatformLogo } from "@/components/brand";
import { ThemeSwitcher } from "@/components/app/theme-switcher";
import { Button } from "@/components/ui/button";
import { ctaAttrs } from "@/lib/analytics/events";
import { docsUrl } from "@/lib/docs/links";
import { SHOW_RESOURCE_LINKS } from "@/lib/docs/visibility";
import {
  MarketingPagesOverridesBridge,
  useMarketingPageTranslator,
  useOptionalMarketingPagesInitialOverrides,
  type MarketingTranslateFn,
} from "@/lib/marketing/pages/cms";
import type { MarketingPagesOverridesMap } from "@/lib/marketing/pages/types";
import { cn } from "@/lib/utils";
import { useTheme, type Theme } from "@/shared/providers/theme-provider";

type MegaMenuId = "features" | "product" | "solutions";
type NavPillId = MegaMenuId | "pricing" | "demo";

type NavFeatureItem = {
  pageKey: string;
  title: string;
  description: string;
  href: string;
  icon: LucideIcon;
  analyticsId: string;
};

const FEATURES_CORE_ENGAGEMENT: NavFeatureItem[] = [
  {
    pageKey: "features/unified-inbox",
    title: "Unified Inbox",
    description: "Shared team inbox across 16+ channels.",
    href: "/features/unified-inbox",
    icon: Inbox,
    analyticsId: "mega-features-inbox",
  },
  {
    pageKey: "features/ai-chatbots",
    title: "AI Chatbots & Agents",
    description: "Instant AI replies and smart routing.",
    href: "/features/ai-chatbots",
    icon: Bot,
    analyticsId: "mega-features-bots",
  },
  {
    pageKey: "features/flow-builder",
    title: "Visual Flow Builder",
    description: "Drag-and-drop journeys and triggers.",
    href: "/features/flow-builder",
    icon: Workflow,
    analyticsId: "mega-features-flow",
  },
  {
    pageKey: "features/marketing-broadcasts",
    title: "Marketing & Broadcasts",
    description: "Targeted campaigns and delivery tracking.",
    href: "/features/marketing-broadcasts",
    icon: Megaphone,
    analyticsId: "mega-features-campaigns",
  },
];

const FEATURES_BUSINESS_MODULES: NavFeatureItem[] = [
  {
    pageKey: "features/crm-sales",
    title: "CRM & Sales",
    description: "Leads, pipelines, and customer context.",
    href: "/features/crm-sales",
    icon: TrendingUp,
    analyticsId: "mega-features-crm",
  },
  {
    pageKey: "features/helpdesk-ticketing",
    title: "Helpdesk & Ticketing",
    description: "SLAs, priority queues, and escalations.",
    href: "/features/helpdesk-ticketing",
    icon: LifeBuoy,
    analyticsId: "mega-features-helpdesk",
  },
  {
    pageKey: "features/commerce-appointments",
    title: "Commerce & Appointments",
    description: "Catalogs, bookings, and client scheduling.",
    href: "/features/commerce-appointments",
    icon: CalendarClock,
    analyticsId: "mega-features-commerce",
  },
  {
    pageKey: "features/marketplace-apis",
    title: "Marketplace & APIs",
    description: "Apps, webhooks, and custom extensions.",
    href: "/features/marketplace-apis",
    icon: Plug,
    analyticsId: "mega-features-apis",
  },
];

const FEATURES_QUICK_LINKS = [
  { label: "16+ Channels", href: "#channels", analyticsId: "mega-quick-channels" },
  { label: "Platform Overview", href: "#overview", analyticsId: "mega-quick-overview" },
  { label: "Security & RLS", href: "#security", analyticsId: "mega-quick-security" },
];

const PRODUCT_TOUR_ITEMS: NavFeatureItem[] = [
  {
    pageKey: "product/omnichannel-inbox",
    title: "Omnichannel Inbox",
    description: "16+ messaging and social channels in sync.",
    href: "/product/omnichannel-inbox",
    icon: MessagesSquare,
    analyticsId: "mega-product-channels",
  },
  {
    pageKey: "product/workflow-automation",
    title: "Workflow Automation",
    description: "Visual bots, smart triggers, and handoffs.",
    href: "/product/workflow-automation",
    icon: GitBranch,
    analyticsId: "mega-product-workflow",
  },
  {
    pageKey: "product/crm-pipeline",
    title: "CRM & Pipeline",
    description: "Contacts, deals, and revenue visibility.",
    href: "/product/crm-pipeline",
    icon: Users,
    analyticsId: "mega-product-crm",
  },
  {
    pageKey: "product/platform-ecosystem",
    title: "Platform Ecosystem",
    description: "APIs, webhooks, and 4 AI providers.",
    href: "/product/platform-ecosystem",
    icon: Layers,
    analyticsId: "mega-product-ecosystem",
  },
  {
    pageKey: "product/multi-tenant-workspaces",
    title: "Multi-Tenant Workspaces",
    description: "Teams, role scopes, and white-label control.",
    href: "/product/multi-tenant-workspaces",
    icon: Building2,
    analyticsId: "mega-product-workspaces",
  },
  {
    pageKey: "product/enterprise-security",
    title: "Enterprise Security",
    description: "Row-level isolation, RBAC, and audit trails.",
    href: "/product/enterprise-security",
    icon: ShieldCheck,
    analyticsId: "mega-product-security",
  },
];

const SOLUTIONS_BY_ROLE: NavFeatureItem[] = [
  {
    pageKey: "solutions/team-roles",
    title: "Team Roles & Access",
    description: "Admin, Manager, Agent, and Provider scopes.",
    href: "/solutions/team-roles",
    icon: Users,
    analyticsId: "mega-solutions-roles",
  },
  {
    pageKey: "solutions/sales-revenue",
    title: "Sales & Revenue",
    description: "Qualify leads and close deals in chat.",
    href: "/solutions/sales-revenue",
    icon: TrendingUp,
    analyticsId: "mega-solutions-sales",
  },
  {
    pageKey: "solutions/marketing-growth",
    title: "Marketing & Growth",
    description: "Run segmented broadcasts and journeys.",
    href: "/solutions/marketing-growth",
    icon: Megaphone,
    analyticsId: "mega-solutions-marketing",
  },
  {
    pageKey: "solutions/multi-workspace-ops",
    title: "Multi-Workspace Ops",
    description: "Manage multiple brands from one platform.",
    href: "/solutions/multi-workspace-ops",
    icon: Building2,
    analyticsId: "mega-solutions-workspaces",
  },
];

const SOLUTIONS_BY_INDUSTRY: NavFeatureItem[] = [
  {
    pageKey: "solutions/ecommerce-retail",
    title: "E-commerce & Retail",
    description: "Order updates, catalogs, and recovery.",
    href: "/solutions/ecommerce-retail",
    icon: ShoppingCart,
    analyticsId: "mega-solutions-ecommerce",
  },
  {
    pageKey: "solutions/healthcare-clinics",
    title: "Healthcare & Clinics",
    description: "Patient reminders and slot booking.",
    href: "/solutions/healthcare-clinics",
    icon: HeartPulse,
    analyticsId: "mega-solutions-healthcare",
  },
  {
    pageKey: "solutions/real-estate-education",
    title: "Real Estate & Education",
    description: "Lead capture and enrollment workflows.",
    href: "/solutions/real-estate-education",
    icon: GraduationCap,
    analyticsId: "mega-solutions-education",
  },
  {
    pageKey: "solutions/travel-hospitality",
    title: "Travel & Hospitality",
    description: "24/7 concierge and itinerary support.",
    href: "/solutions/travel-hospitality",
    icon: Plane,
    analyticsId: "mega-solutions-travel",
  },
];

function applyNavOverrides(
  items: NavFeatureItem[],
  overrides: MarketingPagesOverridesMap,
  tr: MarketingTranslateFn,
): NavFeatureItem[] {
  const result: NavFeatureItem[] = [];
  for (const item of items) {
    const baseTitle = tr(`pages.${item.pageKey}.navLabel`, item.title);
    const baseDescription = tr(`pages.${item.pageKey}.navDescription`, item.description);
    const override = overrides[item.pageKey];
    if (!override) {
      result.push({ ...item, title: baseTitle, description: baseDescription });
      continue;
    }
    if (override.status === "draft" || override.showInMegaNav === false) {
      continue;
    }
    const navLabel = override.navLabel?.trim();
    const navDescription = override.navDescription?.trim();
    result.push({
      ...item,
      title: navLabel || baseTitle,
      description: navDescription || baseDescription,
    });
  }
  return result;
}

const MEGA_TRIGGERS: { id: MegaMenuId; label: string }[] = [
  { id: "features", label: "Features" },
  { id: "product", label: "Product" },
  { id: "solutions", label: "Solutions" },
];

const MENU_ORDER: Record<MegaMenuId, number> = {
  features: 0,
  product: 1,
  solutions: 2,
};

const OPEN_INTENT_MS = 85;
const CLOSE_INTENT_MS = 160;
const CLOSE_ANIMATION_MS = 220;

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

function MegaMenuItemLink({
  item,
  href,
  onNavigate,
  compact = false,
}: {
  item: NavFeatureItem;
  href?: string;
  onNavigate: () => void;
  compact?: boolean;
}) {
  const Icon = item.icon;
  const resolvedHref = href ?? item.href;
  const isInternalRoute = resolvedHref.startsWith("/") && !resolvedHref.startsWith("/#");
  const className = cn(
    "group flex items-start rounded-lg transition-colors duration-150 border border-transparent hover:border-border",
    compact
      ? "min-h-[46px] gap-3 px-3 py-2.5 hover:bg-surface dark:hover:bg-surface-elevated"
      : "gap-3.5 px-3.5 py-3 hover:bg-surface/80 dark:hover:bg-surface-elevated/70",
  );
  const content = (
    <>
      <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary transition-colors duration-150 group-hover:bg-primary/15 dark:bg-primary/15 dark:text-accent-readable">
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-medium tracking-[-0.01em] text-foreground leading-snug">
          {item.title}
        </span>
        <span className="mt-1 block text-[13px] leading-relaxed text-muted-foreground">
          {item.description}
        </span>
      </span>
    </>
  );

  if (isInternalRoute) {
    return (
      <Link
        to={resolvedHref as never}
        onClick={onNavigate}
        className={className}
        {...ctaAttrs(item.analyticsId, "nav", "nav_click", item.title)}
      >
        {content}
      </Link>
    );
  }

  return (
    <a
      href={resolvedHref}
      onClick={onNavigate}
      className={className}
      {...ctaAttrs(item.analyticsId, "nav", "nav_click", item.title)}
    >
      {content}
    </a>
  );
}

const MOBILE_THEME_OPTIONS: { value: Theme; label: string; icon: LucideIcon }[] = [
  { value: "light", label: "Light theme", icon: Sun },
  { value: "dark", label: "Dark theme", icon: Moon },
  { value: "system", label: "System theme", icon: Monitor },
];

function MobileThemeToggle() {
  const { t } = useTranslation("public");
  const { theme, setTheme } = useTheme();
  const themeLabels: Record<Theme, string> = {
    light: t("marketingUi.lightTheme", { defaultValue: "Light theme" }),
    dark: t("marketingUi.darkTheme", { defaultValue: "Dark theme" }),
    system: t("marketingUi.systemTheme", { defaultValue: "System theme" }),
  };
  return (
    <div
      role="group"
      aria-label={t("marketingUi.themePreference", { defaultValue: "Theme preference" })}
      className="inline-flex items-center gap-0.5 rounded-full border border-border bg-surface p-0.5"
    >
      {MOBILE_THEME_OPTIONS.map(({ value, icon: Icon }) => {
        const active = theme === value;
        const label = themeLabels[value];
        return (
          <button
            key={value}
            type="button"
            aria-label={label}
            aria-pressed={active}
            onClick={() => setTheme(value)}
            className={cn(
              "inline-flex size-9 items-center justify-center rounded-full transition-colors cursor-pointer",
              active
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}

export function LandingMegaNav() {
  const { t } = useTranslation("public");
  const tr = useMarketingPageTranslator();
  const initialOverrides = useOptionalMarketingPagesInitialOverrides();
  const [fetchedOverrides, setFetchedOverrides] = useState<MarketingPagesOverridesMap | null>(null);
  const marketingOverrides = fetchedOverrides ?? initialOverrides;

  const featuresCoreEngagement = useMemo(
    () => applyNavOverrides(FEATURES_CORE_ENGAGEMENT, marketingOverrides, tr),
    [marketingOverrides, tr],
  );
  const featuresBusinessModules = useMemo(
    () => applyNavOverrides(FEATURES_BUSINESS_MODULES, marketingOverrides, tr),
    [marketingOverrides, tr],
  );
  const productTourItems = useMemo(
    () => applyNavOverrides(PRODUCT_TOUR_ITEMS, marketingOverrides, tr),
    [marketingOverrides, tr],
  );
  const solutionsByRole = useMemo(
    () => applyNavOverrides(SOLUTIONS_BY_ROLE, marketingOverrides, tr),
    [marketingOverrides, tr],
  );
  const solutionsByIndustry = useMemo(
    () => applyNavOverrides(SOLUTIONS_BY_INDUSTRY, marketingOverrides, tr),
    [marketingOverrides, tr],
  );

  const triggerLabels: Record<MegaMenuId, string> = {
    features: t("marketingUi.features", { defaultValue: "Features" }),
    product: t("marketingUi.product", { defaultValue: "Product" }),
    solutions: t("marketingUi.solutions", { defaultValue: "Solutions" }),
  };

  const quickLinkLabels: Record<string, string> = {
    "mega-quick-channels": t("marketingUi.channels16", { defaultValue: "16+ Channels" }),
    "mega-quick-overview": t("marketingUi.platformOverview", {
      defaultValue: "Platform Overview",
    }),
    "mega-quick-security": t("marketingUi.securityRls", { defaultValue: "Security & RLS" }),
  };

  const [pathname, setPathname] = useState(() =>
    typeof window === "undefined" ? "/" : window.location.pathname,
  );
  const isHome = pathname === "/";
  const [activeMenu, setActiveMenu] = useState<MegaMenuId | null>(null);
  const [renderedMenu, setRenderedMenu] = useState<MegaMenuId | null>(null);
  const [desktopVisible, setDesktopVisible] = useState(false);
  const [switchDirection, setSwitchDirection] = useState<-1 | 0 | 1>(0);
  const [contentHeight, setContentHeight] = useState<number | null>(null);
  const [hoveredNavId, setHoveredNavId] = useState<NavPillId | null>(null);
  const [pill, setPill] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
    visible: boolean;
    animateMove: boolean;
  }>({ left: 0, top: 0, width: 0, height: 0, visible: false, animateMove: false });

  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileMounted, setMobileMounted] = useState(false);
  const [mobileVisible, setMobileVisible] = useState(false);
  const [mobileSection, setMobileSection] = useState<MegaMenuId | null>("features");

  const headerRef = useRef<HTMLElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const navItemRefs = useRef<Partial<Record<NavPillId, HTMLElement | null>>>({});
  const prevPillTargetRef = useRef<NavPillId | null>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const activeMenuRef = useRef<MegaMenuId | null>(null);
  const renderedMenuRef = useRef<MegaMenuId | null>(null);
  const hoverOpenedRef = useRef<{ id: MegaMenuId; at: number } | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const desktopUnmountTimerRef = useRef<number | null>(null);
  const desktopRafRef = useRef<number | null>(null);
  const mobileUnmountTimerRef = useRef<number | null>(null);
  const mobileRafRef = useRef<number | null>(null);

  const clearOpenTimer = () => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
  };

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const clearDesktopTransition = () => {
    if (desktopUnmountTimerRef.current !== null) {
      window.clearTimeout(desktopUnmountTimerRef.current);
      desktopUnmountTimerRef.current = null;
    }
    if (desktopRafRef.current !== null) {
      window.cancelAnimationFrame(desktopRafRef.current);
      desktopRafRef.current = null;
    }
  };

  const clearMobileTransition = () => {
    if (mobileUnmountTimerRef.current !== null) {
      window.clearTimeout(mobileUnmountTimerRef.current);
      mobileUnmountTimerRef.current = null;
    }
    if (mobileRafRef.current !== null) {
      window.cancelAnimationFrame(mobileRafRef.current);
      mobileRafRef.current = null;
    }
  };

  const openDesktopMenu = (id: MegaMenuId) => {
    clearDesktopTransition();
    const prevRendered = renderedMenuRef.current;
    const isSwitching =
      prevRendered !== null &&
      prevRendered !== id &&
      (activeMenuRef.current !== null || desktopVisible);

    activeMenuRef.current = id;
    renderedMenuRef.current = id;
    setActiveMenu(id);
    setRenderedMenu(id);

    if (isSwitching) {
      setSwitchDirection(MENU_ORDER[id] > MENU_ORDER[prevRendered] ? 1 : -1);
      setDesktopVisible(true);
    } else {
      setSwitchDirection(0);
      desktopRafRef.current = window.requestAnimationFrame(() => {
        desktopRafRef.current = window.requestAnimationFrame(() => {
          setDesktopVisible(true);
          desktopRafRef.current = null;
        });
      });
    }
  };

  const closeDesktopMenu = () => {
    clearDesktopTransition();
    activeMenuRef.current = null;
    hoverOpenedRef.current = null;
    setActiveMenu(null);
    setDesktopVisible(false);
    if (renderedMenuRef.current !== null) {
      desktopUnmountTimerRef.current = window.setTimeout(() => {
        renderedMenuRef.current = null;
        setRenderedMenu(null);
        setSwitchDirection(0);
        setContentHeight(null);
        desktopUnmountTimerRef.current = null;
      }, CLOSE_ANIMATION_MS);
    }
  };

  const openMobileDrawer = () => {
    clearMobileTransition();
    setMobileOpen(true);
    setMobileMounted(true);
    mobileRafRef.current = window.requestAnimationFrame(() => {
      mobileRafRef.current = window.requestAnimationFrame(() => {
        setMobileVisible(true);
        mobileRafRef.current = null;
      });
    });
  };

  const closeMobileDrawer = () => {
    clearMobileTransition();
    setMobileOpen(false);
    setMobileVisible(false);
    if (mobileMounted) {
      mobileUnmountTimerRef.current = window.setTimeout(() => {
        setMobileMounted(false);
        mobileUnmountTimerRef.current = null;
      }, CLOSE_ANIMATION_MS);
    }
  };

  const closeAll = () => {
    clearOpenTimer();
    clearCloseTimer();
    setHoveredNavId(null);
    closeDesktopMenu();
    closeMobileDrawer();
  };

  useIsomorphicLayoutEffect(() => {
    if (!renderedMenu) {
      setContentHeight(null);
      return;
    }
    const el = measureRef.current;
    if (!el) return;

    const updateHeight = () => {
      const measured = el.offsetHeight > 0 ? el.offsetHeight : el.scrollHeight;
      setContentHeight(measured > 0 ? measured : null);
    };

    updateHeight();

    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateHeight);
    observer.observe(el);
    return () => observer.disconnect();
  }, [renderedMenu, marketingOverrides]);

  const pillTarget: NavPillId | null = hoveredNavId ?? activeMenu;

  useIsomorphicLayoutEffect(() => {
    const prevTarget = prevPillTargetRef.current;
    prevPillTargetRef.current = pillTarget;

    if (!pillTarget) {
      setPill((prev) => (prev.visible ? { ...prev, visible: false, animateMove: false } : prev));
      return;
    }

    const syncPill = (animateMove: boolean) => {
      const targetEl = navItemRefs.current[pillTarget];
      if (!targetEl || targetEl.offsetWidth === 0) {
        setPill((prev) => (prev.visible ? { ...prev, visible: false, animateMove: false } : prev));
        return;
      }
      setPill({
        left: targetEl.offsetLeft,
        top: targetEl.offsetTop,
        width: targetEl.offsetWidth,
        height: targetEl.offsetHeight,
        visible: true,
        animateMove,
      });
    };

    syncPill(prevTarget !== null && prevTarget !== pillTarget);

    const navEl = navRef.current;
    if (!navEl || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => syncPill(false));
    observer.observe(navEl);
    return () => observer.disconnect();
  }, [pillTarget]);

  useEffect(() => {
    const syncPathname = () => {
      const next = window.location.pathname;
      setPathname((prev) => (prev === next ? prev : next));
    };
    syncPathname();
    window.addEventListener("popstate", syncPathname);
    return () => window.removeEventListener("popstate", syncPathname);
  });

  const resolveHref = (href: string): string => {
    if (!href.startsWith("#")) return href;
    return isHome ? href : `/${href}`;
  };

  useEffect(() => {
    return () => {
      clearOpenTimer();
      clearCloseTimer();
      clearDesktopTransition();
      clearMobileTransition();
    };
  }, []);

  useEffect(() => {
    if (!activeMenu && !mobileOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        clearOpenTimer();
        clearCloseTimer();
        setHoveredNavId(null);
        closeDesktopMenu();
        closeMobileDrawer();
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-radix-popper-content-wrapper], [role="menu"]')) {
        return;
      }
      if (headerRef.current && !headerRef.current.contains(target)) {
        clearOpenTimer();
        clearCloseTimer();
        setHoveredNavId(null);
        closeDesktopMenu();
        closeMobileDrawer();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  });

  const handleTriggerEnter = (id: MegaMenuId) => {
    setHoveredNavId(id);
    clearCloseTimer();
    clearOpenTimer();
    if (activeMenuRef.current === id) return;
    if (activeMenuRef.current !== null) {
      hoverOpenedRef.current = { id, at: Date.now() };
      openDesktopMenu(id);
      return;
    }
    openTimerRef.current = window.setTimeout(() => {
      hoverOpenedRef.current = { id, at: Date.now() };
      openDesktopMenu(id);
      openTimerRef.current = null;
    }, OPEN_INTENT_MS);
  };

  const handleNavLeave = () => {
    setHoveredNavId(null);
    scheduleClose();
  };

  const handleLinkHover = (id: "pricing" | "demo") => {
    setHoveredNavId(id);
    scheduleClose();
  };

  const scheduleClose = () => {
    clearOpenTimer();
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      closeDesktopMenu();
      closeTimerRef.current = null;
    }, CLOSE_INTENT_MS);
  };

  const handlePanelEnter = () => {
    clearCloseTimer();
  };

  const handleTriggerClick = (id: MegaMenuId) => {
    clearOpenTimer();
    clearCloseTimer();
    const recentHover = hoverOpenedRef.current;
    hoverOpenedRef.current = null;
    if (
      recentHover &&
      recentHover.id === id &&
      Date.now() - recentHover.at < 350 &&
      activeMenuRef.current === id
    ) {
      return;
    }
    if (activeMenuRef.current === id) {
      closeDesktopMenu();
    } else {
      openDesktopMenu(id);
    }
  };

  const toggleMobileDrawer = () => {
    if (mobileOpen) {
      closeMobileDrawer();
    } else {
      openMobileDrawer();
    }
  };

  const toggleMobileSection = (id: MegaMenuId) => {
    setMobileSection((prev) => (prev === id ? null : id));
  };

  const getMobileSectionItems = (id: MegaMenuId): NavFeatureItem[] => {
    if (id === "features") {
      return [...featuresCoreEngagement, ...featuresBusinessModules];
    }
    if (id === "product") {
      return productTourItems;
    }
    return [...solutionsByRole, ...solutionsByIndustry];
  };

  const renderedLabel = renderedMenu ? triggerLabels[renderedMenu] : "";
  const canvasHeight =
    contentHeight !== null ? (desktopVisible ? `${contentHeight}px` : "0px") : "auto";

  return (
    <header
      ref={headerRef}
      className={cn(
        "sticky top-0 border-b border-border bg-background",
        mobileMounted ? "z-[55] lg:z-40" : "z-40",
      )}
    >
      <MarketingPagesOverridesBridge onOverrides={setFetchedOverrides} />
      <div className="container-marketing flex items-center justify-between gap-2 py-3 sm:py-3.5 lg:py-4">
        <Link
          to="/"
          onClick={closeAll}
          className="flex min-w-0 items-center gap-1.5 sm:gap-2 cursor-pointer"
        >
          <PlatformLogo alt="" className="size-6 shrink-0 object-contain" />
          <BrandWordmark className="brand-wordmark min-w-0 truncate text-[15px] sm:text-xl" />
        </Link>

        <nav
          ref={navRef}
          aria-label={t("marketingUi.primaryNavigation", { defaultValue: "Primary navigation" })}
          className="relative hidden items-center gap-1 lg:flex lg:-my-4 lg:py-4 xl:gap-3"
          onMouseLeave={handleNavLeave}
        >
          <span
            aria-hidden="true"
            data-nav-pill="true"
            style={{
              width: `${pill.width}px`,
              height: `${pill.height}px`,
              transform: `translate3d(${pill.left}px, ${pill.top}px, 0)`,
            }}
            className={cn(
              "pointer-events-none absolute left-0 top-0 z-0 rounded-full bg-surface dark:bg-surface-elevated motion-reduce:transition-none",
              pill.animateMove
                ? "transition-[transform,width,height,opacity] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                : "transition-opacity duration-150 ease-out",
              pill.visible ? "opacity-100" : "opacity-0",
            )}
          />
          {MEGA_TRIGGERS.map((trigger) => {
            const isActive = activeMenu === trigger.id;
            const isRouteActive =
              pathname === `/${trigger.id}` || pathname.startsWith(`/${trigger.id}/`);
            return (
              <button
                key={trigger.id}
                ref={(el) => {
                  navItemRefs.current[trigger.id] = el;
                }}
                type="button"
                aria-expanded={isActive}
                aria-controls={`mega-menu-${trigger.id}`}
                data-active={isActive ? "true" : undefined}
                data-route-active={isRouteActive ? "true" : undefined}
                onClick={() => handleTriggerClick(trigger.id)}
                onMouseEnter={() => handleTriggerEnter(trigger.id)}
                className={cn(
                  "link-marketing relative z-10 inline-flex items-center gap-1.5 rounded-full px-3.5 py-2.5 text-[12px] uppercase text-foreground font-bold whitespace-nowrap cursor-pointer hover:transform-none",
                  isRouteActive && "text-primary dark:text-accent-readable",
                )}
              >
                <span>{triggerLabels[trigger.id]}</span>
                <ChevronDown
                  aria-hidden="true"
                  className={cn(
                    "size-3.5 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none",
                    isActive && "rotate-180 text-foreground",
                  )}
                />
              </button>
            );
          })}
          <a
            ref={(el) => {
              navItemRefs.current.pricing = el;
            }}
            href={resolveHref("#pricing")}
            onClick={closeAll}
            onMouseEnter={() => handleLinkHover("pricing")}
            className={cn(
              "link-marketing relative z-10 inline-flex items-center rounded-full px-3.5 py-2.5 text-[12px] uppercase text-foreground font-bold whitespace-nowrap hover:transform-none",
              pathname === "/pricing" && "text-primary dark:text-accent-readable",
            )}
            {...ctaAttrs("nav-pricing", "nav", "nav_click", "Pricing")}
          >
            {t("marketingUi.pricing", { defaultValue: "Pricing" })}
          </a>
          <a
            ref={(el) => {
              navItemRefs.current.demo = el;
            }}
            href={resolveHref("#demo")}
            onClick={closeAll}
            onMouseEnter={() => handleLinkHover("demo")}
            className="link-marketing relative z-10 inline-flex items-center rounded-full px-3.5 py-2.5 text-[12px] uppercase text-foreground font-bold whitespace-nowrap hover:transform-none"
            {...ctaAttrs("nav-demo", "nav", "nav_click", "Book a demo")}
          >
            {t("marketingUi.bookADemo", { defaultValue: "Book a demo" })}
          </a>
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <div className="hidden sm:block">
            <ThemeSwitcher />
          </div>
          <Button asChild variant="outline" size="default" className="hidden sm:inline-flex">
            <Link to="/auth" onClick={closeAll} {...ctaAttrs("sign-in", "nav")}>
              {t("marketingUi.signIn", { defaultValue: "Sign in" })}
            </Link>
          </Button>
          <Button
            asChild
            variant="primary"
            size="default"
            className="px-2.5 text-xs sm:h-10 sm:px-5 sm:text-base"
          >
            <Link
              to="/auth"
              search={{ mode: "sign-up" }}
              onClick={closeAll}
              {...ctaAttrs("get-started", "nav")}
            >
              {t("marketingUi.getStarted", { defaultValue: "Get started" })}
            </Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="lg:hidden border border-border"
            aria-expanded={mobileOpen}
            aria-controls="mobile-mega-nav"
            aria-label={
              mobileOpen
                ? t("marketingUi.closeMenu", { defaultValue: "Close navigation menu" })
                : t("marketingUi.openMenu", { defaultValue: "Open navigation menu" })
            }
            onClick={toggleMobileDrawer}
          >
            {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </Button>
        </div>
      </div>

      {/* Desktop Mega Menu Panel */}
      {renderedMenu && (
        <div
          className={cn(
            "absolute inset-x-0 top-full z-50 hidden lg:block transition-opacity motion-reduce:transition-none",
            desktopVisible
              ? "opacity-100 duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
              : "opacity-0 pointer-events-none duration-[220ms] ease-[cubic-bezier(0.4,0,1,1)]",
          )}
          onMouseEnter={handlePanelEnter}
          onMouseLeave={scheduleClose}
        >
          <div className="mx-auto w-full max-w-[var(--content-max-xl)]">
            <div
              id={`mega-menu-${renderedMenu}`}
              role="region"
              aria-label={`${renderedLabel} menu`}
              className="bg-background border border-t-0 border-border rounded-b-xl overflow-hidden shadow-none"
            >
              <div
                style={{ height: canvasHeight }}
                className={cn(
                  "overflow-hidden transition-[height] motion-reduce:transition-none",
                  desktopVisible
                    ? "duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                    : "duration-[220ms] ease-[cubic-bezier(0.4,0,1,1)]",
                )}
              >
                <div
                  ref={measureRef}
                  className={cn(
                    "max-h-[calc(100dvh-5rem)] overflow-y-auto overflow-x-hidden transition-transform motion-reduce:transition-none",
                    desktopVisible
                      ? "translate-y-0 duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                      : "-translate-y-2 duration-[220ms] ease-[cubic-bezier(0.4,0,1,1)]",
                  )}
                >
                  <div
                    key={renderedMenu}
                    className={cn(
                      "motion-reduce:animate-none",
                      switchDirection === 1 && "mega-menu-enter-right",
                      switchDirection === -1 && "mega-menu-enter-left",
                    )}
                  >
                    {renderedMenu === "features" && (
                      <div>
                        <div className="grid grid-cols-[1fr_1fr_19rem] gap-8 p-7 xl:gap-10 xl:p-8">
                          <div>
                            <p className="px-3.5 pb-2.5 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                              {t("marketingUi.coreEngagement", { defaultValue: "Core Engagement" })}
                            </p>
                            <div className="space-y-2">
                              {featuresCoreEngagement.map((item) => (
                                <MegaMenuItemLink
                                  key={item.pageKey}
                                  item={item}
                                  href={resolveHref(item.href)}
                                  onNavigate={closeAll}
                                />
                              ))}
                            </div>
                          </div>

                          <div>
                            <p className="px-3.5 pb-2.5 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                              {t("marketingUi.businessModules", {
                                defaultValue: "Business Modules",
                              })}
                            </p>
                            <div className="space-y-2">
                              {featuresBusinessModules.map((item) => (
                                <MegaMenuItemLink
                                  key={item.pageKey}
                                  item={item}
                                  href={resolveHref(item.href)}
                                  onNavigate={closeAll}
                                />
                              ))}
                            </div>
                          </div>

                          <div className="flex flex-col justify-between rounded-xl border border-border/60 bg-surface/70 p-6 shadow-none">
                            <div>
                              <span className="text-marketing-eyebrow">
                                {t("marketingUi.featuredStackEyebrow", {
                                  defaultValue: "40+ connected modules",
                                })}
                              </span>
                              <h3 className="mt-4 font-display text-base font-semibold tracking-[-0.01em] text-foreground leading-snug">
                                {t("marketingUi.featuredStackTitle", {
                                  defaultValue: "One unified stack for every customer touchpoint",
                                })}
                              </h3>
                              <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
                                {t("marketingUi.featuredStackDesc", {
                                  defaultValue:
                                    "Connect 16+ messaging channels with AI bots, CRM pipelines, broadcasts, helpdesk, and bookings in one calm workspace.",
                                })}
                              </p>
                            </div>
                            <Link
                              to="/features"
                              onClick={closeAll}
                              className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline dark:text-accent-readable"
                              {...ctaAttrs(
                                "mega-features-all",
                                "nav",
                                "nav_click",
                                "Explore all features",
                              )}
                            >
                              {t("marketingUi.exploreAllFeatures", {
                                defaultValue: "Explore all features",
                              })}
                              <ArrowRight className="size-4" aria-hidden="true" />
                            </Link>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-4 border-t border-border/70 bg-surface/50 px-7 py-4 xl:px-8">
                          <div className="flex items-center gap-6">
                            {FEATURES_QUICK_LINKS.map((link) => (
                              <a
                                key={link.label}
                                href={resolveHref(link.href)}
                                onClick={closeAll}
                                className="link-marketing text-xs font-medium"
                                {...ctaAttrs(link.analyticsId, "nav", "nav_click", link.label)}
                              >
                                {quickLinkLabels[link.analyticsId] ?? link.label}
                              </a>
                            ))}
                          </div>
                          <a
                            href={resolveHref("#demo")}
                            onClick={closeAll}
                            className="link-marketing inline-flex items-center gap-1.5 text-xs font-medium text-foreground"
                            {...ctaAttrs(
                              "mega-features-demo",
                              "nav",
                              "nav_click",
                              "Book a live walkthrough",
                            )}
                          >
                            {t("marketingUi.bookLiveWalkthrough", {
                              defaultValue: "Book a live walkthrough",
                            })}
                            <ArrowRight className="size-3.5" aria-hidden="true" />
                          </a>
                        </div>
                      </div>
                    )}

                    {renderedMenu === "product" && (
                      <div className="grid grid-cols-[1fr_19.5rem] gap-8 p-7 xl:gap-10 xl:p-8">
                        <div>
                          <div className="flex items-center justify-between px-3.5 pb-2.5">
                            <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                              {t("marketingUi.interactivePlatformTour", {
                                defaultValue: "Interactive Platform Tour",
                              })}
                            </p>
                            <Link
                              to="/product"
                              onClick={closeAll}
                              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline dark:text-accent-readable"
                              {...ctaAttrs(
                                "mega-product-all",
                                "nav",
                                "nav_click",
                                "Explore all product",
                              )}
                            >
                              {t("marketingUi.productOverviewEyebrow", {
                                defaultValue: "Product Overview",
                              })}
                              <ArrowRight className="size-3" aria-hidden="true" />
                            </Link>
                          </div>
                          <div className="grid grid-cols-3 gap-3.5">
                            {productTourItems.map((item) => (
                              <MegaMenuItemLink
                                key={item.pageKey}
                                item={item}
                                href={resolveHref(item.href)}
                                onNavigate={closeAll}
                              />
                            ))}
                          </div>
                        </div>

                        <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-gradient-hero p-6 text-hero-foreground shadow-none">
                          <div>
                            <span className="chip-marketing-hero text-marketing-hero-eyebrow w-fit">
                              <Sparkles className="size-3 text-hero-accent" aria-hidden="true" />
                              {t("marketingUi.platformArchitectureBadge", {
                                defaultValue: "Platform Architecture",
                              })}
                            </span>
                            <h3 className="mt-4 font-display text-base font-semibold tracking-[-0.01em] leading-snug text-hero-foreground">
                              {t("marketingUi.platformArchitectureTitle", {
                                defaultValue: "16+ Channels · 40+ Modules · 4 AI Providers",
                              })}
                            </h3>
                            <p className="mt-2 text-[13px] leading-relaxed text-hero-foreground-muted/85">
                              {t("marketingUi.platformArchitectureDesc", {
                                defaultValue:
                                  "Launch your omnichannel inbox, AI Copilot, and CRM workflows without tool sprawl.",
                              })}
                            </p>
                          </div>
                          <div className="mt-6 flex flex-col gap-2.5">
                            <Button
                              asChild
                              variant="primary"
                              size="sm"
                              className="w-full justify-center"
                            >
                              <Link
                                to="/auth"
                                search={{ mode: "sign-up" }}
                                onClick={closeAll}
                                {...ctaAttrs("mega-product-trial", "nav")}
                              >
                                {t("marketingUi.startFreeTrial", {
                                  defaultValue: "Start free trial",
                                })}{" "}
                                →
                              </Link>
                            </Button>
                            <Button
                              asChild
                              variant="heroGhost"
                              size="sm"
                              className="w-full justify-center"
                            >
                              <a
                                href={resolveHref("#pricing")}
                                onClick={closeAll}
                                {...ctaAttrs(
                                  "mega-product-pricing",
                                  "nav",
                                  "nav_click",
                                  "Compare plans",
                                )}
                              >
                                {t("marketingUi.comparePlans", { defaultValue: "Compare plans" })}
                              </a>
                            </Button>
                          </div>
                        </div>
                      </div>
                    )}

                    {renderedMenu === "solutions" && (
                      <div className="grid grid-cols-[1fr_1fr_18.5rem] gap-8 p-7 xl:gap-10 xl:p-8">
                        <div>
                          <p className="px-3.5 pb-2.5 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                            {t("marketingUi.byTeamAndRole", { defaultValue: "By Team & Role" })}
                          </p>
                          <div className="space-y-2">
                            {solutionsByRole.map((item) => (
                              <MegaMenuItemLink
                                key={item.pageKey}
                                item={item}
                                href={resolveHref(item.href)}
                                onNavigate={closeAll}
                              />
                            ))}
                          </div>
                        </div>

                        <div>
                          <p className="px-3.5 pb-2.5 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                            {t("marketingUi.byIndustry", { defaultValue: "By Industry" })}
                          </p>
                          <div className="space-y-2">
                            {solutionsByIndustry.map((item) => (
                              <MegaMenuItemLink
                                key={item.pageKey}
                                item={item}
                                href={resolveHref(item.href)}
                                onNavigate={closeAll}
                              />
                            ))}
                          </div>
                        </div>

                        <div className="flex flex-col justify-between rounded-xl border border-border/60 bg-surface/70 p-6 shadow-none">
                          <div>
                            <p className="px-3 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                              {t("marketingUi.quickLaunch", { defaultValue: "Quick Launch" })}
                            </p>
                            <p className="mt-1.5 px-3 text-[13px] leading-relaxed text-muted-foreground">
                              {t("marketingUi.quickLaunchSubtitle", {
                                defaultValue:
                                  "Explore plans, book a tailored walkthrough, or review answers.",
                              })}
                            </p>
                            <div className="mt-4 space-y-1">
                              <a
                                href={resolveHref("#demo")}
                                onClick={closeAll}
                                className="flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-background/80 dark:hover:bg-surface-elevated/80"
                                {...ctaAttrs(
                                  "mega-solutions-demo",
                                  "nav",
                                  "nav_click",
                                  "Book a demo",
                                )}
                              >
                                <span className="inline-flex items-center gap-2.5">
                                  <CalendarClock
                                    className="size-4 text-primary dark:text-accent-readable"
                                    aria-hidden="true"
                                  />
                                  {t("marketingUi.bookADemo", { defaultValue: "Book a demo" })}
                                </span>
                                <ArrowRight
                                  className="size-3.5 text-muted-foreground"
                                  aria-hidden="true"
                                />
                              </a>
                              <a
                                href={resolveHref("#pricing")}
                                onClick={closeAll}
                                className="flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-background/80 dark:hover:bg-surface-elevated/80"
                                {...ctaAttrs(
                                  "mega-solutions-pricing",
                                  "nav",
                                  "nav_click",
                                  "Pricing",
                                )}
                              >
                                <span className="inline-flex items-center gap-2.5">
                                  <Tag
                                    className="size-4 text-primary dark:text-accent-readable"
                                    aria-hidden="true"
                                  />
                                  {t("marketingUi.pricingAndPlans", {
                                    defaultValue: "Pricing & plans",
                                  })}
                                </span>
                                <ArrowRight
                                  className="size-3.5 text-muted-foreground"
                                  aria-hidden="true"
                                />
                              </a>
                              <a
                                href={resolveHref("#faq")}
                                onClick={closeAll}
                                className="flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-background/80 dark:hover:bg-surface-elevated/80"
                                {...ctaAttrs("mega-solutions-faq", "nav", "nav_click", "FAQ")}
                              >
                                <span className="inline-flex items-center gap-2.5">
                                  <BookOpen
                                    className="size-4 text-primary dark:text-accent-readable"
                                    aria-hidden="true"
                                  />
                                  {t("marketingUi.faqAndAnswers", {
                                    defaultValue: "FAQ & answers",
                                  })}
                                </span>
                                <ArrowRight
                                  className="size-3.5 text-muted-foreground"
                                  aria-hidden="true"
                                />
                              </a>
                              <Link
                                to="/solutions"
                                onClick={closeAll}
                                className="flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-background/80 dark:text-accent-readable dark:hover:bg-surface-elevated/80"
                                {...ctaAttrs(
                                  "mega-solutions-all",
                                  "nav",
                                  "nav_click",
                                  "Explore all solutions",
                                )}
                              >
                                <span>
                                  {t("marketingUi.viewAllSolutions", {
                                    defaultValue: "Explore all solutions",
                                  })}
                                </span>
                                <ArrowRight className="size-3.5" aria-hidden="true" />
                              </Link>
                              {SHOW_RESOURCE_LINKS && (
                                <a
                                  href={docsUrl()}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={closeAll}
                                  className="flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-background/80 dark:hover:bg-surface-elevated/80"
                                  {...ctaAttrs(
                                    "mega-solutions-docs",
                                    "nav",
                                    "outbound_click",
                                    "Documentation",
                                  )}
                                >
                                  <span className="inline-flex items-center gap-2.5">
                                    <Book
                                      className="size-4 text-primary dark:text-accent-readable"
                                      aria-hidden="true"
                                    />
                                    {t("marketingUi.documentation", {
                                      defaultValue: "Documentation",
                                    })}
                                  </span>
                                  <ArrowUpRight
                                    className="size-3.5 text-muted-foreground"
                                    aria-hidden="true"
                                  />
                                </a>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile & Tablet Drawer */}
      {mobileMounted && (
        <div
          id="mobile-mega-nav"
          className={cn(
            "lg:hidden max-h-[calc(100dvh-4.5rem)] overflow-y-auto overscroll-contain border-t border-border bg-background shadow-xl origin-top transition-[opacity,translate,scale,transform] motion-reduce:transition-none",
            mobileVisible
              ? "opacity-100 translate-y-0 scale-100 duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
              : "opacity-0 -translate-y-3 scale-[0.985] pointer-events-none duration-[220ms] ease-[cubic-bezier(0.4,0,1,1)]",
          )}
        >
          <div className="container-marketing py-5 lg:py-4 space-y-4">
            <div className="divide-y divide-border/70 border-y border-border/70">
              {MEGA_TRIGGERS.map((section) => {
                const isExpanded = mobileSection === section.id;
                const items = getMobileSectionItems(section.id);
                return (
                  <div key={section.id}>
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      aria-controls={`mobile-accordion-${section.id}`}
                      onClick={() => toggleMobileSection(section.id)}
                      className="flex min-h-[46px] w-full items-center justify-between gap-3 py-3 text-left text-base font-medium tracking-[-0.01em] text-foreground cursor-pointer"
                    >
                      <span>{triggerLabels[section.id]}</span>
                      <ChevronDown
                        aria-hidden="true"
                        className={cn(
                          "size-4 shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none",
                          isExpanded && "rotate-180 text-foreground",
                        )}
                      />
                    </button>

                    <div
                      id={`mobile-accordion-${section.id}`}
                      aria-hidden={!isExpanded}
                      className={cn(
                        "grid transition-[grid-template-rows,opacity] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                        isExpanded
                          ? "grid-rows-[1fr] opacity-100"
                          : "grid-rows-[0fr] opacity-0 pointer-events-none",
                      )}
                    >
                      <div className="overflow-hidden">
                        <div className="pt-1 pb-4 space-y-3">
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            {items.map((item) => (
                              <MegaMenuItemLink
                                key={item.pageKey}
                                item={item}
                                href={resolveHref(item.href)}
                                onNavigate={closeAll}
                                compact
                              />
                            ))}
                          </div>
                          {section.id === "features" && (
                            <Link
                              to="/features"
                              onClick={closeAll}
                              className="flex min-h-[46px] items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-surface dark:text-accent-readable dark:hover:bg-surface-elevated"
                              {...ctaAttrs(
                                "mobile-features-all",
                                "nav",
                                "nav_click",
                                "Explore all features",
                              )}
                            >
                              <span>
                                {t("marketingUi.exploreAllFeatures", {
                                  defaultValue: "Explore all features",
                                })}
                              </span>
                              <ArrowRight className="size-4" aria-hidden="true" />
                            </Link>
                          )}
                          {section.id === "solutions" && SHOW_RESOURCE_LINKS && (
                            <a
                              href={docsUrl()}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={closeAll}
                              className="flex min-h-[46px] items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-surface dark:hover:bg-surface-elevated"
                              {...ctaAttrs(
                                "mobile-solutions-docs",
                                "nav",
                                "outbound_click",
                                "Documentation",
                              )}
                            >
                              <span className="inline-flex items-center gap-2.5">
                                <Book
                                  className="size-4 text-primary dark:text-accent-readable"
                                  aria-hidden="true"
                                />
                                {t("marketingUi.documentation", { defaultValue: "Documentation" })}
                              </span>
                              <ArrowUpRight
                                className="size-4 text-muted-foreground"
                                aria-hidden="true"
                              />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <a
                href={resolveHref("#pricing")}
                onClick={closeAll}
                className="flex min-h-[46px] items-center justify-between rounded-xl bg-surface/60 px-3 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-surface dark:hover:bg-surface-elevated"
                {...ctaAttrs("mobile-nav-pricing", "nav", "nav_click", "Pricing")}
              >
                <span>{t("marketingUi.pricing", { defaultValue: "Pricing" })}</span>
                <ArrowRight className="size-4 text-muted-foreground" aria-hidden="true" />
              </a>
              <a
                href={resolveHref("#demo")}
                onClick={closeAll}
                className="flex min-h-[46px] items-center justify-between rounded-xl bg-surface/60 px-3 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-surface dark:hover:bg-surface-elevated"
                {...ctaAttrs("mobile-nav-demo", "nav", "nav_click", "Book a demo")}
              >
                <span>{t("marketingUi.bookADemo", { defaultValue: "Book a demo" })}</span>
                <ArrowRight className="size-4 text-muted-foreground" aria-hidden="true" />
              </a>
              <Link
                to="/features"
                onClick={closeAll}
                className="flex min-h-[46px] items-center justify-between rounded-xl bg-surface/60 px-3 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-surface dark:text-accent-readable dark:hover:bg-surface-elevated"
                {...ctaAttrs("mobile-nav-features", "nav", "nav_click", "Explore all features")}
              >
                <span>
                  {t("marketingUi.exploreAllFeatures", { defaultValue: "Explore all features" })}
                </span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3 sm:hidden">
              <MobileThemeToggle />
              <div className="flex flex-wrap items-center gap-2">
                <Button asChild variant="outline" size="sm" className="min-h-[44px]">
                  <Link to="/auth" onClick={closeAll} {...ctaAttrs("mobile-sign-in", "nav")}>
                    {t("marketingUi.signIn", { defaultValue: "Sign in" })}
                  </Link>
                </Button>
                <Button asChild variant="primary" size="sm" className="min-h-[44px]">
                  <Link
                    to="/auth"
                    search={{ mode: "sign-up" }}
                    onClick={closeAll}
                    {...ctaAttrs("mobile-get-started", "nav")}
                  >
                    {t("marketingUi.getStarted", { defaultValue: "Get started" })}
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
