import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, LayoutDashboard, ShieldAlert } from "lucide-react";
import { usePermissions } from "@/hooks/use-permissions";
import { Button } from "@/components/ui/button";
import { useActiveOrganization } from "@/hooks/use-organization";
import { requiredFeaturesForPath, requiredPermissionsForPath } from "./nav-permissions";
import { useTranslation } from "react-i18next";

/**
 * Central RBAC gate for every nav-reachable route.
 *
 * Mounted once around the authenticated `<Outlet />`, so typing a URL is gated
 * exactly like clicking the (hidden) sidebar link.
 *
 * Fail-OPEN while anything is still resolving — permissions, the super-admin
 * check, or the active organization id. `usePermissions` only resolves the org
 * owner/admin blanket grant once an active org id exists, so rendering the
 * denied state before then would flash "Access denied" at legitimate users on
 * every navigation, or lock out an owner entirely.
 */
export function RoutePermissionGate({ path, children }: { path: string; children: ReactNode }) {
  const required = requiredPermissionsForPath(path);
  const features = requiredFeaturesForPath(path);
  const { can, loading, isSuperAdmin } = usePermissions();
  const { active, activeId, isLoading: orgLoading } = useActiveOrganization();

  const orgResolved = !orgLoading && !!(active?.id ?? activeId);

  if (required.length === 0 && features.length === 0) return <>{children}</>;
  if (loading || !orgResolved) return <>{children}</>;
  if (isSuperAdmin) return <>{children}</>;
  // The module's permission AND, for areas like SLA setup, the area's feature.
  const moduleOk = required.length === 0 || required.some((key) => can(key));
  const featureOk = features.length === 0 || features.some((key) => can(key));
  if (moduleOk && featureOk) return <>{children}</>;

  return <RouteAccessDenied path={path} required={moduleOk ? features : required} />;
}

function RouteAccessDenied({ path, required }: { path: string; required: string[] }) {
  const { t } = useTranslation("features");
  return (
    <main className="flex flex-1 items-center justify-center p-6" role="status">
      <div className="w-full max-w-md layer-2 p-6 text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-destructive/10 text-destructive">
          <ShieldAlert className="h-7 w-7" aria-hidden="true" />
        </div>

        <p className="mt-6 uppercase text-[11px] text-muted-foreground">
          {t("routeAccessDenied.error403")}
        </p>
        <h1 className="mt-2 font-display text-xl font-semibold">
          {t("routeAccessDenied.accessDenied")}
        </h1>
        <p className="mt-2 text-base leading-relaxed text-muted-foreground">
          {t("routeAccessDenied.youDonTHavePermission")}
        </p>

        <dl className="mt-6 space-y-2 rounded-control bg-[var(--bg-recessed)] bg-card border p-4 text-left text-xs">
          <div className="flex items-start justify-between gap-3">
            <dt className="font-medium text-muted-foreground">
              {t("routeAccessDenied.requiredPermission")}
            </dt>
            <dd className="flex flex-wrap justify-end gap-1">
              {required.map((key) => (
                <span
                  key={key}
                  className="rounded-control bg-background px-2 py-0.5 font-mono font-medium"
                >
                  {key}
                </span>
              ))}
            </dd>
          </div>
          <div className="flex items-start justify-between gap-3">
            <dt className="font-medium text-muted-foreground">
              {t("routeAccessDenied.blockedPath")}
            </dt>
            <dd className="truncate font-mono text-xs" title={path}>
              {path}
            </dd>
          </div>
        </dl>

        <div className="mt-6 flex flex-col flex-wrap gap-2 sm:flex-row sm:justify-center">
          <Button asChild>
            <Link to="/dashboard">
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
              {t("routeAccessDenied.goToDashboard")}
            </Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              if (typeof window !== "undefined" && window.history.length > 1) {
                window.history.back();
              }
            }}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {t("routeAccessDenied.goBack")}
          </Button>
        </div>
      </div>
    </main>
  );
}
