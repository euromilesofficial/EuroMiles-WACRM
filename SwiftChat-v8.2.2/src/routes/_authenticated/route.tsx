import {
  createFileRoute,
  isRedirect,
  Link,
  Outlet,
  redirect,
  useLocation,
} from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { AppSidebar } from "@/components/app/app-sidebar";
import { AppFooter } from "@/components/app/app-footer";
import { CommandPalette } from "@/components/app/command-palette";
import { IncomingCallDialog } from "@/components/app/calls/incoming-call-dialog";
import { LayoutProvider } from "@/shared/contexts/layout-context";
import { isFlowBuilderRoute } from "@/components/app/nav-active";
import { RealtimeMessagingProvider } from "@/hooks/use-realtime-messaging";
import { UnsupportedProviderBanner } from "@/components/app/inbox/unsupported-provider-banner";
import { AnnouncementBanner } from "@/components/app/announcement-banner";
import { cn } from "@/lib/utils";
import { ensureMyOrganization } from "@/lib/tenant/provision.functions";
import { readTwoFactorClearance } from "@/lib/security/two-factor-clearance";
import { verifyTwoFactorClearance } from "@/lib/security/two-factor.functions";
import { sbAny } from "@/lib/supabase/untyped";
import {
  clearActiveOrgId,
  clearActiveWorkspaceId,
  readActiveOrgId,
  setHostedTenant,
  writeActiveOrgId,
  writeActiveWorkspaceId,
} from "@/lib/tenant/active-tenant";
import {
  HostedDomainAccessError,
  HostedDomainResolutionError,
  resolveHostedWorkspace,
} from "@/lib/white-label/hosted-domain";
import { ThemeApplier } from "@/components/ThemeApplier";
import { DemoCustomizationCanvas } from "@/components/demo/DemoCustomizationCanvas";
import type { ReactNode } from "react";
import { useEffectiveFeatures } from "@/hooks/use-platform-runtime";
import {
  featureForRoute,
  isRouteEnabled,
  PLUGIN_ROUTE_PREFIXES,
  planModuleForRoute,
  pluginForRoute,
} from "@/lib/admin/platform-features";
import { RoutePermissionGate } from "@/components/app/route-permission-gate";
import { requireInstalledApp } from "@/lib/setup/first-run-guard";
import { useTranslation } from "react-i18next";
import { useWorkspaceLanguageSync } from "@/lib/i18n/use-ui-language";
import { useRegisterCurrentSession } from "@/hooks/use-profile";
import { useActiveWorkspaceServerSync } from "@/lib/tenant/active-workspace-sync";
import { useEffect } from "react";

