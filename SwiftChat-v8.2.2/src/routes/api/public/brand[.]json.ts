/**
 * Public platform brand for the native app.
 *
 * `settings` (scope=platform) is readable only by super admins, so the mobile
 * app could not see the Super Admin → Branding logo for normal team members or
 * on the sign-in screen. This returns the same sanitized presentation subset the
 * web shell uses (getPlatformBranding) plus the PWA name/icon, so a logo upload
 * shows up in the app without a new build.
 */
import { createFileRoute } from "@tanstack/react-router";

import { getPlatformBranding, safeAssetUrl } from "@/lib/admin/platform-branding.functions";

export const Route = createFileRoute("/api/public/brand.json")({
  server: {
    handlers: {
      GET: async () => {
        const branding = await getPlatformBranding();
        let shortName: string | null = null;
        let iconUrl: string | null = null;
        try {
          const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
          const { data } = await supabaseAdmin
            .from("settings")
            .select("value")
            .eq("scope", "platform")
            .eq("key", "pwa")
            .maybeSingle();
          const pwa = (data?.value ?? {}) as Record<string, unknown>;
          shortName =
            typeof pwa.short_name === "string" && pwa.short_name.trim()
              ? pwa.short_name.trim().slice(0, 60)
              : null;
          iconUrl = safeAssetUrl(pwa.icon_512_url) ?? safeAssetUrl(pwa.icon_url);
        } catch {
          /* PWA settings are optional */
        }

        const body = {
          platformName: branding.platformName,
          shortName,
          logoUrl: branding.logoUrl,
          logoDarkUrl: branding.logoDarkUrl,
          iconUrl,
          primaryColor: branding.primaryColor,
          accentColor: branding.accentColor,
        };
        return new Response(JSON.stringify(body), {
          status: 200,
          headers: {
            "content-type": "application/json; charset=utf-8",
            // Short so a new logo reaches open apps within a minute.
            "cache-control": "public, max-age=60, must-revalidate",
            "access-control-allow-origin": "*",
          },
        });
      },
    },
  },
});
