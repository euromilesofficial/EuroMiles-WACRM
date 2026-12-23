/**
 * The workspace's own theme, as set on the web (Settings → Themes → Save & activate).
 *
 * The web keeps the live look on `white_label_configs`: older colour columns
 * (primary_color, dark_card_background, border_radius…) plus a v2 `design` document
 * ({ light, dark } values, see the web's src/lib/themes/design.ts). This file reads the
 * same row (plus platform branding defaults) and maps colours, header/sidebar/content/card
 * surfaces, radius presets, button/input/tab styles, border widths, and overlays onto
 * mobile Theme tokens.
 *
 * Rules mirrored from web `resolveDesign()` so both look identical:
 * - a v2 design value wins over its legacy column;
 * - in dark mode, brand colours (primary, accent, highlight) and non-colour settings
 *   (radius, border widths, tab style, shadows) carry over from light when dark omits them;
 * - light header/sidebar colours carry over ONLY when the light surface itself is dark,
 *   never leaking a bright light bar into dark mode;
 * - page surfaces, cards, and inputs never carry light colours into dark mode;
 * - colours the phone can't parse (oklch, var(), CSS gradients) are skipped, never guessed.
 */
import { useEffect } from "react";
import { AppState } from "react-native";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { supabase } from "@/api/supabase";
import { kv } from "@/lib/storage";
import { env } from "@/lib/env";
import { radius as defaultRadius, shadowPresets, type palette } from "./tokens";

type Row = Record<string, unknown>;
type Obj = Record<string, unknown>;
type Colors = { -readonly [K in keyof typeof palette]: string };

export type SurfaceOverrides = {
  header?: {
    background?: string;
    foreground?: string;
    border?: string;
    borderWidth?: number;
    accent?: string;
    icon?: string;
  };
  sidebar?: {
    background?: string;
    foreground?: string;
    border?: string;
    borderWidth?: number;
    activeBg?: string;
    activeText?: string;
  };
  content?: {
    background?: string;
  };
  modal?: {
    background?: string;
    foreground?: string;
    border?: string;
    borderWidth?: number;
    radius?: number;
    backdropColor?: string;
  };
};

export type ComponentOverrides = {
  button?: {
    primaryBg?: string;
    primaryText?: string;
    secondaryBg?: string;
    secondaryText?: string;
    secondaryBorder?: string;
    lightBg?: string;
    lightText?: string;
    lightBorder?: string;
    ghostText?: string;
    dangerBg?: string;
    dangerText?: string;
    borderWidth?: number;
    radius?: number;
    fontWeight?: string;
  };
  input?: {
    background?: string;
    text?: string;
    placeholderColor?: string;
    borderColor?: string;
    borderWidth?: number;
    focusBorderColor?: string;
    radius?: number;
  };
  tabs?: {
    style?: "pill" | "underline" | "boxed";
    listBg?: string;
    listRadius?: number;
    itemRadius?: number;
    activeBg?: string;
    activeText?: string;
    inactiveText?: string;
  };
  badge?: {
    radius?: number;
  };
  dropdown?: {
    background?: string;
    text?: string;
    borderColor?: string;
    borderWidth?: number;
    itemHoverBg?: string;
    itemHoverText?: string;
    itemRadius?: number;
  };
  inbox?: {
    outgoingBg?: string;
    outgoingText?: string;
    incomingBg?: string;
    incomingText?: string;
    tickSeenColor?: string;
    tickUnseenColor?: string;
    listTickSeenColor?: string;
    listTickUnseenColor?: string;
  };
};

export type LookOverrides = {
  colors: Partial<Colors>;
  radius: { sm?: number; md?: number; lg?: number; xl?: number };
  cardBorderWidth?: number;
  /** RN boxShadow string; "" = no shadow. Undefined = keep the default. */
  cardShadow?: string;
  surfaces?: SurfaceOverrides;
  components?: ComponentOverrides;
  disabledOpacity?: number;
  brand: {
    name: string;
    logoUrl: string | null;
    logoDarkUrl: string | null;
  };
};

/* ── Colour helpers ─────────────────────────────────────────────────────── */

type RGBA = [number, number, number, number];

function parseColor(value: unknown): RGBA | null {
  if (typeof value !== "string") return null;
  const v = value.trim().toLowerCase();
  let m = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(v);
  if (m) {
    let h = m[1];
    if (h.length <= 4) h = [...h].map((c) => c + c).join("");
    const n = (i: number) => parseInt(h.slice(i, i + 2), 16);
    return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
  }
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(v);
  if (m) {
    const a = m[4] == null ? 1 : m[4].endsWith("%") ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    return [+m[1], +m[2], +m[3], Math.min(1, Math.max(0, a))];
  }
  if (v === "white") return [255, 255, 255, 1];
  if (v === "black") return [0, 0, 0, 1];
  return null;
}

