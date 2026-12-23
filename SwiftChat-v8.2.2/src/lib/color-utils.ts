/**
 * Pure color parsing, conversion, and formatting helpers for ColorPicker and
 * theme/branding controls. Framework-free so they can be shared and tested in isolation.
 */

export interface RgbaColor {
  /** Red channel 0..255 */
  r: number;
  /** Green channel 0..255 */
  g: number;
  /** Blue channel 0..255 */
  b: number;
  /** Alpha channel 0..1 */
  a: number;
}

export interface HsvaColor {
  /** Hue 0..360 */
  h: number;
  /** Saturation 0..100 */
  s: number;
  /** Value / brightness 0..100 */
  v: number;
  /** Alpha 0..1 */
  a: number;
}

export interface ParsedColor {
  rgba: RgbaColor;
  hsva: HsvaColor;
}

export const DEFAULT_COLOR_PRESETS: readonly string[] = [
  "#111827",
  "#64748b",
  "#ef4444",
  "#f97316",
  "#eab308",
  "#22c55e",
  "#10b981",
  "#06b6d4",
  "#3b82f6",
  "#6366f1",
  "#8b5cf6",
  "#ec4899",
];

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function normalizeHue(h: number): number {
  const mod = h % 360;
  return mod < 0 ? mod + 360 : mod;
}

function parseAlphaToken(token: string | undefined): number | null {
  if (token === undefined) return 1;
  const trimmed = token.trim();
  if (!trimmed) return null;
  if (trimmed.endsWith("%")) {
    const pct = Number(trimmed.slice(0, -1));
    if (!Number.isFinite(pct)) return null;
    return clamp(pct / 100, 0, 1);
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) return null;
  return clamp(num, 0, 1);
}

function parseRgbChannel(token: string): number | null {
  const trimmed = token.trim();
  if (!trimmed) return null;
  if (trimmed.endsWith("%")) {
    const pct = Number(trimmed.slice(0, -1));
    if (!Number.isFinite(pct)) return null;
    return clamp(Math.round((pct / 100) * 255), 0, 255);
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) return null;
  return clamp(Math.round(num), 0, 255);
}

function parseHueToken(token: string): number | null {
  const trimmed = token.trim().toLowerCase();
  if (!trimmed) return null;
  const m = trimmed.match(/^([+-]?(?:\d+\.?\d*|\.\d+))(deg|rad|grad|turn)?$/);
  if (!m) return null;
  const raw = Number(m[1]);
  if (!Number.isFinite(raw)) return null;
  const unit = m[2] ?? "deg";
  switch (unit) {
    case "deg":
      return normalizeHue(raw);
    case "turn":
      return normalizeHue(raw * 360);
    case "grad":
      return normalizeHue(raw * 0.9);
    case "rad":
      return normalizeHue((raw * 180) / Math.PI);
    default:
      return null;
  }
}

function parsePercentToken(token: string): number | null {
  const trimmed = token.trim();
  if (!trimmed.endsWith("%")) return null;
  const num = Number(trimmed.slice(0, -1));
  if (!Number.isFinite(num)) return null;
  return clamp(num, 0, 100);
}

/** Converts sRGB (0..255) + alpha (0..1) to HSVA. */
export function rgbToHsv(r: number, g: number, b: number, a = 1): HsvaColor {
  const r1 = clamp(r, 0, 255) / 255;
  const g1 = clamp(g, 0, 255) / 255;
  const b1 = clamp(b, 0, 255) / 255;
  const max = Math.max(r1, g1, b1);
  const min = Math.min(r1, g1, b1);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === r1) h = ((g1 - b1) / d) % 6;
    else if (max === g1) h = (b1 - r1) / d + 2;
    else h = (r1 - g1) / d + 4;
    h = normalizeHue(h * 60);
  }

  const s = max === 0 ? 0 : (d / max) * 100;
  const v = max * 100;

  return { h, s, v, a: clamp(a, 0, 1) };
}

