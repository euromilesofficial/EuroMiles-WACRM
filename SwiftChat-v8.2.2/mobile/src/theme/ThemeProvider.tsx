import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useColorScheme, type ViewStyle } from "react-native";
import {
  palette,
  paletteDark,
  radius,
  spacing,
  typography,
  tabularNums,
  controlHeight,
  buttonSizes,
  shadow,
  iconSize,
} from "./tokens";
import { useAppStore } from "@/stores/appStore";
import { lookOverrides, mixColor, useLookStore } from "./workspaceLook";

export type ThemeSurfaces = {
  header: {
    background: string;
    foreground: string;
    border: string;
    borderWidth: number;
    accent: string;
    icon: string;
  };
  sidebar: {
    background: string;
    foreground: string;
    border: string;
    borderWidth: number;
    activeBg: string;
    activeText: string;
  };
  content: {
    background: string;
  };
  modal: {
    background: string;
    foreground: string;
    border: string;
    borderWidth: number;
    radius: number;
    backdropColor: string;
  };
  layer1: {
    backgroundColor: string;
    borderWidth: number;
    borderColor: string;
    borderRadius: number;
  };
};

export type ThemeComponents = {
  button: {
    primaryBg: string;
    primaryText: string;
    secondaryBg: string;
    secondaryText: string;
    secondaryBorder: string;
    lightBg: string;
    lightText: string;
    lightBorder: string;
    ghostText: string;
    dangerBg: string;
    dangerText: string;
    borderWidth?: number;
    radius: number;
    fontWeight?: string;
  };
  input: {
    background: string;
    text: string;
    placeholderColor: string;
    borderColor: string;
    borderWidth: number;
    focusBorderColor: string;
    focusHaloColor: string;
    radius: number;
  };
  tabs: {
    style: "pill" | "underline" | "boxed";
    listBg: string;
    listBorder: string;
    listRadius: number;
    itemRadius: number;
    activeBg: string;
    activeText: string;
    inactiveText: string;
  };
  badge: {
    radius: number;
  };
  dropdown: {
    background: string;
    text: string;
    borderColor: string;
    borderWidth: number;
    itemHoverBg: string;
    itemHoverText: string;
    itemRadius: number;
  };
  inbox: {
    outgoingBg: string;
    outgoingText: string;
    incomingBg: string;
    incomingText: string;
    tickSeenColor: string;
    tickUnseenColor?: string;
    listTickSeenColor?: string;
    listTickUnseenColor?: string;
  };
};

export type Theme = {
  colors: { [K in keyof typeof palette]: string };
  spacing: typeof spacing;
  radius: typeof radius;
  typography: typeof typography;
  tabularNums: typeof tabularNums;
  controlHeight: number;
  buttonSizes: typeof buttonSizes;
  shadow: typeof shadow;
  iconSize: typeof iconSize;
  /**
   * The card surface, as on the web (`.layer-2` + the workspace theme's card settings):
   * background, hairline border, radius and (unless overridden) zero shadow.
   */
  card: ViewStyle;
  surfaces: ThemeSurfaces;
  components: ThemeComponents;
  brand: {
    name: string;
    logoUrl: string | null;
    logoDarkUrl: string | null;
  };
  disabledOpacity: number;
  isDark: boolean;
};

