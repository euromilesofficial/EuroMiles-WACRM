/**
 * Theme look → CSS custom properties. Shared by ThemeApplier (the live theme)
 * and the Themes editor's live preview, so a preview always matches what
 * activating the theme will show.
 *
 * Light/dark resolution rules are documented on buildLookTokens.
 */
import { DEFAULT_ACCENT, accentForeground, isValidAccent } from "@/lib/themes/accent-color";
import { fontFamilyValue } from "@/lib/fonts/google-fonts";

type LookConfig = Record<string, unknown>;

export function cssColor(value: string): string {
  const trimmed = value.trim();
  return /^\d{1,3}(?:\.\d+)?\s+\d{1,3}%\s+\d{1,3}%$/.test(trimmed) ? `hsl(${trimmed})` : trimmed;
}

/** Near-black or white, whichever reads on `color`; null for non-hex input. */
export function readableTextOn(color: string): string | null {
  const hex = color.trim().match(/^#([0-9a-f]{6}|[0-9a-f]{3})$/i)?.[1];
  if (!hex) return null;
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
  const rgb = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
  const luminance = rgb
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  return luminance > 0.179 ? "#111827" : "#ffffff";
}

function str(c: LookConfig, key: string): string {
  const v = c[key];
  if (typeof v === "number") return String(v);
  return typeof v === "string" ? v.trim() : "";
}

/**
 * Tokens for a theme look. `includeAccent: false` leaves `--accent` to the
 * caller (ThemeApplier routes it through the tenant-accent preview).
 *
 * Every colour resolves the same way: in dark mode the `dark_*` field wins;
 * a light value only carries into dark mode for brand colours (primary,
 * accent, dashboard accent) or when it is itself dark (sidebar, header).
 * Page surfaces (background, text, border, secondary, cards, dashboard
 * background) never carry a light value into dark mode.
 */
export function buildLookTokens(
  c: LookConfig,
  { dark, includeAccent = true }: { dark: boolean; includeAccent?: boolean },
): Record<string, string> {
  const tokens: Record<string, string> = {};
  const isDarkColor = (v: string) => readableTextOn(v) === "#ffffff";
  /** Light field, or in dark mode its dark_* twin (falling back per `carry`). */
  const pick = (field: string, darkField: string, carry: "always" | "if-dark" | "never") => {
    if (!dark) return str(c, field);
    const d = str(c, darkField);
    if (d) return d;
    const light = str(c, field);
    if (!light || carry === "never") return "";
    return carry === "always" || isDarkColor(light) ? light : "";
  };
  const put = (cssVar: string, value: string) => {
    if (value) tokens[cssVar] = cssColor(value);
  };
  /** Colour plus a readable text colour on it, unless one is given. */
  const surface = (bgVar: string, fgVar: string, bg: string, fg: string) => {
    put(bgVar, bg);
    if (fg) put(fgVar, fg);
    else if (bg) {
      const readable = readableTextOn(bg);
      if (readable) tokens[fgVar] = readable;
    }
  };

  // Brand colours.
  const primary = pick("primary_color", "dark_primary_color", "always");
  if (primary) {
    tokens["--primary"] = cssColor(primary);
    tokens["--brand-primary"] = cssColor(primary);
    if (isValidAccent(primary)) tokens["--primary-foreground"] = accentForeground(primary);
  }
  if (includeAccent) {
    const accent = pick("accent_color", "dark_accent_color", "always");
    const fgOverride =
      accent && accent.toLowerCase() === DEFAULT_ACCENT.toLowerCase() ? "#ffffff" : "";
    surface("--accent", "--accent-foreground", accent, fgOverride);
  }

  // Page surfaces.
  surface(
    "--background",
    "--foreground",
    pick("background_color", "dark_background_color", "never"),
    pick("foreground_color", "dark_foreground_color", "never"),
  );
  put("--border", pick("border_color", "dark_border_color", "never"));
  surface(
    "--secondary",
    "--secondary-foreground",
    pick("secondary_color", "dark_secondary_color", "never"),
    "",
  );
  surface(
    "--card",
    "--card-foreground",
    pick("card_background", "dark_card_background", "never"),
    "",
  );

  // Sidebar.
  const sidebarBg = pick("sidebar_background", "dark_sidebar_background", "if-dark");
  const sidebarFg =
    sidebarBg || !dark ? pick("sidebar_foreground", "dark_sidebar_foreground", "if-dark") : "";
  const sidebarAccent =
    sidebarBg || !dark ? pick("sidebar_accent", "dark_sidebar_accent", "if-dark") : "";
  surface("--sidebar", "--sidebar-foreground", sidebarBg, sidebarFg);
  const sidebarBorder = pick("sidebar_border", "dark_sidebar_border", "if-dark");
  if (sidebarBorder) put("--sidebar-border", sidebarBorder);
  else if (sidebarBg && sidebarFg) {
    tokens["--sidebar-border"] =
      `color-mix(in srgb, ${cssColor(sidebarFg)} 15%, ${cssColor(sidebarBg)})`;
  }
  if (sidebarAccent) {
    put("--sidebar-accent", sidebarAccent);
    tokens["--sidebar-accent-foreground"] =
      readableTextOn(sidebarAccent) ?? (sidebarFg ? cssColor(sidebarFg) : "#ffffff");
  } else if (sidebarFg || sidebarBg) {
    tokens["--sidebar-accent-foreground"] = sidebarFg
      ? cssColor(sidebarFg)
      : (readableTextOn(sidebarBg) ?? "#ffffff");
  }

  // Main header (top bar).
  surface(
    "--header-background",
    "--header-foreground",
    pick("header_background", "dark_header_background", "if-dark"),
    pick("header_foreground", "dark_header_foreground", "if-dark"),
  );
  put("--header-border", pick("header_border", "dark_header_border", "never"));

  // Dashboard.
  put("--dashboard-background", pick("dashboard_background", "dark_dashboard_background", "never"));
  put("--dashboard-accent", pick("dashboard_accent", "dark_dashboard_accent", "always"));

  // Typography.
  const sans = str(c, "font_family_sans");
  if (sans) {
    const value = fontFamilyValue(sans);
    tokens["--font-sans"] = value;
    tokens["--font-body"] = value;
    const w = str(c, "font_weight_sans");
    if (w) {
      tokens["--font-weight-sans"] = w;
      tokens["--font-weight-regular"] = w;
      tokens["--font-weight-normal"] = w;
    }
  }
  const heading = str(c, "font_family_heading");
  if (heading) {
    const value = fontFamilyValue(heading);
    tokens["--font-heading"] = value;
    tokens["--font-display"] = value;
    const w = str(c, "font_weight_heading");
    if (w) {
      tokens["--font-weight-heading"] = w;
      tokens["--font-weight-semibold"] = w;
    }
  }
  const mono = str(c, "font_family_mono");
  if (mono) {
    tokens["--font-mono"] = fontFamilyValue(mono);
    const w = str(c, "font_weight_mono");
    if (w) tokens["--font-weight-mono"] = w;
  }
  const size = str(c, "font_size_base");
  if (size) tokens["--font-size-base"] = size;

  // Shape.
  const radius = str(c, "border_radius");
  if (radius) tokens["--radius"] = radius;
  if (c.icon_stroke_width != null && c.icon_stroke_width !== "") {
    tokens["--icon-stroke"] = String(c.icon_stroke_width);
  }
  return tokens;
}

/** Font families a look uses, for loading from Google Fonts. */
export function lookFontFamilies(c: LookConfig): string[] {
  return ["font_family_sans", "font_family_heading", "font_family_mono"]
    .map((k) => str(c, k))
    .filter(Boolean);
}
