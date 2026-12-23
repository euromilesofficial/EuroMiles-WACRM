/**
 * Shared types for marketing detail pages (/features/*, /product/*, /solutions/*)
 * and their Super Admin CMS overrides stored in public.settings (key='marketing_pages').
 */

export const MARKETING_PAGE_CATEGORIES = ["features", "product", "solutions"] as const;
export type MarketingPageCategory = (typeof MARKETING_PAGE_CATEGORIES)[number];

export const MARKETING_PAGE_STATUSES = ["published", "draft"] as const;
export type MarketingPageStatus = (typeof MARKETING_PAGE_STATUSES)[number];

export const MARKETING_ICON_KEYS = [
  "inbox",
  "bot",
  "workflow",
  "megaphone",
  "trending-up",
  "life-buoy",
  "calendar-clock",
  "plug",
  "messages-square",
  "git-branch",
  "users",
  "layers",
  "building-2",
  "shield-check",
  "shopping-cart",
  "heart-pulse",
  "graduation-cap",
  "plane",
  "sparkles",
  "zap",
  "bar-chart-3",
  "lock",
  "globe",
  "check-circle",
  "clock",
  "file-text",
  "database",
  "webhook",
] as const;
export type MarketingIconKey = (typeof MARKETING_ICON_KEYS)[number];

export type MarketingMetricItem = {
  value: string;
  label: string;
  note?: string;
};

export type MarketingCapabilityItem = {
  icon: MarketingIconKey;
  title: string;
  description: string;
  bullets?: string[];
};

export type MarketingWorkflowStep = {
  step?: string;
  title: string;
  description: string;
};

export type MarketingFaqItem = {
  question: string;
  answer: string;
};

export type MarketingRelatedLink = {
  category: MarketingPageCategory;
  slug: string;
  title: string;
  description: string;
  icon?: MarketingIconKey;
};

export type MarketingPageDefinition = {
  slug: string;
  category: MarketingPageCategory;
  navLabel: string;
  navDescription: string;
  status: MarketingPageStatus;
  showInMegaNav: boolean;
  metaTitle: string;
  metaDescription: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  heroImage?: string;
  primaryCtaLabel: string;
  primaryCtaHref: string;
  secondaryCtaLabel?: string;
  secondaryCtaHref?: string;
  metrics: MarketingMetricItem[];
  capabilitiesTitle: string;
  capabilitiesSubtitle: string;
  capabilities: MarketingCapabilityItem[];
  workflowTitle: string;
  workflowSubtitle: string;
  workflowSteps: MarketingWorkflowStep[];
  outcomesTitle: string;
  outcomes: string[];
  faqs: MarketingFaqItem[];
  relatedSlugs: string[];
  ctaTitle: string;
  ctaSubtitle: string;
  ctaButtonLabel: string;
  ctaButtonHref: string;
};

export type MarketingPageOverride = {
  status?: MarketingPageStatus;
  showInMegaNav?: boolean;
  navLabel?: string;
  navDescription?: string;
  metaTitle?: string;
  metaDescription?: string;
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  heroImage?: string;
  primaryCtaLabel?: string;
  primaryCtaHref?: string;
  secondaryCtaLabel?: string;
  secondaryCtaHref?: string;
  metrics?: MarketingMetricItem[];
  capabilitiesTitle?: string;
  capabilitiesSubtitle?: string;
  capabilities?: MarketingCapabilityItem[];
  workflowTitle?: string;
  workflowSubtitle?: string;
  workflowSteps?: MarketingWorkflowStep[];
  outcomesTitle?: string;
  outcomes?: string[];
  faqs?: MarketingFaqItem[];
  ctaTitle?: string;
  ctaSubtitle?: string;
  ctaButtonLabel?: string;
  ctaButtonHref?: string;
};

/**
 * Overrides keyed by `${category}/${slug}` (e.g. `"features/unified-inbox"`).
 */
export type MarketingPagesOverridesMap = Record<string, MarketingPageOverride>;
