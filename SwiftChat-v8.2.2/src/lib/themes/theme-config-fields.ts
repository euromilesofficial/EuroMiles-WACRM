import { fontFamilyValue } from "@/lib/fonts/google-fonts";
import { isDesign, resolveDesign, type Design } from "@/lib/themes/design";

/**
 * The white-label fields that make up a *theme's* look — saved per-theme,
 * swapped wholesale on activation, and shared between the server (building
 * the row to insert/update, deriving CSS tokens) and the client (building
 * the editor form, picking which section a field belongs to).
 *
 * Deliberately excluded (stay on the workspace, never swapped by a theme):
 *   - custom_domain, custom_domain_verified — DNS-level, switching a theme
 *     must never touch a verified domain.
 *   - is_active, workspace_id, id, created_at, updated_at — bookkeeping.
 *   - custom_css, custom_js, remove_lovable_branding — advanced/unlisted
 *     escape hatches, not part of the themeable surface today.
 */
export const THEME_CONFIG_FIELDS = [
  "brand_name",
  "logo_url",
  "logo_dark_url",
  "favicon_url",
  "support_email",
  "support_url",
  "meta_title",
  "meta_description",
  "social_x",
  "social_instagram",
  "social_facebook",
  "social_tiktok",
  "social_threads",
  "social_youtube",
  "social_linkedin",
  "social_website",
  "primary_color",
  "secondary_color",
  "accent_color",
  "background_color",
  "foreground_color",
  "border_color",
  "sidebar_background",
  "sidebar_foreground",
  "sidebar_accent",
  "sidebar_border",
  "dashboard_background",
  "dashboard_accent",
  "font_family_sans",
  "font_family_heading",
  "font_family_mono",
  "font_size_base",
  "font_weight_sans",
  "font_weight_heading",
  "font_weight_mono",
  "icon_style",
  "icon_stroke_width",
  "border_radius",
  "default_color_mode",
  "dark_primary_color",
  "dark_background_color",
  "dark_accent_color",
  "dark_foreground_color",
  "dark_border_color",
  "dark_secondary_color",
  "header_background",
  "header_foreground",
  "header_border",
  "card_background",
  "dark_header_background",
  "dark_header_foreground",
  "dark_header_border",
  "dark_card_background",
  "dark_sidebar_background",
  "dark_sidebar_foreground",
  "dark_sidebar_accent",
  "dark_sidebar_border",
  "dark_dashboard_background",
  "dark_dashboard_accent",
  "login_background_url",
  "login_headline",
  "login_subheadline",
  "login_layout",
  "loader_url",
  "loader_style",
  "email_logo_url",
  "email_from_name",
  "email_primary_color",
  "email_header_color",
  "custom_email_footer",
] as const;

export type ThemeConfigField = (typeof THEME_CONFIG_FIELDS)[number];
/** Look columns, plus the v2 design document (see design.ts). */
export type ThemeConfig = Partial<Record<ThemeConfigField, string | number | null>> & {
  design?: Design | null;
};

/** Keep only the recognized theme fields from an arbitrary object. */
export function pickThemeConfig(input: Record<string, unknown> | null | undefined): ThemeConfig {
  const out: ThemeConfig = {};
  if (!input) return out;
  for (const field of THEME_CONFIG_FIELDS) {
    if (input[field] !== undefined) out[field] = input[field] as string | number | null;
  }
  if (input.design !== undefined) out.design = isDesign(input.design) ? input.design : null;
  return out;
}

/**
 * Brand vs Theme — the two Customization menus.
 *
 *   Brand  (/settings/brand)  who the workspace is: name, logos, favicon, support
 *          and SEO details, social links, the login page, the loader, and emails.
 *   Themes (/settings/themes) how the app looks: brand/accent colors, surface
 *          colors, typography, layout, and the default light/dark mode.
 *
 * Brand fields live only on the workspace's white-label row (saved by the
 * Brand page through upsertWhiteLabel). A theme carries only the look fields,
 * so activating, switching, or resetting a theme never touches the brand.
 * Older theme records may still hold brand fields; they are ignored.
 */
export const BRAND_CONFIG_FIELDS = [
  "brand_name",
  "logo_url",
  "logo_dark_url",
  "favicon_url",
  "support_email",
  "support_url",
  "meta_title",
  "meta_description",
  "social_x",
  "social_instagram",
  "social_facebook",
  "social_tiktok",
  "social_threads",
  "social_youtube",
  "social_linkedin",
  "social_website",
  "login_background_url",
  "login_headline",
  "login_subheadline",
  "login_layout",
  "loader_url",
  "loader_style",
  "email_logo_url",
  "email_from_name",
  "email_primary_color",
  "email_header_color",
  "custom_email_footer",
] as const satisfies readonly ThemeConfigField[];

/** The look fields: everything a theme owns. */
export const LOOK_CONFIG_FIELDS = THEME_CONFIG_FIELDS.filter(
  (field) => !(BRAND_CONFIG_FIELDS as readonly string[]).includes(field),
);

