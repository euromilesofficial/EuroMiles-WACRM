/** Apply the selected workspace theme and white-label overrides in the authenticated app. */
import { useQuery } from "@tanstack/react-query";
import { useEffect, useSyncExternalStore } from "react";
import { getActiveTheme } from "@/lib/themes/themes.functions";
import { getWhiteLabel } from "@/lib/white-label/white-label.functions";
import {
  releaseBootTheme,
  saveThemeSnapshot,
  setThemeCssLayer,
  setThemeTokenLayer,
} from "@/lib/themes/apply";
import { compileDesign, designFontFamilies, resolveDesign } from "@/lib/themes/design";
import { accentTokens, isValidAccent } from "@/lib/themes/accent-color";
import { buildLookTokens, lookFontFamilies } from "@/lib/themes/look-tokens";
import { useTenantAccent } from "@/lib/themes/tenant-accent";
import { useTheme } from "@/shared/providers/theme-provider";
import { readActiveWorkspaceId, subscribeActiveTenant } from "@/lib/tenant/active-tenant";
import { loadGoogleFonts, unloadGoogleFonts } from "@/lib/fonts/google-fonts";
import {
  getDemoCustomization,
  subscribeDemoCustomization,
  isDemoActive,
} from "@/lib/demo/demo-customization";

// Ids of the retired custom CSS/JS injection, current and pre-rename (wacrm-).
// They are only ever removed, never added.
const INJECTED_IDS = [
  "swiftchat-white-label-css",
  "swiftchat-white-label-js",
  "wacrm-white-label-css",
  "wacrm-white-label-js",
];
const removeInjected = () => INJECTED_IDS.forEach((id) => document.getElementById(id)?.remove());
type ThemeInstallation = {
  themes?: { tokens?: Record<string, string> } | null;
  overrides?: Record<string, string> | null;
};
// The white-label table contains optional strings, booleans, and numbers.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ThemeConfig = Record<string, any>;

export function ThemeApplier() {
  const workspaceId = useSyncExternalStore(
    subscribeActiveTenant,
    readActiveWorkspaceId,
    () => null,
  );
  const demoOverrides = useSyncExternalStore(
    subscribeDemoCustomization,
    getDemoCustomization,
    () => null,
  );
  const { accent, isPreviewing } = useTenantAccent();
  const { resolvedTheme, setDefaultTheme } = useTheme();
  const { data: theme } = useQuery({
    queryKey: ["active-theme", workspaceId],
    queryFn: () => getActiveTheme({ data: { workspaceId } }),
    enabled: Boolean(workspaceId),
    refetchOnMount: "always",
  });
  const { data: wl } = useQuery({
    queryKey: ["white-label", workspaceId],
    queryFn: () => getWhiteLabel({ data: { workspaceId } }),
    enabled: Boolean(workspaceId),
    refetchOnMount: "always",
  });

  useEffect(() => {
    // Until both queries answer for this workspace, keep the first-paint
    // snapshot (apply.ts) instead of painting the fallback look.
    if (!workspaceId || theme?.workspaceId !== workspaceId || wl?.workspaceId !== workspaceId)
      return;
    const installation = (
      theme?.workspaceId === workspaceId ? theme.installation : null
    ) as ThemeInstallation | null;
    const baseConfig = (wl?.workspaceId === workspaceId ? wl.config : null) as ThemeConfig | null;
    const isDemo = isDemoActive();
    const c =
      isDemo && demoOverrides
        ? ({ ...(baseConfig ?? {}), ...demoOverrides, is_active: true } as ThemeConfig)
        : baseConfig;
    const active = Boolean(c?.is_active);
    const colorMode =
      active && (c?.default_color_mode === "light" || c?.default_color_mode === "dark")
        ? c.default_color_mode
        : "system";
    setDefaultTheme(colorMode);
    const tokens: Record<string, string> = {
      ...(installation?.themes?.tokens ?? {}),
      ...(installation?.overrides ?? {}),
    };

    // Accent preview and the saved workspace accent take precedence over a
    // marketplace palette. The base layer retains the platform fallback.
    if (isPreviewing || (active && isValidAccent(c?.accent_color))) {
      Object.assign(tokens, accentTokens(accent, resolvedTheme === "dark"));
    }

    // Colors, typography, radius and icon stroke apply only while the theme is
    // live; rules shared with the Themes editor preview (look-tokens.ts).
    if (c && active) {
      Object.assign(
        tokens,
        buildLookTokens(c, { dark: resolvedTheme === "dark", includeAccent: !isPreviewing }),
      );
    }

    // v2 design document on top of the legacy look columns.
    const compiled =
      c && active
        ? compileDesign(resolveDesign(c.design, resolvedTheme === "dark" ? "dark" : "light"), {
            includeAccent: !isPreviewing,
          })
        : null;
    if (compiled) Object.assign(tokens, compiled.tokens);
    releaseBootTheme();
    setThemeCssLayer("workspace", compiled?.css || null);

    setThemeTokenLayer("workspace", tokens);
    // Accent previews and the demo are temporary; don't make them the next
    // reload's first paint.
    if (!isPreviewing && !isDemo) saveThemeSnapshot(resolvedTheme === "dark" ? "dark" : "light");
    removeInjected();
    if (active && typeof c?.icon_style === "string")
      document.documentElement.setAttribute("data-icon-style", c.icon_style);
    else document.documentElement.removeAttribute("data-icon-style");

    const families =
      active && c ? [...new Set([...lookFontFamilies(c), ...designFontFamilies(c.design)])] : [];
    if (families.length) {
      loadGoogleFonts(families.map((family) => ({ family })));
    } else {
      unloadGoogleFonts();
    }
  }, [theme, wl, workspaceId, accent, isPreviewing, resolvedTheme, setDefaultTheme, demoOverrides]);

  useEffect(
    () => () => {
      setThemeTokenLayer("workspace", null);
      setThemeCssLayer("workspace", null);
      removeInjected();
      document.documentElement.removeAttribute("data-icon-style");
      unloadGoogleFonts();
      setDefaultTheme("system");
    },
    [setDefaultTheme],
  );

  return null;
}
