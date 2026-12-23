/**
 * Design tokens — mirror the web app's Pro UI design system (src/styles/pro-ui.css,
 * mapped onto the semantic tokens in src/styles.css). Translucent web values
 * (borders, row hover, tinted badges) are pre-blended over their usual surface so
 * the phone shows the exact same colour as the browser without double-alpha seams.
 *
 * Pro UI in one line: neutral carbon/grey tonal layers (`#111114` / `#F6F6F6`),
 * the brand accent as the primary colour, flat `.layer-2` cards with a 1px hairline
 * and no shadow (`#1D1D20` dark / `#FFFFFF` light), 12px controls & cards, 20px sheets.
 * A workspace's own theme (Settings → Themes on the web) is layered on top at
 * runtime — see theme/workspaceLook.ts.
 */
import type { ViewStyle } from "react-native";

export const palette = {
  primary: "#0DBF84", // --brand-primary = tenant accent (jade-emerald by default)
  primaryFg: "#FFFFFF",
  primaryMuted: "#E7F9F3", // --brand-soft (brand 10%) over white
  accent: "#0DBF84",
  accentFg: "#FFFFFF",
  accentMuted: "#E7F9F3",
  canvas: "#E5E5E5", // --bg-canvas
  background: "#F6F6F6", // light layer-0 canvas behind cards
  surfaceChrome: "#FFFFFF", // header / tab bar / modal & sheet panel
  foreground: "#141417", // --text-main
  card: "#FFFFFF", // --card (.layer-2 pure white)
  surfaceElevated: "#FFFFFF", // --bg-float (.elevated-float)
  secondary: "#F6F6F6", // --bg-light-btn
  secondaryFg: "#141417",
  inputBg: "#FDFDFD", // --bg-input
  inputBgHover: "#FFFFFF", // --bg-input-hover
  recessed: "#EAEAEA", // --bg-recessed (.atlas-track)
  trackIndicator: "#FFFFFF", // .atlas-track-indicator
  muted: "#EAEAEA", // --bg-row-hover
  mutedFg: "#71717A", // --text-muted
  hairline: "#F1F1F2", // --hairline rgba(0,0,0,.055) over white
  border: "#E9E9E9", // --control-border rgba(0,0,0,.0875) over white
  borderStrong: "#E2E2E2", // --control-border-hover
  input: "#E9E9E9",
  solidDark: "#141417", // --solid-dark
  solidDarkFg: "#FFFFFF", // --solid-dark-foreground
  destructive: "#DC2F3C", // --danger (red)
  destructiveFg: "#B4232F", // red text
  destructiveMuted: "#FCE4E6",
  success: "#15803D", // forest green
  successMuted: "#E8F2EC", // forest 10%
  warning: "#F5A524", // amber
  warningFg: "#8A5A00", // amber text (5.9:1)
  warningMuted: "#FEF6E9",
  info: "#2563EB", // .badge-soft-blue text
  infoMuted: "#EFF6FF", // .badge-soft-blue bg
  purple: "#7C3AED", // .badge-soft-purple text
  purpleMuted: "#F5F3FF", // .badge-soft-purple bg
  // Internal notes: the web bubble uses amber-50 / amber-950 / amber-300.
  note: "#FFFBEB",
  noteFg: "#451A03",
  noteBorder: "#FCD34D",
  /** Card outline: web `.layer-2` draws a 1px --control-border hairline. */
  rim: "#E9E9E9",
  /** 3-step Pro UI tonal surfaces + rim bevel + active row + brand border */
  surfaceLevel0: "#EAEAEA",
  surfaceLevel1: "#F0F0F0",
  surfaceFloat: "#FFFFFF",
  rimBevel: "#FFFFFF",
  rowActive: "#E4E4E4",
  brandBorder: "#BBEDDD", // --brand-border (brand 28%) over white
} as const;

