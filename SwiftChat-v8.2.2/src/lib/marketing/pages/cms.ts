/**
 * Super Admin CMS data layer for marketing detail pages (/features/*, /product/*, /solutions/*).
 *
 * Overrides are persisted in `public.settings` (scope='platform', key='marketing_pages')
 * as a `MarketingPagesOverridesMap` keyed by `${category}/${slug}`.
 * Any absent or empty override field falls back to the built-in page definition.
 */
import { createElement, useCallback, useContext, useEffect, useMemo } from "react";
import { QueryClientContext, queryOptions, useQuery } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import {
  MARKETING_ICON_KEYS,
  MARKETING_PAGE_STATUSES,
  type MarketingCapabilityItem,
  type MarketingFaqItem,
  type MarketingIconKey,
  type MarketingMetricItem,
  type MarketingPageCategory,
  type MarketingPageDefinition,
  type MarketingPageOverride,
  type MarketingPageStatus,
  type MarketingPagesOverridesMap,
  type MarketingWorkflowStep,
} from "./types";

const PAGE_KEY_RE = /^(features|product|solutions)\/[a-z0-9]+(?:-[a-z0-9]+)*$/;
const HASH_ANCHOR_RE = /^#[a-zA-Z0-9][a-zA-Z0-9_-]*$/;
// eslint-disable-next-line no-control-regex
const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/;

const ICON_KEY_SET = new Set<string>(MARKETING_ICON_KEYS);
const STATUS_SET = new Set<string>(MARKETING_PAGE_STATUSES);

const MAX_PAGES = 100;
const MAX_URL_LEN = 2048;
const MAX_METRICS = 6;
const MAX_CAPABILITIES = 12;
const MAX_BULLETS = 6;
const MAX_WORKFLOW_STEPS = 8;
const MAX_OUTCOMES = 12;
const MAX_FAQS = 12;

export const MARKETING_PAGES_QUERY_KEY = ["marketing-pages-overrides"] as const;