/** Keep only the look fields of a theme config. */
export function pickLookConfig(input: Record<string, unknown> | null | undefined): ThemeConfig {
  const out: ThemeConfig = {};
  if (!input) return out;
  for (const field of LOOK_CONFIG_FIELDS) {
    if (input[field] !== undefined) out[field] = input[field] as string | number | null;
  }
  if (input.design !== undefined) out.design = isDesign(input.design) ? input.design : null;
  return out;
}

/** Keep only the brand fields of a theme config. */
export function pickBrandConfig(input: ThemeConfig | null | undefined): ThemeConfig {
  const out: ThemeConfig = {};
  if (!input) return out;
  for (const field of BRAND_CONFIG_FIELDS) {
    if (input[field] !== undefined) out[field] = input[field];
  }
  return out;
}

/** CSS token → look field, the reverse of deriveThemeTokens' color map. Used to
 * install a token-only marketplace theme as an editable theme config. */
const TOKEN_FIELDS: Record<string, ThemeConfigField> = {
  "--primary": "primary_color",
  "--secondary": "secondary_color",
  "--accent": "accent_color",
  "--background": "background_color",
  "--foreground": "foreground_color",
  "--border": "border_color",
  "--sidebar": "sidebar_background",
  "--sidebar-background": "sidebar_background",
  "--sidebar-foreground": "sidebar_foreground",
  "--sidebar-accent": "sidebar_accent",
  "--sidebar-border": "sidebar_border",
  "--dashboard-background": "dashboard_background",
  "--dashboard-accent": "dashboard_accent",
  "--radius": "border_radius",
  "--card": "card_background",
  "--header-background": "header_background",
  "--header-foreground": "header_foreground",
  "--header-border": "header_border",
  "--font-size-base": "font_size_base",
};

export function configFromTokens(tokens: Record<string, string> | null | undefined): ThemeConfig {
  const out: ThemeConfig = {};
  for (const [key, value] of Object.entries(tokens ?? {})) {
    const field = TOKEN_FIELDS[key.startsWith("--") ? key : `--${key}`];
    if (field && typeof value === "string" && value.trim()) out[field] = value.trim();
  }
  return out;
}

const FONT_WEIGHT_FIELDS: Record<string, string> = {
  font_weight_sans: "--font-weight-sans",
  font_weight_heading: "--font-weight-heading",
  font_weight_mono: "--font-weight-mono",
};

/**
 * Derive the exportable/installable CSS token dict from a theme config —
 * mirrors the field → CSS var mapping ThemeApplier.tsx uses at render time,
 * so a theme's `tokens` (used for preview swatches and export) always
 * matches what activating it will actually look like.
 */
export function deriveThemeTokens(config: ThemeConfig): Record<string, string> {
  const tokens: Record<string, string> = {};
  const colorFields: [ThemeConfigField, string][] = [
    ["primary_color", "--primary"],
    ["secondary_color", "--secondary"],
    ["accent_color", "--accent"],
    ["background_color", "--background"],
    ["foreground_color", "--foreground"],
    ["border_color", "--border"],
    ["sidebar_background", "--sidebar"],
    ["sidebar_foreground", "--sidebar-foreground"],
    ["sidebar_accent", "--sidebar-accent"],
    ["sidebar_border", "--sidebar-border"],
    ["dashboard_background", "--dashboard-background"],
    ["dashboard_accent", "--dashboard-accent"],
    ["border_radius", "--radius"],
  ];
  for (const [field, cssVar] of colorFields) {
    const value = config[field];
    if (typeof value === "string" && value) tokens[cssVar] = value;
  }
  if (config.icon_stroke_width != null) tokens["--icon-stroke"] = String(config.icon_stroke_width);
  for (const [field, cssVar] of Object.entries(FONT_WEIGHT_FIELDS)) {
    const value = config[field as ThemeConfigField];
    if (typeof value === "string" && value) tokens[cssVar] = value;
  }
  if (typeof config.font_family_sans === "string" && config.font_family_sans) {
    tokens["--font-sans"] = fontFamilyValue(config.font_family_sans);
  }
  if (typeof config.font_family_heading === "string" && config.font_family_heading) {
    tokens["--font-heading"] = fontFamilyValue(config.font_family_heading);
  }
  if (typeof config.font_family_mono === "string" && config.font_family_mono) {
    tokens["--font-mono"] = fontFamilyValue(config.font_family_mono);
  }
  if (typeof config.font_size_base === "string" && config.font_size_base) {
    tokens["--font-size-base"] = config.font_size_base;
  }
  // v2 design colours win, so theme cards show the colours the theme uses.
  const c = resolveDesign(config.design, "light").colors ?? {};
  const designColors: [unknown, string][] = [
    [c.primary, "--primary"],
    [c.secondary, "--secondary"],
    [c.accent, "--accent"],
    [c.background, "--background"],
    [c.text, "--foreground"],
    [c.border, "--border"],
  ];
  for (const [value, cssVar] of designColors) {
    if (typeof value === "string" && value.trim()) tokens[cssVar] = value.trim();
  }
  return tokens;
}
