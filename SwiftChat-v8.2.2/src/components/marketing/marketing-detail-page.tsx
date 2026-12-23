import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, CheckCircle2, ChevronRight, Eye, Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
import { LandingMegaNav } from "@/components/marketing/landing-mega-nav";
import { MarketingFooter } from "@/components/marketing/marketing-footer";
import { MarketingIconGlyph } from "@/components/marketing/marketing-icon";
import { WhatsAppFloatingCta } from "@/components/marketing/whatsapp-cta-button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { DotPattern } from "@/components/ui/dot-pattern";
import { ctaAttrs } from "@/lib/analytics/events";
import type {
  MarketingPageCategory,
  MarketingPageDefinition,
  MarketingRelatedLink,
} from "@/lib/marketing/pages/types";
import { cn } from "@/lib/utils";

const CATEGORY_META: Record<MarketingPageCategory, { label: string; href: string }> = {
  features: { label: "Features", href: "/features" },
  product: { label: "Product", href: "/product" },
  solutions: { label: "Solutions", href: "/solutions" },
};

function SmartMarketingLink({
  href,
  className,
  children,
  ...rest
}: {
  href: string;
  className?: string;
  children: ReactNode;
  [key: string]: unknown;
}) {
  const trimmed = href.trim();
  if (/^(https?:\/\/|mailto:|tel:)/i.test(trimmed)) {
    const isHttp = /^https?:\/\//i.test(trimmed);
    return (
      <a
        href={trimmed}
        className={className}
        {...(isHttp ? { target: "_blank", rel: "noreferrer" } : {})}
        {...rest}
      >
        {children}
      </a>
    );
  }

  if (trimmed.includes("#") || trimmed.includes("?")) {
    const [rawPath, queryAndHash = ""] = trimmed.split("?");
    if (trimmed.includes("#") || !rawPath) {
      return (
        <a href={trimmed} className={className} {...rest}>
          {children}
        </a>
      );
    }
    const [rawQuery] = queryAndHash.split("#");
    const searchParams = Object.fromEntries(new URLSearchParams(rawQuery));
    return (
      <Link to={rawPath as never} search={searchParams as never} className={className} {...rest}>
        {children}
      </Link>
    );
  }

  return (
    <Link to={(trimmed || "/") as never} className={className} {...rest}>
      {children}
    </Link>
  );
}

