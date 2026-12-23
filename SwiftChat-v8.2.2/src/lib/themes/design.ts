/**
 * Theme Visual Design v2 — one versioned document for a theme's whole look.
 *
 *   design = { version: 2, light: DesignValues, dark: DesignValues }
 *
 * Stored on `white_label_configs.design` (live look) and inside a theme's
 * `config.design`. Older themes keep their legacy look columns; those are
 * compiled first (look-tokens.ts) and a design document is layered on top.
 *
 * compileDesign() turns the values for one mode into
 *   - tokens: CSS custom properties for :root (or a preview wrapper), and
 *   - css:    rules for the scoped parts (app areas, components, utilities),
 *             emitted only for values that are set, so an empty design changes
 *             nothing. Rules use `[data-area=…]` and `[data-ui=…]` hooks.
 *
 * Every value reaching CSS goes through a sanitizer: no `;{}<>`, comments,
 * imports or script URLs, and images only from https or our branding API.
 *
 * Roadmap: docs/roadmaps/theme-visual-design-roadmap.md
 */
import { z } from "zod";
import { DEFAULT_ACCENT, accentForeground, isValidAccent } from "@/lib/themes/accent-color";
import { fontFamilyValue } from "@/lib/fonts/google-fonts";

/* ── Types ─────────────────────────────────────────────────────────────── */

export type BackgroundType = "flat" | "gradient" | "animated" | "pattern" | "image";

export type Background = {
  type?: BackgroundType;
  /** Flat colour; also the base colour under patterns and images. */
  color?: string;
  gradient?: { kind?: "linear" | "radial"; angle?: number; stops?: string[] };
  /** Animated gradient: seconds for one full cycle. */
  speed?: number;
  /** Pattern preset id (see PATTERN_PRESETS) or an uploaded image URL. */
  pattern?: string;
  patternColor?: string;
  /** Tile size in px. */
  patternScale?: number;
  /** 0–100. */
  patternOpacity?: number;
  image?: string;
  fit?: "cover" | "contain" | "repeat";
  position?: string;
  /** Optional colour wash over a pattern or image. */
  blend?: { color?: string; opacity?: number; mode?: string };
};

export type FontStyle = {
  family?: string;
  weight?: string;
  sizeSm?: string;
  sizeBase?: string;
  sizeLg?: string;
  /** Size used for uppercase labels. */
  sizeUpper?: string;
  letterSpacing?: string;
  lineHeight?: string;
};

export type LinkStyle = {
  color?: string;
  hoverColor?: string;
  size?: string;
  weight?: string;
  family?: string;
  transform?: "none" | "uppercase" | "lowercase" | "capitalize";
  letterSpacing?: string;
  underline?: "always" | "hover" | "none";
};

export type AreaStyle = {
  background?: Background;
  text?: string;
  icon?: string;
  accent?: string;
  hoverBg?: string;
  hoverText?: string;
  activeBg?: string;
  activeText?: string;
  borderColor?: string;
  borderWidth?: string;
  buttonBg?: string;
  buttonText?: string;
  buttonHoverBg?: string;
  buttonHoverText?: string;
  /** Default expanded sidebar width on desktop (e.g. `256px` / `280px`). */
  width?: string;
};

export type AnnouncementStyle = {
  background?: Background;
  text?: string;
  bodyText?: string;
  icon?: string;
  iconBg?: string;
  ctaStyle?: "auto" | "link" | "button" | "pill";
  linkColor?: string;
  linkHoverColor?: string;
  buttonBg?: string;
  buttonText?: string;
  buttonHoverBg?: string;
  buttonHoverText?: string;
  dismissColor?: string;
  dismissHoverBg?: string;
  dismissHoverColor?: string;
  borderColor?: string;
  borderWidth?: string;
  paddingX?: string;
  paddingY?: string;
};

export type OverlayStyle = {
  background?: string;
  text?: string;
  borderColor?: string;
  borderWidth?: string;
  radius?: string;
  shadow?: string;
  backdropColor?: string;
  /** 0–100. */
  backdropOpacity?: number;
  /** px. */
  backdropBlur?: number;
};

export type ToastStyle = OverlayStyle & {
  success?: string;
  error?: string;
  warning?: string;
  info?: string;
};

export const SHAPE_COMPONENTS = [
  "button",
  "input",
  "select",
  "textarea",
  "card",
  "dropdown",
  "tabs",
  "badge",
] as const;
export type ShapeComponent = (typeof SHAPE_COMPONENTS)[number];

export type TabsStyle = {
  style?: "pill" | "underline" | "boxed";
  listBg?: string;
  listPadding?: string;
  listRadius?: string;
  gap?: string;
  itemHeight?: string;
  itemMinWidth?: string;
  itemPadding?: string;
  itemFontSize?: string;
  itemRadius?: string;
  activeBg?: string;
  activeText?: string;
  hoverBg?: string;
  inactiveText?: string;
};

export const BUTTON_TEXT_SIZES = ["xs", "sm", "md", "default", "lg", "xl"] as const;
export type ButtonSizeKey = (typeof BUTTON_TEXT_SIZES)[number];

export const BUTTON_ICON_SIZES = ["iconXS", "iconSM", "icon", "iconMD", "iconLG"] as const;
export type ButtonIconSizeKey = (typeof BUTTON_ICON_SIZES)[number];

export type ButtonSizeStyle = {
  height?: string;
  paddingX?: string;
  fontSize?: string;
  radius?: string;
};

export type ButtonIconSizeStyle = {
  size?: string;
  iconSize?: string;
  radius?: string;
};

export type ButtonDesignStyle = {
  primaryBg?: string;
  primaryText?: string;
  primaryHoverBg?: string;
  secondaryBg?: string;
  secondaryText?: string;
  secondaryBorder?: string;
  secondaryHoverBg?: string;
  lightBg?: string;
  lightText?: string;
  lightBorder?: string;
  lightHoverBg?: string;
  ghostText?: string;
  ghostHoverBg?: string;
  ghostHoverText?: string;
  dangerBg?: string;
  dangerText?: string;
  dangerHoverBg?: string;
  height?: string;
  paddingX?: string;
  fontSize?: string;
  fontWeight?: string;
  borderWidth?: string;
  iconRadius?: string;
  sizes?: Partial<Record<ButtonSizeKey, ButtonSizeStyle>>;
  iconSizes?: Partial<Record<ButtonIconSizeKey, ButtonIconSizeStyle>>;
};

export type DropdownDesignStyle = {
  background?: string;
  text?: string;
  borderColor?: string;
  borderWidth?: string;
  padding?: string;
  itemHoverBg?: string;
  itemHoverText?: string;
  itemRadius?: string;
  itemFontSize?: string;
};

export type SelectDesignStyle = {
  background?: string;
  text?: string;
  placeholderColor?: string;
  borderColor?: string;
  borderWidth?: string;
  hoverBg?: string;
  hoverBorderColor?: string;
  height?: string;
  paddingX?: string;
  fontSize?: string;
  iconColor?: string;
};

export type InboxDesignStyle = {
  outgoingBg?: string;
  outgoingText?: string;
  incomingBg?: string;
  incomingText?: string;
  tickSeenColor?: string;
  tickUnseenColor?: string;
  listTickSeenColor?: string;
  listTickUnseenColor?: string;
};

export type DesignValues = {
  colors?: {
    primary?: string;
    secondary?: string;
    accent?: string;
    muted?: string;
    highlight?: string;
    text?: string;
    textMuted?: string;
    border?: string;
    borderSecondary?: string;
    background?: string;
    /** Swap text colours that fail WCAG AA for a readable one. */
    autoContrast?: boolean;
  };
  typography?: {
    body?: FontStyle;
    heading?: FontStyle;
    mono?: FontStyle;
    link?: LinkStyle;
  };
  sidebar?: AreaStyle;
  header?: AreaStyle;
  content?: { background?: Background };
  footer?: AreaStyle;
  announcement?: AnnouncementStyle;
  card?: { background?: string; borderColor?: string; borderWidth?: string };
  buttons?: ButtonDesignStyle;
  dropdown?: DropdownDesignStyle;
  select?: SelectDesignStyle;
  inbox?: InboxDesignStyle;
  utilities?: {
    radius?: Partial<Record<ShapeComponent | "base", string>>;
    shadow?: Partial<Record<ShapeComponent, string>>;
    dialog?: OverlayStyle;
    drawer?: OverlayStyle;
    toast?: ToastStyle;
    tabs?: TabsStyle;
    focus?: { color?: string; width?: string; offset?: string };
    motion?: { speed?: "none" | "fast" | "normal" | "slow" };
    density?: "compact" | "comfortable" | "spacious";
    scrollbar?: { width?: "auto" | "thin" | "none"; color?: string };
    disabledOpacity?: number;
    iconStroke?: number;
    tooltip?: { background?: string; text?: string; radius?: string };
    table?: { hoverBg?: string; stripeBg?: string };
  };
};

export type DesignMode = "light" | "dark";
export type Design = { version: 2; light?: DesignValues; dark?: DesignValues };

/* ── Validation ────────────────────────────────────────────────────────── */

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
const jsonValue: z.ZodType<Json> = z.lazy(() =>
  z.union([
    z.string().max(2000),
    z.number().finite(),
    z.boolean(),
    z.null(),
    z.array(jsonValue).max(16),
    z.record(z.string().max(40), jsonValue),
  ]),
);
const modeValues = z.record(z.string().max(40), jsonValue);

/** Shape-level validation for storage; values are sanitized again at compile. */
export const DesignSchema = z
  .object({ version: z.literal(2), light: modeValues.optional(), dark: modeValues.optional() })
  .refine((d) => JSON.stringify(d).length <= 64_000, "Theme design is too large");

export function emptyDesign(): Design {
  return { version: 2, light: {}, dark: {} };
}

export function isDesign(value: unknown): value is Design {
  return Boolean(value && typeof value === "object" && (value as Design).version === 2);
}

/* ── Value helpers ─────────────────────────────────────────────────────── */

const HSL_TRIPLET = /^\d{1,3}(?:\.\d+)?\s+\d{1,3}(?:\.\d+)?%\s+\d{1,3}(?:\.\d+)?%$/;

