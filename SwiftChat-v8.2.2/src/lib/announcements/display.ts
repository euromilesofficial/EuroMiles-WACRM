/**
 * How a platform announcement looks in the tenant app.
 *
 * Super Admin → Announcements → "Display" sets these per announcement. They
 * are stored inside the row's `translations` jsonb under the reserved key
 * `_display` (language codes never start with "_"), so no schema change is
 * needed and older rows simply use the defaults.
 */
import type { Translations } from "@/lib/i18n/languages";

export type AnnouncementPlacement = "banner" | "popup" | "card";
export type AnnouncementAppearance = "soft" | "solid";
export type AnnouncementPages = "all" | "dashboard";
export type AnnouncementCtaStyle = "link" | "button" | "pill";
export const ANNOUNCEMENT_ICON_NAMES = [
  "auto",
  "megaphone",
  "sparkles",
  "bell",
  "gift",
  "tag",
  "info",
  "alert",
  "wrench",
  "check",
  "rocket",
  "shield",
] as const;
export type AnnouncementIconName = (typeof ANNOUNCEMENT_ICON_NAMES)[number];

export type AnnouncementDisplay = {
  /** banner = bar under the header; popup = centred dialog; card = floating card bottom-right. */
  placement: AnnouncementPlacement;
  /** soft = tinted background; solid = filled with the severity colour. */
  appearance: AnnouncementAppearance;
  dismissible: boolean;
  showIcon: boolean;
  /** Optional custom icon; "auto" picks based on kind/severity. */
  icon: AnnouncementIconName;
  /** How the CTA renders: inline link, solid button, or pill button. */
  ctaStyle: AnnouncementCtaStyle;
  /** Where it appears: every page, or only the dashboard. */
  pages: AnnouncementPages;
};

export const DEFAULT_ANNOUNCEMENT_DISPLAY: AnnouncementDisplay = {
  placement: "banner",
  appearance: "soft",
  dismissible: true,
  showIcon: true,
  icon: "auto",
  ctaStyle: "link",
  pages: "all",
};

export const DISPLAY_KEY = "_display";

const PLACEMENTS: AnnouncementPlacement[] = ["banner", "popup", "card"];
const APPEARANCES: AnnouncementAppearance[] = ["soft", "solid"];
const PAGES: AnnouncementPages[] = ["all", "dashboard"];
const CTA_STYLES: AnnouncementCtaStyle[] = ["link", "button", "pill"];

/** Display settings stored on a row, with defaults for anything missing or invalid. */
export function readAnnouncementDisplay(
  translations: Record<string, unknown> | null | undefined,
): AnnouncementDisplay {
  const raw = (translations?.[DISPLAY_KEY] ?? {}) as Partial<
    Record<keyof AnnouncementDisplay, unknown>
  >;
  const d = DEFAULT_ANNOUNCEMENT_DISPLAY;
  return {
    placement: PLACEMENTS.includes(raw.placement as AnnouncementPlacement)
      ? (raw.placement as AnnouncementPlacement)
      : d.placement,
    appearance: APPEARANCES.includes(raw.appearance as AnnouncementAppearance)
      ? (raw.appearance as AnnouncementAppearance)
      : d.appearance,
    dismissible: typeof raw.dismissible === "boolean" ? raw.dismissible : d.dismissible,
    showIcon: typeof raw.showIcon === "boolean" ? raw.showIcon : d.showIcon,
    icon: (ANNOUNCEMENT_ICON_NAMES as readonly string[]).includes(raw.icon as string)
      ? (raw.icon as AnnouncementIconName)
      : d.icon,
    ctaStyle: CTA_STYLES.includes(raw.ctaStyle as AnnouncementCtaStyle)
      ? (raw.ctaStyle as AnnouncementCtaStyle)
      : d.ctaStyle,
    pages: PAGES.includes(raw.pages as AnnouncementPages)
      ? (raw.pages as AnnouncementPages)
      : d.pages,
  };
}

/** The row's translations with new display settings merged in. */
export function withAnnouncementDisplay(
  translations: Translations | null | undefined,
  display: AnnouncementDisplay,
): Translations {
  return { ...(translations ?? {}), [DISPLAY_KEY]: display } as Translations;
}

/** Language codes only (drops reserved keys such as `_display`). */
export function translationLanguages(
  translations: Record<string, unknown> | null | undefined,
): string[] {
  return Object.keys(translations ?? {}).filter((k) => !k.startsWith("_"));
}
