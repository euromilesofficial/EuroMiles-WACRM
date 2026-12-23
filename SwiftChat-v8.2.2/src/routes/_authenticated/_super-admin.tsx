import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AdminSidebar } from "@/components/admin/admin-sidebar";
import { requirePlatformRole } from "@/lib/rbac";
import { useLayout } from "@/shared/contexts/layout-context";
import { useTenantBrand } from "@/hooks/use-tenant-brand";
import { getMonitoringSnapshot } from "@/lib/admin/monitoring.functions";
import { cn } from "@/lib/utils";
import { Search } from "lucide-react";
import { useTranslation } from "react-i18next";

/**
 * Admin Panel gate.
 *
 * `beforeLoad` runs BEFORE any route in this subtree is loaded, and even
 * before the layout component is instantiated — so route-level RBAC here
 * strictly prevents the admin bundle from rendering for anyone other than a
 * platform superadmin. This is the primary enforcement point; the API layer
 * additionally re-checks role for every mutation (defense in depth).
 */
export const Route = createFileRoute("/_authenticated/_super-admin")({
  beforeLoad: requirePlatformRole("superadmin"),
  component: SuperAdminLayout,
});

function SuperAdminLayout() {
  const { t } = useTranslation("admin");
  const brand = useTenantBrand();
  const { platformRole } = Route.useRouteContext();
  const { sidebarCollapsed, setSidebarCollapsed } = useLayout();
  const runSnapshot = useServerFn(getMonitoringSnapshot);
  const monitoring = useQuery({
    queryKey: ["admin-header-monitoring"],
    queryFn: () => runSnapshot(),
    refetchInterval: 30_000,
    staleTime: 15_000,
  });
  const incidents = monitoring.data?.incidents ?? [];
  const healthUnavailable = monitoring.isError || monitoring.data?.system.status === "unknown";
  const hasCritical = !healthUnavailable && incidents.some((i) => i.severity === "down");
  const hasWarning = !healthUnavailable && incidents.some((i) => i.severity === "degraded");
  const healthLabel = healthUnavailable
    ? t("superAdminLayout.statusUnavailable")
    : !monitoring.data
      ? t("superAdminLayout.checkingSystems")
      : hasCritical
        ? t("superAdminLayout.activeIncident")
        : hasWarning
          ? t("superAdminLayout.needsAttention")
          : t("superAdminLayout.allOperational");
  const healthClasses = hasCritical
    ? "bg-red-500/10 text-red-600 dark:text-red-400"
    : hasWarning
      ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
      : !monitoring.data || healthUnavailable
        ? "bg-muted text-muted-foreground"
        : "bg-(--brand-soft) text-emerald-600 dark:text-emerald-400";
  const dotClasses = hasCritical
    ? "bg-red-500"
    : hasWarning
      ? "bg-amber-500"
      : !monitoring.data || healthUnavailable
        ? "bg-muted-foreground"
        : "bg-emerald-500";

  // Auto-collapse the main app sidebar while inside /admin so the AdminSidebar
  // has room to breathe; restore the previous state when leaving.
  useEffect(() => {
    const previous = sidebarCollapsed;
    if (!previous) setSidebarCollapsed(true, { persist: false });
    return () => {
      if (!previous) setSidebarCollapsed(false, { persist: false });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex-1 flex min-h-0">
      <AdminSidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <header className="min-h-header md:h-header shrink-0 border-b border-[var(--hairline)] bg-[var(--header-background,var(--color-white))] dark:bg-[var(--header-background,var(--bg-layer-1))] pl-16 pr-3 sm:pr-4 md:px-6 py-2 md:py-0 flex items-center justify-between gap-2.5 sm:gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] sm:text-xs leading-tight text-muted-foreground truncate">
              {t("superAdminLayout.platformRole", { platformRole })}
            </div>
            <h1 className="font-display font-semibold text-sm sm:text-base leading-tight truncate">
              {t("superAdminLayout.title", { brand: brand.name })}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2 text-xs">
            <Link
              to="/admin/global-search"
              aria-label={t("superAdminLayout.openGlobalSearch")}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border border-[var(--hairline)] bg-[var(--bg-layer-2)] text-muted-foreground hover:text-foreground control-focus transition-colors whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span>{t("superAdminLayout.globalSearch")}</span>
            </Link>
            <Link
              to="/admin/monitoring"
              title={
                incidents.map((incident) => `${incident.source}: ${incident.message}`).join("\n") ||
                t("superAdminLayout.openSystemHealth")
              }
              aria-label={t("superAdminLayout.healthAria", { status: healthLabel })}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap px-2.5 py-1 rounded-control text-[11px] sm:text-xs leading-tight hover:underline control-focus",
                healthClasses,
              )}
            >
              <span
                className={cn(
                  "w-1.5 h-1.5 shrink-0 rounded-full",
                  dotClasses,
                  monitoring.data && "animate-pulse",
                )}
              />
              {healthLabel}
            </Link>
          </div>
        </header>
        {/* `relative` anchors any absolutely positioned descendant (a visually
            hidden file input, for one) to this scroller instead of the page,
            which would otherwise stretch the document and add a second
            scrollbar. */}
        <div className="relative flex-1 overflow-y-auto">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