export function MarketingDetailPage({
  page,
  relatedPages,
  isPreview = false,
}: {
  page: MarketingPageDefinition;
  relatedPages?: MarketingRelatedLink[];
  isPreview?: boolean;
}) {
  const { t } = useTranslation("public");
  const categoryLabels: Record<MarketingPageCategory, string> = {
    features: t("marketingUi.features", { defaultValue: "Features" }),
    product: t("marketingUi.product", { defaultValue: "Product" }),
    solutions: t("marketingUi.solutions", { defaultValue: "Solutions" }),
  };
  const categoryMeta = {
    label: categoryLabels[page.category],
    href: CATEGORY_META[page.category].href,
  };
  const isHiddenDraft = page.status === "draft" && !isPreview;
  const isDraftPreview = page.status === "draft" && isPreview;

  return (
    <div className="min-h-dvh flex flex-col bg-background text-foreground">
      <LandingMegaNav />

      {isHiddenDraft ? (
        <main className="flex flex-1 items-center justify-center px-4 py-20 sm:py-28">
          <div className="w-full max-w-xl rounded-xl border border-border bg-card p-8 text-center shadow-none sm:p-10">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <Eye className="size-3.5" aria-hidden="true" />
              {t("marketingUi.draftMode", { defaultValue: "Draft Mode" })}
            </span>
            <h1 className="mt-4 font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              {t("marketingUi.draftPageTitle", {
                defaultValue: "This page is currently in draft mode",
              })}
            </h1>
            <p className="mt-3 text-base leading-relaxed text-muted-foreground">
              {t("marketingUi.draftPageBody", {
                defaultValue:
                  "The {{name}} page has not been published yet. Explore all available platform capabilities or return to the homepage.",
                name: page.navLabel || page.title,
              })}
            </p>
            <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button asChild variant="primary" size="lg">
                <Link to="/features">
                  {t("marketingUi.exploreFeatures", { defaultValue: "Explore features" })}{" "}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link to="/">{t("marketingUi.backToHome", { defaultValue: "Back to home" })}</Link>
              </Button>
            </div>
          </div>
        </main>
      ) : (
        <main className="flex-1">
          {/* Hero + Breadcrumb */}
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
                  <Link
                    to={categoryMeta.href as never}
                    className="transition-colors hover:text-foreground"
                  >
                    {categoryMeta.label}
                  </Link>
                  <ChevronRight className="size-3.5 shrink-0 opacity-60" aria-hidden="true" />
                  <span className="font-medium text-foreground">{page.navLabel || page.title}</span>
                </nav>

                {isDraftPreview && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-700 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-300">
                    <Eye className="size-3.5" aria-hidden="true" />
                    {t("marketingUi.draftPreview", { defaultValue: "Draft Preview" })}
                  </span>
                )}
              </div>

              <div
                className={cn(
                  "mt-8 grid items-center gap-10",
                  page.heroImage ? "lg:grid-cols-[1.15fr_0.85fr] lg:gap-12" : "max-w-3xl",
                )}
              >
                <div className="min-w-0">
                  {page.eyebrow && (
                    <span className="text-marketing-eyebrow">
                      <Sparkles className="size-3 shrink-0" aria-hidden="true" />
                      {page.eyebrow}
                    </span>
                  )}

                  <h1 className="text-marketing-title mt-4">{page.title}</h1>

                  <p className="text-marketing-lede mt-4 max-w-2xl text-base sm:text-lg">
                    {page.subtitle}
                  </p>

                  <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                    <Button asChild variant="primary" size="lg">
                      <SmartMarketingLink
                        href={page.primaryCtaHref}
                        {...ctaAttrs(`detail-primary-${page.slug}`, `${page.category}-detail`)}
                      >
                        {page.primaryCtaLabel}
                        <ArrowRight className="size-4" aria-hidden="true" />
                      </SmartMarketingLink>
                    </Button>

                    {page.secondaryCtaLabel && page.secondaryCtaHref && (
                      <Button asChild variant="outline" size="lg">
                        <SmartMarketingLink
                          href={page.secondaryCtaHref}
                          {...ctaAttrs(`detail-secondary-${page.slug}`, `${page.category}-detail`)}
                        >
                          {page.secondaryCtaLabel}
                        </SmartMarketingLink>
                      </Button>
                    )}
                  </div>
                </div>

                {page.heroImage && (
                  <div className="overflow-hidden rounded-xl border border-border bg-card shadow-none">
                    <img
                      src={page.heroImage}
                      alt={page.title}
                      loading="eager"
                      className="aspect-[16/10] w-full object-cover"
                    />
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Metrics Bar */}
          {page.metrics.length > 0 && (
            <section className="border-b border-border bg-background">
              <div className="container-marketing py-10 sm:py-12">
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                  {page.metrics.map((metric, idx) => (
                    <div
                      key={`${metric.label}-${idx}`}
                      className="rounded-xl border border-border bg-card p-5 shadow-none"
                    >
                      <p className="font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                        {metric.value}
                      </p>
                      <p className="mt-1.5 text-sm font-medium text-foreground">{metric.label}</p>
                      {metric.note && (
                        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                          {metric.note}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* Capabilities Section */}
          {page.capabilities.length > 0 && (
            <section className="border-b border-border bg-surface/40 dark:bg-surface/20">
              <div className="container-marketing py-14 sm:py-18 lg:py-20">
                <div className="max-w-2xl">
                  <span className="text-marketing-eyebrow">
                    {t("marketingUi.capabilities", { defaultValue: "Capabilities" })}
                  </span>
                  <h2 className="text-marketing-title mt-3">{page.capabilitiesTitle}</h2>
                  {page.capabilitiesSubtitle && (
                    <p className="text-marketing-lede mt-3">{page.capabilitiesSubtitle}</p>
                  )}
                </div>

                <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {page.capabilities.map((cap, idx) => (
                    <article
                      key={`${cap.title}-${idx}`}
                      className="surface-marketing-card-interactive flex flex-col bg-card p-6 shadow-none"
                    >
                      <div className="chip-marketing-icon rounded-lg">
                        <MarketingIconGlyph icon={cap.icon} className="size-4" />
                      </div>
                      <h3 className="text-marketing-card-title mt-4">{cap.title}</h3>
                      <p className="text-marketing-card-body mt-2">{cap.description}</p>
                      {cap.bullets && cap.bullets.length > 0 && (
                        <ul className="mt-5 space-y-2 border-t border-border/70 pt-4 text-sm text-muted-foreground">
                          {cap.bullets.map((bullet, bIdx) => (
                            <li key={`${bullet}-${bIdx}`} className="flex items-start gap-2">
                              <Check
                                className="mt-0.5 size-4 shrink-0 text-primary dark:text-accent-readable"
                                aria-hidden="true"
                              />
                              <span>{bullet}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </article>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* Workflow / How it works */}
          {page.workflowSteps.length > 0 && (
            <section className="border-b border-border bg-background">
              <div className="container-marketing py-14 sm:py-18 lg:py-20">
                <div className="max-w-2xl">
                  <span className="text-marketing-eyebrow">
                    {t("marketingUi.howItWorks", { defaultValue: "How it works" })}
                  </span>
                  <h2 className="text-marketing-title mt-3">{page.workflowTitle}</h2>
                  {page.workflowSubtitle && (
                    <p className="text-marketing-lede mt-3">{page.workflowSubtitle}</p>
                  )}
                </div>

                <div
                  className={cn(
                    "mt-10 grid grid-cols-1 gap-5 md:grid-cols-2",
                    page.workflowSteps.length === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3",
                  )}
                >
                  {page.workflowSteps.map((step, idx) => {
                    const stepNumber = step.step || String(idx + 1).padStart(2, "0");
                    return (
                      <div
                        key={`${step.title}-${idx}`}
                        className="flex flex-col rounded-xl border border-border bg-card p-6 shadow-none"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="inline-flex items-center rounded-lg border border-primary/20 bg-primary/10 px-2.5 py-1 font-mono text-xs font-semibold text-primary dark:text-accent-readable">
                            {stepNumber}
                          </span>
                        </div>
                        <h3 className="text-marketing-card-title mt-4">{step.title}</h3>
                        <p className="text-marketing-card-body mt-2">{step.description}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {/* Operational Outcomes */}
          {page.outcomes.length > 0 && (
            <section className="border-b border-border bg-surface/40 dark:bg-surface/20">
              <div className="container-marketing py-14 sm:py-18">
                <div className="max-w-2xl">
                  <span className="text-marketing-eyebrow">
                    {t("marketingUi.operationalOutcomes", { defaultValue: "Operational outcomes" })}
                  </span>
                  <h2 className="text-marketing-title mt-3">{page.outcomesTitle}</h2>
                </div>

                <div className="mt-8 grid grid-cols-1 gap-3.5 md:grid-cols-2">
                  {page.outcomes.map((outcome, idx) => (
                    <div
                      key={`${outcome}-${idx}`}
                      className="flex items-start gap-3 rounded-xl border border-border bg-card p-4 shadow-none"
                    >
                      <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary dark:text-accent-readable">
                        <CheckCircle2 className="size-4" aria-hidden="true" />
                      </span>
                      <p className="text-base leading-relaxed text-foreground">{outcome}</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* FAQs */}
          {page.faqs.length > 0 && (
            <section className="border-b border-border bg-background">
              <div className="container-marketing py-14 sm:py-18">
                <div className="grid gap-10 lg:grid-cols-[0.75fr_1.25fr] lg:gap-14">
                  <div className="max-w-md">
                    <span className="text-marketing-eyebrow">
                      {t("marketingUi.faq", { defaultValue: "FAQ" })}
                    </span>
                    <h2 className="text-marketing-title mt-3">
                      {t("marketingUi.faqHeading", { defaultValue: "Frequently asked questions" })}
                    </h2>
                    <p className="text-marketing-lede mt-3">
                      {t("marketingUi.faqSubtitle", {
                        defaultValue:
                          "Practical details on setup, team workflows, permissions, and deployment.",
                      })}
                    </p>
                  </div>

                  <Accordion type="single" collapsible className="space-y-3">
                    {page.faqs.map((faq, idx) => (
                      <AccordionItem
                        key={`${faq.question}-${idx}`}
                        value={`faq-${idx}`}
                        className="rounded-xl border border-border bg-card px-5 shadow-none"
                      >
                        <AccordionTrigger className="py-4 font-display text-base font-semibold text-foreground hover:no-underline">
                          {faq.question}
                        </AccordionTrigger>
                        <AccordionContent className="pb-4 text-base leading-relaxed text-muted-foreground">
                          {faq.answer}
                        </AccordionContent>
                      </AccordionItem>
                    ))}
                  </Accordion>
                </div>
              </div>
            </section>
          )}

          {/* Related Modules */}
          {relatedPages && relatedPages.length > 0 && (
            <section className="border-b border-border bg-surface/40 dark:bg-surface/20">
              <div className="container-marketing py-14 sm:py-16">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <span className="text-marketing-eyebrow">
                      {t("marketingUi.connectedModules", { defaultValue: "Connected modules" })}
                    </span>
                    <h2 className="mt-3 font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                      {t("marketingUi.exploreRelated", {
                        defaultValue: "Explore related capabilities",
                      })}
                    </h2>
                  </div>
                  <Link
                    to={categoryMeta.href as never}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline dark:text-accent-readable"
                  >
                    {t("marketingUi.viewAllCategory", {
                      defaultValue: "View all {{category}}",
                      category: categoryMeta.label.toLowerCase(),
                    })}
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                </div>

                <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {relatedPages.map((item) => {
                    return (
                      <Link
                        key={`${item.category}-${item.slug}`}
                        to={`/${item.category}/${item.slug}` as never}
                        className="surface-marketing-card-interactive group flex flex-col justify-between bg-card p-5 shadow-none"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-3">
                            <span className="chip-marketing-icon rounded-lg">
                              <MarketingIconGlyph icon={item.icon} className="size-4" />
                            </span>
                            <span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                              {categoryLabels[item.category]}
                            </span>
                          </div>
                          <h3 className="text-marketing-card-title mt-4 group-hover:text-primary dark:group-hover:text-accent-readable">
                            {item.title}
                          </h3>
                          <p className="text-marketing-card-body mt-1.5 text-sm">
                            {item.description}
                          </p>
                        </div>
                        <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary dark:text-accent-readable">
                          {t("marketingUi.learnMore", { defaultValue: "Learn more" })}
                          <ArrowRight
                            className="size-3.5 transition-transform group-hover:translate-x-0.5"
                            aria-hidden="true"
                          />
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {/* Bottom CTA Banner */}
          <section className="bg-background py-14 sm:py-18">
            <div className="container-marketing">
              <div className="relative overflow-hidden rounded-xl border border-white/10 bg-gradient-hero p-8 text-hero-foreground shadow-none sm:p-12 lg:p-14">
                <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
                  <DotPattern className="fill-white/10 [mask-image:radial-gradient(520px_circle_at_85%_15%,white,transparent)]" />
                  <div className="absolute -right-20 -top-20 size-72 rounded-full bg-accent/25 blur-3xl" />
                </div>

                <div className="relative flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
                  <div className="max-w-2xl">
                    <h2 className="text-marketing-oninverse-title">{page.ctaTitle}</h2>
                    <p className="text-marketing-oninverse-lede mt-3">{page.ctaSubtitle}</p>
                  </div>

                  <div className="flex shrink-0 flex-col gap-3 sm:flex-row">
                    <Button asChild variant="primary" size="lg">
                      <SmartMarketingLink
                        href={page.ctaButtonHref}
                        {...ctaAttrs(`detail-bottom-${page.slug}`, `${page.category}-bottom-cta`)}
                      >
                        {page.ctaButtonLabel}
                        <ArrowRight className="size-4" aria-hidden="true" />
                      </SmartMarketingLink>
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </main>
      )}

      <MarketingFooter />
      <WhatsAppFloatingCta />
    </div>
  );
}
