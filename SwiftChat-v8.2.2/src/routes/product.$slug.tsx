import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { MarketingShell } from "@/components/app/marketing-shell";
import { MarketingDetailPage } from "@/components/marketing/marketing-detail-page";
import { Button } from "@/components/ui/button";
import { BRAND_NAME } from "@/lib/branding/brand";
import {
  localizeMarketingPage,
  useMarketingPagesOverrides,
  useMarketingPageTranslator,
  useResolvedMarketingPage,
} from "@/lib/marketing/pages/cms";
import { PRODUCT_PAGES_BY_SLUG } from "@/lib/marketing/pages/product-pages";
import { resolveRelatedMarketingLinks } from "@/lib/marketing/pages/registry";
import type { MarketingPageDefinition } from "@/lib/marketing/pages/types";

type ProductDetailSearch = {
  preview?: "1";
};

export const Route = createFileRoute("/product/$slug")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): ProductDetailSearch => ({
    preview: search.preview === "1" || search.preview === 1 ? "1" : undefined,
  }),
  head: ({ params }) => {
    const page = PRODUCT_PAGES_BY_SLUG[params.slug];
    if (!page) {
      return {
        meta: [
          { title: `Product page not found — ${BRAND_NAME}` },
          {
            name: "description",
            content: "The requested product page could not be found.",
          },
        ],
      };
    }

    return {
      meta: [
        { title: page.metaTitle },
        { name: "description", content: page.metaDescription },
        { property: "og:title", content: page.metaTitle },
        { property: "og:description", content: page.metaDescription },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
    };
  },
  component: ProductDetailRoute,
});

function ProductDetailView({
  basePage,
  isPreview,
}: {
  basePage: MarketingPageDefinition;
  isPreview: boolean;
}) {
  const resolvedPage = useResolvedMarketingPage(basePage);
  const { data: overrides } = useMarketingPagesOverrides();
  const tr = useMarketingPageTranslator();

  const relatedPages = resolveRelatedMarketingLinks(
    resolvedPage.relatedSlugs,
    resolvedPage.category,
    overrides,
    {
      includeDrafts: isPreview,
      localize: (item) => localizeMarketingPage(item, tr),
    },
  );

  return (
    <MarketingDetailPage page={resolvedPage} relatedPages={relatedPages} isPreview={isPreview} />
  );
}

function ProductDetailRoute() {
  const { t } = useTranslation("public");
  const { slug } = Route.useParams();
  const search = Route.useSearch();
  const basePage = PRODUCT_PAGES_BY_SLUG[slug];

  if (!basePage) {
    return (
      <MarketingShell>
        <section className="flex items-center justify-center px-4 py-20 sm:py-28">
          <div className="w-full max-w-xl rounded-xl border border-border bg-card p-8 text-center shadow-none sm:p-10">
            <span className="inline-flex items-center rounded-full border border-border bg-background px-3 py-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t("marketingUi.notFoundBadge", { defaultValue: "404" })}
            </span>
            <h1 className="mt-4 font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              {t("marketingUi.productNotFoundTitle", { defaultValue: "Product page not found" })}
            </h1>
            <p className="mt-3 text-base leading-relaxed text-muted-foreground">
              {t("marketingUi.productNotFoundBody", {
                defaultValue:
                  "The product page you requested does not exist or its URL has changed. Browse all six core product systems or return to the homepage.",
              })}
            </p>
            <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button asChild variant="primary" size="lg">
                <Link to="/product">
                  {t("marketingUi.viewAllProduct", { defaultValue: "View all product systems" })}{" "}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link to="/">{t("marketingUi.backToHome", { defaultValue: "Back to home" })}</Link>
              </Button>
            </div>
          </div>
        </section>
      </MarketingShell>
    );
  }

  return <ProductDetailView basePage={basePage} isPreview={search.preview === "1"} />;
}
