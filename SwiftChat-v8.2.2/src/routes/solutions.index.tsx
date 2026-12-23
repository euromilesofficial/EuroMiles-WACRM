import { useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check, ChevronRight, Eye } from "lucide-react";
import { useTranslation } from "react-i18next";
import { MarketingShell } from "@/components/app/marketing-shell";
import { MarketingIconGlyph } from "@/components/marketing/marketing-icon";
import { Button } from "@/components/ui/button";
import { DotPattern } from "@/components/ui/dot-pattern";
import { ctaAttrs } from "@/lib/analytics/events";
import { BRAND_NAME } from "@/lib/branding/brand";
import {
  getMarketingPageKey,
  localizeMarketingPage,
  mergeMarketingPage,
  useMarketingPagesOverrides,
  useMarketingPageTranslator,
} from "@/lib/marketing/pages/cms";
import {
  SOLUTIONS_ICON_BY_SLUG,
  SOLUTIONS_INDUSTRY_SLUGS,
  SOLUTIONS_PAGES_BY_SLUG,
  SOLUTIONS_ROLE_SLUGS,
} from "@/lib/marketing/pages/solutions-pages";
import type { MarketingPageDefinition } from "@/lib/marketing/pages/types";

type SolutionsIndexSearch = {
  preview?: "1";
};