export const Route = createFileRoute("/_authenticated")({
  // The Supabase session lives in localStorage, which the server cannot read.
  // Without this, SSR of a protected route always sees "no session" and
  // bounces signed-in users to /auth on hard refresh / direct link.
  ssr: false,
  beforeLoad: async ({ location }) => {
    // Before anything else: a database with no super admin is an uninstalled
    // deployment, and no app surface should render against it.
    await requireInstalledApp();

    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/auth", search: { next: location.href } });
    setHostedTenant(null);

    try {
      const { data: twoFaRow } = await sbAny(supabase)
        .from("user_2fa")
        .select("enabled")
        .eq("user_id", data.session.user.id)
        .maybeSingle();
      if ((twoFaRow as { enabled?: boolean } | null)?.enabled) {
        const verdict = await verifyTwoFactorClearance({
          data: { clearanceToken: readTwoFactorClearance(data.session.user.id) },
        }).catch(() => ({ required: true, valid: false }));
        if (verdict.required && !verdict.valid) {
          throw redirect({
            to: "/auth",
            search: { next: location.href, challenge: "2fa" },
          });
        }
      }
    } catch (err) {
      if (isRedirect(err)) throw err;
    }

    try {
      // A server-side failure can resolve to `undefined` instead of throwing
      // (e.g. the request middleware turned the error into an HTML response),
      // so never destructure the result blindly.
      const result = (await ensureMyOrganization()) as
        { organizationId?: string | null } | undefined;
      // A null id (not undefined) is the server stating the user has no
      // organization because they deleted it. That beats any cached selection,
      // which would otherwise point at the organization that is now gone.
      if (result && result.organizationId === null) {
        clearActiveOrgId(data.session.user.id);
        clearActiveWorkspaceId();
        throw redirect({ to: "/onboarding/organization" });
      }
      // Provisioning returns the personal/default organization. A navigation
      // triggered by the switcher must preserve the user's current selection.
      // Read after the await so an in-flight provision cannot undo a switch.
      const organizationId = readActiveOrgId() ?? result?.organizationId;
      if (!organizationId) {
        throw new Error("We could not prepare your workspace. Please try again.");
      }
      const hosted = await resolveHostedWorkspace(window.location.hostname);
      if (hosted) {
        writeActiveWorkspaceId(hosted.workspaceId);
        if (hosted.organizationId) writeActiveOrgId(hosted.organizationId);
        else clearActiveOrgId(data.session.user.id);
        setHostedTenant(hosted);
        return { user: data.session.user, organizationId: hosted.organizationId ?? organizationId };
      }
      writeActiveOrgId(organizationId);
      return { user: data.session.user, organizationId };
    } catch (error) {
      // The "no organization" redirect is a decision, not a failure — it must
      // not fall through to the cached-organization recovery below.
      if (isRedirect(error)) throw error;
      console.error("[auth] Failed to provision organization:", error);
      if (error instanceof HostedDomainAccessError || error instanceof HostedDomainResolutionError)
        throw error;
      // Fall back to the last known organization so a transient provisioning
      // failure does not lock the user out of the app.
      const cached = readActiveOrgId();
      if (cached) return { user: data.session.user, organizationId: cached };
      throw error;
    }
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const location = useLocation();
  // Apply the active workspace's language policy (default + allowed languages).
  useWorkspaceLanguageSync();
  // Let the native app open the same workspace the user is working in here.
  useActiveWorkspaceServerSync();
  // Record this browser in Profile → Devices once per tab; a new device triggers the
  // "Security alerts" e-mail when that preference is on.
  const registerSession = useRegisterCurrentSession();
  useEffect(() => {
    if (sessionStorage.getItem("swiftchat:session-registered")) return;
    sessionStorage.setItem("swiftchat:session-registered", "1");
    registerSession.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Flow builders (/automations/<id>, /chatbots/<id>/builder) are full-height canvases, so they get no footer.
  const isFlowBuilder = isFlowBuilderRoute(location.pathname);
  const immersiveRoute =
    location.pathname === "/inbox" || location.pathname.startsWith("/admin") || isFlowBuilder;

  return (
    <LayoutProvider>
      <RealtimeMessagingProvider>
        <ThemeApplier />
        <div
          className={cn(
            // Pro UI shell: neutral canvas, side-nav shell flush against the
            // layer-0 workspace frame on every edge (no gutter top, bottom,
            // left, or right) on every route.
            "flex text-foreground",
            immersiveRoute ? "h-dvh min-h-0 overflow-hidden" : "min-h-dvh",
          )}
        >
          <AppSidebar />
          <div
            data-area="content"
            className={cn(
              "flex-1 min-w-0 flex flex-col overflow-clip rounded-none border-0",
              immersiveRoute && "min-h-0 overflow-hidden",
            )}
          >
            <AnnouncementBanner />
            <UnsupportedProviderBanner />
            <div
              className={cn(
                "flex-1 flex flex-col min-w-0",
                immersiveRoute && "min-h-0 overflow-hidden",
              )}
            >
              <PlatformFeatureRouteGate path={location.pathname}>
                <RoutePermissionGate path={location.pathname}>
                  <Outlet />
                </RoutePermissionGate>
              </PlatformFeatureRouteGate>
            </div>

            {!immersiveRoute && <AppFooter />}
          </div>
          <CommandPalette />
          {/* Mounted at the layout so a call rings on every page, not only the inbox. */}
          <IncomingCallDialog />
          <DemoCustomizationCanvas />
        </div>
      </RealtimeMessagingProvider>
    </LayoutProvider>
  );
}

function PlatformFeatureRouteGate({ path, children }: { path: string; children: ReactNode }) {
  const { t } = useTranslation("features");
  const { features, loading } = useEffectiveFeatures();
  const plugin = pluginForRoute(features, path);
  const feature = featureForRoute(path);
  if ((feature || plugin) && loading) return null;
  const planModule = planModuleForRoute(features, path);
  if (planModule) {
    // The workspace plan does not include this module (Super Admin → Plan Features).
    return (
      <main className="flex flex-1 items-center justify-center p-6" role="status">
        <div className="max-w-md rounded-control border bg-surface p-6 text-center">
          <h1 className="font-display text-xl font-semibold">
            {t("platformFeatureRouteGate.notInPlan", { name: planModule.label })}
          </h1>
          <p className="mt-2 text-base text-muted-foreground">
            {t("platformFeatureRouteGate.upgradeToUse")}
          </p>
          <Link
            to="/billing"
            className="mt-4 inline-flex rounded-control bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            {t("platformFeatureRouteGate.viewPlans")}
          </Link>
        </div>
      </main>
    );
  }
  if (plugin && isRouteEnabled({ ...features, [`plugin:${plugin}`]: true }, path)) {
    // Only the missing plugin install blocks this page.
    return (
      <main className="flex flex-1 items-center justify-center p-6" role="status">
        <div className="max-w-md rounded-control border bg-surface p-6 text-center">
          <h1 className="font-display text-xl font-semibold">
            {t("platformFeatureRouteGate.pluginRequired", {
              name: PLUGIN_ROUTE_PREFIXES[plugin].label,
            })}
          </h1>
          <p className="mt-2 text-base text-muted-foreground">
            {t("platformFeatureRouteGate.installToUse")}
          </p>
          <Link
            to="/marketplace/plugins/$slug"
            params={{ slug: plugin }}
            className="mt-4 inline-flex rounded-control bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            {t("platformFeatureRouteGate.openPlugin")}
          </Link>
        </div>
      </main>
    );
  }
  if (feature && !isRouteEnabled(features, path)) {
    return (
      <main className="flex flex-1 items-center justify-center p-6" role="status">
        <div className="max-w-md rounded-control border bg-surface p-6 text-center">
          <h1 className="font-display text-xl font-semibold">
            {t("platformFeatureRouteGate.featureUnavailable")}
          </h1>
          <p className="mt-2 text-base text-muted-foreground">
            {t("platformFeatureRouteGate.thisFeatureIsDisabledIn")}
          </p>
        </div>
      </main>
    );
  }
  return <>{children}</>;
}
