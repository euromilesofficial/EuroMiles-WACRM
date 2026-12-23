/**
 * usePlatformRuntime — operational platform settings (maintenance mode,
 * feature toggles, auth methods, security policy, localization defaults)
 * from Super Admin → Platform Settings. Public: works signed-out too.
 */
import { useMemo, useSyncExternalStore } from "react";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { readActiveWorkspaceId, subscribeActiveTenant } from "@/lib/tenant/active-tenant";
import { listInstalledPluginSlugs } from "@/lib/plugins/plugins.functions";
import {
  getPlatformRuntimeConfig,
  PLATFORM_RUNTIME_FALLBACK,
  type PlatformRuntimeConfig,
} from "@/lib/admin/platform-runtime.functions";
import {
  applyPlanGates,
  applyPluginGates,
  isFeatureEnabled,
  isRouteEnabled,
  requiredPluginSlugs,
} from "@/lib/admin/platform-features";

import { usePlanFeatures } from "@/hooks/use-plan-features";
import { planModuleFeatureKey } from "@/lib/billing/plan-modules";

export const INSTALLED_PLUGIN_SLUGS_QUERY_KEY = ["installed-plugin-slugs"] as const;

/**
 * Platform feature toggles for the active workspace, with plugin install
 * gating applied: a plugin Super Admin marks as required hides its routes
 * until the workspace installs it. If the install lookup fails, nothing is
 * hidden (fail open), so a network error never locks users out.
 */
export function useEffectiveFeatures(): { features: Record<string, boolean>; loading: boolean } {
  const { config, loading } = usePlatformRuntime();
  const workspaceId = useSyncExternalStore(
    subscribeActiveTenant,
    readActiveWorkspaceId,
    () => null,
  );
  const gated = requiredPluginSlugs(config.features).length > 0 && Boolean(workspaceId);
  const installed = useQuery({
    queryKey: [...INSTALLED_PLUGIN_SLUGS_QUERY_KEY, workspaceId],
    queryFn: () => listInstalledPluginSlugs({ data: { workspaceId } }),
    enabled: gated,
    staleTime: 60_000,
    retry: false,
  });
  const slugs = installed.data?.slugs;
  // Modules the workspace plan turns off (Super Admin → Plan Features → Modules).
  // Only an explicit `false` blocks; while the plan loads nothing is hidden.
  const { view: planView } = usePlanFeatures();
  const features = useMemo(() => {
    const base = gated && slugs ? applyPluginGates(config.features, slugs) : config.features;
    return applyPlanGates(base, (m) => planView.features[planModuleFeatureKey(m)] !== false);
  }, [gated, slugs, config.features, planView]);
  return { features, loading: loading || (gated && installed.isLoading) };
}

export const PLATFORM_RUNTIME_QUERY_KEY = ["platform-runtime"] as const;

/** Shared with the root loader, which needs the localization defaults. */
export function platformRuntimeQueryOptions() {
  return queryOptions({
    queryKey: PLATFORM_RUNTIME_QUERY_KEY,
    queryFn: () => getPlatformRuntimeConfig(),
    staleTime: 60_000,
    retry: false,
  });
}

export function usePlatformRuntime(): { config: PlatformRuntimeConfig; loading: boolean } {
  const { data, isLoading } = useQuery({
    ...platformRuntimeQueryOptions(),
    refetchInterval: 5 * 60_000,
  });
  return { config: data ?? PLATFORM_RUNTIME_FALLBACK, loading: isLoading };
}

/** Is a platform module (feature toggle) enabled? */
export function usePlatformFeature(key: string): boolean {
  const { config } = usePlatformRuntime();
  return isFeatureEnabled(config.features, key);
}

/** Is a route allowed by the current feature toggles? */
export function usePlatformRouteEnabled(path: string): boolean {
  const { config } = usePlatformRuntime();
  return isRouteEnabled(config.features, path);
}