export const Route = createFileRoute("/solutions/")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): SolutionsIndexSearch => ({
    preview: search.preview === "1" || search.preview === 1 ? "1" : undefined,
  }),
  head: () => ({
    meta: [
      { title: `Solutions — ${BRAND_NAME}` },
      {
        name: "description",
        content:
          "Explore SwiftChat workflows by team role (Roles & Access, Sales, Marketing, Multi-Workspace Ops) and industry (E-commerce, Healthcare, Real Estate & Education, Travel & Hospitality).",
      },
      { property: "og:title", content: `Solutions — ${BRAND_NAME}` },
      {
        property: "og:description",
        content:
          "Role-specific permissions and industry playbooks for messaging, CRM, bookings, broadcasts, and Helpdesk SLAs.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SolutionsIndexRoute,
});

function SolutionGroupSection({
  eyebrow,
  title,
  subtitle,
  pages,
  isPreview,
  startIndex,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  pages: MarketingPageDefinition[];
  isPreview: boolean;
  startIndex: number;
}) {
  const { t } = useTranslation("public");
  if (pages.length === 0) return null;

  return (
    <div>
      <div className="max-w-2xl">
        <span className="text-marketing-eyebrow">{eyebrow}</span>
        <h2 className="font-display mt-3 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {title}
        </h2>
        <p className="mt-2 text-base text-muted-foreground">{subtitle}</p>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
        {pages.map((page, idx) => {
          const iconKey = SOLUTIONS_ICON_BY_SLUG[page.slug] ?? page.capabilities[0]?.icon;
          const highlightCaps = page.capabilities.slice(0, 3);

          return (
            <article
              key={page.slug}
              className="surface-marketing-card-interactive group flex flex-col overflow-hidden bg-card shadow-none"
            >
              {page.heroImage && (
                <Link
                  to="/solutions/$slug"
                  params={{ slug: page.slug }}
                  search={isPreview ? { preview: "1" } : {}}
                  className="block aspect-[16/10] w-full overflow-hidden border-b border-border bg-muted"
                  tabIndex={-1}
                  aria-hidden="true"
                >
                  <img
                    src={page.heroImage}
                    alt={page.navLabel || page.title}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                </Link>
              )}

              <div className="flex flex-1 flex-col p-6">
                <div className="flex items-center justify-between gap-3">
                  <div className="chip-marketing-icon rounded-lg">
                    <MarketingIconGlyph icon={iconKey} className="size-4" />
                  </div>
                  <div className="flex items-center gap-2">
                    {isPreview && page.status === "draft" && (
                      <span className="inline-flex items-center rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                        {t("marketingUi.draftBadge", { defaultValue: "Draft" })}
                      </span>
                    )}
                    <span className="font-mono text-xs font-medium text-muted-foreground/80">
                      {String(startIndex + idx + 1).padStart(2, "0")}
                    </span>
                  </div>
                </div>

                <h3 className="text-marketing-card-title mt-5">
                  <Link
                    to="/solutions/$slug"
                    params={{ slug: page.slug }}
                    search={isPreview ? { preview: "1" } : {}}
                    className="transition-colors hover:text-primary dark:hover:text-accent-readable"
                  >
                    {page.navLabel || page.title}
                  </Link>
                </h3>

                <p className="text-marketing-card-body mt-2">{page.navDescription}</p>

                {highlightCaps.length > 0 && (
                  <ul className="mt-5 space-y-2 border-t border-border/70 pt-4 text-sm text-muted-foreground">
                    {highlightCaps.map((cap) => (
                      <li key={cap.title} className="flex items-start gap-2">
                        <Check
                          className="mt-0.5 size-4 shrink-0 text-primary dark:text-accent-readable"
                          aria-hidden="true"
                        />
                        <span>{cap.title}</span>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-auto pt-6">
                  <Link
                    to="/solutions/$slug"
                    params={{ slug: page.slug }}
                    search={isPreview ? { preview: "1" } : {}}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary transition-colors hover:text-primary/80 dark:text-accent-readable"
                    {...ctaAttrs(`solutions-card-${page.slug}`, "solutions-index")}
                  >
                    {t("marketingUi.exploreSolution", {
                      defaultValue: "Explore {{name}}",
                      name: page.navLabel || page.title,
                    })}
                    <ArrowRight
                      className="size-4 transition-transform duration-150 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </Link>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

function SolutionsIndexRoute() {
  const { t } = useTranslation("public");
  const tr = useMarketingPageTranslator();
  const search = Route.useSearch();
  const isPreview = search.preview === "1";
  const { data: overrides } = useMarketingPagesOverrides();

  const { rolePages, industryPages } = useMemo(() => {
    const resolveGroup = (slugs: readonly string[]) =>
      slugs
        .map((slug) => SOLUTIONS_PAGES_BY_SLUG[slug])
        .filter((page): page is MarketingPageDefinition => Boolean(page))
        .map((page) =>
          mergeMarketingPage(
            localizeMarketingPage(page, tr),
            overrides?.[getMarketingPageKey(page.category, page.slug)],
          ),
        )
        .filter((page) => isPreview || page.status !== "draft");

    return {
      rolePages: resolveGroup(SOLUTIONS_ROLE_SLUGS),
      industryPages: resolveGroup(SOLUTIONS_INDUSTRY_SLUGS),
    };
  }, [overrides, isPreview, tr]);

  const totalVisible = rolePages.length + industryPages.length;

  return (
    <MarketingShell>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border bg-surface/60 dark:bg-surface/40">
        <div className="container-marketing py-12 sm:py-16 lg:py-20">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <nav
              aria-label={t("marketingUi.breadcrumb", { defaultValue: "Breadcrumb" })}
              className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground"
            >
              <Link to="/" className="transition-colors hover:text-foreground">
                {t("marketingUi.home", { defaultValue: "Home" })}
              </Link>
              <ChevronRight className="size-3.5 shrink-0 opacity-60" aria-hidden="true" />
              <span className="font-medium text-foreground">
                {t("marketingUi.solutions", { defaultValue: "Solutions" })}
              </span>
            </nav>

            {isPreview && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-700 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-300">
                <Eye className="size-3.5" aria-hidden="true" />
                {t("marketingUi.draftPreview", { defaultValue: "Draft Preview" })}
              </span>
            )}
          </div>

          <div className="mt-8 grid items-end gap-8 lg:grid-cols-[1.25fr_0.75fr]">
            <div className="max-w-2xl">
              <span className="text-marketing-eyebrow">
                {t("marketingUi.solutionsOverviewEyebrow", { defaultValue: "Solutions Overview" })}
              </span>
              <h1 className="text-marketing-title mt-4">
                {t("marketingUi.solutionsIndexTitle", {
                  defaultValue: "Role-based workflows and industry playbooks",
                })}
              </h1>
              <p className="text-marketing-lede mt-4 max-w-2xl text-base sm:text-lg">
                {t("marketingUi.solutionsIndexSubtitle", {
                  defaultValue:
                    "Configure {{brandName}} around your team permissions, revenue goals, and industry communication flows—from e-commerce catalogs to clinic reminders.",
                  brandName: BRAND_NAME,
                })}
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row lg:justify-end">
              <Button asChild variant="primary" size="lg">
                <Link
                  to="/auth"
                  search={{ mode: "sign-up" }}
                  {...ctaAttrs("solutions-index-start-trial", "solutions-index")}
                >
                  {t("marketingUi.startFreeTrial", { defaultValue: "Start free trial" })}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <a href="/#demo" {...ctaAttrs("solutions-index-book-demo", "solutions-index")}>
                  {t("marketingUi.bookADemo", { defaultValue: "Book a demo" })}
                </a>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Grouped Solutions */}
      <section className="border-b border-border bg-background">
        <div className="container-marketing space-y-16 py-14 sm:py-18 lg:py-20">
          {totalVisible === 0 ? (
            <div className="rounded-xl border border-border bg-card p-8 text-center shadow-none">
              <h2 className="font-display text-xl font-semibold text-foreground">
                {t("marketingUi.noPublishedSolutionsPages", {
                  defaultValue: "No published solutions pages",
                })}
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                {t("marketingUi.noPublishedDraftHint", {
                  defaultValue:
                    "All pages in this section are currently set to draft. Append {{param}} to inspect unpublished entries.",
                  param: "?preview=1",
                })}
              </p>
            </div>
          ) : (
            <>
              <SolutionGroupSection
                eyebrow={t("marketingUi.byRoleEyebrow", { defaultValue: "Team Workflows" })}
                title={t("marketingUi.byRoleTitle", { defaultValue: "By team & role" })}
                subtitle={t("marketingUi.byRoleSubtitle", {
                  defaultValue:
                    "Dedicated controls, permissions, and reporting tailored to each function.",
                })}
                pages={rolePages}
                isPreview={isPreview}
                startIndex={0}
              />

              <SolutionGroupSection
                eyebrow={t("marketingUi.byIndustryEyebrow", { defaultValue: "Industry Playbooks" })}
                title={t("marketingUi.byIndustryTitle", { defaultValue: "By industry" })}
                subtitle={t("marketingUi.byIndustrySubtitle", {
                  defaultValue:
                    "Ready-to-configure messaging, booking, and automation patterns by sector.",
                })}
                pages={industryPages}
                isPreview={isPreview}
                startIndex={rolePages.length}
              />
            </>
          )}
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="bg-surface/40 dark:bg-background">
        <div className="container-marketing py-14 sm:py-18 lg:py-20">
          <div className="relative overflow-hidden rounded-xl border border-hero-border bg-gradient-hero px-6 py-12 text-hero-foreground shadow-none sm:px-12 sm:py-16">
            <DotPattern
              className="pointer-events-none opacity-25 text-hero-foreground/30"
              width={24}
              height={24}
              cr={1}
            />
            <div className="relative z-10 flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
              <div className="max-w-2xl">
                <span className="inline-flex items-center rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-hero-foreground/90">
                  {t("marketingUi.solutionsOverviewEyebrow", {
                    defaultValue: "Solutions Overview",
                  })}
                </span>
                <h2 className="mt-4 font-display text-2xl font-semibold tracking-tight text-hero-foreground sm:text-3xl lg:text-4xl">
                  {t("marketingUi.solutionsIndexCtaTitle", {
                    defaultValue: "Deploy a workflow built for your team and industry",
                  })}
                </h2>
                <p className="mt-3 text-base leading-relaxed text-hero-muted sm:text-lg">
                  {t("marketingUi.solutionsIndexCtaSubtitle", {
                    defaultValue:
                      "Start a workspace trial or schedule a guided walkthrough tailored to your channels.",
                  })}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-3">
                <Button asChild variant="primary" size="lg">
                  <Link
                    to="/auth"
                    search={{ mode: "sign-up" }}
                    {...ctaAttrs("solutions-index-bottom-trial", "solutions-index")}
                  >
                    {t("marketingUi.startFreeTrial", { defaultValue: "Start free trial" })}
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  size="lg"
                  className="border-white/25 bg-white/10 text-white hover:bg-white/20 hover:text-white"
                >
                  <Link
                    to="/pricing"
                    {...ctaAttrs("solutions-index-bottom-pricing", "solutions-index")}
                  >
                    {t("marketingUi.comparePlans", { defaultValue: "Compare plans" })}
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </MarketingShell>
  );
}
