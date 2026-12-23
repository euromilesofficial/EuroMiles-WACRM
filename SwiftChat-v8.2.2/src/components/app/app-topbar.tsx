import { Search, PanelLeftClose, PanelLeftOpen, BookOpen, MoreHorizontal } from "lucide-react";
import { Breadcrumbs } from "@/shared/components/breadcrumbs";
import { useBreadcrumbs } from "@/shared/hooks/use-breadcrumbs";
import { InfoTooltip } from "@/shared/components/info-tooltip";
import { useLayout } from "@/shared/contexts/layout-context";
import { MobileNav } from "./mobile-nav";
import { NotificationCenter } from "./notification-center";
import { UserMenu } from "./user-menu";
import { ThemeSwitcher } from "./theme-switcher";
import { QuickActions } from "./quick-actions";
import { docsUrl } from "@/lib/docs/links";
import { SHOW_RESOURCE_LINKS } from "@/lib/docs/visibility";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { flattenActionNodes, normalizeActionNode } from "./action-bar";

const MAX_VISIBLE_ACTIONS = 3;

type Props = {
  title: ReactNode;
  subtitle?: string;
  actions?: ReactNode;
  tabs?: ReactNode;
  showBreadcrumbs?: boolean;
  showPageHeader?: boolean;
  showSidebarToggle?: boolean;
};

/**
 * Sticky application header. Composes: mobile nav trigger, breadcrumbs +
 * title, global search (⌘K), quick actions, notifications, theme switcher,
 * and user menu. Backwards-compatible with { title, subtitle, actions }.
 */