export const paletteDark: { [K in keyof typeof palette]: string } = {
  primary: "#0DBF84", // jade-emerald brand (7.9:1 on #111114)
  primaryFg: "#FFFFFF",
  primaryMuted: "#1B342E", // brand-soft (14%) over #1D1D20
  accent: "#0DBF84",
  accentFg: "#FFFFFF",
  accentMuted: "#1B342E",
  canvas: "#0A0A0C", // --bg-canvas
  background: "#111114", // --bg-layer-0
  surfaceChrome: "#161618", // --bg-layer-1 (header / tab bar / sidebar / modal panel)
  foreground: "#F4F4F5", // --text-main
  card: "#1D1D20", // --bg-layer-2
  surfaceElevated: "#242427", // --bg-float
  secondary: "#222225", // --bg-light-btn
  secondaryFg: "#F4F4F5",
  inputBg: "#17171A", // --bg-input
  inputBgHover: "#1C1C1F", // --bg-input-hover
  recessed: "#0C0C0E", // --bg-recessed (.atlas-track)
  trackIndicator: "#242428", // .dark .atlas-track-indicator
  muted: "#2A2A2D", // --bg-row-hover rgba(255,255,255,.055) over #1D1D20
  mutedFg: "#A1A1AA", // --text-muted
  hairline: "#2A2A2D", // --hairline rgba(255,255,255,.055) over #1D1D20
  border: "#2F2F32", // --control-border rgba(255,255,255,.08) over #1D1D20
  borderStrong: "#3D3D40", // --control-border-hover rgba(255,255,255,.14) over #1D1D20
  input: "#2F2F32",
  solidDark: "#F4F4F5", // --solid-dark
  solidDarkFg: "#111114", // --solid-dark-foreground
  destructive: "#F2545B",
  destructiveFg: "#FBC4C7",
  destructiveMuted: "#3F262A", // red 16% over #1D1D20
  success: "#22C55E", // green 500
  successMuted: "#1E3B2B", // green 18% over #1D1D20
  warning: "#FBBF24", // amber 400
  warningFg: "#FBBF24",
  warningMuted: "#453A21", // amber 18% over #1D1D20
  info: "#60A5FA", // blue-400 (crisp on #1D1D20 and #1E2D40)
  infoMuted: "#1E2D40", // rgba(59,130,246,.18) over #1D1D20
  purple: "#C4B5FD", // .dark .badge-soft-purple text
  purpleMuted: "#312840", // rgba(139,92,246,.18) over #1D1D20
  note: "#2A2112",
  noteFg: "#FEF3C7",
  noteBorder: "#6B4E17",
  rim: "#383840", // .layer-2 border: --control-border over #1D1D20
  surfaceLevel0: "#111114",
  surfaceLevel1: "#161618",
  surfaceFloat: "#242427",
  rimBevel: "rgba(255, 255, 255, 0.06)",
  rowActive: "#2C2C30",
  brandBorder: "#134536", // --brand-border (brand 28%) over #161618
};

export const spacing = { xs: 6, sm: 10, md: 16, lg: 20, xl: 26, "2xl": 34 } as const;

/**
 * Pro UI radius scale: --radius-default 8px, --radius-control 12px, cards (`.layer-2`)
 * 12px, --radius-shell 20px.
 * sm = small chips/pills, md = controls (buttons, inputs), lg = cards, xl = sheets.
 * md and lg follow the workspace theme when it sets them.
 */
export const radius: { sm: number; md: number; lg: number; xl: number; full: number } = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  full: 999,
};

export const tabularNums = { fontVariant: ["tabular-nums"] as const };

/** Inter typography scale tuned for crisp native readability. */
export const typography = {
  h1: { fontSize: 27, fontWeight: "700" as const, letterSpacing: 0 },
  h2: { fontSize: 22, fontWeight: "600" as const, letterSpacing: 0 },
  h3: { fontSize: 18, fontWeight: "600" as const, letterSpacing: 0 },
  body: { fontSize: 16, fontWeight: "400" as const, letterSpacing: 0 },
  small: { fontSize: 14.5, fontWeight: "400" as const, letterSpacing: 0 },
  caption: { fontSize: 12.5, fontWeight: "500" as const, letterSpacing: 0 },
  /** List-row and card titles. */
  title: { fontSize: 16.5, fontWeight: "600" as const, letterSpacing: 0 },
  /** Chips, small buttons, form labels. */
  label: { fontSize: 14, fontWeight: "600" as const, letterSpacing: 0 },
  /** Big numbers on KPI tiles. */
  kpi: { fontSize: 26, fontWeight: "700" as const, letterSpacing: 0, ...tabularNums },
};

/** One icon scale for the whole app (web lucide icons are 16px; 20 is the native default). */
export const iconSize = { xs: 16, sm: 19, md: 22, lg: 26 } as const;

/**
 * Card shadow. Web cards (`.layer-2`) have none: depth comes from the card on the
 * canvas plus the hairline. A workspace theme can set one (utilities.shadow.card); it
 * is drawn with the cross-platform `boxShadow` style, never Android `elevation`.
 */
export const shadow: { card: ViewStyle } = { card: {} };

/** The web theme editor's shadow presets (design.ts SHADOW_PRESETS) as RN boxShadow. */
export const shadowPresets: Record<string, string> = {
  none: "",
  xs: "0px 1px 2px rgba(15, 23, 42, 0.06)",
  sm: "0px 1px 2px rgba(15, 23, 42, 0.04), 0px 4px 12px -6px rgba(15, 23, 42, 0.1)",
  md: "0px 6px 18px -8px rgba(15, 23, 42, 0.18)",
  lg: "0px 10px 30px -8px rgba(15, 23, 42, 0.22)",
  xl: "0px 24px 60px -12px rgba(15, 23, 42, 0.32)",
};

export const controlHeight = 48; // native tap target

/** Button size metrics aligned with web `src/components/ui/button.tsx` + native tap ergonomics. */
export const buttonSizes = {
  xs: { height: 34, paddingX: 14, fontSize: 13.5, radius: 9 },
  sm: { height: 40, paddingX: 16, fontSize: 14.5, radius: 11 },
  md: { height: 44, paddingX: 18, fontSize: 15.5, radius: 12 },
  default: { height: controlHeight, paddingX: 22, fontSize: 16, radius: 12 },
  lg: { height: 56, paddingX: 26, fontSize: 17, radius: 14 },
  iconXS: { size: 34, iconSize: 17 },
  iconSM: { size: 38, iconSize: 19 },
  icon: { size: 44, iconSize: 22 },
  iconMD: { size: 48, iconSize: 23 },
  iconLG: { size: 56, iconSize: 26 },
} as const;