const ThemeContext = createContext<Theme | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const scheme = useColorScheme();
  const mode = useAppStore((s) => s.themeMode);
  const workspaceId = useAppStore((s) => s.activeWorkspace);
  const lookRow = useLookStore((s) => (workspaceId ? s.rows[workspaceId] : null));
  const platform = useLookStore((s) => s.platform);
  const isDark = mode === "dark" || (mode === "system" && scheme === "dark");

  const theme = useMemo<Theme>(() => {
    const base = isDark ? paletteDark : palette;
    // The workspace theme from the web, layered on the Pro UI defaults.
    const look = lookOverrides(lookRow, isDark, base, platform);
    const colors = { ...base, ...look.colors };
    if (look.colors.primary && !look.colors.brandBorder) {
      colors.brandBorder = mixColor(
        colors.primary,
        isDark ? colors.surfaceLevel1 : colors.card,
        0.28,
      );
    }
    if (look.colors.surfaceElevated && !look.colors.surfaceFloat) {
      colors.surfaceFloat = look.colors.surfaceElevated;
    }
    const r = { ...radius, ...look.radius };
    const cardShadow: ViewStyle = look.cardShadow ? { boxShadow: look.cardShadow } : {};

    const sH = look.surfaces?.header;
    const sS = look.surfaces?.sidebar;
    const sC = look.surfaces?.content;
    const sM = look.surfaces?.modal;

    const surfaces: ThemeSurfaces = {
      header: {
        background: sH?.background ?? colors.surfaceChrome,
        foreground: sH?.foreground ?? colors.foreground,
        border: sH?.border ?? colors.border,
        borderWidth: sH?.borderWidth ?? 1,
        accent: sH?.accent ?? colors.primary,
        icon: sH?.icon ?? sH?.foreground ?? colors.foreground,
      },
      sidebar: {
        background: sS?.background ?? colors.surfaceChrome,
        foreground: sS?.foreground ?? colors.foreground,
        border: sS?.border ?? colors.hairline,
        borderWidth: sS?.borderWidth ?? 1,
        activeBg: sS?.activeBg ?? colors.primaryMuted,
        activeText: sS?.activeText ?? colors.primary,
      },
      content: {
        background: sC?.background ?? colors.background,
      },
      modal: {
        background: sM?.background ?? colors.surfaceChrome,
        foreground: sM?.foreground ?? colors.foreground,
        border: sM?.border ?? colors.border,
        borderWidth: sM?.borderWidth ?? 1,
        radius: sM?.radius ?? r.xl,
        backdropColor:
          sM?.backdropColor ?? (isDark ? "rgba(0, 0, 0, 0.6)" : "rgba(15, 23, 42, 0.36)"),
      },
      layer1: {
        backgroundColor: colors.surfaceLevel1,
        borderWidth: 1.25,
        borderColor: colors.rimBevel,
        borderRadius: r.lg,
      },
    };

    const cBtn = look.components?.button;
    const cIn = look.components?.input;
    const cTab = look.components?.tabs;
    const cBadge = look.components?.badge;
    const cDrop = look.components?.dropdown;
    const cInbox = look.components?.inbox;

    const focusSource = cIn?.focusBorderColor ?? colors.primary;
    const focusBorderColor = mixColor(focusSource, colors.card, 0.58);
    const haloMatch = /^#([0-9a-f]{6})$/i.exec(focusSource.trim());
    const hr = haloMatch ? parseInt(haloMatch[1].slice(0, 2), 16) : 13;
    const hg = haloMatch ? parseInt(haloMatch[1].slice(2, 4), 16) : 191;
    const hb = haloMatch ? parseInt(haloMatch[1].slice(4, 6), 16) : 132;
    const focusHaloColor = `rgba(${hr}, ${hg}, ${hb}, ${isDark ? 0.22 : 0.14})`;

    const components: ThemeComponents = {
      button: {
        primaryBg: cBtn?.primaryBg ?? colors.primary,
        primaryText: cBtn?.primaryText ?? colors.primaryFg,
        secondaryBg: cBtn?.secondaryBg ?? colors.secondary,
        secondaryText: cBtn?.secondaryText ?? colors.foreground,
        secondaryBorder: cBtn?.secondaryBorder ?? colors.border,
        lightBg: cBtn?.lightBg ?? (isDark ? colors.secondary : colors.card),
        lightText: cBtn?.lightText ?? colors.foreground,
        lightBorder: cBtn?.lightBorder ?? colors.border,
        ghostText: cBtn?.ghostText ?? colors.foreground,
        dangerBg: cBtn?.dangerBg ?? colors.destructive,
        dangerText: cBtn?.dangerText ?? "#FFFFFF",
        borderWidth: cBtn?.borderWidth,
        radius: cBtn?.radius ?? r.md,
        fontWeight: cBtn?.fontWeight,
      },
      input: {
        background: cIn?.background ?? colors.inputBg,
        text: cIn?.text ?? colors.foreground,
        placeholderColor: cIn?.placeholderColor ?? colors.mutedFg,
        borderColor: cIn?.borderColor ?? colors.border,
        borderWidth: cIn?.borderWidth ?? 1,
        focusBorderColor,
        focusHaloColor,
        radius: cIn?.radius ?? r.md,
      },
      tabs: {
        style: cTab?.style ?? "pill",
        listBg: cTab?.listBg ?? colors.recessed,
        listBorder: colors.hairline,
        listRadius: cTab?.listRadius ?? r.md,
        itemRadius: cTab?.itemRadius ?? r.sm,
        activeBg: cTab?.activeBg ?? colors.trackIndicator,
        activeText: cTab?.activeText ?? colors.foreground,
        inactiveText: cTab?.inactiveText ?? colors.mutedFg,
      },
      badge: {
        radius: cBadge?.radius ?? r.sm,
      },
      dropdown: {
        background: cDrop?.background ?? colors.surfaceElevated,
        text: cDrop?.text ?? colors.foreground,
        borderColor: cDrop?.borderColor ?? colors.border,
        borderWidth: cDrop?.borderWidth ?? 1,
        itemHoverBg: cDrop?.itemHoverBg ?? colors.muted,
        itemHoverText: cDrop?.itemHoverText ?? colors.foreground,
        itemRadius: cDrop?.itemRadius ?? r.sm,
      },
      inbox: {
        outgoingBg: cInbox?.outgoingBg ?? colors.primary,
        outgoingText: cInbox?.outgoingText ?? colors.primaryFg,
        incomingBg: cInbox?.incomingBg ?? colors.card,
        incomingText: cInbox?.incomingText ?? colors.foreground,
        tickSeenColor: cInbox?.tickSeenColor ?? (cInbox?.outgoingText ?? colors.primaryFg),
        tickUnseenColor: cInbox?.tickUnseenColor,
        listTickSeenColor: cInbox?.listTickSeenColor,
        listTickUnseenColor: cInbox?.listTickUnseenColor,
      },
    };

    return {
      colors,
      spacing,
      radius: r,
      typography,
      tabularNums,
      controlHeight,
      buttonSizes,
      shadow: { card: cardShadow },
      iconSize,
      card: {
        backgroundColor: colors.card,
        borderWidth: look.cardBorderWidth ?? 1,
        borderColor: colors.rim,
        borderRadius: r.lg,
        ...cardShadow,
      },
      surfaces,
      components,
      brand: look.brand,
      disabledOpacity: look.disabledOpacity ?? 0.5,
      isDark,
    };
  }, [isDark, lookRow, platform]);

  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const t = useContext(ThemeContext);
  if (!t) throw new Error("useTheme must be used inside ThemeProvider");
  return t;
}
