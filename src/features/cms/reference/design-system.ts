/**
 * Site-wide design system / style guide — the "change it in one place,
 * every page follows" panel asked for in the research-backed enterprise
 * gap list. Grounded in the base app's OWN already-documented token
 * system (`docs/architecture/COLOR_SYSTEM.md`, extracted from the
 * portal earlier: 7 palette families — primary, accent, neutral, success,
 * warning, danger, info — each with 11 shades, plus semantic tokens like
 * `--background`, `--surface`, `--border`). This is NOT a new design
 * system invented for the CMS — it's a per-workspace override layer on
 * top of the one the app already has, so a CMS "brand" change and an
 * admin "white-label" change are the same underlying mechanism.
 */

export type CmsDesignTokens = {
  /** Workspace's brand palette override — same 7-family shape as the base app's token system. */
  colors: {
    primary: string; // base hex for the primary-500 shade; the app's existing palette generator derives the other 10 shades
    accent: string;
    neutral: string;
    success?: string;
    warning?: string;
    danger?: string;
    info?: string;
  };
  typography: {
    headingFont: string; // Google Font family name, loaded via the builder's existing `loadGoogleFont` helper (confirmed present: `page-builder/reusable/typography.jsx`)
    bodyFont: string;
    /** A small, fixed type scale — not arbitrary per-element sizing, so headings stay consistent site-wide. */
    scale: { h1: string; h2: string; h3: string; body: string; small: string };
  };
  spacing: {
    /** Base spacing unit in px; section/column padding presets are multiples of this. */
    unit: number;
  };
  radius: {
    /** Applies to buttons, cards, images uniformly unless a block explicitly overrides it. */
    default: "none" | "sm" | "md" | "lg" | "full";
  };
};

export const DEFAULT_DESIGN_TOKENS: CmsDesignTokens = {
  colors: { primary: "#2563eb", accent: "#0ea5e9", neutral: "#64748b" },
  typography: {
    headingFont: "Inter",
    bodyFont: "Inter",
    scale: { h1: "48px", h2: "32px", h3: "24px", body: "16px", small: "14px" },
  },
  spacing: { unit: 8 },
  radius: { default: "md" },
};

/**
 * One workspace-level settings row, following the base app's existing
 * `settings` table pattern (`scope`, `key`, `value` — confirmed from the
 * base product's Super Admin → Settings model) rather than a new table:
 *   scope = 'workspace', key = 'cms_design_tokens', value = CmsDesignTokens (jsonb)
 */
export type CmsDesignTokensSettingRow = {
  scope: "workspace";
  key: "cms_design_tokens";
  value: CmsDesignTokens;
};