/** Converts HSVA (h 0..360, s 0..100, v 0..100, a 0..1) to RGBA. */
export function hsvToRgb(h: number, s: number, v: number, a = 1): RgbaColor {
  const hue = normalizeHue(h);
  const s1 = clamp(s, 0, 100) / 100;
  const v1 = clamp(v, 0, 100) / 100;

  const c = v1 * s1;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = v1 - c;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  const sector = Math.floor(hue / 60) % 6;
  switch (sector) {
    case 0:
      [r1, g1, b1] = [c, x, 0];
      break;
    case 1:
      [r1, g1, b1] = [x, c, 0];
      break;
    case 2:
      [r1, g1, b1] = [0, c, x];
      break;
    case 3:
      [r1, g1, b1] = [0, x, c];
      break;
    case 4:
      [r1, g1, b1] = [x, 0, c];
      break;
    default:
      [r1, g1, b1] = [c, 0, x];
      break;
  }

  return {
    r: clamp(Math.round((r1 + m) * 255), 0, 255),
    g: clamp(Math.round((g1 + m) * 255), 0, 255),
    b: clamp(Math.round((b1 + m) * 255), 0, 255),
    a: clamp(a, 0, 1),
  };
}

/** Converts HSLA (h 0..360, s 0..100, l 0..100, a 0..1) to RGBA. */
export function hslToRgb(h: number, s: number, l: number, a = 1): RgbaColor {
  const hue = normalizeHue(h);
  const s1 = clamp(s, 0, 100) / 100;
  const l1 = clamp(l, 0, 100) / 100;

  const c = (1 - Math.abs(2 * l1 - 1)) * s1;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = l1 - c / 2;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  const sector = Math.floor(hue / 60) % 6;
  switch (sector) {
    case 0:
      [r1, g1, b1] = [c, x, 0];
      break;
    case 1:
      [r1, g1, b1] = [x, c, 0];
      break;
    case 2:
      [r1, g1, b1] = [0, c, x];
      break;
    case 3:
      [r1, g1, b1] = [0, x, c];
      break;
    case 4:
      [r1, g1, b1] = [x, 0, c];
      break;
    default:
      [r1, g1, b1] = [c, 0, x];
      break;
  }

  return {
    r: clamp(Math.round((r1 + m) * 255), 0, 255),
    g: clamp(Math.round((g1 + m) * 255), 0, 255),
    b: clamp(Math.round((b1 + m) * 255), 0, 255),
    a: clamp(a, 0, 1),
  };
}

/** Formats RGB (0..255) into lowercase `#rrggbb`. */
export function rgbToHex(r: number, g: number, b: number): string {
  const hex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, "0");
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

/**
 * Parses `#RGB`, `#RGBA`, `#RRGGBB`, `#RRGGBBAA`, `rgb(...)`, `rgba(...)`,
 * `hsl(...)`, `hsla(...)`, bare HSL triplets (`220 90% 56%`), and `transparent`
 * into `{ rgba, hsva }`. Returns `null` for empty or invalid input.
 */