export function AppTopbar({
  title,
  subtitle,
  actions,
  tabs,
  showBreadcrumbs = true,
  showPageHeader = true,
  showSidebarToggle = true,
}: Props) {
  const { t } = useTranslation(["shell", "common"]);
  const {
    setCommandOpen,
    sidebarCollapsed,
    sidebarLockedMini,
    toggleSidebar,
    navMode,
    setTopbarActionsNode,
  } = useLayout();
  const headerRef = useRef<HTMLElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const [actionsEmpty, setActionsEmpty] = useState(true);
  const actionNodes = useMemo(() => flattenActionNodes(actions), [actions]);
  const visibleActions = actionNodes.slice(0, MAX_VISIBLE_ACTIONS);
  const overflowActions = actionNodes.slice(MAX_VISIBLE_ACTIONS);
  const crumbs = useBreadcrumbs();
  const desktopTitle = useMemo(() => {
    if (!showBreadcrumbs || typeof title !== "string" || crumbs.length <= 1) return title;
    const ancestors = crumbs.slice(0, -1);
    const trimmed = title.trim();
    const lower = trimmed.toLowerCase();
    for (let i = ancestors.length - 1; i >= 0; i--) {
      const prefix = (ancestors[i]?.label ?? "").trim().toLowerCase();
      if (prefix && lower.startsWith(prefix)) {
        const rest = trimmed.slice(prefix.length).replace(/^[\s\-–—:]+/, "");
        if (rest.length > 0) return rest;
      }
    }
    return title;
  }, [crumbs, showBreadcrumbs, title]);

  /*
   * Pages portal their toolbar into this slot, and some of them portal
   * something that is itself desktop-only ("hidden md:block"). `empty:hidden`
   * cannot see that — the node has children, they just do not render — so on a
   * phone that left an 17px strip of border and padding with nothing in it.
   * Measuring the slot instead catches both cases: no children, or children
   * that lay out to nothing.
   */
  const setActionsNode = useCallback(
    (node: HTMLDivElement | null) => {
      actionsRef.current = node;
      setTopbarActionsNode(node);
    },
    [setTopbarActionsNode],
  );

  useEffect(() => {
    const el = actionsRef.current;
    if (!el) return;
    const read = () => setActionsEmpty(el.getBoundingClientRect().height === 0);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Publish the actual sticky topbar height (h-header row + title/actions row)
  // as `--topbar-height` on <html>. Sticky sub-headers below the topbar use
  // `top-[var(--topbar-height,var(--header-height))]` so they always align flush under the
  // topbar regardless of breakpoint or wrap.
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const write = () => {
      document.documentElement.style.setProperty(
        "--topbar-height",
        `${Math.round(el.getBoundingClientRect().height)}px`,
      );
    };
    write();
    const ro = new ResizeObserver(write);
    ro.observe(el);
    window.addEventListener("resize", write);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", write);
    };
  }, []);

  return (
    <header
      ref={headerRef}
      data-area="header"
      // Theme → App areas → Header; falls back to crisp white in light mode and calm carbon surface (#161618) in dark mode.
      className="sticky top-0 z-30 bg-[var(--header-background,var(--color-white))] dark:bg-[var(--header-background,var(--bg-layer-1))] text-[var(--header-foreground,var(--foreground))]"
    >
      {/* Row 1 — controls. Bordered on its own, same as the sidebar's
          h-header brand row, so the two headers' visible boundary sits at
          the same height with the same weight instead of the old shared
          `border-b` on the whole <header> (which only showed up after Row 2,
          making the content header read taller than the sidebar header). */}
      <div className="flex h-header items-center gap-2 border-b border-[var(--header-border,var(--border))] px-3 lg:px-6">
        <MobileNav />

        {/*
         * Mobile only: the page title rides in the controls row instead of
         * getting a band of its own. Row 2 is the single biggest consumer of
         * vertical space on a phone, and this row always has slack in the
         * middle (the full search field is md+ only), so the title costs
         * nothing here.
         */}
        {showPageHeader && (
          <h1 className="md:hidden min-w-0 flex-1 truncate font-display text-base font-semibold">
            {title}
          </h1>
        )}

        {navMode === "full" && showSidebarToggle && !sidebarLockedMini && (
          <Button
            variant="ghost"
            size="iconMD"
            className="rounded-full [&_svg]:size-5"
            onClick={toggleSidebar}
            aria-label={sidebarCollapsed ? t("topbar.expandSidebar") : t("topbar.collapseSidebar")}
            title={sidebarCollapsed ? t("topbar.expandSidebar") : t("topbar.collapseSidebar")}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </Button>
        )}

        <button
          data-header-search=""
          onClick={() => setCommandOpen(true)}
          className="btn-light hidden md:flex flex-1 max-w-xl items-center gap-2 rounded-full border border-transparent shadow-none! px-5 h-11 text-base"
          aria-label={t("topbar.openCommandPalette")}
        >
          <Search className="h-4 w-4" />
          <span className="flex-1 text-left truncate opacity-70">{t("topbar.search")}</span>
          <kbd className="hidden sm:inline-flex items-center gap-0.5 rounded border border-current/20 bg-[color-mix(in_srgb,currentColor_10%,transparent)] px-1.5 py-0.5 font-mono text-xs opacity-70">
            ⌘K
          </kbd>
        </button>

        {/* Mobile-only search icon */}
        <Button
          variant="ghost"
          size="iconMD"
          onClick={() => setCommandOpen(true)}
          className="md:hidden rounded-full [&_svg]:size-5"
          aria-label={t("common:actions.search")}
        >
          <Search className="h-4 w-4" />
        </Button>

        <div className="ml-auto flex items-center gap-1">
          {SHOW_RESOURCE_LINKS && (
            <Button
              asChild
              variant="ghost"
              size="default"
              className="hidden md:inline-flex rounded-full text-muted-foreground hover:text-foreground"
            >
              <a
                href={docsUrl()}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t("topbar.openDocs")}
                title={t("topbar.docsTitle")}
              >
                <BookOpen className="h-4 w-4" />
                <span className="hidden lg:inline">{t("topbar.docs")}</span>
              </a>
            </Button>
          )}
          <QuickActions />
          <ThemeSwitcher />
          <NotificationCenter />
          <div className="mx-1.5 h-6 w-px bg-[var(--header-border,var(--border))]" aria-hidden />
          <UserMenu />
        </div>
      </div>

      {/* Row 2 — breadcrumb + title + subtitle share one compact line (half
          the old two-line band's height) instead of stacking into rows of
          their own; actions are capped to MAX_VISIBLE_ACTIONS inline, with
          the rest tucked behind a "More" menu, and normalized to `light`/`xs`
          regardless of what variant/size the page passed in.
          `min-h-11` is load-bearing: without it the row's height came from
          its tallest child, so a page with an action button rendered taller
          than a page with none — the same band read as two different
          heights depending on content instead of a fixed chrome height. */}
      {showPageHeader && (
        <div
          data-header-band=""
          className="flex min-h-11 flex-col md:flex-row md:items-center md:justify-between max-md:p-0 px-4 py-2 lg:px-6 border-b border-[var(--header-border,var(--border))]"
        >
          {/*
           * Below md the title moved up into row 1 and this block disappears
           * entirely, so the whole band collapses unless the page supplies
           * actions — in which case the actions carry their own padding and
           * divider (see below).
           *
           * No `flex-1` here on purpose: with `justify-between` on the row,
           * an unstretched left block leaves whatever space remains as a
           * dead middle gap instead of the old behaviour where title+subtitle
           * stretched edge-to-edge and crowded (and truncated) against the
           * actions column.
           */}
          <div className="hidden md:flex max-w-[60%] flex-wrap items-center gap-x-2 gap-y-1">
            {showBreadcrumbs && (
              <Breadcrumbs pageTitle={typeof title === "string" ? title : undefined} />
            )}
            <h1 className="font-display text-base font-semibold">{desktopTitle}</h1>
            {subtitle && <InfoTooltip content={subtitle} label={t("topbar.pageDetails")} />}
          </div>
          <div
            className={`max-md:px-4 shrink-0 ${
              /*
               * The band's own padding and divider are opt-in rather than
               * opt-out: conflicting classes (py-0 vs py-2) would be decided by
               * Tailwind's stylesheet order, not by this condition. Collapsing
               * it instead of hiding it keeps the slot measurable — hiding
               * would zero the height we read and latch it shut forever.
               */
              actionsEmpty ? "" : "max-md:border-t max-md:border-border/50 max-md:py-2"
            }`}
          >
            <div
              ref={setActionsNode}
              className="flex flex-wrap items-center gap-1.5 md:justify-end empty:hidden"
            >
              {visibleActions.map((node, i) => (
                <Fragment key={i}>{normalizeActionNode(node)}</Fragment>
              ))}
              {overflowActions.length > 0 && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="light"
                      size="iconSM"
                      className="rounded-full"
                      aria-label={t("topbar.moreActions")}
                    >
                      <MoreHorizontal className="h-3.5 w-3.5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="end"
                    className="flex w-auto min-w-[180px] flex-col gap-1 p-2"
                  >
                    {overflowActions.map((node, i) => (
                      <div key={i}>{normalizeActionNode(node)}</div>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Row 3 — optional in-page tab navigation (e.g. CRM's Contacts/Leads/Messaging switch) */}
      {tabs && <div className="px-6 pt-4 space-y-4 max-w-7xl w-full mx-auto">{tabs}</div>}
    </header>
  );
}
