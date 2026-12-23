import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation } from "@tanstack/react-router";
import { isSidebarLockedMiniRoute } from "@/components/app/nav-active";

export type NavMode = "mobile" | "mini" | "full";

type LayoutContextValue = {
  /** Raw user preference for the desktop sidebar (only respected in `full` nav mode). */
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
  setSidebarCollapsed: (v: boolean, opts?: { persist?: boolean }) => void;
  /** User-adjusted expanded desktop sidebar width in px, or null to follow theme/default. */
  sidebarWidth: number | null;
  setSidebarWidth: (px: number | null, opts?: { persist?: boolean }) => void;

  /**
   * Responsive nav mode driven by viewport width:
   *  - `mobile`: < 768px  → drawer / offcanvas
   *  - `mini`:  768–1200px → forced 60px icon rail
   *  - `full`:  > 1200px  → user-toggleable full sidebar
   */
  navMode: NavMode;
  /** True when the current route forces mini mode (Inbox, Flow Builders). */
  sidebarLockedMini: boolean;
  /** Effective collapsed state (true in `mini`, route lock, or when user collapsed in `full`). */
  effectiveCollapsed: boolean;

  mobileNavOpen: boolean;
  setMobileNavOpen: (v: boolean) => void;

  commandOpen: boolean;
  setCommandOpen: (v: boolean) => void;
  toggleCommand: () => void;

  /**
   * DOM node for AppTopbar's actions slot, set by AppTopbar itself. Deeply
   * nested page content (e.g. a shared panel reused across several routes)
   * can portal its own action buttons here via `<TopbarActions>` instead of
   * rendering a disconnected toolbar row in the page body.
   */
  topbarActionsNode: HTMLDivElement | null;
  setTopbarActionsNode: (node: HTMLDivElement | null) => void;
};

const LayoutContext = createContext<LayoutContextValue | null>(null);
const SIDEBAR_KEY = "swiftchat.sidebar.collapsed";
const SIDEBAR_WIDTH_KEY = "swiftchat.sidebar.width";

export const SIDEBAR_WIDTH_MIN = 200;
export const SIDEBAR_WIDTH_MAX = 480;

export function clampSidebarWidthPx(px: number): number {
  return Math.round(Math.max(SIDEBAR_WIDTH_MIN, Math.min(SIDEBAR_WIDTH_MAX, px)));
}

function computeNavMode(width: number): NavMode {
  if (width < 768) return "mobile";
  if (width <= 1200) return "mini";
  return "full";
}

export function LayoutProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const sidebarLockedMini = isSidebarLockedMiniRoute(location.pathname);
  const [sidebarCollapsed, setSidebarCollapsedState] = useState(false);
  const [sidebarWidth, setSidebarWidthState] = useState<number | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [topbarActionsNode, setTopbarActionsNode] = useState<HTMLDivElement | null>(null);
  const [navMode, setNavMode] = useState<NavMode>(() =>
    typeof window === "undefined" ? "full" : computeNavMode(window.innerWidth),
  );

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SIDEBAR_KEY);
      if (raw === "1") setSidebarCollapsedState(true);
      const rawWidth = window.localStorage.getItem(SIDEBAR_WIDTH_KEY);
      if (rawWidth) {
        const parsed = Number(rawWidth);
        if (Number.isFinite(parsed) && parsed > 0) {
          setSidebarWidthState(clampSidebarWidthPx(parsed));
        }
      }
    } catch {
      /* noop */
    }
  }, []);

  // Track viewport-driven nav mode.
  useEffect(() => {
    const compute = () => setNavMode(computeNavMode(window.innerWidth));
    compute();
    window.addEventListener("resize", compute);
    window.addEventListener("orientationchange", compute);
    return () => {
      window.removeEventListener("resize", compute);
      window.removeEventListener("orientationchange", compute);
    };
  }, []);

  // Auto-close mobile drawer when leaving mobile mode.
  useEffect(() => {
    if (navMode !== "mobile" && mobileNavOpen) setMobileNavOpen(false);
  }, [navMode, mobileNavOpen]);

  /**
   * Update the sidebar collapse state. Pass `{ persist: false }` for temporary
   * route-driven collapses so the user's saved preference is not overwritten.
   */
  const setSidebarCollapsed = (v: boolean, opts?: { persist?: boolean }) => {
    setSidebarCollapsedState(v);
    if (opts?.persist === false) return;
    try {
      window.localStorage.setItem(SIDEBAR_KEY, v ? "1" : "0");
    } catch {
      /* noop */
    }
  };

  const setSidebarWidth = (px: number | null, opts?: { persist?: boolean }) => {
    const next = px == null || !Number.isFinite(px) ? null : clampSidebarWidthPx(px);
    setSidebarWidthState(next);
    if (opts?.persist === false) return;
    try {
      if (next == null) window.localStorage.removeItem(SIDEBAR_WIDTH_KEY);
      else window.localStorage.setItem(SIDEBAR_WIDTH_KEY, String(next));
    } catch {
      /* noop */
    }
  };

  // Global ⌘K / Ctrl+K to toggle command palette.
  // `defaultPrevented` is checked first so this backs off when a more specific
  // ⌘K owner already claimed the same keydown (the inbox's advanced search in
  // conversation-list.tsx, or the composer's template picker) — otherwise this
  // app-wide listener opened its own dialog on top of theirs.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((v) => !v);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const effectiveCollapsed =
    sidebarLockedMini || navMode === "mini" || (navMode === "full" && sidebarCollapsed);

  const value = useMemo<LayoutContextValue>(
    () => ({
      sidebarCollapsed,
      toggleSidebar: () => {
        // In mini mode or route-locked mini routes (Inbox, Flow Builders) width is fixed.
        if (navMode !== "full" || sidebarLockedMini) return;
        setSidebarCollapsed(!sidebarCollapsed);
      },
      setSidebarCollapsed,
      sidebarWidth,
      setSidebarWidth,
      navMode,
      sidebarLockedMini,
      effectiveCollapsed,
      mobileNavOpen,
      setMobileNavOpen,
      commandOpen,
      setCommandOpen,
      toggleCommand: () => setCommandOpen((v) => !v),
      topbarActionsNode,
      setTopbarActionsNode,
    }),
    [
      sidebarCollapsed,
      sidebarWidth,
      mobileNavOpen,
      commandOpen,
      navMode,
      sidebarLockedMini,
      effectiveCollapsed,
      topbarActionsNode,
    ],
  );

  return <LayoutContext.Provider value={value}>{children}</LayoutContext.Provider>;
}

export function useLayout() {
  const ctx = useContext(LayoutContext);
  if (!ctx) throw new Error("useLayout must be used inside LayoutProvider");
  return ctx;
}