export function getMarketingPageKey(category: MarketingPageCategory, slug: string): string {
  return `${category}/${slug}`;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function boundedText(value: unknown, maxLen: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

/**
 * Validates CTA hrefs: internal `/path` (not `//`), same-page `#anchor`, or `https://` URL.
 */
export function sanitizeMarketingHref(value: unknown): string | undefined {
  const s = boundedText(value, MAX_URL_LEN);
  if (!s || CONTROL_CHAR_RE.test(s)) return undefined;
  if (s.startsWith("/") && !s.startsWith("//")) return s;
  if (HASH_ANCHOR_RE.test(s)) return s;
  try {
    const url = new URL(s);
    return url.protocol === "https:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Validates hero image URLs: internal `/path` (not `//`) or `https://` URL.
 */
export function sanitizeMarketingHeroImage(value: unknown): string | undefined {
  const s = boundedText(value, MAX_URL_LEN);
  if (!s || CONTROL_CHAR_RE.test(s)) return undefined;
  if (s.startsWith("/") && !s.startsWith("//")) return s;
  try {
    const url = new URL(s);
    return url.protocol === "https:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

function sanitizeIconKey(value: unknown): MarketingIconKey {
  if (typeof value === "string" && ICON_KEY_SET.has(value)) {
    return value as MarketingIconKey;
  }
  return "sparkles";
}

function sanitizeMetrics(raw: unknown): MarketingMetricItem[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: MarketingMetricItem[] = [];
  for (const item of raw) {
    if (out.length >= MAX_METRICS) break;
    if (!isPlainRecord(item)) continue;
    const value = boundedText(item.value, 40);
    const label = boundedText(item.label, 80);
    if (!value || !label) continue;
    const note = boundedText(item.note, 160);
    out.push(note ? { value, label, note } : { value, label });
  }
  return out.length > 0 ? out : undefined;
}

function sanitizeCapabilities(raw: unknown): MarketingCapabilityItem[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: MarketingCapabilityItem[] = [];
  for (const item of raw) {
    if (out.length >= MAX_CAPABILITIES) break;
    if (!isPlainRecord(item)) continue;
    const title = boundedText(item.title, 120);
    const description = boundedText(item.description, 500);
    if (!title || !description) continue;
    const icon = sanitizeIconKey(item.icon);
    let bullets: string[] | undefined;
    if (Array.isArray(item.bullets)) {
      const cleanBullets: string[] = [];
      for (const b of item.bullets) {
        if (cleanBullets.length >= MAX_BULLETS) break;
        const text = boundedText(b, 200);
        if (text) cleanBullets.push(text);
      }
      if (cleanBullets.length > 0) bullets = cleanBullets;
    }
    out.push(bullets ? { icon, title, description, bullets } : { icon, title, description });
  }
  return out.length > 0 ? out : undefined;
}

function sanitizeWorkflowSteps(raw: unknown): MarketingWorkflowStep[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: MarketingWorkflowStep[] = [];
  for (const item of raw) {
    if (out.length >= MAX_WORKFLOW_STEPS) break;
    if (!isPlainRecord(item)) continue;
    const title = boundedText(item.title, 120);
    const description = boundedText(item.description, 500);
    if (!title || !description) continue;
    const step = boundedText(item.step, 16);
    out.push(step ? { step, title, description } : { title, description });
  }
  return out.length > 0 ? out : undefined;
}

function sanitizeOutcomes(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: string[] = [];
  for (const item of raw) {
    if (out.length >= MAX_OUTCOMES) break;
    const text = boundedText(item, 240);
    if (text) out.push(text);
  }
  return out.length > 0 ? out : undefined;
}

function sanitizeFaqs(raw: unknown): MarketingFaqItem[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: MarketingFaqItem[] = [];
  for (const item of raw) {
    if (out.length >= MAX_FAQS) break;
    if (!isPlainRecord(item)) continue;
    const question = boundedText(item.question, 240);
    const answer = boundedText(item.answer, 1200);
    if (!question || !answer) continue;
    out.push({ question, answer });
  }
  return out.length > 0 ? out : undefined;
}

function sanitizeSingleOverride(raw: unknown): MarketingPageOverride | undefined {
  if (!isPlainRecord(raw)) return undefined;

  const out: MarketingPageOverride = {};

  if (typeof raw.status === "string" && STATUS_SET.has(raw.status)) {
    out.status = raw.status as MarketingPageStatus;
  }
  if (typeof raw.showInMegaNav === "boolean") {
    out.showInMegaNav = raw.showInMegaNav;
  }

  const navLabel = boundedText(raw.navLabel, 80);
  if (navLabel) out.navLabel = navLabel;

  const navDescription = boundedText(raw.navDescription, 200);
  if (navDescription) out.navDescription = navDescription;

  const metaTitle = boundedText(raw.metaTitle, 160);
  if (metaTitle) out.metaTitle = metaTitle;

  const metaDescription = boundedText(raw.metaDescription, 400);
  if (metaDescription) out.metaDescription = metaDescription;

  const eyebrow = boundedText(raw.eyebrow, 80);
  if (eyebrow) out.eyebrow = eyebrow;

  const title = boundedText(raw.title, 200);
  if (title) out.title = title;

  const subtitle = boundedText(raw.subtitle, 800);
  if (subtitle) out.subtitle = subtitle;

  const heroImage = sanitizeMarketingHeroImage(raw.heroImage);
  if (heroImage) out.heroImage = heroImage;

  const primaryCtaLabel = boundedText(raw.primaryCtaLabel, 80);
  if (primaryCtaLabel) out.primaryCtaLabel = primaryCtaLabel;

  const primaryCtaHref = sanitizeMarketingHref(raw.primaryCtaHref);
  if (primaryCtaHref) out.primaryCtaHref = primaryCtaHref;

  const secondaryCtaLabel = boundedText(raw.secondaryCtaLabel, 80);
  if (secondaryCtaLabel) out.secondaryCtaLabel = secondaryCtaLabel;

  const secondaryCtaHref = sanitizeMarketingHref(raw.secondaryCtaHref);
  if (secondaryCtaHref) out.secondaryCtaHref = secondaryCtaHref;

  const metrics = sanitizeMetrics(raw.metrics);
  if (metrics) out.metrics = metrics;

  const capabilitiesTitle = boundedText(raw.capabilitiesTitle, 160);
  if (capabilitiesTitle) out.capabilitiesTitle = capabilitiesTitle;

  const capabilitiesSubtitle = boundedText(raw.capabilitiesSubtitle, 600);
  if (capabilitiesSubtitle) out.capabilitiesSubtitle = capabilitiesSubtitle;

  const capabilities = sanitizeCapabilities(raw.capabilities);
  if (capabilities) out.capabilities = capabilities;

  const workflowTitle = boundedText(raw.workflowTitle, 160);
  if (workflowTitle) out.workflowTitle = workflowTitle;

  const workflowSubtitle = boundedText(raw.workflowSubtitle, 600);
  if (workflowSubtitle) out.workflowSubtitle = workflowSubtitle;

  const workflowSteps = sanitizeWorkflowSteps(raw.workflowSteps);
  if (workflowSteps) out.workflowSteps = workflowSteps;

  const outcomesTitle = boundedText(raw.outcomesTitle, 160);
  if (outcomesTitle) out.outcomesTitle = outcomesTitle;

  const outcomes = sanitizeOutcomes(raw.outcomes);
  if (outcomes) out.outcomes = outcomes;

  const faqs = sanitizeFaqs(raw.faqs);
  if (faqs) out.faqs = faqs;

  const ctaTitle = boundedText(raw.ctaTitle, 200);
  if (ctaTitle) out.ctaTitle = ctaTitle;

  const ctaSubtitle = boundedText(raw.ctaSubtitle, 600);
  if (ctaSubtitle) out.ctaSubtitle = ctaSubtitle;

  const ctaButtonLabel = boundedText(raw.ctaButtonLabel, 80);
  if (ctaButtonLabel) out.ctaButtonLabel = ctaButtonLabel;

  const ctaButtonHref = sanitizeMarketingHref(raw.ctaButtonHref);
  if (ctaButtonHref) out.ctaButtonHref = ctaButtonHref;

  return Object.keys(out).length > 0 ? out : undefined;
}

/**
 * Pure sanitizer for raw CMS overrides.
 * Bounds strings, validates links/hero images, caps arrays, and drops unknown/invalid fields.
 */
export function sanitizeMarketingPagesOverrides(raw: unknown): MarketingPagesOverridesMap {
  if (!isPlainRecord(raw)) return {};
  const out: MarketingPagesOverridesMap = {};
  let count = 0;

  for (const [rawKey, rawVal] of Object.entries(raw)) {
    if (count >= MAX_PAGES) break;
    const key = rawKey.trim();
    if (!key || key.length > 100 || !PAGE_KEY_RE.test(key)) continue;
    const sanitized = sanitizeSingleOverride(rawVal);
    if (!sanitized) continue;
    out[key] = sanitized;
    count += 1;
  }

  return out;
}

function pickNonEmpty(overrideVal: string | undefined, fallback: string): string {
  const trimmed = overrideVal?.trim();
  return trimmed ? trimmed : fallback;
}

function pickOptionalNonEmpty(
  overrideVal: string | undefined,
  fallback: string | undefined,
): string | undefined {
  const trimmed = overrideVal?.trim();
  return trimmed ? trimmed : fallback;
}

function pickNonEmptyArray<T>(overrideArr: T[] | undefined, fallback: T[]): T[] {
  return Array.isArray(overrideArr) && overrideArr.length > 0 ? overrideArr : fallback;
}

/**
 * Pure merger: overlays non-empty CMS overrides onto a built-in page definition.
 */
export function mergeMarketingPage(
  base: MarketingPageDefinition,
  override?: MarketingPageOverride,
): MarketingPageDefinition {
  if (!override) return base;

  return {
    slug: base.slug,
    category: base.category,
    navLabel: pickNonEmpty(override.navLabel, base.navLabel),
    navDescription: pickNonEmpty(override.navDescription, base.navDescription),
    status: override.status ?? base.status,
    showInMegaNav:
      typeof override.showInMegaNav === "boolean" ? override.showInMegaNav : base.showInMegaNav,
    metaTitle: pickNonEmpty(override.metaTitle, base.metaTitle),
    metaDescription: pickNonEmpty(override.metaDescription, base.metaDescription),
    eyebrow: pickNonEmpty(override.eyebrow, base.eyebrow),
    title: pickNonEmpty(override.title, base.title),
    subtitle: pickNonEmpty(override.subtitle, base.subtitle),
    heroImage: pickOptionalNonEmpty(override.heroImage, base.heroImage),
    primaryCtaLabel: pickNonEmpty(override.primaryCtaLabel, base.primaryCtaLabel),
    primaryCtaHref: pickNonEmpty(override.primaryCtaHref, base.primaryCtaHref),
    secondaryCtaLabel: pickOptionalNonEmpty(override.secondaryCtaLabel, base.secondaryCtaLabel),
    secondaryCtaHref: pickOptionalNonEmpty(override.secondaryCtaHref, base.secondaryCtaHref),
    metrics: pickNonEmptyArray(override.metrics, base.metrics),
    capabilitiesTitle: pickNonEmpty(override.capabilitiesTitle, base.capabilitiesTitle),
    capabilitiesSubtitle: pickNonEmpty(override.capabilitiesSubtitle, base.capabilitiesSubtitle),
    capabilities: pickNonEmptyArray(override.capabilities, base.capabilities),
    workflowTitle: pickNonEmpty(override.workflowTitle, base.workflowTitle),
    workflowSubtitle: pickNonEmpty(override.workflowSubtitle, base.workflowSubtitle),
    workflowSteps: pickNonEmptyArray(override.workflowSteps, base.workflowSteps),
    outcomesTitle: pickNonEmpty(override.outcomesTitle, base.outcomesTitle),
    outcomes: pickNonEmptyArray(override.outcomes, base.outcomes),
    faqs: pickNonEmptyArray(override.faqs, base.faqs),
    relatedSlugs: base.relatedSlugs,
    ctaTitle: pickNonEmpty(override.ctaTitle, base.ctaTitle),
    ctaSubtitle: pickNonEmpty(override.ctaSubtitle, base.ctaSubtitle),
    ctaButtonLabel: pickNonEmpty(override.ctaButtonLabel, base.ctaButtonLabel),
    ctaButtonHref: pickNonEmpty(override.ctaButtonHref, base.ctaButtonHref),
  };
}

/**
 * Public, read-only, sanitized CMS overrides for marketing detail pages.
 */
export const getMarketingPagesOverrides = createServerFn({ method: "GET" }).handler(
  async (): Promise<MarketingPagesOverridesMap> => {
    const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
    const { safeAssetUrl } = await import("@/lib/admin/platform-branding.functions");
    const { data, error } = await supabaseAdmin
      .from("settings")
      .select("value")
      .eq("scope", "platform")
      .eq("key", "marketing_pages")
      .maybeSingle();

    if (error || !data?.value) return {};

    const sanitized = sanitizeMarketingPagesOverrides(data.value);
    for (const [key, override] of Object.entries(sanitized)) {
      if (override.heroImage) {
        const verified = safeAssetUrl(override.heroImage);
        if (verified) {
          override.heroImage = verified;
        } else {
          delete override.heroImage;
        }
      }
      if (Object.keys(override).length === 0) {
        delete sanitized[key];
      }
    }

    return sanitized;
  },
);

export function marketingPagesOverridesQueryOptions() {
  return queryOptions({
    queryKey: MARKETING_PAGES_QUERY_KEY,
    queryFn: () => getMarketingPagesOverrides(),
    staleTime: 60_000,
  });
}

const EMPTY_MARKETING_OVERRIDES: MarketingPagesOverridesMap = {};

export function useMarketingPagesOverrides() {
  return useQuery(marketingPagesOverridesQueryOptions());
}

/**
 * Reads cached CMS overrides when a QueryClientProvider is mounted, returning an empty map
 * otherwise (e.g. in isolated component unit tests without QueryClientProvider).
 */
export function useOptionalMarketingPagesInitialOverrides(): MarketingPagesOverridesMap {
  const queryClient = useContext(QueryClientContext);
  return (
    queryClient?.getQueryData<MarketingPagesOverridesMap>(MARKETING_PAGES_QUERY_KEY) ??
    EMPTY_MARKETING_OVERRIDES
  );
}

function MarketingPagesOverridesSubscriber({
  onOverrides,
}: {
  onOverrides: (overrides: MarketingPagesOverridesMap) => void;
}) {
  const { data } = useMarketingPagesOverrides();

  useEffect(() => {
    if (data !== undefined) {
      onOverrides(data);
    }
  }, [data, onOverrides]);

  return null;
}

/**
 * Optional React Query bridge that subscribes to live CMS overrides only when a
 * QueryClientProvider exists in context, preventing "No QueryClient set" errors in
 * isolated Vitest renders.
 */
export function MarketingPagesOverridesBridge({
  onOverrides,
}: {
  onOverrides: (overrides: MarketingPagesOverridesMap) => void;
}) {
  const queryClient = useContext(QueryClientContext);
  if (!queryClient) return null;
  return createElement(MarketingPagesOverridesSubscriber, { onOverrides });
}

export type MarketingTranslateFn = (key: string, defaultValue: string) => string;

/**
 * Translates a built-in marketing page definition using the `marketingPages` i18n
 * namespace, falling back key-by-key to the built-in English source strings.
 */
export function localizeMarketingPage(
  base: MarketingPageDefinition,
  tr: MarketingTranslateFn,
): MarketingPageDefinition {
  const prefix = `pages.${getMarketingPageKey(base.category, base.slug)}`;

  return {
    ...base,
    navLabel: tr(`${prefix}.navLabel`, base.navLabel),
    navDescription: tr(`${prefix}.navDescription`, base.navDescription),
    metaTitle: tr(`${prefix}.metaTitle`, base.metaTitle),
    metaDescription: tr(`${prefix}.metaDescription`, base.metaDescription),
    eyebrow: tr(`${prefix}.eyebrow`, base.eyebrow),
    title: tr(`${prefix}.title`, base.title),
    subtitle: tr(`${prefix}.subtitle`, base.subtitle),
    primaryCtaLabel: tr(`${prefix}.primaryCtaLabel`, base.primaryCtaLabel),
    secondaryCtaLabel: base.secondaryCtaLabel
      ? tr(`${prefix}.secondaryCtaLabel`, base.secondaryCtaLabel)
      : undefined,
    metrics: base.metrics.map((m, i) => ({
      ...m,
      value: tr(`${prefix}.metrics.${i}.value`, m.value),
      label: tr(`${prefix}.metrics.${i}.label`, m.label),
      note: m.note ? tr(`${prefix}.metrics.${i}.note`, m.note) : undefined,
    })),
    capabilitiesTitle: tr(`${prefix}.capabilitiesTitle`, base.capabilitiesTitle),
    capabilitiesSubtitle: tr(`${prefix}.capabilitiesSubtitle`, base.capabilitiesSubtitle),
    capabilities: base.capabilities.map((c, i) => ({
      ...c,
      title: tr(`${prefix}.capabilities.${i}.title`, c.title),
      description: tr(`${prefix}.capabilities.${i}.description`, c.description),
      bullets: c.bullets?.map((b, bi) => tr(`${prefix}.capabilities.${i}.bullets.${bi}`, b)),
    })),
    workflowTitle: tr(`${prefix}.workflowTitle`, base.workflowTitle),
    workflowSubtitle: tr(`${prefix}.workflowSubtitle`, base.workflowSubtitle),
    workflowSteps: base.workflowSteps.map((s, i) => ({
      ...s,
      title: tr(`${prefix}.workflowSteps.${i}.title`, s.title),
      description: tr(`${prefix}.workflowSteps.${i}.description`, s.description),
    })),
    outcomesTitle: tr(`${prefix}.outcomesTitle`, base.outcomesTitle),
    outcomes: base.outcomes.map((o, i) => tr(`${prefix}.outcomes.${i}`, o)),
    faqs: base.faqs.map((f, i) => ({
      question: tr(`${prefix}.faqs.${i}.question`, f.question),
      answer: tr(`${prefix}.faqs.${i}.answer`, f.answer),
    })),
    ctaTitle: tr(`${prefix}.ctaTitle`, base.ctaTitle),
    ctaSubtitle: tr(`${prefix}.ctaSubtitle`, base.ctaSubtitle),
    ctaButtonLabel: tr(`${prefix}.ctaButtonLabel`, base.ctaButtonLabel),
  };
}

export function useMarketingPageTranslator(): MarketingTranslateFn {
  const { t, i18n } = useTranslation("marketingPages");
  const translate = t as unknown as (key: string, opts: { defaultValue: string }) => string;
  const lang = i18n.resolvedLanguage ?? i18n.language;
  return useCallback(
    (key: string, defaultValue: string) => translate(key, { defaultValue }) || defaultValue,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [translate, lang],
  );
}

export function useResolvedMarketingPage(base: MarketingPageDefinition): MarketingPageDefinition {
  const { data } = useMarketingPagesOverrides();
  const tr = useMarketingPageTranslator();
  const key = getMarketingPageKey(base.category, base.slug);
  const override = data?.[key];
  return useMemo(
    () => mergeMarketingPage(localizeMarketingPage(base, tr), override),
    [base, tr, override],
  );
}
