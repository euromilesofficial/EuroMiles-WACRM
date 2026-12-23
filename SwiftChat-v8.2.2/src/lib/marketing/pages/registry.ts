import { getMarketingPageKey, mergeMarketingPage } from "./cms";
import { FEATURES_PAGES } from "./features-pages";
import { PRODUCT_PAGES } from "./product-pages";
import { SOLUTIONS_PAGES } from "./solutions-pages";
import type {
  MarketingPageCategory,
  MarketingPageDefinition,
  MarketingPagesOverridesMap,
  MarketingRelatedLink,
} from "./types";

export const ALL_MARKETING_PAGES: MarketingPageDefinition[] = [
  ...FEATURES_PAGES,
  ...PRODUCT_PAGES,
  ...SOLUTIONS_PAGES,
];

export const MARKETING_PAGE_BY_KEY: Record<string, MarketingPageDefinition> = Object.fromEntries(
  ALL_MARKETING_PAGES.map((page) => [getMarketingPageKey(page.category, page.slug), page]),
);

export function getMarketingPageByCategoryAndSlug(
  category: MarketingPageCategory,
  slug: string,
): MarketingPageDefinition | undefined {
  return MARKETING_PAGE_BY_KEY[getMarketingPageKey(category, slug)];
}

/**
 * Resolves `relatedSlugs` into `MarketingRelatedLink` entries, supporting both bare slugs
 * in the current category (`"ai-chatbots"`) and cross-category references (`"product/crm-pipeline"`).
 */
export function resolveRelatedMarketingLinks(
  relatedSlugs: string[],
  category: MarketingPageCategory,
  overrides?: MarketingPagesOverridesMap,
  options?: {
    includeDrafts?: boolean;
    localize?: (base: MarketingPageDefinition) => MarketingPageDefinition;
  },
): MarketingRelatedLink[] {
  const seen = new Set<string>();
  const links: MarketingRelatedLink[] = [];

  for (const ref of relatedSlugs) {
    const trimmed = ref.trim();
    if (!trimmed) continue;

    const key = trimmed.includes("/") ? trimmed : `${category}/${trimmed}`;
    if (seen.has(key)) continue;

    const base = MARKETING_PAGE_BY_KEY[key];
    if (!base) continue;

    seen.add(key);
    const localized = options?.localize ? options.localize(base) : base;
    const merged = mergeMarketingPage(localized, overrides?.[key]);
    if (!options?.includeDrafts && merged.status === "draft") continue;

    links.push({
      category: merged.category,
      slug: merged.slug,
      title: merged.navLabel || merged.title,
      description: merged.navDescription,
      icon: merged.capabilities[0]?.icon ?? "sparkles",
    });
  }

  return links;
}