export function parseColor(input: string): ParsedColor | null {
  if (typeof input !== "string") return null;
  const raw = input.trim();
  if (!raw) return null;

  if (raw.toLowerCase() === "transparent") {
    const rgba: RgbaColor = { r: 0, g: 0, b: 0, a: 0 };
    return { rgba, hsva: { h: 0, s: 0, v: 0, a: 0 } };
  }

  // Hex formats: #RGB, #RGBA, #RRGGBB, #RRGGBBAA
  if (raw.startsWith("#")) {
    const hex = raw.slice(1);
    if (!/^[0-9a-f]+$/i.test(hex)) return null;
    let r: number;
    let g: number;
    let b: number;
    let a = 1;
    if (hex.length === 3 || hex.length === 4) {
      r = parseInt(hex[0] + hex[0], 16);
      g = parseInt(hex[1] + hex[1], 16);
      b = parseInt(hex[2] + hex[2], 16);
      if (hex.length === 4) {
        a = parseInt(hex[3] + hex[3], 16) / 255;
      }
    } else if (hex.length === 6 || hex.length === 8) {
      r = parseInt(hex.slice(0, 2), 16);
      g = parseInt(hex.slice(2, 4), 16);
      b = parseInt(hex.slice(4, 6), 16);
      if (hex.length === 8) {
        a = parseInt(hex.slice(6, 8), 16) / 255;
      }
    } else {
      return null;
    }
    const rgba: RgbaColor = { r, g, b, a };
    return { rgba, hsva: rgbToHsv(r, g, b, a) };
  }

  // Functional rgb()/rgba()
  const rgbMatch = raw.match(/^rgba?\(\s*(.+?)\s*\)$/i);
  if (rgbMatch) {
    const body = rgbMatch[1];
    let channels: string[];
    let alphaToken: string | undefined;

    if (body.includes(",")) {
      const parts = body.split(",").map((p) => p.trim());
      if (parts.length !== 3 && parts.length !== 4) return null;
      channels = parts.slice(0, 3);
      alphaToken = parts[3];
    } else {
      const [colorPart, slashAlpha, ...rest] = body.split("/").map((p) => p.trim());
      if (rest.length > 0) return null;
      channels = colorPart.split(/\s+/);
      if (channels.length !== 3) return null;
      alphaToken = slashAlpha;
    }

    const r = parseRgbChannel(channels[0]);
    const g = parseRgbChannel(channels[1]);
    const b = parseRgbChannel(channels[2]);
    const a = parseAlphaToken(alphaToken);
    if (r === null || g === null || b === null || a === null) return null;
    const rgba: RgbaColor = { r, g, b, a };
    return { rgba, hsva: rgbToHsv(r, g, b, a) };
  }

  // Functional hsl()/hsla()
  const hslMatch = raw.match(/^hsla?\(\s*(.+?)\s*\)$/i);
  if (hslMatch) {
    const body = hslMatch[1];
    let channels: string[];
    let alphaToken: string | undefined;

    if (body.includes(",")) {
      const parts = body.split(",").map((p) => p.trim());
      if (parts.length !== 3 && parts.length !== 4) return null;
      channels = parts.slice(0, 3);
      alphaToken = parts[3];
    } else {
      const [colorPart, slashAlpha, ...rest] = body.split("/").map((p) => p.trim());
      if (rest.length > 0) return null;
      channels = colorPart.split(/\s+/);
      if (channels.length !== 3) return null;
      alphaToken = slashAlpha;
    }

    const h = parseHueToken(channels[0]);
    const s = parsePercentToken(channels[1]);
    const l = parsePercentToken(channels[2]);
    const a = parseAlphaToken(alphaToken);
    if (h === null || s === null || l === null || a === null) return null;
    const rgba = hslToRgb(h, s, l, a);
    return { rgba, hsva: rgbToHsv(rgba.r, rgba.g, rgba.b, rgba.a) };
  }

  // Bare HSL triplet: e.g. "220 90% 56%" or "220 90% 56% / 0.5"
  const [tripletPart, slashAlpha, ...extra] = raw.split("/").map((p) => p.trim());
  if (extra.length === 0) {
    const parts = tripletPart.split(/\s+/);
    if (parts.length === 3) {
      const h = parseHueToken(parts[0]);
      const s = parsePercentToken(parts[1]);
      const l = parsePercentToken(parts[2]);
      const a = parseAlphaToken(slashAlpha);
      if (h !== null && s !== null && l !== null && a !== null) {
        const rgba = hslToRgb(h, s, l, a);
        return { rgba, hsva: rgbToHsv(rgba.r, rgba.g, rgba.b, rgba.a) };
      }
    }
  }

  return null;
}

/**
 * Formats an RGBA or HSVA color back to a canonical string:
 * - When `!allowOpacity` or `a >= 0.999` (or rounded alpha >= 1): lowercase `#rrggbb`.
 * - Otherwise: `rgba(r, g, b, alpha)` with at most 2 decimal places.
 */
export function formatColor(color: RgbaColor | HsvaColor, allowOpacity = true): string {
  const rgba: RgbaColor = "h" in color ? hsvToRgb(color.h, color.s, color.v, color.a) : color;
  const r = clamp(Math.round(rgba.r), 0, 255);
  const g = clamp(Math.round(rgba.g), 0, 255);
  const b = clamp(Math.round(rgba.b), 0, 255);
  const a = clamp(rgba.a, 0, 1);
  const roundedAlpha = Math.round(a * 100) / 100 || 0;

  if (!allowOpacity || a >= 0.999 || roundedAlpha >= 1) {
    return rgbToHex(r, g, b);
  }
  return `rgba(${r}, ${g}, ${b}, ${roundedAlpha})`;
}

/**
 * Returns a valid CSS color preview string for any parseable input (including bare HSL
 * triplets), or `null` when empty or unparseable.
 */
export function formatCssPreview(input: string, allowOpacity = true): string | null {
  const parsed = parseColor(input);
  if (!parsed) return null;
  return formatColor(parsed.rgba, allowOpacity);
}