/** A CSS value from user input, or "" when empty or unsafe. */
export function safeValue(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value !== "string") return "";
  const v = value.trim();
  if (!v || v.length > 200) return "";
  if (/[;{}<>\\"`]|\/\*|\burl\s*\(|expression\s*\(|@import|javascript:/i.test(v)) return "";
  return v;
}

export function cssColorValue(value: unknown): string {
  const v = safeValue(value);
  return HSL_TRIPLET.test(v) ? `hsl(${v})` : v;
}

/** px for bare numbers, otherwise a length/percentage; "" when not a length. */
export function cssLength(value: unknown): string {
  const v = safeValue(value);
  if (!v) return "";
  if (/^-?\d*\.?\d+$/.test(v)) return `${v}px`;
  return /^-?\d*\.?\d+(px|rem|em|%|vh|vw)$/.test(v) ? v : "";
}

/** Image URL safe to put in `url("…")`: https or our branding API only. */
export function safeImageUrl(value: unknown): string {
  if (typeof value !== "string") return "";
  const v = value.trim();
  if (/^\/api\/public\/branding\/[\w./-]+$/i.test(v) && !v.includes("..")) return v;
  if (/^https:\/\/[^\s"'()<>\\]+$/i.test(v) && v.length <= 2000) return v;
  return "";
}

function hexRgb(color: string): [number, number, number] | null {
  const hex = color.trim().match(/^#([0-9a-f]{6}|[0-9a-f]{3})$/i)?.[1];
  if (!hex) return null;
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as [number, number, number];
}

function luminance(color: string): number | null {
  const rgb = hexRgb(color);
  if (!rgb) return null;
  return rgb
    .map((v) => v / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
}

/** WCAG contrast ratio of two hex colours; null when either is not hex. */
export function contrastRatio(a: string, b: string): number | null {
  const la = luminance(a);
  const lb = luminance(b);
  if (la == null || lb == null) return null;
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** Near-black or white, whichever reads on `color`; null for non-hex input. */
export function readableOn(color: string): string | null {
  const l = luminance(color);
  if (l == null) return null;
  return l > 0.179 ? "#111827" : "#ffffff";
}

export function isDarkColor(color: string): boolean {
  return readableOn(color) === "#ffffff";
}

const SEEN_TICK_CANDIDATES = [
  "#38bdf8",
  "#7dd3fc",
  "#bae6fd",
  "#0284c7",
  "#1e3a8a",
  "#fde047",
  "#ffffff",
  "#0f172a",
] as const;

/**
 * Pick a seen-checkmark colour with strong contrast against `bubbleBg`,
 * preserving `preferredHex` when it already reads clearly (>= 4.2:1).
 */
export function pickReadableSeenTickColor(bubbleBg: string, preferredHex = "#38bdf8"): string {
  const prefRatio = contrastRatio(bubbleBg, preferredHex);
  if (prefRatio == null) return preferredHex;
  if (prefRatio >= 4.2) return preferredHex;
  let best = preferredHex;
  let bestRatio = prefRatio;
  for (const candidate of SEEN_TICK_CANDIDATES) {
    const r = contrastRatio(bubbleBg, candidate);
    if (r == null) continue;
    if (r >= 4.5) return candidate;
    if (r > bestRatio) {
      bestRatio = r;
      best = candidate;
    }
  }
  return best;
}

/** Pick a subtle yet readable unseen-checkmark colour for `bubbleBg`. */
export function pickReadableUnseenTickColor(bubbleBg: string): string {
  const base = readableOn(bubbleBg);
  if (!base) return "#cbd5e1";
  return base === "#ffffff" ? "#e2e8f0" : "#334155";
}

function isColorLike(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const v = value.trim();
  return /^(#|rgb|hsl|oklch|oklab|lab\(|lch\(|color-mix)/i.test(v) || HSL_TRIPLET.test(v);
}

const IMAGE_PRESET_BASE_COLOR: Record<string, string> = {
  aurora: "#0f172a",
  sunset: "#7c3aed",
  ocean: "#082f49",
  peaks: "#4f46e5",
  mesh: "#fdf2f8",
  midnight: "#020617",
};

/** The colour a background mostly reads as (for picking readable text). */
export function backgroundBaseColor(bg: Background | undefined): string {
  if (!bg) return "";
  const t = bg.type ?? "flat";
  if ((t === "gradient" || t === "animated") && bg.gradient?.stops?.length) {
    return safeValue(bg.gradient.stops[0]);
  }
  if ((t === "pattern" || t === "image") && bg.blend?.color && (bg.blend.opacity ?? 0) >= 50) {
    return safeValue(bg.blend.color);
  }
  const explicit = safeValue(bg.color);
  if (explicit) return explicit;
  if (t === "image" && typeof bg.image === "string") {
    const preset = /^preset:([a-z-]+)$/.exec(bg.image.trim())?.[1];
    if (preset && preset in IMAGE_PRESET_BASE_COLOR) return IMAGE_PRESET_BASE_COLOR[preset];
  }
  return "";
}

/** Readable text colour (#111827 or #ffffff) for a background, averaging gradient stops. */
export function backgroundReadableColor(bg: Background | undefined): string {
  if (!bg) return "";
  const t = bg.type ?? "flat";
  if ((t === "gradient" || t === "animated") && bg.gradient?.stops?.length) {
    const lums = bg.gradient.stops
      .map((s) => luminance(safeValue(s)))
      .filter((l): l is number => l != null);
    if (lums.length) {
      const avg = lums.reduce((sum, l) => sum + l, 0) / lums.length;
      return avg > 0.179 ? "#111827" : "#ffffff";
    }
  }
  const base = backgroundBaseColor(bg);
  return base ? (readableOn(base) ?? "") : "";
}

export function hasBackground(bg: Background | undefined): boolean {
  if (!bg) return false;
  const t = bg.type ?? "flat";
  if (t === "flat") return Boolean(safeValue(bg.color));
  if (t === "gradient" || t === "animated")
    return (bg.gradient?.stops?.filter(Boolean).length ?? 0) >= 2;
  if (t === "pattern") return Boolean(bg.pattern);
  return Boolean(imageSource(bg.image));
}

/* ── Mode resolution ───────────────────────────────────────────────────── */

const BRAND_CARRY = new Set(["primary", "accent", "highlight"]);
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const isEmpty = (v: unknown) => v === undefined || v === "" || v === null;

/**
 * The values for one mode. Light is used as written. Dark starts from the
 * dark values; anything left empty may carry over from light:
 *   - non-colour settings (fonts, sizes, radius, shadows…) always carry;
 *   - brand colours (primary, accent, highlight) and typography colours carry;
 *   - sidebar/header colours carry only when the light area is already dark
 *     (its background is dark), so a light sidebar never shows up in dark mode;
 *   - page surfaces, cards and utility colours never carry: the built-in dark
 *     palette applies instead.
 * Background objects carry whole: images and patterns always, colours and
 * gradients only for a dark sidebar/header.
 */
export function resolveDesign(design: Design | null | undefined, mode: DesignMode): DesignValues {
  if (!isDesign(design)) return {};
  const light = (design.light ?? {}) as Obj;
  if (mode === "light") return light as DesignValues;
  const dark = (design.dark ?? {}) as Obj;

  const areaCarries = (area: string) => {
    const bg = (light[area] as AreaStyle | undefined)?.background;
    const darkBg = (dark[area] as AreaStyle | undefined)?.background;
    if (hasBackground(darkBg)) return false;
    if (!hasBackground(bg)) return false;
    const t = bg?.type ?? "flat";
    if (t === "pattern" || t === "image") return true;
    const base = backgroundBaseColor(bg);
    return Boolean(base) && isDarkColor(base);
  };
  const carries = new Map(
    ["sidebar", "header", "footer", "announcement"].map((a) => [a, areaCarries(a)]),
  );

  const carry = (path: string[], value: unknown): boolean => {
    const [group, key] = path;
    const last = path[path.length - 1];
    if (last === "background" && isObj(value)) {
      const t = (value as Background).type ?? "flat";
      if (
        group === "sidebar" ||
        group === "header" ||
        group === "footer" ||
        group === "announcement"
      )
        return carries.get(group) ?? false;
      return group === "content" && (t === "pattern" || t === "image");
    }
    if (!isColorLike(value)) return true;
    if (group === "colors") return BRAND_CARRY.has(key);
    if (group === "typography") return true;
    if (group === "sidebar" || group === "header" || group === "footer" || group === "announcement")
      return carries.get(group) ?? false;
    return false;
  };

  const merge = (l: unknown, d: unknown, path: string[]): unknown => {
    const atBackground = path.at(-1) === "background";
    if (isObj(d) && !atBackground) {
      const out: Obj = { ...d };
      if (isObj(l)) {
        for (const [k, v] of Object.entries(l)) {
          if (isEmpty(out[k])) {
            const merged = merge(v, undefined, [...path, k]);
            if (merged !== undefined) out[k] = merged;
          } else if (isObj(out[k]) && isObj(v) && k !== "background") {
            out[k] = merge(v, out[k], [...path, k]);
          }
        }
      }
      return out;
    }
    if (!isEmpty(d) && !(atBackground && isObj(d) && !hasBackground(d as Background))) return d;
    if (isEmpty(l)) return undefined;
    if (isObj(l) && !atBackground) return merge(l, {}, path);
    return carry(path, l) ? l : undefined;
  };
  return merge(light, dark, []) as DesignValues;
}

/* ── Backgrounds ───────────────────────────────────────────────────────── */

/** SVG tile builders; `c` is the pattern colour, `o` its opacity (0–1). */
const PATTERN_SVGS: Record<string, (c: string, o: number) => string> = {
  dots: (c, o) => `<circle cx='2' cy='2' r='1.5' fill='${c}' fill-opacity='${o}'/>`,
  grid: (c, o) => `<path d='M0 .5H20M.5 0V20' stroke='${c}' stroke-opacity='${o}'/>`,
  diagonal: (c, o) =>
    `<path d='M-5 5L5-5M0 20L20 0M15 25L25 15' stroke='${c}' stroke-opacity='${o}' stroke-width='1.5'/>`,
  cross: (c, o) =>
    `<path d='M10 6v8M6 10h8' stroke='${c}' stroke-opacity='${o}' stroke-width='1.5'/>`,
  waves: (c, o) =>
    `<path d='M0 10q5-6 10 0t10 0' fill='none' stroke='${c}' stroke-opacity='${o}' stroke-width='1.5'/>`,
  checker: (c, o) => `<path d='M0 0h10v10H0zM10 10h10v10H10z' fill='${c}' fill-opacity='${o}'/>`,
  zigzag: (c, o) =>
    `<path d='M0 14l5-6 5 6 5-6 5 6' fill='none' stroke='${c}' stroke-opacity='${o}' stroke-width='1.5'/>`,
  triangles: (c, o) => `<path d='M10 3l7 12H3z' fill='${c}' fill-opacity='${o}'/>`,
  circles: (c, o) =>
    `<circle cx='10' cy='10' r='6' fill='none' stroke='${c}' stroke-opacity='${o}'/>`,
  plus: (c, o) =>
    `<path d='M10 7v6M7 10h6' stroke='${c}' stroke-opacity='${o}' stroke-width='2' stroke-linecap='round'/>`,
  lines: (c, o) => `<path d='M0 10h20' stroke='${c}' stroke-opacity='${o}'/>`,
  hexagons: (c, o) =>
    `<path d='M10 2l7 4v8l-7 4-7-4V6z' fill='none' stroke='${c}' stroke-opacity='${o}'/>`,
};
export const PATTERN_PRESETS = Object.keys(PATTERN_SVGS);

/** Built-in background art, stored as `preset:<id>` (no external hosting). */
const IMAGE_SVGS: Record<string, string> = {
  aurora:
    "<defs><filter id='b'><feGaussianBlur stdDeviation='75'/></filter></defs><rect width='600' height='960' fill='#0f172a'/><g filter='url(#b)'><circle cx='140' cy='180' r='240' fill='#22d3ee' fill-opacity='0.55'/><circle cx='470' cy='460' r='260' fill='#a78bfa' fill-opacity='0.55'/><circle cx='220' cy='780' r='250' fill='#34d399' fill-opacity='0.48'/><circle cx='430' cy='210' r='170' fill='#38bdf8' fill-opacity='0.45'/></g>",
  sunset:
    "<defs><linearGradient id='g' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#fde68a'/><stop offset='0.28' stop-color='#fb923c'/><stop offset='0.55' stop-color='#fb7185'/><stop offset='0.82' stop-color='#7c3aed'/><stop offset='1' stop-color='#312e81'/></linearGradient></defs><rect width='600' height='960' fill='url(#g)'/><circle cx='300' cy='430' r='170' fill='#fff7ed' fill-opacity='0.22'/><circle cx='300' cy='430' r='110' fill='#fff7ed' fill-opacity='0.65'/>",
  ocean:
    "<defs><linearGradient id='o' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#082f49'/><stop offset='1' stop-color='#0c4a6e'/></linearGradient></defs><rect width='600' height='960' fill='url(#o)'/><path d='M0 460q150-55 300 0t300 0V960H0z' fill='#0369a1' fill-opacity='0.9'/><path d='M0 590q150 50 300 0t300 0V960H0z' fill='#0284c7' fill-opacity='0.82'/><path d='M0 720q150-45 300 0t300 0V960H0z' fill='#0ea5e9' fill-opacity='0.78'/><path d='M0 830q150 40 300 0t300 0V960H0z' fill='#7dd3fc' fill-opacity='0.7'/>",
  peaks:
    "<defs><linearGradient id='p' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#e0e7ff'/><stop offset='1' stop-color='#c7d2fe'/></linearGradient></defs><rect width='600' height='960' fill='url(#p)'/><path d='M0 960L0 520L150 360l140 170L450 380l150 150V960z' fill='#818cf8'/><path d='M0 960L0 650l130-110 150 130 170-150 150 130V960z' fill='#6366f1'/><path d='M0 960L0 770l160-90 140 100 160-110 140 90V960z' fill='#4f46e5'/>",
  mesh: "<defs><filter id='b'><feGaussianBlur stdDeviation='90'/></filter></defs><rect width='600' height='960' fill='#fdf2f8'/><g filter='url(#b)'><circle cx='140' cy='140' r='220' fill='#f9a8d4' fill-opacity='0.85'/><circle cx='480' cy='340' r='230' fill='#93c5fd' fill-opacity='0.8'/><circle cx='180' cy='620' r='230' fill='#c4b5fd' fill-opacity='0.78'/><circle cx='430' cy='840' r='240' fill='#fde68a' fill-opacity='0.85'/></g>",
  midnight:
    "<defs><linearGradient id='m' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#020617'/><stop offset='1' stop-color='#0f172a'/></linearGradient></defs><rect width='600' height='960' fill='url(#m)'/><g fill='#e2e8f0'><circle cx='70' cy='75' r='1.5'/><circle cx='210' cy='135' r='1'/><circle cx='330' cy='65' r='1.5'/><circle cx='530' cy='115' r='1'/><circle cx='110' cy='260' r='2'/><circle cx='270' cy='320' r='1'/><circle cx='510' cy='380' r='1.5'/><circle cx='85' cy='470' r='1'/><circle cx='390' cy='520' r='1.5'/><circle cx='220' cy='610' r='2'/><circle cx='540' cy='670' r='1'/><circle cx='140' cy='760' r='1.5'/><circle cx='440' cy='810' r='1'/><circle cx='290' cy='885' r='1.5'/><circle cx='520' cy='895' r='1'/></g><circle cx='430' cy='210' r='90' fill='#f8fafc' fill-opacity='0.12'/><circle cx='430' cy='210' r='48' fill='#f8fafc' fill-opacity='0.9'/>",
};
export const IMAGE_PRESETS = Object.keys(IMAGE_SVGS);

export type ImageAspect = "portrait" | "panoramic";

const IMAGE_PANORAMIC_SVGS: Record<string, string> = {
  aurora:
    "<defs><filter id='b'><feGaussianBlur stdDeviation='65'/></filter></defs><rect width='1280' height='320' fill='#0f172a'/><g filter='url(#b)'><circle cx='190' cy='110' r='175' fill='#22d3ee' fill-opacity='0.55'/><circle cx='560' cy='210' r='185' fill='#34d399' fill-opacity='0.48'/><circle cx='920' cy='120' r='190' fill='#a78bfa' fill-opacity='0.55'/><circle cx='1170' cy='230' r='160' fill='#38bdf8' fill-opacity='0.45'/></g>",
  sunset:
    "<defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='0.7'><stop offset='0' stop-color='#fde68a'/><stop offset='0.28' stop-color='#fb923c'/><stop offset='0.55' stop-color='#fb7185'/><stop offset='0.82' stop-color='#7c3aed'/><stop offset='1' stop-color='#312e81'/></linearGradient></defs><rect width='1280' height='320' fill='url(#g)'/><circle cx='880' cy='165' r='135' fill='#fff7ed' fill-opacity='0.22'/><circle cx='880' cy='165' r='78' fill='#fff7ed' fill-opacity='0.65'/>",
  ocean:
    "<defs><linearGradient id='o' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#082f49'/><stop offset='1' stop-color='#0c4a6e'/></linearGradient></defs><rect width='1280' height='320' fill='url(#o)'/><path d='M0 155q160-35 320 0t320 0 320 0 320 0V320H0z' fill='#0369a1' fill-opacity='0.9'/><path d='M0 200q160 32 320 0t320 0 320 0 320 0V320H0z' fill='#0284c7' fill-opacity='0.82'/><path d='M0 245q160-28 320 0t320 0 320 0 320 0V320H0z' fill='#0ea5e9' fill-opacity='0.78'/><path d='M0 282q160 22 320 0t320 0 320 0 320 0V320H0z' fill='#7dd3fc' fill-opacity='0.7'/>",
  peaks:
    "<defs><linearGradient id='p' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#e0e7ff'/><stop offset='1' stop-color='#c7d2fe'/></linearGradient></defs><rect width='1280' height='320' fill='url(#p)'/><path d='M0 320L0 200l190-95 160 80 210-105 180 90 220-100 180 85 140-65V320z' fill='#818cf8'/><path d='M0 320L0 240l170-75 180 65 200-80 190 70 210-75 190 65 140-50V320z' fill='#6366f1'/><path d='M0 320L0 275l210-55 170 50 220-60 200 55 210-55 180 45 90-35V320z' fill='#4f46e5'/>",
  mesh: "<defs><filter id='b'><feGaussianBlur stdDeviation='75'/></filter></defs><rect width='1280' height='320' fill='#fdf2f8'/><g filter='url(#b)'><circle cx='180' cy='110' r='180' fill='#f9a8d4' fill-opacity='0.85'/><circle cx='520' cy='230' r='185' fill='#93c5fd' fill-opacity='0.8'/><circle cx='860' cy='100' r='185' fill='#c4b5fd' fill-opacity='0.78'/><circle cx='1140' cy='220' r='180' fill='#fde68a' fill-opacity='0.85'/></g>",
  midnight:
    "<defs><linearGradient id='m' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#020617'/><stop offset='1' stop-color='#0f172a'/></linearGradient></defs><rect width='1280' height='320' fill='url(#m)'/><g fill='#e2e8f0'><circle cx='65' cy='48' r='1.5'/><circle cx='155' cy='120' r='1'/><circle cx='240' cy='62' r='1.5'/><circle cx='330' cy='210' r='1'/><circle cx='420' cy='90' r='2'/><circle cx='510' cy='260' r='1'/><circle cx='605' cy='45' r='1.5'/><circle cx='695' cy='175' r='1'/><circle cx='785' cy='85' r='1.5'/><circle cx='875' cy='245' r='1.5'/><circle cx='940' cy='42' r='1'/><circle cx='1165' cy='255' r='1.5'/><circle cx='1225' cy='70' r='1'/></g><circle cx='1040' cy='125' r='72' fill='#f8fafc' fill-opacity='0.12'/><circle cx='1040' cy='125' r='36' fill='#f8fafc' fill-opacity='0.9'/>",
};

/** A background image source: a built-in preset or a safe uploaded URL. */
export function imageSource(value: unknown, aspect: ImageAspect = "portrait"): string {
  const preset = typeof value === "string" ? /^preset:([a-z-]+)$/.exec(value.trim())?.[1] : null;
  if (preset) {
    const isPanoramic = aspect === "panoramic";
    const svg = isPanoramic ? IMAGE_PANORAMIC_SVGS[preset] : IMAGE_SVGS[preset];
    if (!svg) return "";
    const [w, h] = isPanoramic ? [1280, 320] : [600, 960];
    return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}' preserveAspectRatio='xMidYMid slice'>${svg}</svg>`)}`;
  }
  return safeImageUrl(value);
}

export function patternDataUri(id: string, color: string, opacity: number): string {
  const build = PATTERN_SVGS[id];
  if (!build) return "";
  const c = /^#[0-9a-f]{3,8}$/i.test(color) ? color : "#000000";
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='20' height='20'>${build(c, opacity)}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const BLEND_MODES = new Set([
  "normal",
  "multiply",
  "screen",
  "overlay",
  "soft-light",
  "darken",
  "lighten",
  "color",
]);
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const num = (v: unknown, fallback: number) =>
  Number.isFinite(Number(v)) && v !== "" && v != null ? Number(v) : fallback;

/** CSS declarations for a background, or "" when nothing is set. */
export function backgroundDeclarations(
  bg: Background | undefined,
  imageAspect: ImageAspect = "portrait",
): string {
  if (!bg || !hasBackground(bg)) return "";
  const t = bg.type ?? "flat";
  const color = cssColorValue(bg.color);
  if (t === "flat") return `background:${color};`;
  const blendColor = cssColorValue(bg.blend?.color);
  const blendPct = clamp(num(bg.blend?.opacity, 40), 0, 100);
  const washLayer = `color-mix(in srgb,${blendColor} ${blendPct}%,transparent)`;
  const wash = blendColor ? `linear-gradient(${washLayer},${washLayer}),` : "";
  const mode = BLEND_MODES.has(String(bg.blend?.mode)) ? String(bg.blend?.mode) : "";
  const blendMode = wash && mode ? `background-blend-mode:${mode};` : "";

  if (t === "gradient" || t === "animated") {
    const stops = (bg.gradient?.stops ?? []).map(cssColorValue).filter(Boolean).slice(0, 6);
    const angle = num(bg.gradient?.angle, 135);
    const image =
      bg.gradient?.kind === "radial"
        ? `radial-gradient(circle at center,${stops.join(",")})`
        : `linear-gradient(${angle}deg,${stops.join(",")})`;
    if (t === "gradient") return `background:${image};`;
    const speed = clamp(num(bg.speed, 5), 1, 120);
    return `background:${image};background-size:300% 300%;animation:theme-gradient-shift ${speed}s ease infinite;`;
  }
  if (t === "pattern") {
    const scale = clamp(num(bg.patternScale, 20), 4, 200);
    const opacity = clamp(num(bg.patternOpacity, 12), 0, 100) / 100;
    const uploaded = safeImageUrl(bg.pattern);
    const uri =
      uploaded ||
      patternDataUri(String(bg.pattern), safeValue(bg.patternColor) || "#000000", opacity);
    if (!uri) return color ? `background:${color};` : "";
    return `background-color:${color || "transparent"};background-image:${wash}url("${uri}");background-size:${wash ? "auto," : ""}${scale}px ${scale}px;background-repeat:repeat;${blendMode}`;
  }
  const url = imageSource(bg.image, imageAspect);
  const fit = bg.fit === "contain" || bg.fit === "repeat" ? bg.fit : "cover";
  const position = /^[a-z %0-9.-]{1,40}$/i.test(String(bg.position ?? ""))
    ? String(bg.position)
    : "center";
  const size = fit === "repeat" ? "auto" : fit;
  return `background-color:${color || "transparent"};background-image:${wash}url("${url}");background-size:${wash ? "auto," : ""}${size};background-position:${position};background-repeat:${fit === "repeat" ? "repeat" : "no-repeat"};background-attachment:local;${blendMode}`;
}

/* ── Shadows ───────────────────────────────────────────────────────────── */

export const SHADOW_PRESETS: Record<string, string> = {
  none: "none",
  xs: "0 1px 2px rgb(15 23 42 / 0.06)",
  sm: "0 1px 2px rgb(15 23 42 / 0.04), 0 4px 12px -6px rgb(15 23 42 / 0.1)",
  md: "0 6px 18px -8px rgb(15 23 42 / 0.18)",
  lg: "0 10px 30px -8px rgb(15 23 42 / 0.22)",
  xl: "0 24px 60px -12px rgb(15 23 42 / 0.32)",
};

function shadowValue(value: unknown): string {
  const v = safeValue(value);
  if (!v) return "";
  return SHADOW_PRESETS[v] ?? v;
}

/* ── Compiler ──────────────────────────────────────────────────────────── */

export type CompiledDesign = { tokens: Record<string, string>; css: string };

const AREA_HOOK: Record<"sidebar" | "header" | "footer", { row: string; active: string }> = {
  sidebar: {
    row: "[data-nav-row],.side-nav-btn",
    active: "[data-nav-row][data-active],.side-nav-btn.active,.side-nav-btn[data-active=true]",
  },
  header: {
    row: "[data-ui=button]",
    active: "[data-ui=button][data-state=open],[data-ui=button][aria-expanded=true]",
  },
  footer: {
    row: "a,button",
    active: "[aria-current=page]",
  },
};

const isZeroLength = (v: string) => Boolean(v) && /^0(?:\.0+)?(?:px|rem|em|%|vh|vw)?$/.test(v);

function clampContainerRadius(len: string, maxPx = 48): string {
  if (!len) return "";
  if (len.endsWith("px")) {
    const n = parseFloat(len);
    return Number.isFinite(n) && n > maxPx ? `${maxPx}px` : len;
  }
  if (len.endsWith("rem")) {
    const n = parseFloat(len);
    const maxRem = maxPx / 16;
    return Number.isFinite(n) && n > maxRem ? `${maxRem}rem` : len;
  }
  return len;
}

/** Clamp expanded sidebar width to `[200px, 480px]` (`12.5rem`–`30rem`). */
export function clampSidebarWidth(len: string, minPx = 200, maxPx = 480): string {
  if (!len) return "";
  if (len.endsWith("px")) {
    const n = parseFloat(len);
    if (!Number.isFinite(n)) return "";
    return `${Math.round(Math.max(minPx, Math.min(maxPx, n)))}px`;
  }
  if (len.endsWith("rem")) {
    const n = parseFloat(len);
    if (!Number.isFinite(n)) return "";
    const px = Math.round(Math.max(minPx, Math.min(maxPx, n * 16)));
    return `${px}px`;
  }
  return "";
}

const WEIGHT = /^[1-9]00$/;
const COMPONENT_SEL: Record<ShapeComponent, string> = {
  button: "[data-ui=button]:not(.rounded-full):not([data-size^=icon])",
  input: "[data-ui=input]",
  select: "[data-ui=select]",
  textarea: "[data-ui=textarea]",
  card: "[data-ui=card]",
  dropdown: "[data-ui=dropdown]",
  tabs: "[data-ui=tabs-list]",
  badge: "[data-ui=badge]",
};

/**
 * Compile one mode's values. `scope` limits the CSS rules to a wrapper (the
 * editor's preview canvas); without it rules apply to the whole document.
 * In a selector list, a leading `&` stands for the scope root itself.
 */
export function compileDesign(
  v: DesignValues,
  { scope = "", includeAccent = true }: { scope?: string; includeAccent?: boolean } = {},
): CompiledDesign {
  const tokens: Record<string, string> = {};
  const rules: string[] = [];
  const root = scope || ":root";
  const sel = (selectors: string) =>
    selectors
      .split(",")
      .map((s) => s.trim())
      .map((s) => (s.startsWith("&") ? s.replace("&", root) : scope ? `${scope} ${s}` : s))
      .join(",");
  const rule = (selectors: string, decls: string) => {
    if (decls) rules.push(`${sel(selectors)}{${decls}}`);
  };
  const decl = (prop: string, value: string, important = false) =>
    value ? `${prop}:${value}${important ? " !important" : ""};` : "";
  const tok = (name: string, value: string) => {
    if (value) tokens[name] = value;
  };

  /* Colors */
  const c = v.colors ?? {};
  const primary = cssColorValue(c.primary);
  tok("--primary", primary);
  // Primary is the brand colour: solid buttons, rings and brand tints follow it.
  tok("--brand-primary", primary);
  if (primary && isValidAccent(String(c.primary))) {
    const onPrimary = accentForeground(String(c.primary));
    tok("--primary-foreground", onPrimary);
    rule(".btn-brand", `color:${onPrimary};`);
  }
  const surface = (bgVars: string[], fgVars: string[], raw: unknown) => {
    const value = cssColorValue(raw);
    if (!value) return;
    bgVars.forEach((n) => tok(n, value));
    const fg = readableOn(String(raw));
    if (fg) fgVars.forEach((n) => tok(n, fg));
  };
  surface(["--secondary", "--bg-light-btn"], ["--secondary-foreground"], c.secondary);
  if (includeAccent) {
    if (
      isValidAccent(String(c.accent)) &&
      String(c.accent).trim().toLowerCase() === DEFAULT_ACCENT.toLowerCase()
    ) {
      tok("--accent", cssColorValue(c.accent));
      tok("--accent-foreground", "#ffffff");
    } else {
      surface(["--accent"], ["--accent-foreground"], c.accent);
    }
  }
  surface(["--muted", "--bg-row-hover"], [], c.muted);
  const highlight = cssColorValue(c.highlight);
  if (highlight) {
    tok("--highlight", highlight);
    rule(
      "::selection,mark",
      `background:${highlight};color:${readableOn(String(c.highlight)) ?? "inherit"};`,
    );
  }
  let text = cssColorValue(c.text);
  const background = cssColorValue(c.background);
  if (c.autoContrast && background) {
    const ratio = text ? contrastRatio(String(c.text), String(c.background)) : null;
    if (!text || (ratio != null && ratio < 4.5)) text = readableOn(String(c.background)) ?? text;
  }
  for (const n of [
    "--foreground",
    "--text-main",
    "--text-secondary",
    "--card-foreground",
    "--popover-foreground",
  ])
    tok(n, text);
  const textMuted = cssColorValue(c.textMuted);
  tok("--muted-foreground", textMuted);
  tok("--text-muted", textMuted);
  const border = cssColorValue(c.border);
  for (const n of ["--border", "--control-border", "--input"]) tok(n, border);
  const borderSecondary = cssColorValue(c.borderSecondary);
  tok("--hairline", borderSecondary);
  tok("--border-strong", borderSecondary);
  if (background) {
    tok("--background", background);
    rule("&,body", `background-color:${background};`);
  }

  /* Typography */
  const ty = v.typography ?? {};
  const font = (f: FontStyle | undefined) => ({
    family: safeValue(f?.family) ? fontFamilyValue(safeValue(f?.family)) : "",
    weight: WEIGHT.test(String(f?.weight ?? "")) ? String(f?.weight) : "",
    sm: cssLength(f?.sizeSm),
    base: cssLength(f?.sizeBase),
    lg: cssLength(f?.sizeLg),
    upper: cssLength(f?.sizeUpper),
    spacing: cssLength(f?.letterSpacing),
    lineHeight: /^\d*\.?\d+$/.test(String(f?.lineHeight ?? ""))
      ? String(f?.lineHeight)
      : cssLength(f?.lineHeight),
  });
  const body = font(ty.body);
  tok("--font-sans", body.family);
  tok("--font-body", body.family);
  if (body.weight)
    for (const n of ["--font-weight-sans", "--font-weight-regular", "--font-weight-normal"])
      tok(n, body.weight);
  tok("--text-sm", body.sm);
  tok("--text-xs", body.sm ? `calc(${body.sm} * 0.93)` : "");
  tok("--text-base", body.base);
  tok("--font-size-base", body.base);
  tok("--text-lg", body.lg);
  rule("&,body", decl("letter-spacing", body.spacing) + decl("line-height", body.lineHeight));
  rule(".uppercase:not(h1,h2,h3,h4,h5,h6,.font-heading)", decl("font-size", body.upper));

  const heading = font(ty.heading);
  tok("--font-heading", heading.family);
  tok("--font-display", heading.family);
  tok("--font-weight-heading", heading.weight);
  rule(
    "h1,h2,h3,h4,h5,h6,.font-heading,.font-display",
    decl("font-weight", heading.weight) +
      decl("letter-spacing", heading.spacing) +
      decl("line-height", heading.lineHeight),
  );
  rule("h1", decl("font-size", heading.lg));
  rule("h2,h3,.font-heading:not(h1,h4,h5,h6)", decl("font-size", heading.base));
  rule("h4,h5,h6", decl("font-size", heading.sm));
  rule(".font-heading.uppercase,h2.uppercase,h3.uppercase", decl("font-size", heading.upper));

  const mono = font(ty.mono);
  tok("--font-mono", mono.family);
  tok("--font-weight-mono", mono.weight);
  rule(
    "code,kbd,pre,samp,.font-mono",
    decl("font-weight", mono.weight) +
      decl("font-size", mono.base) +
      decl("letter-spacing", mono.spacing),
  );

  const link = ty.link ?? {};
  const LINK = "a.link,.prose a,[data-area=content] :is(p,li,td,dd,small,label)>a:not([data-ui])";
  const linkColor = cssColorValue(link.color);
  tok("--link", linkColor);
  rule(
    LINK,
    decl("color", linkColor) +
      decl("font-size", cssLength(link.size)) +
      decl("font-weight", WEIGHT.test(String(link.weight ?? "")) ? String(link.weight) : "") +
      decl("font-family", safeValue(link.family) ? fontFamilyValue(safeValue(link.family)) : "") +
      decl(
        "text-transform",
        ["none", "uppercase", "lowercase", "capitalize"].includes(String(link.transform))
          ? String(link.transform)
          : "",
      ) +
      decl("letter-spacing", cssLength(link.letterSpacing)) +
      decl(
        "text-decoration-line",
        link.underline === "always" ? "underline" : link.underline ? "none" : "",
      ),
  );
  rule(
    LINK.split(",")
      .map((s) => `${s}:hover`)
      .join(","),
    decl("color", cssColorValue(link.hoverColor)) +
      decl("text-decoration-line", link.underline === "hover" ? "underline" : ""),
  );

  /* Components (emitted before area rules so sidebar/header/footer button overrides win) */
  const btns = v.buttons ?? {};
  const pBg = cssColorValue(btns.primaryBg);
  const pText =
    cssColorValue(btns.primaryText) || (pBg ? (readableOn(String(btns.primaryBg)) ?? "") : "");
  rule(
    "[data-ui=button].btn-brand",
    decl("background-color", pBg, true) + decl("color", pText, true),
  );
  const pHoverBg = cssColorValue(btns.primaryHoverBg);
  rule(
    "[data-ui=button].btn-brand:hover:not(:disabled)",
    decl("background-color", pHoverBg, true) + (pHoverBg ? "filter:none;" : ""),
  );
  const lBg = cssColorValue(btns.lightBg);
  const lText =
    cssColorValue(btns.lightText) || (lBg ? (readableOn(String(btns.lightBg)) ?? "") : "");
  rule(
    "[data-ui=button].btn-light:not(.btn-secondary)",
    decl("background-color", lBg, true) +
      decl("color", lText, true) +
      decl("border-color", cssColorValue(btns.lightBorder), true),
  );
  rule(
    "[data-ui=button].btn-light:not(.btn-secondary):hover:not(:disabled)",
    decl("background-color", cssColorValue(btns.lightHoverBg), true),
  );
  const sBg = cssColorValue(btns.secondaryBg);
  const sText =
    cssColorValue(btns.secondaryText) || (sBg ? (readableOn(String(btns.secondaryBg)) ?? "") : "");
  rule(
    "[data-ui=button].btn-secondary",
    decl("background-color", sBg, true) +
      decl("color", sText, true) +
      decl("border-color", cssColorValue(btns.secondaryBorder), true),
  );
  rule(
    "[data-ui=button].btn-secondary:hover:not(:disabled)",
    decl("background-color", cssColorValue(btns.secondaryHoverBg), true),
  );
  rule("[data-ui=button].btn-ghost", decl("color", cssColorValue(btns.ghostText), true));
  rule(
    "[data-ui=button].btn-ghost:hover:not(:disabled)",
    decl("background-color", cssColorValue(btns.ghostHoverBg), true) +
      decl("color", cssColorValue(btns.ghostHoverText), true),
  );
  const dBg = cssColorValue(btns.dangerBg);
  const dText =
    cssColorValue(btns.dangerText) || (dBg ? (readableOn(String(btns.dangerBg)) ?? "") : "");
  rule(
    "[data-ui=button].btn-danger",
    decl("background-color", dBg, true) + decl("color", dText, true),
  );
  rule(
    "[data-ui=button].btn-danger:hover:not(:disabled)",
    decl("background-color", cssColorValue(btns.dangerHoverBg), true),
  );
  const btnBw = cssLength(btns.borderWidth);
  rule(
    "[data-ui=button]:not(.rounded-full):not([data-nav-row])",
    decl("height", cssLength(btns.height)) +
      decl("padding-inline", cssLength(btns.paddingX)) +
      decl("font-size", cssLength(btns.fontSize)) +
      decl(
        "font-weight",
        WEIGHT.test(String(btns.fontWeight ?? "")) ? String(btns.fontWeight) : "",
      ) +
      (isZeroLength(btnBw)
        ? "border-width:0 !important;border-style:none !important;"
        : btnBw
          ? `border-width:${btnBw} !important;border-style:solid !important;`
          : ""),
  );
  for (const sz of BUTTON_TEXT_SIZES) {
    const cfg = btns.sizes?.[sz];
    if (!cfg) continue;
    rule(
      `[data-ui=button][data-size=${sz}]:not([data-nav-row])`,
      decl("height", cssLength(cfg.height)) +
        decl("padding-inline", cssLength(cfg.paddingX)) +
        decl("font-size", cssLength(cfg.fontSize)) +
        decl("border-radius", cssLength(cfg.radius), true),
    );
  }
  const iconBtnRadius = cssLength(btns.iconRadius);
  rule("[data-ui=button][data-size^=icon]", decl("border-radius", iconBtnRadius, true));
  for (const isz of BUTTON_ICON_SIZES) {
    const cfg = btns.iconSizes?.[isz];
    if (!cfg) continue;
    const box = cssLength(cfg.size);
    const iconDim = cssLength(cfg.iconSize);
    rule(
      `[data-ui=button][data-size=${isz}]`,
      decl("width", box) + decl("height", box) + decl("border-radius", cssLength(cfg.radius), true),
    );
    if (iconDim) {
      rule(
        `[data-ui=button][data-size=${isz}] svg`,
        decl("width", iconDim, true) + decl("height", iconDim, true),
      );
    }
  }

  const dd = v.dropdown ?? {};
  const ddBg = cssColorValue(dd.background);
  const ddText = cssColorValue(dd.text) || (ddBg ? (readableOn(String(dd.background)) ?? "") : "");
  const ddBorder = cssColorValue(dd.borderColor);
  const ddBw = cssLength(dd.borderWidth);
  const ddPad = cssLength(dd.padding);
  rule(
    "[data-ui=dropdown]",
    decl("background-color", ddBg, true) +
      decl("color", ddText, true) +
      decl("border-color", ddBorder, true) +
      (isZeroLength(ddBw)
        ? "border-width:0 !important;border-style:none !important;"
        : ddBw
          ? `border-width:${ddBw} !important;border-style:solid !important;`
          : "") +
      decl("padding", ddPad),
  );
  if (ddPad) {
    rule("[data-ui=dropdown] [data-radix-scroll-area-viewport]", decl("padding", ddPad, true));
  }
  if (ddBorder) {
    rule("[data-ui=dropdown] .menu-divider", decl("background-color", ddBorder));
  }
  const MENU_ITEM_SEL = "[data-ui=menu-item],[data-ui=select-item],.menu-item-state,.menu-row";
  rule(
    MENU_ITEM_SEL,
    decl("font-size", cssLength(dd.itemFontSize)) +
      decl("border-radius", clampContainerRadius(cssLength(dd.itemRadius), 32), true),
  );
  rule(
    "[data-ui=menu-item]:hover,[data-ui=menu-item][data-highlighted],[data-ui=menu-item][data-state=open],[data-ui=menu-item][data-selected=true],[data-ui=select-item]:hover,[data-ui=select-item][data-highlighted],.menu-item-state:hover,.menu-item-state[data-highlighted],.menu-item-state[data-state=open],.menu-item-state[data-selected=true],.menu-row:hover,.menu-row.is-active,.menu-row[data-highlighted],.menu-row[data-state=open]",
    decl("background-color", cssColorValue(dd.itemHoverBg), true) +
      decl("color", cssColorValue(dd.itemHoverText), true),
  );

  const selCfg = v.select ?? {};
  const selBg = cssColorValue(selCfg.background);
  const selText =
    cssColorValue(selCfg.text) || (selBg ? (readableOn(String(selCfg.background)) ?? "") : "");
  const selBorder = cssColorValue(selCfg.borderColor);
  const selBw = cssLength(selCfg.borderWidth);
  rule(
    "[data-ui=select]",
    decl("background-color", selBg, true) +
      decl("color", selText, true) +
      decl("border-color", selBorder, true) +
      (isZeroLength(selBw)
        ? "border-width:0 !important;border-style:none !important;"
        : selBw
          ? `border-width:${selBw} !important;border-style:solid !important;`
          : "") +
      decl("height", cssLength(selCfg.height)) +
      decl("padding-inline", cssLength(selCfg.paddingX)) +
      decl("font-size", cssLength(selCfg.fontSize)),
  );
  rule(
    "[data-ui=select][data-placeholder],[data-ui=select] [data-placeholder]",
    decl("color", cssColorValue(selCfg.placeholderColor), true),
  );
  rule(
    "[data-ui=select]:hover:not(:disabled),[data-ui=select][data-state=open]",
    decl("background-color", cssColorValue(selCfg.hoverBg), true) +
      decl("border-color", cssColorValue(selCfg.hoverBorderColor), true),
  );
  rule("[data-ui=select] svg", decl("color", cssColorValue(selCfg.iconColor)));

  const inboxCfg = v.inbox ?? {};
  const inboxOutBg = cssColorValue(inboxCfg.outgoingBg);
  const inboxOutFg =
    cssColorValue(inboxCfg.outgoingText) ||
    (inboxOutBg ? (readableOn(String(inboxCfg.outgoingBg)) ?? "") : "");
  const inboxInBg = cssColorValue(inboxCfg.incomingBg);
  const inboxInFg =
    cssColorValue(inboxCfg.incomingText) ||
    (inboxInBg ? (readableOn(String(inboxCfg.incomingBg)) ?? "") : "");
  const effectiveOutBg = cssColorValue(inboxCfg.outgoingBg) || primary || "";
  const inboxTickSeen =
    cssColorValue(inboxCfg.tickSeenColor) ||
    (effectiveOutBg && hexRgb(effectiveOutBg) ? pickReadableSeenTickColor(effectiveOutBg) : "");
  const inboxTickUnseen = cssColorValue(inboxCfg.tickUnseenColor);
  const inboxListTickSeen = cssColorValue(inboxCfg.listTickSeenColor);
  const inboxListTickUnseen = cssColorValue(inboxCfg.listTickUnseenColor);
  tok("--inbox-bubble-out-bg", inboxOutBg);
  tok("--inbox-bubble-out-fg", inboxOutFg);
  tok("--inbox-bubble-in-bg", inboxInBg);
  tok("--inbox-bubble-in-fg", inboxInFg);
  tok("--inbox-tick-seen", inboxTickSeen);
  tok("--inbox-tick-unseen", inboxTickUnseen);
  tok("--inbox-list-tick-seen", inboxListTickSeen);
  tok("--inbox-list-tick-unseen", inboxListTickUnseen);

  /* App areas: sidebar, header, and footer */
  for (const area of ["sidebar", "header", "footer"] as const) {
    const a = v[area];
    if (!a) continue;
    const A = `[data-area=${area}]`;
    const bgDecls = backgroundDeclarations(
      a.background,
      area === "header" || area === "footer" ? "panoramic" : "portrait",
    );
    const base = bgDecls ? backgroundBaseColor(a.background) : "";
    let areaText = cssColorValue(a.text);
    if (!areaText && bgDecls) areaText = backgroundReadableColor(a.background);
    const baseColor = base ? cssColorValue(base) : "";
    // On a custom background, hover/active rows default to a soft tint of the
    // text colour, so they stay readable without setting state colours.
    const soft = bgDecls && areaText ? `color-mix(in srgb,${areaText} 14%,transparent)` : "";
    const borderColor = cssColorValue(a.borderColor);
    const borderWidth = cssLength(a.borderWidth);
    const isDynamicBg =
      a.background?.type === "gradient" ||
      a.background?.type === "animated" ||
      a.background?.type === "pattern" ||
      a.background?.type === "image";
    const zeroBorder = isZeroLength(borderWidth);
    const derivedLineBorder =
      borderColor ||
      (bgDecls && areaText
        ? `color-mix(in srgb,${areaText} ${isDynamicBg ? "14%" : "18%"},transparent)`
        : "");
    const areaMuted = areaText ? `color-mix(in srgb,${areaText} 72%,transparent)` : "";
    const sidebarWidth = area === "sidebar" ? clampSidebarWidth(cssLength(a.width)) : "";
    if (sidebarWidth) {
      tok("--sidebar-width", sidebarWidth);
      rule("[data-area=sidebar]:not([data-collapsed])", decl("width", sidebarWidth));
    }
    const vars =
      area === "sidebar"
        ? decl("--sidebar", baseColor) +
          decl("--sidebar-width", sidebarWidth) +
          decl("--sidebar-foreground", areaText) +
          decl("--sidebar-accent", soft) +
          decl("--sidebar-accent-foreground", areaText) +
          decl("--bg-row-hover", soft) +
          decl("--bg-row-active", soft) +
          decl("--text-main", areaText) +
          decl("--text-secondary", areaText)
        : area === "header"
          ? decl("--header-background", baseColor) +
            decl("--header-foreground", areaText) +
            decl("--header-border", derivedLineBorder) +
            decl("--foreground", areaText) +
            decl("--muted-foreground", areaMuted) +
            decl("--text-main", areaText) +
            decl("--text-secondary", areaMuted || areaText) +
            decl("--bg-row-hover", soft) +
            decl("--bg-row-active", soft) +
            decl("--border", derivedLineBorder) +
            decl("--hairline", derivedLineBorder)
          : decl("--footer-background", baseColor) +
            decl("--footer-foreground", areaText) +
            decl("--footer-border", derivedLineBorder) +
            decl("--foreground", areaText) +
            decl("--muted-foreground", areaMuted) +
            decl("--text-main", areaText) +
            decl("--text-secondary", areaMuted || areaText) +
            decl("--bg-row-hover", soft) +
            decl("--bg-row-active", soft) +
            decl("--border", derivedLineBorder) +
            decl("--hairline", derivedLineBorder);
    rule(A, vars + bgDecls + decl("color", areaText));
    rule(`${A} svg`, decl("color", cssColorValue(a.icon)));
    if (area === "header" && cssColorValue(a.icon)) {
      rule(`${A} [data-header-search] svg`, "color:currentColor;");
    }
    const accent = cssColorValue(a.accent);
    if (accent) {
      rule(
        A,
        area === "sidebar"
          ? decl("--sidebar-primary", accent)
          : area === "header"
            ? decl("--header-accent", accent) +
              decl("--header-accent-foreground", readableOn(String(a.accent)) ?? "")
            : decl("--footer-accent", accent),
      );
    }
    const hook = AREA_HOOK[area];
    rule(
      hook.row
        .split(",")
        .map((s) => `${A} ${s}:hover`)
        .join(","),
      decl("background-color", cssColorValue(a.hoverBg), true) +
        decl("color", cssColorValue(a.hoverText), true),
    );
    const activeBg =
      cssColorValue(a.activeBg) ||
      (accent ? `color-mix(in srgb,${accent} 16%,transparent)` : "") ||
      (area === "sidebar" ? soft : "");
    const activeText =
      cssColorValue(a.activeText) || accent || (area === "sidebar" && soft ? areaText : "");
    rule(
      hook.active
        .split(",")
        .map((s) => `${A} ${s}`)
        .join(","),
      decl("background-color", activeBg, true) + decl("color", activeText, true),
    );
    if (area === "sidebar") {
      const restPct = isDynamicBg ? "12%" : "16%";
      const hoverPct = isDynamicBg ? "22%" : "26%";
      const sidebarBorder =
        borderColor ||
        (bgDecls && areaText ? `color-mix(in srgb,${areaText} ${restPct},transparent)` : "");
      const sidebarBorderHover =
        borderColor ||
        (bgDecls && areaText ? `color-mix(in srgb,${areaText} ${hoverPct},transparent)` : "");
      const hideRightBorder = zeroBorder || (Boolean(bgDecls) && !borderWidth);
      rule(
        A,
        decl("--sidebar-border", sidebarBorder) +
          decl("--sidebar-border-right-width", hideRightBorder ? "0px" : borderWidth) +
          decl("--hairline", sidebarBorder) +
          decl("--control-border", sidebarBorder) +
          decl("--control-border-hover", sidebarBorderHover) +
          decl("border-right-color", sidebarBorder) +
          (hideRightBorder
            ? "border-right-width:0;border-right-style:none;"
            : decl("border-right-width", borderWidth) +
              (borderWidth ? "border-right-style:solid;" : "")),
      );
      if (zeroBorder) {
        rule(`${A} [data-sidebar-divider]`, "border-color:transparent;");
      }
      if (bgDecls && areaText) {
        if (!cssColorValue(a.buttonBg)) {
          rule(
            `${A} [data-org-switcher]`,
            decl("background-color", `color-mix(in srgb,${areaText} 10%,transparent)`) +
              decl("color", areaText) +
              decl("border-color", "var(--sidebar-border)"),
          );
        }
        if (!cssColorValue(a.buttonHoverBg)) {
          rule(
            `${A} [data-org-switcher]:hover:not(:disabled)`,
            decl("background-color", `color-mix(in srgb,${areaText} 16%,transparent)`) +
              decl("color", areaText) +
              decl("border-color", "var(--control-border-hover)"),
          );
        }
      }
    } else if (area === "header") {
      rule(
        `${A}>div:first-child,${A} [data-header-band]`,
        zeroBorder
          ? "border-bottom-width:0;border-bottom-style:none;"
          : decl("border-bottom-width", borderWidth),
      );
      if (bgDecls && areaText) {
        rule(
          `${A} [data-header-search]`,
          decl(
            "background-color",
            cssColorValue(a.buttonBg) || `color-mix(in srgb,${areaText} 10%,transparent)`,
          ) +
            decl("color", cssColorValue(a.buttonText) || areaText) +
            decl(
              "border-color",
              borderColor ||
                `color-mix(in srgb,${areaText} ${isDynamicBg ? "14%" : "18%"},transparent)`,
            ),
        );
        rule(
          `${A} [data-header-search]:hover:not(:disabled)`,
          decl(
            "background-color",
            cssColorValue(a.buttonHoverBg) || `color-mix(in srgb,${areaText} 16%,transparent)`,
          ) +
            decl("color", cssColorValue(a.buttonHoverText) || areaText) +
            decl("border-color", borderColor || `color-mix(in srgb,${areaText} 26%,transparent)`),
        );
      }
    } else {
      rule(
        A,
        decl("border-top-color", derivedLineBorder) +
          (zeroBorder
            ? "border-top-width:0;border-top-style:none;"
            : decl("border-top-width", borderWidth)),
      );
    }
    rule(
      `${A} [data-ui=button]:not([data-nav-row])`,
      decl("background-color", cssColorValue(a.buttonBg)) +
        decl("color", cssColorValue(a.buttonText)),
    );
    rule(
      `${A} [data-ui=button]:not([data-nav-row]):hover`,
      decl("background-color", cssColorValue(a.buttonHoverBg), true) +
        decl("color", cssColorValue(a.buttonHoverText), true),
    );
  }

  /* Announcement banner & notices */
  const ann = v.announcement;
  if (ann) {
    const AN = "[data-area=announcement]";
    const annBgDecls = backgroundDeclarations(ann.background, "panoramic");
    let annText = cssColorValue(ann.text);
    if (!annText && annBgDecls) annText = backgroundReadableColor(ann.background);
    const annBodyText =
      cssColorValue(ann.bodyText) ||
      (annBgDecls && annText ? `color-mix(in srgb,${annText} 78%,transparent)` : "");
    const annBorderColor = cssColorValue(ann.borderColor);
    const annBorderWidth = cssLength(ann.borderWidth);
    const annZeroBorder = isZeroLength(annBorderWidth);
    const annPadX = cssLength(ann.paddingX);
    const annPadY = cssLength(ann.paddingY);

    rule(
      AN,
      annBgDecls +
        decl("color", annText) +
        decl("border-color", annBorderColor) +
        (annZeroBorder ? "border-width:0;border-style:none;" : "") +
        decl("padding-inline", annPadX, true) +
        decl("padding-block", annPadY, true),
    );
    if (annBorderWidth && !annZeroBorder) {
      rule(
        `${AN}[data-placement=banner]`,
        `border-bottom-width:${annBorderWidth};border-bottom-style:solid;`,
      );
      rule(
        `${AN}:not([data-placement=banner])`,
        `border-width:${annBorderWidth};border-style:solid;`,
      );
    }
    rule(`${AN} [data-announcement-title]`, decl("color", annText));
    rule(
      `${AN} [data-announcement-body],${AN} [data-announcement-body] *`,
      decl("color", annBodyText),
    );

    const iconBg = cssColorValue(ann.iconBg);
    if (iconBg) {
      rule(
        `${AN} [data-announcement-icon-wrap]`,
        `background-color:${iconBg};padding:0.375rem;border-radius:var(--radius,8px);display:inline-flex;align-items:center;justify-content:center;`,
      );
    }
    const iconColor =
      cssColorValue(ann.icon) ||
      (iconBg ? (readableOn(String(ann.iconBg)) ?? "") : "") ||
      (annBgDecls && annText ? annText : "");
    rule(`${AN} [data-announcement-icon]`, decl("color", iconColor));

    const ctaMode =
      ann.ctaStyle === "link" || ann.ctaStyle === "button" || ann.ctaStyle === "pill"
        ? ann.ctaStyle
        : "auto";
    const btnBg = cssColorValue(ann.buttonBg);
    const btnText =
      cssColorValue(ann.buttonText) || (btnBg ? (readableOn(String(ann.buttonBg)) ?? "") : "");
    const btnHoverBg = cssColorValue(ann.buttonHoverBg);
    const btnHoverText =
      cssColorValue(ann.buttonHoverText) ||
      (btnHoverBg ? (readableOn(String(ann.buttonHoverBg)) ?? "") : "");
    const linkColor = cssColorValue(ann.linkColor) || (annBgDecls && annText ? annText : "");
    const linkHoverColor = cssColorValue(ann.linkHoverColor);

    if (ctaMode === "button" || ctaMode === "pill") {
      rule(
        `${AN} [data-announcement-cta]`,
        `display:inline-flex;align-items:center;gap:0.375rem;margin-top:0.375rem;padding:0.3125rem 0.75rem;font-size:0.75rem;line-height:1.25;font-weight:600;text-decoration:none;border-radius:${ctaMode === "pill" ? "9999px" : "var(--radius,6px)"};` +
          decl("background-color", btnBg || "var(--primary)") +
          decl("color", btnText || "var(--primary-foreground)"),
      );
      rule(
        `${AN} [data-announcement-cta]:hover`,
        decl("background-color", btnHoverBg, true) + decl("color", btnHoverText, true),
      );
    } else if (ctaMode === "link") {
      rule(
        `${AN} [data-announcement-cta]`,
        "display:inline-block;margin-top:0;padding:0;background-color:transparent;border-radius:0;" +
          decl("color", linkColor),
      );
      rule(
        `${AN} [data-announcement-cta]:hover`,
        decl("color", linkHoverColor, true) + "text-decoration:underline;",
      );
    } else {
      rule(
        `${AN} [data-announcement-cta]:not([data-cta-style=button]):not([data-cta-style=pill])`,
        decl("color", linkColor),
      );
      rule(
        `${AN} [data-announcement-cta]:not([data-cta-style=button]):not([data-cta-style=pill]):hover`,
        decl("color", linkHoverColor, true),
      );
      const btnSel = `${AN} [data-announcement-cta][data-cta-style=button],${AN} [data-announcement-cta][data-cta-style=pill]`;
      rule(btnSel, decl("background-color", btnBg) + decl("color", btnText));
      rule(
        `${AN} [data-announcement-cta][data-cta-style=button]:hover,${AN} [data-announcement-cta][data-cta-style=pill]:hover`,
        decl("background-color", btnHoverBg, true) + decl("color", btnHoverText, true),
      );
    }

    const dismissColor =
      cssColorValue(ann.dismissColor) ||
      (annBgDecls && annText ? `color-mix(in srgb,${annText} 75%,transparent)` : "");
    const dismissHoverBg =
      cssColorValue(ann.dismissHoverBg) ||
      (annBgDecls && annText ? `color-mix(in srgb,${annText} 14%,transparent)` : "");
    const dismissHoverColor = cssColorValue(ann.dismissHoverColor) || annText;
    rule(`${AN} [data-announcement-dismiss]`, decl("color", dismissColor));
    rule(
      `${AN} [data-announcement-dismiss]:hover`,
      decl("background-color", dismissHoverBg, true) + decl("color", dismissHoverColor, true),
    );
  }

  /* Surfaces */
  rule("[data-area=content]", backgroundDeclarations(v.content?.background));
  const card = v.card ?? {};
  const cardBg = cssColorValue(card.background);
  tok("--card", cardBg);
  const cardFg = cardBg ? (readableOn(String(card.background)) ?? "") : "";
  if (cardFg && !text) tok("--card-foreground", cardFg);
  const cardBw = cssLength(card.borderWidth);
  rule(
    "[data-ui=card]",
    decl("background-color", cardBg) +
      decl("color", cardFg && !text ? cardFg : "") +
      decl("border-color", cssColorValue(card.borderColor)) +
      (isZeroLength(cardBw)
        ? "border-width:0;border-style:none;"
        : cardBw
          ? `border-width:${cardBw};border-style:solid;`
          : ""),
  );

  /* Utilities */
  const u = v.utilities ?? {};
  const radius = u.radius ?? {};
  tok("--radius", cssLength(radius.base));
  for (const key of SHAPE_COMPONENTS) {
    const rawRadius = key === "tabs" ? "" : cssLength(radius[key]);
    const clampedRadius =
      key === "dropdown"
        ? clampContainerRadius(rawRadius, 24)
        : key === "card"
          ? clampContainerRadius(rawRadius, 32)
          : key === "textarea"
            ? clampContainerRadius(rawRadius, 48)
            : rawRadius;
    rule(
      COMPONENT_SEL[key],
      decl("border-radius", clampedRadius) + decl("box-shadow", shadowValue(u.shadow?.[key])),
    );
  }
  const dropdownRadius = clampContainerRadius(cssLength(radius.dropdown), 24);
  rule(MENU_ITEM_SEL, decl("border-radius", dropdownRadius ? `calc(${dropdownRadius} * 0.6)` : ""));

  const overlay = (
    o: OverlayStyle | undefined,
    box: string,
    backdrop: string,
    important: boolean,
  ) => {
    if (!o) return;
    const bg = cssColorValue(o.background);
    const width = cssLength(o.borderWidth);
    rule(
      box,
      decl("background-color", bg, important) +
        decl(
          "color",
          cssColorValue(o.text) || (bg ? (readableOn(String(o.background)) ?? "") : ""),
          important,
        ) +
        decl("border-color", cssColorValue(o.borderColor), important) +
        decl("border-width", width, important) +
        (width ? decl("border-style", "solid", important) : "") +
        decl("border-radius", cssLength(o.radius), important) +
        decl("box-shadow", shadowValue(o.shadow), important),
    );
    if (!backdrop) return;
    const hasOpacity = o.backdropOpacity != null && `${o.backdropOpacity}` !== "";
    const color = cssColorValue(o.backdropColor) || (hasOpacity ? "#000000" : "");
    const pct = clamp(num(o.backdropOpacity, 50), 0, 100);
    const blur = num(o.backdropBlur, NaN);
    rule(
      backdrop,
      decl(
        "background-color",
        color ? `color-mix(in srgb,${color} ${pct}%,transparent)` : "",
        true,
      ) +
        (Number.isFinite(blur)
          ? decl("backdrop-filter", `blur(${clamp(blur, 0, 40)}px)`, true)
          : ""),
    );
  };
  overlay(u.dialog, "[data-ui=dialog]", "[data-ui=dialog-overlay]", false);
  overlay(u.drawer, "[data-ui=drawer]", "[data-ui=drawer-overlay]", false);
  overlay(u.toast, "[data-sonner-toast],[data-ui=toast-sample]", "", true);
  for (const kind of ["success", "error", "warning", "info"] as const) {
    const color = cssColorValue(u.toast?.[kind]);
    rule(
      `[data-sonner-toast][data-type=${kind}],[data-ui=toast-sample][data-type=${kind}]`,
      color ? `border-left:3px solid ${color} !important;` : "",
    );
    rule(`[data-sonner-toast][data-type=${kind}] [data-icon]`, decl("color", color, true));
  }

  const tabs = u.tabs ?? {};
  const tabsListBg = cssColorValue(tabs.listBg);
  const tabsActiveBg = cssColorValue(tabs.activeBg);
  const tabsInactiveText = cssColorValue(tabs.inactiveText);
  const tabActiveText =
    cssColorValue(tabs.activeText) ||
    (tabsActiveBg ? (readableOn(String(tabs.activeBg)) ?? "") : "");
  tok("--tabs-list-bg", tabsListBg);
  tok("--tabs-active-bg", tabsActiveBg);
  tok("--tabs-active-text", tabActiveText);
  tok("--tabs-inactive-text", tabsInactiveText);

  const tabsListRadius = cssLength(tabs.listRadius) || cssLength(radius.tabs);
  rule(
    "[data-ui=tabs-list]",
    (tabs.style === "underline"
      ? "background-color:transparent;border-bottom:1px solid var(--border);border-radius:0;padding:0;"
      : decl("background-color", tabsListBg) +
        decl("padding", cssLength(tabs.listPadding)) +
        decl("border-radius", tabsListRadius)) + decl("gap", cssLength(tabs.gap)),
  );
  rule(
    "[data-ui=tab]",
    decl("height", cssLength(tabs.itemHeight)) +
      decl("min-width", cssLength(tabs.itemMinWidth)) +
      decl("padding-inline", cssLength(tabs.itemPadding)) +
      decl("font-size", cssLength(tabs.itemFontSize)) +
      decl("border-radius", tabs.style === "underline" ? "0" : cssLength(tabs.itemRadius)) +
      decl("color", tabsInactiveText) +
      (tabs.style === "boxed" ? "border:1px solid var(--border);" : ""),
  );
  rule(
    "[data-ui=tab]:hover:not([data-state=active])",
    decl("background-color", cssColorValue(tabs.hoverBg), true),
  );
  rule(
    "[data-ui=tab][data-state=active]",
    (tabs.style === "underline"
      ? `background-color:transparent !important;box-shadow:inset 0 -2px 0 ${tabActiveText || "var(--primary)"} !important;`
      : tabs.style === "boxed"
        ? decl("background-color", tabsActiveBg, true)
        : "") + decl("color", tabActiveText, true),
  );
  // The pill behind the active tab is a sliding indicator element, not the
  // trigger itself: colour and round it; other styles hide it.
  const INDICATOR =
    "[data-ui=tabs-list] .atlas-track-indicator,[data-ui=tabs-list] .underline-indicator";
  if (tabs.style && tabs.style !== "pill") rule(INDICATOR, "display:none !important;");
  else {
    rule(
      INDICATOR,
      decl("background-color", tabsActiveBg, true) +
        decl("border-radius", cssLength(tabs.itemRadius), true),
    );
  }

  const focusColor = cssColorValue(u.focus?.color);
  tok("--ring", focusColor);
  if (focusColor || u.focus?.width || u.focus?.offset) {
    rule(
      ":focus-visible",
      `outline:${cssLength(u.focus?.width) || "2px"} solid ${focusColor || "var(--ring)"} !important;` +
        decl("outline-offset", cssLength(u.focus?.offset) || "2px", true),
    );
  }
  const speed = u.motion?.speed;
  if (speed === "none") {
    rule(
      "*,*::before,*::after",
      "transition-duration:0s !important;animation-duration:0s !important;animation-iteration-count:1 !important;",
    );
  } else if (speed) {
    tok("--dur-hover", { fast: "0.12s", normal: "0.22s", slow: "0.4s" }[speed] ?? "");
  }
  if (u.density === "compact" || u.density === "spacious") {
    const h = u.density === "compact" ? "2rem" : "2.75rem";
    rule("[data-ui=input],[data-ui=select]", `height:${h};min-height:${h};`);
  }
  const sb = u.scrollbar ?? {};
  const sbColor = cssColorValue(sb.color);
  rule(
    "&,& *",
    decl("scrollbar-width", sb.width === "thin" || sb.width === "none" ? sb.width : "") +
      (sbColor ? `scrollbar-color:${sbColor} transparent;` : ""),
  );
  if (
    u.disabledOpacity != null &&
    `${u.disabledOpacity}` !== "" &&
    Number.isFinite(Number(u.disabledOpacity))
  ) {
    rule(
      ":disabled,[data-disabled]",
      `opacity:${clamp(Number(u.disabledOpacity), 0.1, 1)} !important;`,
    );
  }
  if (u.iconStroke != null && `${u.iconStroke}` !== "" && Number.isFinite(Number(u.iconStroke))) {
    tok("--icon-stroke", String(clamp(Number(u.iconStroke), 0.5, 4)));
  }
  rule(
    "[data-ui=tooltip]",
    decl("background-color", cssColorValue(u.tooltip?.background), true) +
      decl("color", cssColorValue(u.tooltip?.text), true) +
      decl("border-radius", cssLength(u.tooltip?.radius), true),
  );
  rule("tbody tr:hover", decl("background-color", cssColorValue(u.table?.hoverBg)));
  rule("tbody tr:nth-child(even)", decl("background-color", cssColorValue(u.table?.stripeBg)));

  let css = rules.join("\n");
  if (css.includes("theme-gradient-shift")) {
    css +=
      "\n@keyframes theme-gradient-shift{0%{background-position:0% 50%}50%{background-position:100% 50%}100%{background-position:0% 50%}}" +
      "\n@media (prefers-reduced-motion:reduce){[data-area]{animation:none !important}}";
  }
  return { tokens, css };
}

/** Font families a design uses (both modes), for loading Google Fonts. */
export function designFontFamilies(design: Design | null | undefined): string[] {
  if (!isDesign(design)) return [];
  const out = new Set<string>();
  for (const values of [design.light, design.dark]) {
    const ty = values?.typography;
    for (const f of [ty?.body?.family, ty?.heading?.family, ty?.mono?.family, ty?.link?.family]) {
      const v = safeValue(f);
      if (v) out.add(v);
    }
  }
  return [...out];
}

/* ── Legacy columns → design ───────────────────────────────────────────── */

type Legacy = Record<string, unknown>;
const lstr = (c: Legacy, k: string) =>
  typeof c[k] === "string" ? (c[k] as string).trim() : typeof c[k] === "number" ? String(c[k]) : "";

function prune<T>(value: T): T {
  if (Array.isArray(value)) return value.filter((x) => !isEmpty(x)) as T;
  if (!isObj(value)) return value;
  const out: Obj = {};
  for (const [k, v] of Object.entries(value)) {
    const p = prune(v);
    if (isEmpty(p)) continue;
    if (isObj(p) && Object.keys(p).length === 0) continue;
    out[k] = p;
  }
  return out as T;
}

/** Remove empty values so stored documents stay small. */
export function pruneDesign(design: Design): Design {
  return { version: 2, light: prune(design.light ?? {}), dark: prune(design.dark ?? {}) };
}

/**
 * A design document holding what an older theme's look columns say, so the
 * v2 editor can open and save it. A design already present wins per value.
 */
export function designFromLegacy(c: Legacy | null | undefined): Design {
  const existing = isDesign(c?.design) ? (c?.design as Design) : null;
  if (!c) return existing ?? emptyDesign();
  const mode = (dark: boolean): DesignValues => {
    const f = (light: string, darkKey: string) => (dark ? lstr(c, darkKey) : lstr(c, light));
    const flat = (color: string): Background | undefined =>
      color ? { type: "flat", color } : undefined;
    return prune({
      colors: {
        primary: f("primary_color", "dark_primary_color"),
        secondary: f("secondary_color", "dark_secondary_color"),
        accent: f("accent_color", "dark_accent_color"),
        text: f("foreground_color", "dark_foreground_color"),
        border: f("border_color", "dark_border_color"),
        background: f("background_color", "dark_background_color"),
      },
      typography: dark
        ? {}
        : {
            body: {
              family: lstr(c, "font_family_sans"),
              weight: lstr(c, "font_weight_sans"),
              sizeBase: lstr(c, "font_size_base"),
            },
            heading: {
              family: lstr(c, "font_family_heading"),
              weight: lstr(c, "font_weight_heading"),
            },
            mono: { family: lstr(c, "font_family_mono"), weight: lstr(c, "font_weight_mono") },
          },
      sidebar: {
        background: flat(f("sidebar_background", "dark_sidebar_background")),
        text: f("sidebar_foreground", "dark_sidebar_foreground"),
        hoverBg: f("sidebar_accent", "dark_sidebar_accent"),
        activeBg: f("sidebar_accent", "dark_sidebar_accent"),
        borderColor: f("sidebar_border", "dark_sidebar_border"),
      },
      header: {
        background: flat(f("header_background", "dark_header_background")),
        text: f("header_foreground", "dark_header_foreground"),
        borderColor: f("header_border", "dark_header_border"),
      },
      content: { background: flat(f("dashboard_background", "dark_dashboard_background")) },
      card: { background: f("card_background", "dark_card_background") },
      utilities: dark
        ? {}
        : {
            radius: { base: lstr(c, "border_radius") },
            iconStroke:
              c.icon_stroke_width != null && c.icon_stroke_width !== ""
                ? Number(c.icon_stroke_width)
                : undefined,
          },
    } as DesignValues);
  };
  const fromColumns: Design = { version: 2, light: mode(false), dark: mode(true) };
  if (!existing) return fromColumns;
  const deepFill = (base: unknown, over: unknown): unknown => {
    if (!isObj(base) || !isObj(over)) return over ?? base;
    const out: Obj = { ...base };
    for (const [k, val] of Object.entries(over))
      out[k] = isObj(val) && k !== "background" ? deepFill(out[k], val) : val;
    return out;
  };
  return {
    version: 2,
    light: deepFill(fromColumns.light, existing.light) as DesignValues,
    dark: deepFill(fromColumns.dark, existing.dark) as DesignValues,
  };
}

/**
 * Legacy columns a saved design keeps in step: brand colours stay on their
 * columns because the tenant accent (public pages, login) reads them there.
 */
export function legacyMirror(design: Design): Record<string, string | null> {
  const s = (v: unknown) => safeValue(v) || null;
  return {
    primary_color: s(design.light?.colors?.primary),
    accent_color: s(design.light?.colors?.accent),
    dark_primary_color: s(design.dark?.colors?.primary),
    dark_accent_color: s(design.dark?.colors?.accent),
  };
}