const hex = (c: number[]) =>
  "#" +
  c
    .slice(0, 3)
    .map((x) => Math.round(x).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();

/** A solid colour: translucent web values are blended over `under`, like the browser does. */
function solid(value: unknown, under: string): string | undefined {
  const c = parseColor(value);
  if (!c) return undefined;
  if (c[3] >= 1) return hex(c);
  const u = parseColor(under) ?? [255, 255, 255, 1];
  const a = c[3];
  return hex([0, 1, 2].map((i) => c[i] * a + u[i] * (1 - a)));
}

/** Mix `amount` (0..1) of `color` over `base`. */
export function mixColor(color: string, base: string, amount: number): string {
  const c = parseColor(color);
  const b = parseColor(base);
  if (!c || !b) return color;
  return hex([0, 1, 2].map((i) => c[i] * amount + b[i] * (1 - amount)));
}

function luminance(color: string): number {
  const c = parseColor(color);
  if (!c) return 1;
  const ch = (x: number) => {
    const s = x / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(c[0]) + 0.7152 * ch(c[1]) + 0.0722 * ch(c[2]);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function isDarkColor(color: string): boolean {
  return luminance(color) <= 0.179;
}

/** True for colorful brand swatches; false for black, charcoal, white, or neutral gray. */
function isChromatic(color: string): boolean {
  const c = parseColor(color);
  if (!c) return false;
  const max = Math.max(c[0], c[1], c[2]);
  const min = Math.min(c[0], c[1], c[2]);
  return max - min >= 22;
}

function readableOn(color: string): string {
  return isDarkColor(color) ? "#FFFFFF" : "#141417";
}

/**
 * Keep the live brand accent vibrant for fills, borders, active indicators, and icons:
 * only nudge contrast when a bright accent on light or very dark accent on dark falls
 * well below readable contrast, without washing the brand hue into black.
 */
function readableBrand(color: string, surface: string, dark: boolean): string {
  let out = color;
  const minRatio = dark ? 3 : 1.75;
  for (let i = 1; i <= 6 && contrast(out, surface) < minRatio; i++) {
    out = mixColor(dark ? "#FFFFFF" : "#000000", color, i / 12);
  }
  return out;
}

function resolveAssetUrl(value: unknown): string | undefined {
  const s = str(value);
  if (!s) return undefined;
  if (/^https?:\/\//i.test(s)) return s;
  if (s.startsWith("/") && !s.startsWith("//")) {
    const base = env.API_BASE_URL;
    return `${base}${s}`;
  }
  return undefined;
}

/** px or rem → px. */
function px(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return undefined;
  const m = /^\s*(\d*\.?\d+)\s*(px|rem)?\s*$/.exec(value);
  if (!m) return undefined;
  return m[2] === "rem" ? parseFloat(m[1]) * 16 : parseFloat(m[1]);
}

/** A web box-shadow (preset id or CSS) in a form RN's boxShadow accepts. */
function boxShadow(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined;
  const v = value.trim();
  if (v in shadowPresets) return shadowPresets[v];
  return v.replace(
    /rgba?\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\/\s*([\d.]+%?)\s*\)/g,
    (_m, r: string, g: string, b: string, a: string) =>
      `rgba(${r}, ${g}, ${b}, ${a.endsWith("%") ? parseFloat(a) / 100 : a})`,
  );
}

const IMAGE_PRESET_BASE_COLOR: Record<string, string> = {
  aurora: "#0F172A",
  sunset: "#7C3AED",
  ocean: "#082F49",
  peaks: "#4F46E5",
  mesh: "#FDF2F8",
  midnight: "#020617",
};

const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const get = (o: unknown, ...path: string[]): unknown =>
  path.reduce<unknown>((acc, k) => (isObj(acc) ? acc[k] : undefined), o);

function bgBaseColor(bg: unknown): string | undefined {
  if (!isObj(bg)) return undefined;
  const type = str(bg.type) ?? "flat";
  if (
    (type === "gradient" || type === "animated") &&
    isObj(bg.gradient) &&
    Array.isArray(bg.gradient.stops)
  ) {
    const first = str(bg.gradient.stops[0]);
    if (first) return first;
  }
  if ((type === "pattern" || type === "image") && isObj(bg.blend)) {
    const op = typeof bg.blend.opacity === "number" ? bg.blend.opacity : Number(bg.blend.opacity);
    if (Number.isFinite(op) && op >= 50) {
      const bc = str(bg.blend.color);
      if (bc) return bc;
    }
  }
  const explicit = str(bg.color);
  if (explicit) return explicit;
  if (type === "image") {
    const img = str(bg.image);
    const preset = img ? /^preset:([a-z-]+)$/.exec(img)?.[1] : undefined;
    if (preset && preset in IMAGE_PRESET_BASE_COLOR) return IMAGE_PRESET_BASE_COLOR[preset];
  }
  return undefined;
}

/* ── Row → design values for one mode ───────────────────────────────────── */

function extractArea(
  own: Obj,
  light: Obj,
  row: Row,
  area: "sidebar" | "header" | "footer",
  dark: boolean,
) {
  const ownArea = isObj(own[area]) ? (own[area] as Obj) : {};
  const lightArea = isObj(light[area]) ? (light[area] as Obj) : {};

  const lightBg = bgBaseColor(lightArea.background) ?? str(row[`${area}_background`]);
  const lightAreaIsDark = Boolean(lightBg && parseColor(lightBg) && isDarkColor(lightBg));
  const ownBg =
    bgBaseColor(ownArea.background) ??
    str(row[dark ? `dark_${area}_background` : `${area}_background`]);
  const carryArea = dark && !ownBg && lightAreaIsDark;

  const col = (field: string) =>
    str(row[dark ? `dark_${field}` : field]) ?? (carryArea ? str(row[field]) : undefined);

  const pick = (key: string, legacyField?: string) =>
    str(ownArea[key]) ??
    (legacyField ? col(legacyField) : undefined) ??
    (carryArea ? str(lightArea[key]) : undefined);

  const bg = ownBg ?? (carryArea ? lightBg : undefined);
  const bw = ownArea.borderWidth ?? (dark ? lightArea.borderWidth : undefined);

  return {
    background: bg,
    text: pick("text", area === "footer" ? undefined : `${area}_foreground`),
    icon: pick("icon"),
    accent: pick("accent"),
    activeBg: pick("activeBg", area === "sidebar" ? "sidebar_accent" : undefined),
    activeText: pick("activeText"),
    borderColor: pick("borderColor", area === "footer" ? undefined : `${area}_border`),
    borderWidth: bw,
  };
}

/** One mode's values, read the way the web's designFromLegacy + resolveDesign read them. */
function modeValues(row: Row, dark: boolean, platform?: PlatformBrand | null) {
  const rowDesign = isObj(row.design) ? row.design : {};
  const platDesign = isObj(platform?.design) ? platform.design : {};
  const ownRaw = rowDesign[dark ? "dark" : "light"] ?? platDesign[dark ? "dark" : "light"];
  const own = isObj(ownRaw) ? ownRaw : {};
  const lightRaw = rowDesign.light ?? platDesign.light;
  const light = isObj(lightRaw) ? lightRaw : {};

  const col = (field: string) => str(row[dark ? `dark_${field}` : field]);
  const brand = (key: "primary" | "accent" | "highlight", field: string) =>
    str(get(own, "colors", key)) ??
    col(field) ??
    (dark ? (str(get(light, "colors", key)) ?? str(row[field])) : undefined);

  // Shape/non-colour values carry from light into dark like on the web.
  const shape = (...path: string[]) =>
    get(own, ...path) ?? (dark ? get(light, ...path) : undefined);

  const btn = (key: string) => str(get(own, "buttons", key));
  const sel = (key: string) => str(get(own, "select", key));
  const drop = (key: string) => str(get(own, "dropdown", key));
  const inboxStr = (key: string) => str(get(own, "inbox", key));
  const tabStr = (key: string) => str(get(own, "utilities", "tabs", key));
  const overlay = (kind: "dialog" | "drawer") =>
    isObj(get(own, "utilities", kind)) ? (get(own, "utilities", kind) as Obj) : {};

  const dlg = overlay("dialog");
  const drw = overlay("drawer");
  const focusColor =
    str(get(own, "utilities", "focus", "color")) ??
    (dark ? str(get(light, "utilities", "focus", "color")) : undefined);

  return {
    primary: brand("primary", "primary_color"),
    accent: brand("accent", "accent_color"),
    page:
      bgBaseColor(get(own, "content", "background")) ??
      str(get(own, "colors", "background")) ??
      col("dashboard_background") ??
      col("background_color"),
    text: str(get(own, "colors", "text")) ?? col("foreground_color"),
    textMuted: str(get(own, "colors", "textMuted")),
    autoContrast: Boolean(get(own, "colors", "autoContrast")),
    border: str(get(own, "colors", "border")) ?? col("border_color"),
    borderStrong: str(get(own, "colors", "borderSecondary")),
    muted: str(get(own, "colors", "muted")),
    secondary: str(get(own, "colors", "secondary")) ?? col("secondary_color"),
    card: str(get(own, "card", "background")) ?? col("card_background"),
    cardBorder: str(get(own, "card", "borderColor")),
    cardBorderWidth: shape("card", "borderWidth"),
    header: extractArea(own, light, row, "header", dark),
    sidebar: extractArea(own, light, row, "sidebar", dark),
    buttons: {
      primaryBg: btn("primaryBg"),
      primaryText: btn("primaryText"),
      secondaryBg: btn("secondaryBg"),
      secondaryText: btn("secondaryText"),
      secondaryBorder: btn("secondaryBorder"),
      lightBg: btn("lightBg"),
      lightText: btn("lightText"),
      lightBorder: btn("lightBorder"),
      ghostText: btn("ghostText"),
      dangerBg: btn("dangerBg"),
      dangerText: btn("dangerText"),
      borderWidth: shape("buttons", "borderWidth"),
      fontWeight: str(shape("buttons", "fontWeight")),
    },
    input: {
      background: sel("background"),
      text: sel("text"),
      placeholderColor: sel("placeholderColor"),
      borderColor: sel("borderColor"),
      borderWidth: shape("select", "borderWidth"),
    },
    tabs: {
      style: str(shape("utilities", "tabs", "style")) as "pill" | "underline" | "boxed" | undefined,
      listBg: tabStr("listBg"),
      listRadius: shape("utilities", "tabs", "listRadius"),
      itemRadius: shape("utilities", "tabs", "itemRadius"),
      activeBg: tabStr("activeBg"),
      activeText: tabStr("activeText"),
      inactiveText: tabStr("inactiveText"),
    },
    dropdown: {
      background: drop("background"),
      text: drop("text"),
      borderColor: drop("borderColor"),
      borderWidth: shape("dropdown", "borderWidth"),
      itemHoverBg: drop("itemHoverBg"),
      itemHoverText: drop("itemHoverText"),
      itemRadius: shape("dropdown", "itemRadius"),
    },
    inbox: {
      outgoingBg: inboxStr("outgoingBg"),
      outgoingText: inboxStr("outgoingText"),
      incomingBg: inboxStr("incomingBg"),
      incomingText: inboxStr("incomingText"),
      tickSeenColor: inboxStr("tickSeenColor"),
      tickUnseenColor: inboxStr("tickUnseenColor"),
      listTickSeenColor: inboxStr("listTickSeenColor"),
      listTickUnseenColor: inboxStr("listTickUnseenColor"),
    },
    modal: {
      background: str(dlg.background) ?? str(drw.background),
      text: str(dlg.text) ?? str(drw.text),
      borderColor: str(dlg.borderColor) ?? str(drw.borderColor),
      borderWidth:
        shape("utilities", "dialog", "borderWidth") ?? shape("utilities", "drawer", "borderWidth"),
      radius: shape("utilities", "dialog", "radius") ?? shape("utilities", "drawer", "radius"),
      backdropColor: str(dlg.backdropColor) ?? str(drw.backdropColor),
      backdropOpacity: dlg.backdropOpacity ?? drw.backdropOpacity,
    },
    radiusBase: shape("utilities", "radius", "base") ?? str(row.border_radius),
    radiusButton: shape("utilities", "radius", "button"),
    radiusInput: shape("utilities", "radius", "input") ?? shape("utilities", "radius", "select"),
    radiusCard: shape("utilities", "radius", "card"),
    radiusTabs: shape("utilities", "radius", "tabs"),
    radiusBadge: shape("utilities", "radius", "badge"),
    cardShadow: shape("utilities", "shadow", "card"),
    focusColor,
    disabledOpacity: shape("utilities", "disabledOpacity"),
  };
}

/** Super Admin → Platform → Branding colours & logos: the default when a workspace sets none. */
export type PlatformBrand = {
  platformName?: string;
  shortName?: string;
  logoUrl?: string;
  logoDarkUrl?: string;
  primary?: string;
  accent?: string;
  design?: Record<string, unknown>;
};

/**
 * Palette/shape overrides for one mode, on top of the Pro UI defaults in `base`.
 * Like the web's ThemeApplier, a workspace look applies only while it is live
 * (`is_active`); the brand colour falls back to the platform branding. The header logo
 * follows the web (use-tenant-brand): live workspace logo first, then the platform logo;
 * the header name stays the platform name.
 */
export function lookOverrides(
  row: Row | null | undefined,
  dark: boolean,
  base: Colors,
  platform?: PlatformBrand | null,
): LookOverrides {
  const active = row?.is_active === true;
  // Same order as the web header (src/hooks/use-tenant-brand.ts): the live workspace
  // look's logo first, then the platform logo.
  const wsLogo = active ? resolveAssetUrl(row?.logo_url) : undefined;
  const wsDarkLogo = active ? resolveAssetUrl(row?.logo_dark_url) : undefined;
  const resolvedLogo = wsLogo ?? platform?.logoUrl ?? null;
  const resolvedDarkLogo = wsDarkLogo ?? platform?.logoDarkUrl ?? resolvedLogo;
  const out: LookOverrides = {
    colors: {},
    radius: {},
    brand: {
      name: platform?.shortName ?? platform?.platformName ?? "SwiftChat",
      logoUrl: resolvedLogo,
      logoDarkUrl: resolvedDarkLogo,
    },
  };
  const v = (row && active) || platform?.design ? modeValues(active && row ? row : {}, dark, platform) : null;
  const c = out.colors;

  const page = solid(v?.page, base.background);
  if (page) {
    c.background = page;
    out.surfaces = { ...out.surfaces, content: { background: page } };
  }
  const card = solid(v?.card, page ?? base.card);
  if (card) {
    c.card = card;
    c.surfaceElevated = card;
  }
  const onCard = card ?? base.card;

  // Web Pro UI binds `--brand-primary: var(--accent)` and keeps monochrome neutral
  // `--primary` blacks/grays/whites out of brand fills: ONLY chromatic brand swatches may override.
  const vAccent = solid(v?.accent, onCard);
  const vPrimary = solid(v?.primary, onCard);
  const pAccent = solid(platform?.accent, onCard);
  const pPrimary = solid(platform?.primary, onCard);
  const brand =
    (vAccent && isChromatic(vAccent) ? vAccent : undefined) ??
    (vPrimary && isChromatic(vPrimary) ? vPrimary : undefined) ??
    (pAccent && isChromatic(pAccent) ? pAccent : undefined) ??
    (pPrimary && isChromatic(pPrimary) ? pPrimary : undefined);
  const primary = brand ? readableBrand(brand, onCard, dark) : undefined;
  if (primary) {
    c.primary = primary;
    c.accent = primary;
    const isDefaultBrand =
      primary.toUpperCase() === base.primary.toUpperCase() &&
      onCard.toUpperCase() === base.card.toUpperCase();
    // --brand-soft: the brand colour at 11% light / 14% dark, preserving Pro UI defaults verbatim.
    c.primaryMuted = isDefaultBrand
      ? base.primaryMuted
      : mixColor(primary, onCard, dark ? 0.14 : 0.11);
    c.accentMuted = c.primaryMuted;
    if (isDefaultBrand) c.brandBorder = base.brandBorder;
    // Brand mint keeps white text (owner decision); other very light custom
    // accents switch to dark ink because white fails AA above ~0.18.
    c.primaryFg = isDefaultBrand || luminance(primary) <= 0.18 ? "#FFFFFF" : "#0B1F14";
    c.accentFg = c.primaryFg;
  }
  if (!v) return out;

  let text = solid(v.text, onCard);
  if (v.autoContrast && page) {
    const ratio = text ? contrast(text, page) : 0;
    if (!text || ratio < 4.5) text = readableOn(page);
  }
  if (text) c.foreground = c.secondaryFg = text;

  const textMuted = solid(v.textMuted, onCard);
  if (textMuted) c.mutedFg = textMuted;

  const border = solid(v.border, onCard);
  if (border) c.border = c.input = c.rim = c.hairline = border;

  const borderStrong = solid(v.borderStrong, onCard);
  if (borderStrong) c.borderStrong = borderStrong;

  const muted = solid(v.muted, onCard);
  if (muted) c.muted = muted;

  const secondary = solid(v.secondary, onCard);
  if (secondary) c.secondary = secondary;

  const cardBorder = solid(v.cardBorder, page ?? base.background);
  if (cardBorder) c.rim = cardBorder;

  const bw = px(v.cardBorderWidth);
  if (bw != null) out.cardBorderWidth = Math.min(bw, 4);

  const radiusBase = px(v.radiusBase);
  const md = px(v.radiusButton) ?? radiusBase;
  const lg = px(v.radiusCard) ?? radiusBase;
  const inputR = px(v.radiusInput) ?? md;
  const tabsR = px(v.radiusTabs);
  const badgeR = px(v.radiusBadge);

  if (md != null) out.radius.md = Math.min(md, 16);
  if (lg != null) out.radius.lg = Math.min(lg, 22);
  if (radiusBase != null) {
    out.radius.sm = Math.min(Math.max(6, Math.round(radiusBase * 0.6)), 12);
    out.radius.xl = Math.min(Math.round(radiusBase * 0.9) + 6, 26);
  }

  const shadow = boxShadow(v.cardShadow);
  if (shadow != null) out.cardShadow = shadow;

  // Surfaces: header, sidebar, modal
  const hBg = solid(v.header.background, base.surfaceChrome);
  const hFg =
    solid(v.header.text, hBg ?? base.surfaceChrome) ?? (hBg ? readableOn(hBg) : undefined);
  const hBorder = solid(v.header.borderColor, hBg ?? base.surfaceChrome);
  const hBw = px(v.header.borderWidth);
  const rawHAccent = solid(v.header.accent, hBg ?? base.surfaceChrome);
  const hAccent = rawHAccent && isChromatic(rawHAccent) ? rawHAccent : undefined;
  const hIcon = solid(v.header.icon, hBg ?? base.surfaceChrome);
  if (hBg || hFg || hBorder || hBw != null || hAccent || hIcon) {
    out.surfaces = {
      ...out.surfaces,
      header: {
        background: hBg,
        foreground: hFg,
        border: hBorder,
        borderWidth: hBw != null ? Math.min(hBw, 4) : undefined,
        accent: hAccent,
        icon: hIcon,
      },
    };
  }

  const sBg = solid(v.sidebar.background, base.surfaceChrome);
  const sFg =
    solid(v.sidebar.text, sBg ?? base.surfaceChrome) ?? (sBg ? readableOn(sBg) : undefined);
  const sBorder = solid(v.sidebar.borderColor, sBg ?? base.surfaceChrome);
  const sBw = px(v.sidebar.borderWidth);
  const sActBg = solid(v.sidebar.activeBg, sBg ?? base.surfaceChrome);
  const sActFg = solid(v.sidebar.activeText, sActBg ?? sBg ?? base.surfaceChrome);
  if (sBg || sFg || sBorder || sBw != null || sActBg || sActFg) {
    out.surfaces = {
      ...out.surfaces,
      sidebar: {
        background: sBg,
        foreground: sFg,
        border: sBorder,
        borderWidth: sBw != null ? Math.min(sBw, 4) : undefined,
        activeBg: sActBg,
        activeText: sActFg,
      },
    };
  }

  const mBg = solid(v.modal.background, base.surfaceChrome);
  const mFg = solid(v.modal.text, mBg ?? base.surfaceChrome) ?? (mBg ? readableOn(mBg) : undefined);
  const mBorder = solid(v.modal.borderColor, mBg ?? base.surfaceChrome);
  const mBw = px(v.modal.borderWidth);
  const mRad = px(v.modal.radius);
  const mBackdropBase = solid(v.modal.backdropColor, "#000000");
  const mBackdropOp =
    v.modal.backdropOpacity != null && Number.isFinite(Number(v.modal.backdropOpacity))
      ? Math.max(0, Math.min(100, Number(v.modal.backdropOpacity))) / 100
      : undefined;
  let mBackdrop: string | undefined;
  if (mBackdropBase || mBackdropOp != null) {
    const parsed = parseColor(mBackdropBase ?? (dark ? "#000000" : "#0F172A")) ?? [0, 0, 0, 1];
    const alpha = mBackdropOp ?? (dark ? 0.6 : 0.36);
    mBackdrop = `rgba(${parsed[0]}, ${parsed[1]}, ${parsed[2]}, ${alpha})`;
  }
  if (mBg || mFg || mBorder || mBw != null || mRad != null || mBackdrop) {
    out.surfaces = {
      ...out.surfaces,
      modal: {
        background: mBg,
        foreground: mFg,
        border: mBorder,
        borderWidth: mBw != null ? Math.min(mBw, 4) : undefined,
        radius: mRad != null ? Math.min(mRad, 28) : undefined,
        backdropColor: mBackdrop,
      },
    };
  }

  // Components: button, input, tabs, badge
  const btnBw = px(v.buttons.borderWidth);
  const rawPBg = solid(v.buttons.primaryBg, onCard);
  const pBg = rawPBg && isChromatic(rawPBg) ? rawPBg : undefined;
  const pFg = pBg ? (solid(v.buttons.primaryText, pBg) ?? readableOn(pBg)) : undefined;
  const secBg = solid(v.buttons.secondaryBg, onCard);
  const secFg =
    solid(v.buttons.secondaryText, secBg ?? onCard) ?? (secBg ? readableOn(secBg) : undefined);
  const lBg = solid(v.buttons.lightBg, onCard);
  const lFg = solid(v.buttons.lightText, lBg ?? onCard) ?? (lBg ? readableOn(lBg) : undefined);
  const dBg = solid(v.buttons.dangerBg, onCard);
  const dFg = solid(v.buttons.dangerText, dBg ?? onCard) ?? (dBg ? readableOn(dBg) : undefined);
  const buttonComp: ComponentOverrides["button"] = {
    primaryBg: pBg,
    primaryText: pFg,
    secondaryBg: secBg,
    secondaryText: secFg,
    secondaryBorder: solid(v.buttons.secondaryBorder, onCard),
    lightBg: lBg,
    lightText: lFg,
    lightBorder: solid(v.buttons.lightBorder, onCard),
    ghostText: solid(v.buttons.ghostText, onCard),
    dangerBg: dBg,
    dangerText: dFg,
    borderWidth: btnBw != null ? Math.min(btnBw, 4) : undefined,
    radius: md != null ? (md >= 999 ? 999 : Math.min(md, 24)) : undefined,
    fontWeight: v.buttons.fontWeight,
  };

  const inBg = solid(v.input.background, onCard);
  const inBw = px(v.input.borderWidth);
  const rawFocusHex = solid(v.focusColor, onCard);
  const focusHex = rawFocusHex && isChromatic(rawFocusHex) ? rawFocusHex : undefined;
  const inputComp: ComponentOverrides["input"] = {
    background: inBg,
    text: solid(v.input.text, inBg ?? onCard),
    placeholderColor: solid(v.input.placeholderColor, inBg ?? onCard),
    borderColor: solid(v.input.borderColor, onCard),
    borderWidth: inBw != null ? Math.min(inBw, 4) : undefined,
    focusBorderColor: focusHex,
    radius: inputR != null ? (inputR >= 999 ? 999 : Math.min(inputR, 24)) : undefined,
  };

  const listRad = px(v.tabs.listRadius) ?? tabsR;
  const itemRad = px(v.tabs.itemRadius);
  const tabsComp: ComponentOverrides["tabs"] = {
    style: v.tabs.style,
    listBg: solid(v.tabs.listBg, onCard),
    listRadius: listRad != null ? Math.min(listRad, 20) : undefined,
    itemRadius: itemRad != null ? Math.min(itemRad, 16) : undefined,
    activeBg: solid(v.tabs.activeBg, onCard),
    activeText: solid(v.tabs.activeText, onCard),
    inactiveText: solid(v.tabs.inactiveText, onCard),
  };

  const badgeComp: ComponentOverrides["badge"] = {
    radius: badgeR != null ? (badgeR >= 999 ? 999 : Math.min(badgeR, 20)) : undefined,
  };

  const dBgDrop = solid(v.dropdown.background, base.surfaceElevated);
  const dBwDrop = px(v.dropdown.borderWidth);
  const dItemRad = px(v.dropdown.itemRadius);
  const dropdownComp: ComponentOverrides["dropdown"] = {
    background: dBgDrop,
    text: solid(v.dropdown.text, dBgDrop ?? base.surfaceElevated),
    borderColor: solid(v.dropdown.borderColor, dBgDrop ?? base.surfaceElevated),
    borderWidth: dBwDrop != null ? Math.min(dBwDrop, 4) : undefined,
    itemHoverBg: solid(v.dropdown.itemHoverBg, dBgDrop ?? base.surfaceElevated),
    itemHoverText: solid(v.dropdown.itemHoverText, dBgDrop ?? base.surfaceElevated),
    itemRadius: dItemRad != null ? Math.min(dItemRad, 20) : undefined,
  };

  const inOutBg = solid(v.inbox.outgoingBg, page ?? base.background);
  const inOutText = inOutBg
    ? (solid(v.inbox.outgoingText, inOutBg) ?? readableOn(inOutBg))
    : undefined;
  const inInBg = solid(v.inbox.incomingBg, page ?? base.background);
  const inInText = inInBg
    ? (solid(v.inbox.incomingText, inInBg) ?? readableOn(inInBg))
    : undefined;
  const effOutBg = inOutBg ?? primary ?? base.primary;
  const inboxComp: ComponentOverrides["inbox"] = {
    outgoingBg: inOutBg,
    outgoingText: inOutText,
    incomingBg: inInBg,
    incomingText: inInText,
    tickSeenColor: solid(v.inbox.tickSeenColor, effOutBg),
    tickUnseenColor: solid(v.inbox.tickUnseenColor, effOutBg),
    listTickSeenColor: solid(v.inbox.listTickSeenColor, onCard),
    listTickUnseenColor: solid(v.inbox.listTickUnseenColor, onCard),
  };

  out.components = {
    button: buttonComp,
    input: inputComp,
    tabs: tabsComp,
    badge: badgeComp,
    dropdown: dropdownComp,
    inbox: inboxComp,
  };

  if (v.disabledOpacity != null && Number.isFinite(Number(v.disabledOpacity))) {
    out.disabledOpacity = Math.max(0.1, Math.min(1, Number(v.disabledOpacity)));
  }

  return out;
}

/* ── Store + sync ───────────────────────────────────────────────────────── */

interface LookState {
  /** Raw white_label_configs row per workspace, cached so the next launch paints it at once. */
  rows: Record<string, Row | null>;
  platform: PlatformBrand | null;
  setRow: (workspaceId: string, row: Row | null) => void;
  setPlatform: (p: PlatformBrand | null) => void;
}

const storage = {
  getItem: (name: string) => kv.getString(name) ?? null,
  setItem: (name: string, value: string) => kv.set(name, value),
  removeItem: (name: string) => kv.delete(name),
};

export const useLookStore = create<LookState>()(
  persist(
    (set) => ({
      rows: {},
      platform: null,
      setRow: (workspaceId, row) => set((s) => ({ rows: { ...s.rows, [workspaceId]: row } })),
      setPlatform: (platform) => set({ platform }),
    }),
    { name: "swiftchat-workspace-look", storage: createJSONStorage(() => storage) },
  ),
);

async function fetchLook(workspaceId: string) {
  const { data, error } = await supabase
    .from("white_label_configs")
    .select("*")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (error) return; // keep the cached look; the next change or foreground retries
  useLookStore.getState().setRow(workspaceId, (data as Row | null) ?? null);
}

/** Platform branding colours & logos (settings scope=platform, general + branding + pwa), with public manifest fallback. */
async function fetchPlatformBrand() {
  const hexOnly = (v: unknown) =>
    typeof v === "string" && /^#[0-9a-f]{3,6}$/i.test(v.trim()) ? v.trim() : undefined;

  const base = env.API_BASE_URL;

  let settingsBrand: Partial<PlatformBrand> | null = null;
  const { data, error } = await supabase
    .from("settings")
    .select("key, value")
    .eq("scope", "platform")
    .in("key", ["branding", "general", "pwa"]);

  if (!error && data?.length) {
    const byKey: Record<string, Obj> = {};
    for (const row of data) {
      if (typeof row.key === "string" && isObj(row.value)) byKey[row.key] = row.value;
    }
    const b = byKey.branding ?? {};
    const g = byKey.general ?? {};
    const pwa = byKey.pwa ?? {};
    const logoUrl =
      resolveAssetUrl(b.logo_url) ??
      resolveAssetUrl(pwa.icon_512_url) ??
      resolveAssetUrl(pwa.icon_url);
    settingsBrand = {
      platformName: str(g.platform_name) ?? str(pwa.name),
      shortName: str(pwa.short_name) ?? str(g.short_name) ?? str(g.platform_name),
      logoUrl,
      logoDarkUrl: resolveAssetUrl(b.dark_logo_url) ?? logoUrl,
      primary: hexOnly(b.primary_color),
      accent: hexOnly(b.accent_color),
      design: isObj(b.design) ? b.design : undefined,
    };
  }

  // Platform `settings` rows are readable by super admins only (RLS), so team members
  // and the signed-out sign-in screen read the same values from the public brand endpoint.
  let publicBrand: Partial<PlatformBrand> | null = null;
  if (base && !settingsBrand?.logoUrl) {
    try {
      const res = await fetch(`${base}/api/public/brand.json`, {
        headers: { "Cache-Control": "no-cache" },
      });
      if (res.ok) {
        const j = (await res.json()) as Record<string, unknown>;
        const logo = resolveAssetUrl(j.logoUrl) ?? resolveAssetUrl(j.iconUrl);
        publicBrand = {
          platformName: str(j.platformName),
          shortName: str(j.shortName) ?? str(j.platformName),
          logoUrl: logo,
          logoDarkUrl: resolveAssetUrl(j.logoDarkUrl) ?? logo,
          primary: hexOnly(j.primaryColor),
          accent: hexOnly(j.accentColor),
        };
      }
    } catch {
      /* older server without the endpoint, or offline — manifest / cache below */
    }
  }

  // Older servers (no /api/public/brand.json): enrich from the public manifest icon.
  let manifestBrand: Partial<PlatformBrand> | null = null;
  if (
    base &&
    !publicBrand &&
    (!settingsBrand || !settingsBrand.shortName || !settingsBrand.logoUrl)
  ) {
    try {
      const res = await fetch(`${base}/api/public/manifest.webmanifest`);
      if (res.ok) {
        const json = (await res.json()) as {
          name?: string;
          short_name?: string;
          icons?: Array<{ src?: string; sizes?: string }>;
        };
        const icon = json.icons?.find((i) => i.sizes === "512x512")?.src ?? json.icons?.[0]?.src;
        const resolvedIcon = resolveAssetUrl(icon);
        manifestBrand = {
          platformName: str(json.name) ?? str(json.short_name),
          shortName: str(json.short_name) ?? str(json.name),
          logoUrl: resolvedIcon,
          logoDarkUrl: resolvedIcon,
        };
      }
    } catch {
      /* keep cached or settings platform brand */
    }
  }

  if (settingsBrand || publicBrand || manifestBrand) {
    const prev = useLookStore.getState().platform;
    // settings / brand.json are the source of truth: a removed logo is removed in the app
    // too. Only the manifest fallback keeps the cached logo when it has none.
    const authoritative = Boolean(settingsBrand?.logoUrl || publicBrand);
    const mergedLogo = authoritative
      ? (settingsBrand?.logoUrl ?? publicBrand?.logoUrl)
      : (manifestBrand?.logoUrl ?? prev?.logoUrl);
    const mergedDarkLogo = authoritative
      ? ((settingsBrand?.logoUrl ? settingsBrand.logoDarkUrl : publicBrand?.logoDarkUrl) ??
        mergedLogo)
      : (mergedLogo ?? prev?.logoDarkUrl);
    useLookStore.getState().setPlatform({
      ...prev,
      platformName:
        settingsBrand?.platformName ??
        publicBrand?.platformName ??
        manifestBrand?.platformName ??
        prev?.platformName,
      shortName:
        settingsBrand?.shortName ??
        publicBrand?.shortName ??
        manifestBrand?.shortName ??
        prev?.shortName,
      logoUrl: mergedLogo,
      logoDarkUrl: mergedDarkLogo,
      primary: settingsBrand?.primary ?? publicBrand?.primary ?? prev?.primary,
      accent: settingsBrand?.accent ?? publicBrand?.accent ?? prev?.accent,
      design: settingsBrand?.design ?? prev?.design,
    });
  }
}

/** While the app is open, re-check the platform brand so a new logo appears without a restart. */
const BRAND_REFRESH_MS = 2 * 60_000;

let seq = 0;

/**
 * Keeps the platform brand and active workspace's look fresh: loads platform branding
 * immediately (so sign-in renders the real app logo/name), loads workspace overrides when
 * signed in, re-loads on foreground, and live-updates from web theme changes.
 */
export function useWorkspaceLookSync(workspaceId: string | null, signedIn: boolean) {
  useEffect(() => {
    void fetchPlatformBrand();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void fetchPlatformBrand();
    });
    const timer = setInterval(() => {
      if (AppState.currentState === "active") void fetchPlatformBrand();
    }, BRAND_REFRESH_MS);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!workspaceId || !signedIn) return;
    const refresh = () => {
      void fetchLook(workspaceId);
      void fetchPlatformBrand();
    };
    refresh();
    const channel = supabase
      .channel(`look:${workspaceId}:${++seq}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "white_label_configs",
          filter: `workspace_id=eq.${workspaceId}`,
        },
        refresh,
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "theme_installations",
          filter: `workspace_id=eq.${workspaceId}`,
        },
        refresh,
      )
      .subscribe();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") refresh();
    });
    return () => {
      sub.remove();
      void supabase.removeChannel(channel);
    };
  }, [workspaceId, signedIn]);
}
