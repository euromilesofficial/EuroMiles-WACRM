import { useCallback, useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  Bot,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Database,
  ExternalLink,
  EyeOff,
  FileText,
  GitBranch,
  Globe,
  GraduationCap,
  HeartPulse,
  Inbox,
  Layers,
  LifeBuoy,
  Lock,
  Megaphone,
  MessagesSquare,
  Plane,
  Plug,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Trash2,
  TrendingUp,
  Undo2,
  Users,
  Webhook,
  Workflow,
  Zap,
  type LucideIcon,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FilterChip } from "@/components/ui/filter-chip";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ImageDropUpload } from "@/components/branding/image-drop-upload";
import { SearchBox } from "@/shared/components/search-box";
import {
  getPlatformSettings,
  updatePlatformSetting,
} from "@/lib/admin/platform-settings.functions";
import {
  MARKETING_PAGES_QUERY_KEY,
  getMarketingPageKey,
  mergeMarketingPage,
  sanitizeMarketingHeroImage,
  sanitizeMarketingHref,
  sanitizeMarketingPagesOverrides,
} from "@/lib/marketing/pages/cms";
import { ALL_MARKETING_PAGES, MARKETING_PAGE_BY_KEY } from "@/lib/marketing/pages/registry";
import {
  MARKETING_ICON_KEYS,
  MARKETING_PAGE_CATEGORIES,
  type MarketingCapabilityItem,
  type MarketingFaqItem,
  type MarketingIconKey,
  type MarketingMetricItem,
  type MarketingPageCategory,
  type MarketingPageDefinition,
  type MarketingPageOverride,
  type MarketingPagesOverridesMap,
  type MarketingWorkflowStep,
} from "@/lib/marketing/pages/types";
import { cn } from "@/lib/utils";

const MAX_METRICS = 6;
const MAX_CAPABILITIES = 12;
const MAX_BULLETS = 6;
const MAX_WORKFLOW_STEPS = 8;
const MAX_OUTCOMES = 12;
const MAX_FAQS = 12;

type CategoryFilter = "all" | MarketingPageCategory;

const MARKETING_ICON_MAP: Record<MarketingIconKey, LucideIcon> = {
  inbox: Inbox,
  bot: Bot,
  workflow: Workflow,
  megaphone: Megaphone,
  "trending-up": TrendingUp,
  "life-buoy": LifeBuoy,
  "calendar-clock": CalendarClock,
  plug: Plug,
  "messages-square": MessagesSquare,
  "git-branch": GitBranch,
  users: Users,
  layers: Layers,
  "building-2": Building2,
  "shield-check": ShieldCheck,
  "shopping-cart": ShoppingCart,
  "heart-pulse": HeartPulse,
  "graduation-cap": GraduationCap,
  plane: Plane,
  sparkles: Sparkles,
  zap: Zap,
  "bar-chart-3": BarChart3,
  lock: Lock,
  globe: Globe,
  "check-circle": CheckCircle2,
  clock: Clock,
  "file-text": FileText,
  database: Database,
  webhook: Webhook,
};

const SCALAR_OVERRIDE_FIELDS = [
  "navLabel",
  "navDescription",
  "metaTitle",
  "metaDescription",
  "eyebrow",
  "title",
  "subtitle",
  "heroImage",
  "primaryCtaLabel",
  "primaryCtaHref",
  "secondaryCtaLabel",
  "secondaryCtaHref",
  "capabilitiesTitle",
  "capabilitiesSubtitle",
  "workflowTitle",
  "workflowSubtitle",
  "outcomesTitle",
  "ctaTitle",
  "ctaSubtitle",
  "ctaButtonLabel",
  "ctaButtonHref",
] as const;

function normalizeMetrics(items: MarketingMetricItem[]): MarketingMetricItem[] {
  return items.map((m) => {
    const note = m.note?.trim();
    return note
      ? { value: m.value.trim(), label: m.label.trim(), note }
      : { value: m.value.trim(), label: m.label.trim() };
  });
}

function normalizeCapabilities(items: MarketingCapabilityItem[]): MarketingCapabilityItem[] {
  return items.map((c) => {
    const bullets = (c.bullets ?? [])
      .map((b) => b.trim())
      .filter(Boolean)
      .slice(0, MAX_BULLETS);
    return bullets.length > 0
      ? { icon: c.icon, title: c.title.trim(), description: c.description.trim(), bullets }
      : { icon: c.icon, title: c.title.trim(), description: c.description.trim() };
  });
}

function normalizeWorkflowSteps(items: MarketingWorkflowStep[]): MarketingWorkflowStep[] {
  return items.map((s) => {
    const step = s.step?.trim();
    return step
      ? { step, title: s.title.trim(), description: s.description.trim() }
      : { title: s.title.trim(), description: s.description.trim() };
  });
}

function normalizeOutcomes(items: string[]): string[] {
  return items.map((o) => o.trim()).filter(Boolean);
}

function normalizeFaqs(items: MarketingFaqItem[]): MarketingFaqItem[] {
  return items.map((f) => ({
    question: f.question.trim(),
    answer: f.answer.trim(),
  }));
}

function computePageOverride(
  base: MarketingPageDefinition,
  draft: MarketingPageDefinition,
): MarketingPageOverride | undefined {
  const out: MarketingPageOverride = {};

  if (draft.status !== base.status) out.status = draft.status;
  if (draft.showInMegaNav !== base.showInMegaNav) out.showInMegaNav = draft.showInMegaNav;

  for (const field of SCALAR_OVERRIDE_FIELDS) {
    const nextVal = (draft[field] ?? "").trim();
    const baseVal = (base[field] ?? "").trim();
    if (nextVal && nextVal !== baseVal) {
      out[field] = nextVal;
    }
  }

  const nextMetrics = normalizeMetrics(draft.metrics);
  if (
    nextMetrics.length > 0 &&
    JSON.stringify(nextMetrics) !== JSON.stringify(normalizeMetrics(base.metrics))
  ) {
    out.metrics = nextMetrics;
  }

  const nextCapabilities = normalizeCapabilities(draft.capabilities);
  if (
    nextCapabilities.length > 0 &&
    JSON.stringify(nextCapabilities) !== JSON.stringify(normalizeCapabilities(base.capabilities))
  ) {
    out.capabilities = nextCapabilities;
  }

  const nextSteps = normalizeWorkflowSteps(draft.workflowSteps);
  if (
    nextSteps.length > 0 &&
    JSON.stringify(nextSteps) !== JSON.stringify(normalizeWorkflowSteps(base.workflowSteps))
  ) {
    out.workflowSteps = nextSteps;
  }

  const nextOutcomes = normalizeOutcomes(draft.outcomes);
  if (
    nextOutcomes.length > 0 &&
    JSON.stringify(nextOutcomes) !== JSON.stringify(normalizeOutcomes(base.outcomes))
  ) {
    out.outcomes = nextOutcomes;
  }

  const nextFaqs = normalizeFaqs(draft.faqs);
  if (
    nextFaqs.length > 0 &&
    JSON.stringify(nextFaqs) !== JSON.stringify(normalizeFaqs(base.faqs))
  ) {
    out.faqs = nextFaqs;
  }

  return Object.keys(out).length > 0 ? out : undefined;
}

function moveArrayItem<T>(items: T[], from: number, to: number): T[] {
  if (to < 0 || to >= items.length || from === to) return items;
  const copy = [...items];
  const [moved] = copy.splice(from, 1);
  copy.splice(to, 0, moved);
  return copy;
}

function FieldGroup({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5 min-w-0">
      <Label className="text-xs font-medium text-foreground">{label}</Label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function ArrayItemHeader({
  title,
  index,
  total,
  onMoveUp,
  onMoveDown,
  onRemove,
  moveUpLabel,
  moveDownLabel,
  removeLabel,
}: {
  title: string;
  index: number;
  total: number;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
  moveUpLabel: string;
  moveDownLabel: string;
  removeLabel: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs font-semibold text-muted-foreground">{title}</span>
      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="iconXS"
          onClick={onMoveUp}
          disabled={index === 0}
          aria-label={moveUpLabel}
          title={moveUpLabel}
        >
          <ArrowUp className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="iconXS"
          onClick={onMoveDown}
          disabled={index >= total - 1}
          aria-label={moveDownLabel}
          title={moveDownLabel}
        >
          <ArrowDown className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="iconXS"
          onClick={onRemove}
          aria-label={removeLabel}
          title={removeLabel}
          className="text-destructive hover:text-destructive"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

function EmptyArrayNotice({
  message,
  restoreLabel,
  onRestore,
}: {
  message: string;
  restoreLabel: string;
  onRestore: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-between gap-3 rounded-[12px] border border-dashed border-[var(--control-border)] bg-[var(--bg-layer-1)] p-4 text-center sm:flex-row sm:text-left">
      <p className="text-xs text-muted-foreground">{message}</p>
      <Button type="button" variant="light" size="sm" onClick={onRestore}>
        <RotateCcw className="h-3.5 w-3.5" />
        {restoreLabel}
      </Button>
    </div>
  );
}

export function MarketingPagesCms() {
  const { t } = useTranslation("admin");
  const qc = useQueryClient();
  const getFn = useServerFn(getPlatformSettings);
  const setFn = useServerFn(updatePlatformSetting);

  const settingsQuery = useQuery({
    queryKey: ["admin", "platform-settings"],
    queryFn: () => getFn(),
  });

  const savedOverrides = useMemo(
    () => sanitizeMarketingPagesOverrides(settingsQuery.data?.marketing_pages?.value),
    [settingsQuery.data?.marketing_pages?.value],
  );

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [search, setSearch] = useState("");
  const [selectedKey, setSelectedKey] = useState<string>(() => {
    const first = ALL_MARKETING_PAGES[0];
    return first ? getMarketingPageKey(first.category, first.slug) : "features/unified-inbox";
  });
  const [activeTab, setActiveTab] = useState("overview");
  const [editedPages, setEditedPages] = useState<Record<string, MarketingPageDefinition>>({});

  const saveMutation = useMutation({
    mutationFn: (value: MarketingPagesOverridesMap) =>
      setFn({ data: { key: "marketing_pages", value } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "platform-settings"] });
      qc.invalidateQueries({ queryKey: MARKETING_PAGES_QUERY_KEY });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const getSavedPage = useCallback(
    (base: MarketingPageDefinition): MarketingPageDefinition => {
      const key = getMarketingPageKey(base.category, base.slug);
      return mergeMarketingPage(base, savedOverrides[key]);
    },
    [savedOverrides],
  );

  const getEffectivePage = useCallback(
    (base: MarketingPageDefinition): MarketingPageDefinition => {
      const key = getMarketingPageKey(base.category, base.slug);
      return editedPages[key] ?? getSavedPage(base);
    },
    [editedPages, getSavedPage],
  );

  const isKeyDirty = useCallback(
    (key: string): boolean => {
      const base = MARKETING_PAGE_BY_KEY[key];
      const edited = editedPages[key];
      if (!base || !edited) return false;
      return JSON.stringify(edited) !== JSON.stringify(getSavedPage(base));
    },
    [editedPages, getSavedPage],
  );

  const dirtyKeys = useMemo(
    () => Object.keys(editedPages).filter((key) => isKeyDirty(key)),
    [editedPages, isKeyDirty],
  );
  const hasAnyDirty = dirtyKeys.length > 0;

  const basePage = MARKETING_PAGE_BY_KEY[selectedKey] ?? ALL_MARKETING_PAGES[0];
  const currentKey = getMarketingPageKey(basePage.category, basePage.slug);
  const currentPage = getEffectivePage(basePage);
  const hasSavedOverride = Boolean(savedOverrides[currentKey]);
  const isSelectedDirty = isKeyDirty(currentKey);

  const customizedCount = useMemo(
    () =>
      ALL_MARKETING_PAGES.filter((p) =>
        Boolean(savedOverrides[getMarketingPageKey(p.category, p.slug)]),
      ).length,
    [savedOverrides],
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<CategoryFilter, number> = {
      all: ALL_MARKETING_PAGES.length,
      features: 0,
      product: 0,
      solutions: 0,
    };
    for (const p of ALL_MARKETING_PAGES) {
      counts[p.category] += 1;
    }
    return counts;
  }, []);

  const filteredPages = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ALL_MARKETING_PAGES.filter((base) => {
      if (categoryFilter !== "all" && base.category !== categoryFilter) return false;
      if (!q) return true;
      const effective = getEffectivePage(base);
      const key = getMarketingPageKey(base.category, base.slug);
      return (
        key.toLowerCase().includes(q) ||
        effective.navLabel.toLowerCase().includes(q) ||
        effective.title.toLowerCase().includes(q) ||
        effective.navDescription.toLowerCase().includes(q)
      );
    });
  }, [categoryFilter, getEffectivePage, search]);

  const updateCurrentPage = useCallback(
    (updater: (prev: MarketingPageDefinition) => MarketingPageDefinition) => {
      setEditedPages((prev) => {
        const current = prev[currentKey] ?? getSavedPage(basePage);
        return {
          ...prev,
          [currentKey]: updater(current),
        };
      });
    },
    [basePage, currentKey, getSavedPage],
  );

  const updateField = useCallback(
    <K extends keyof MarketingPageDefinition>(field: K, value: MarketingPageDefinition[K]) => {
      updateCurrentPage((prev) => ({ ...prev, [field]: value }));
    },
    [updateCurrentPage],
  );

  const validateEditedPage = useCallback(
    (page: MarketingPageDefinition): string | null => {
      const label = page.navLabel.trim() || page.slug;
      const hrefs = [page.primaryCtaHref, page.secondaryCtaHref ?? "", page.ctaButtonHref];
      if (hrefs.some((href) => href.trim() && !sanitizeMarketingHref(href))) {
        return t("marketingPagesCms.toasts.invalidHref", { page: label });
      }
      if (page.heroImage?.trim() && !sanitizeMarketingHeroImage(page.heroImage)) {
        return t("marketingPagesCms.toasts.invalidHeroImage", { page: label });
      }
      if (
        page.metrics.length === 0 ||
        page.capabilities.length === 0 ||
        page.workflowSteps.length === 0 ||
        page.outcomes.length === 0 ||
        page.faqs.length === 0
      ) {
        return t("marketingPagesCms.toasts.emptySectionArray", { page: label });
      }
      if (page.metrics.some((m) => !m.value.trim() || !m.label.trim())) {
        return t("marketingPagesCms.toasts.incompleteMetric", { page: label });
      }
      if (page.capabilities.some((c) => !c.title.trim() || !c.description.trim())) {
        return t("marketingPagesCms.toasts.incompleteCapability", { page: label });
      }
      if (page.workflowSteps.some((s) => !s.title.trim() || !s.description.trim())) {
        return t("marketingPagesCms.toasts.incompleteStep", { page: label });
      }
      if (page.outcomes.some((o) => !o.trim())) {
        return t("marketingPagesCms.toasts.emptyOutcome", { page: label });
      }
      if (page.faqs.some((f) => !f.question.trim() || !f.answer.trim())) {
        return t("marketingPagesCms.toasts.incompleteFaq", { page: label });
      }
      return null;
    },
    [t],
  );

  const handleSaveAll = () => {
    for (const key of dirtyKeys) {
      const page = editedPages[key];
      if (!page) continue;
      const errMsg = validateEditedPage(page);
      if (errMsg) {
        setSelectedKey(key);
        toast.error(errMsg);
        return;
      }
    }

    const nextMap: MarketingPagesOverridesMap = {};
    for (const base of ALL_MARKETING_PAGES) {
      const key = getMarketingPageKey(base.category, base.slug);
      const edited = editedPages[key];
      const override = edited ? computePageOverride(base, edited) : savedOverrides[key];
      if (override && Object.keys(override).length > 0) {
        nextMap[key] = override;
      }
    }

    const sanitized = sanitizeMarketingPagesOverrides(nextMap);
    saveMutation.mutate(sanitized, {
      onSuccess: () => {
        setEditedPages({});
        toast.success(t("marketingPagesCms.toasts.saved"));
      },
    });
  };

  const handleDiscardCurrent = () => {
    setEditedPages((prev) => {
      if (!(currentKey in prev)) return prev;
      const next = { ...prev };
      delete next[currentKey];
      return next;
    });
  };

  const handleResetCurrentToDefault = () => {
    setEditedPages((prev) => {
      if (!(currentKey in prev)) return prev;
      const next = { ...prev };
      delete next[currentKey];
      return next;
    });

    if (!hasSavedOverride) {
      toast.success(t("marketingPagesCms.toasts.reset"));
      return;
    }

    const nextMap: MarketingPagesOverridesMap = { ...savedOverrides };
    delete nextMap[currentKey];

    // Preserve any other pages' unsaved local edits only as saved values on server;
    // reset targets only this page's persisted override.
    saveMutation.mutate(sanitizeMarketingPagesOverrides(nextMap), {
      onSuccess: () => {
        toast.success(t("marketingPagesCms.toasts.reset"));
      },
    });
  };

  if (settingsQuery.isLoading) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-sm text-muted-foreground">
          {t("marketingPagesCms.loading")}
        </CardContent>
      </Card>
    );
  }

  if (settingsQuery.isError) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
          <p className="text-sm text-muted-foreground">{t("marketingPagesCms.loadError")}</p>
          <Button variant="light" size="sm" onClick={() => void settingsQuery.refetch()}>
            {t("marketingPagesCms.retry")}
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[330px_minmax(0,1fr)] items-start">
      {/* Master list */}
      <Card className="lg:sticky lg:top-4">
        <CardHeader className="space-y-3 pb-3">
          <div className="flex items-center justify-between gap-2">
            <CardTitle>{t("marketingPagesCms.pageTitle")}</CardTitle>
            <Badge variant="neutral" size="xs">
              {t("marketingPagesCms.customizedCount", {
                customized: customizedCount,
                total: ALL_MARKETING_PAGES.length,
              })}
            </Badge>
          </div>

          <SearchBox
            size="sm"
            value={search}
            onValueChange={setSearch}
            placeholder={t("marketingPagesCms.searchPlaceholder")}
            aria-label={t("marketingPagesCms.searchAriaLabel")}
          />

          <div className="flex flex-wrap gap-1.5">
            {(["all", ...MARKETING_PAGE_CATEGORIES] as const).map((cat) => (
              <FilterChip
                key={cat}
                active={categoryFilter === cat}
                onClick={() => setCategoryFilter(cat)}
              >
                <span>{t(`marketingPagesCms.categories.${cat}`)}</span>
                <span className="tabular-nums opacity-70">{categoryCounts[cat]}</span>
              </FilterChip>
            ))}
          </div>
        </CardHeader>

        <CardContent className="pt-0">
          {filteredPages.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">
              {t("marketingPagesCms.noPagesMatch")}
            </p>
          ) : (
            <div className="max-h-[560px] space-y-1.5 overflow-y-auto pr-1">
              {filteredPages.map((base) => {
                const key = getMarketingPageKey(base.category, base.slug);
                const effective = getEffectivePage(base);
                const active = key === currentKey;
                const customized = Boolean(savedOverrides[key]);
                const dirty = isKeyDirty(key);

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedKey(key)}
                    aria-current={active ? "true" : undefined}
                    className={cn(
                      "control-focus w-full cursor-pointer rounded-[10px] border px-3 py-2.5 text-left transition-colors",
                      active
                        ? "border-[var(--brand-border)] bg-[var(--brand-soft)]"
                        : "border-transparent hover:border-[var(--hairline)] hover:bg-[var(--bg-row-hover)]",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="min-w-0 truncate text-[13.5px] font-medium text-foreground">
                        {effective.navLabel}
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        {!effective.showInMegaNav ? (
                          <EyeOff
                            className="h-3.5 w-3.5 text-muted-foreground"
                            aria-label={t("marketingPagesCms.status.hiddenFromNav")}
                          />
                        ) : null}
                        <Badge
                          variant={effective.status === "published" ? "success" : "warning"}
                          size="xs"
                        >
                          {effective.status === "published"
                            ? t("marketingPagesCms.status.published")
                            : t("marketingPagesCms.status.draft")}
                        </Badge>
                      </div>
                    </div>

                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="truncate font-mono text-[11px] text-muted-foreground">
                        {`/${base.category}/${base.slug}`}
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        {dirty ? (
                          <Badge variant="warning" dot size="xs">
                            {t("marketingPagesCms.status.unsaved")}
                          </Badge>
                        ) : customized ? (
                          <Badge variant="info" size="xs">
                            {t("marketingPagesCms.status.customized")}
                          </Badge>
                        ) : null}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Detail Editor */}
      <div className="min-w-0 space-y-4">
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="neutral" size="xs">
                  {t(`marketingPagesCms.categories.${basePage.category}`)}
                </Badge>
                <CardTitle className="truncate">
                  {currentPage.navLabel || basePage.navLabel}
                </CardTitle>
                <Badge
                  variant={currentPage.status === "published" ? "success" : "warning"}
                  dot
                  size="xs"
                >
                  {currentPage.status === "published"
                    ? t("marketingPagesCms.status.published")
                    : t("marketingPagesCms.status.draft")}
                </Badge>
                {hasSavedOverride ? (
                  <Badge variant="info" size="xs">
                    {t("marketingPagesCms.status.customized")}
                  </Badge>
                ) : null}
                {isSelectedDirty ? (
                  <Badge variant="warning" dot size="xs">
                    {t("marketingPagesCms.status.unsavedChanges")}
                  </Badge>
                ) : null}
              </div>
              <CardDescription className="font-mono text-xs">
                {`/${basePage.category}/${basePage.slug}`}
              </CardDescription>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Button asChild variant="light" size="sm">
                <a
                  href={`/${basePage.category}/${basePage.slug}?preview=1`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {t("marketingPagesCms.actions.viewPage")}
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </Button>

              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={(!hasSavedOverride && !isSelectedDirty) || saveMutation.isPending}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {t("marketingPagesCms.actions.resetToDefault")}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>{t("marketingPagesCms.resetDialog.title")}</AlertDialogTitle>
                    <AlertDialogDescription>
                      {t("marketingPagesCms.resetDialog.description", {
                        page: basePage.navLabel,
                      })}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>
                      {t("marketingPagesCms.resetDialog.cancel")}
                    </AlertDialogCancel>
                    <AlertDialogAction onClick={handleResetCurrentToDefault}>
                      {t("marketingPagesCms.resetDialog.confirm")}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>

              {isSelectedDirty ? (
                <Button type="button" variant="ghost" size="sm" onClick={handleDiscardCurrent}>
                  <Undo2 className="h-3.5 w-3.5" />
                  {t("marketingPagesCms.actions.discard")}
                </Button>
              ) : null}

              <Button
                type="button"
                size="sm"
                onClick={handleSaveAll}
                disabled={!hasAnyDirty || saveMutation.isPending}
              >
                <Save className="h-4 w-4" />
                {saveMutation.isPending
                  ? t("marketingPagesCms.actions.saving")
                  : t("marketingPagesCms.actions.saveChanges")}
              </Button>
            </div>
          </CardHeader>
        </Card>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList variant="underline">
            <TabsTrigger value="overview">{t("marketingPagesCms.tabs.overview")}</TabsTrigger>
            <TabsTrigger value="metrics">{t("marketingPagesCms.tabs.metrics")}</TabsTrigger>
            <TabsTrigger value="capabilities">
              {t("marketingPagesCms.tabs.capabilities")}
            </TabsTrigger>
            <TabsTrigger value="faqs">{t("marketingPagesCms.tabs.faqs")}</TabsTrigger>
          </TabsList>

          {/* Tab 1: Overview & Hero */}
          <TabsContent value="overview" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>{t("marketingPagesCms.sections.visibilityAndNav")}</CardTitle>
                <CardDescription>
                  {t("marketingPagesCms.sections.visibilityAndNavDesc")}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="flex items-center justify-between gap-4 rounded-[12px] border border-[var(--hairline)] p-3.5">
                    <div className="min-w-0 space-y-0.5">
                      <Label className="text-sm font-medium">
                        {t("marketingPagesCms.fields.publishedLabel")}
                      </Label>
                      <p className="text-xs text-muted-foreground">
                        {t("marketingPagesCms.fields.publishedHint")}
                      </p>
                    </div>
                    <Switch
                      checked={currentPage.status === "published"}
                      onCheckedChange={(checked) =>
                        updateField("status", checked ? "published" : "draft")
                      }
                      aria-label={t("marketingPagesCms.fields.publishedLabel")}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-4 rounded-[12px] border border-[var(--hairline)] p-3.5">
                    <div className="min-w-0 space-y-0.5">
                      <Label className="text-sm font-medium">
                        {t("marketingPagesCms.fields.showInMegaNavLabel")}
                      </Label>
                      <p className="text-xs text-muted-foreground">
                        {t("marketingPagesCms.fields.showInMegaNavHint")}
                      </p>
                    </div>
                    <Switch
                      checked={currentPage.showInMegaNav}
                      onCheckedChange={(checked) => updateField("showInMegaNav", checked)}
                      aria-label={t("marketingPagesCms.fields.showInMegaNavLabel")}
                    />
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <FieldGroup label={t("marketingPagesCms.fields.navLabel")}>
                    <Input
                      value={currentPage.navLabel}
                      maxLength={80}
                      placeholder={basePage.navLabel}
                      onChange={(e) => updateField("navLabel", e.target.value)}
                    />
                  </FieldGroup>
                  <FieldGroup label={t("marketingPagesCms.fields.navDescription")}>
                    <Input
                      value={currentPage.navDescription}
                      maxLength={200}
                      placeholder={basePage.navDescription}
                      onChange={(e) => updateField("navDescription", e.target.value)}
                    />
                  </FieldGroup>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t("marketingPagesCms.sections.heroAndCtas")}</CardTitle>
                <CardDescription>{t("marketingPagesCms.sections.heroAndCtasDesc")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <FieldGroup label={t("marketingPagesCms.fields.eyebrow")}>
                    <Input
                      value={currentPage.eyebrow}
                      maxLength={80}
                      placeholder={basePage.eyebrow}
                      onChange={(e) => updateField("eyebrow", e.target.value)}
                    />
                  </FieldGroup>
                  <FieldGroup label={t("marketingPagesCms.fields.heroTitle")}>
                    <Input
                      value={currentPage.title}
                      maxLength={200}
                      placeholder={basePage.title}
                      onChange={(e) => updateField("title", e.target.value)}
                    />
                  </FieldGroup>
                </div>

                <FieldGroup label={t("marketingPagesCms.fields.heroSubtitle")}>
                  <Textarea
                    rows={3}
                    value={currentPage.subtitle}
                    maxLength={800}
                    placeholder={basePage.subtitle}
                    onChange={(e) => updateField("subtitle", e.target.value)}
                  />
                </FieldGroup>

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label className="text-xs font-medium text-foreground">
                      {t("marketingPagesCms.fields.heroImage")}
                    </Label>
                    {(currentPage.heroImage ?? "") !== (basePage.heroImage ?? "") && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() => updateField("heroImage", basePage.heroImage ?? "")}
                      >
                        <RotateCcw className="h-3 w-3" />
                        {t("marketingPagesCms.actions.restoreDefaultImage")}
                      </Button>
                    )}
                  </div>
                  <ImageDropUpload
                    label={t("marketingPagesCms.fields.heroImage")}
                    labelHidden
                    value={currentPage.heroImage ?? ""}
                    onChange={(url) => updateField("heroImage", url)}
                    scope={{ kind: "platform" }}
                    slot={`marketing-${basePage.category}-${basePage.slug}`}
                    hint={t("marketingPagesCms.fields.heroImageHint")}
                  />
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <FieldGroup label={t("marketingPagesCms.fields.primaryCtaLabel")}>
                    <Input
                      value={currentPage.primaryCtaLabel}
                      maxLength={80}
                      placeholder={basePage.primaryCtaLabel}
                      onChange={(e) => updateField("primaryCtaLabel", e.target.value)}
                    />
                  </FieldGroup>
                  <FieldGroup
                    label={t("marketingPagesCms.fields.primaryCtaHref")}
                    hint={t("marketingPagesCms.fields.hrefHint")}
                  >
                    <Input
                      value={currentPage.primaryCtaHref}
                      maxLength={2048}
                      placeholder={t("marketingPagesCms.placeholders.href")}
                      onChange={(e) => updateField("primaryCtaHref", e.target.value)}
                    />
                  </FieldGroup>
                  <FieldGroup label={t("marketingPagesCms.fields.secondaryCtaLabel")}>
                    <Input
                      value={currentPage.secondaryCtaLabel ?? ""}
                      maxLength={80}
                      placeholder={basePage.secondaryCtaLabel ?? ""}
                      onChange={(e) => updateField("secondaryCtaLabel", e.target.value)}
                    />
                  </FieldGroup>
                  <FieldGroup
                    label={t("marketingPagesCms.fields.secondaryCtaHref")}
                    hint={t("marketingPagesCms.fields.hrefHint")}
                  >
                    <Input
                      value={currentPage.secondaryCtaHref ?? ""}
                      maxLength={2048}
                      placeholder={
                        basePage.secondaryCtaHref ?? t("marketingPagesCms.placeholders.href")
                      }
                      onChange={(e) => updateField("secondaryCtaHref", e.target.value)}
                    />
                  </FieldGroup>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t("marketingPagesCms.sections.seoMetadata")}</CardTitle>
                <CardDescription>{t("marketingPagesCms.sections.seoMetadataDesc")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <FieldGroup label={t("marketingPagesCms.fields.metaTitle")}>
                  <Input
                    value={currentPage.metaTitle}
                    maxLength={160}
                    placeholder={basePage.metaTitle}
                    onChange={(e) => updateField("metaTitle", e.target.value)}
                  />
                </FieldGroup>
                <FieldGroup label={t("marketingPagesCms.fields.metaDescription")}>
                  <Textarea
                    rows={2}
                    value={currentPage.metaDescription}
                    maxLength={400}
                    placeholder={basePage.metaDescription}
                    onChange={(e) => updateField("metaDescription", e.target.value)}
                  />
                </FieldGroup>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab 2: Metrics & Outcomes */}
          <TabsContent value="metrics" className="space-y-4">
            <Card>
              <CardHeader className="flex flex-row items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <CardTitle>{t("marketingPagesCms.sections.metricsTitle")}</CardTitle>
                  <CardDescription>
                    {t("marketingPagesCms.sections.metricsDesc", { max: MAX_METRICS })}
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  variant="light"
                  size="sm"
                  disabled={currentPage.metrics.length >= MAX_METRICS}
                  onClick={() =>
                    updateField("metrics", [
                      ...currentPage.metrics,
                      { value: "", label: "", note: "" },
                    ])
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  {t("marketingPagesCms.actions.addMetric")}
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                {currentPage.metrics.length === 0 ? (
                  <EmptyArrayNotice
                    message={t("marketingPagesCms.itemLabels.emptyList")}
                    restoreLabel={t("marketingPagesCms.actions.restoreDefaults")}
                    onRestore={() => updateField("metrics", basePage.metrics)}
                  />
                ) : (
                  currentPage.metrics.map((metric, idx) => (
                    <div
                      key={idx}
                      className="rounded-[12px] border border-[var(--hairline)] p-4 space-y-3"
                    >
                      <ArrayItemHeader
                        title={t("marketingPagesCms.itemLabels.metricItem", { index: idx + 1 })}
                        index={idx}
                        total={currentPage.metrics.length}
                        onMoveUp={() =>
                          updateField("metrics", moveArrayItem(currentPage.metrics, idx, idx - 1))
                        }
                        onMoveDown={() =>
                          updateField("metrics", moveArrayItem(currentPage.metrics, idx, idx + 1))
                        }
                        onRemove={() =>
                          updateField(
                            "metrics",
                            currentPage.metrics.filter((_, i) => i !== idx),
                          )
                        }
                        moveUpLabel={t("marketingPagesCms.actions.moveUp")}
                        moveDownLabel={t("marketingPagesCms.actions.moveDown")}
                        removeLabel={t("marketingPagesCms.actions.remove")}
                      />
                      <div className="grid gap-3 md:grid-cols-3">
                        <FieldGroup label={t("marketingPagesCms.fields.metricValue")}>
                          <Input
                            value={metric.value}
                            maxLength={40}
                            placeholder={t("marketingPagesCms.placeholders.metricValue")}
                            onChange={(e) => {
                              const next = [...currentPage.metrics];
                              next[idx] = { ...metric, value: e.target.value };
                              updateField("metrics", next);
                            }}
                          />
                        </FieldGroup>
                        <FieldGroup label={t("marketingPagesCms.fields.metricLabel")}>
                          <Input
                            value={metric.label}
                            maxLength={80}
                            placeholder={t("marketingPagesCms.placeholders.metricLabel")}
                            onChange={(e) => {
                              const next = [...currentPage.metrics];
                              next[idx] = { ...metric, label: e.target.value };
                              updateField("metrics", next);
                            }}
                          />
                        </FieldGroup>
                        <FieldGroup label={t("marketingPagesCms.fields.metricNote")}>
                          <Input
                            value={metric.note ?? ""}
                            maxLength={160}
                            placeholder={t("marketingPagesCms.placeholders.metricNote")}
                            onChange={(e) => {
                              const next = [...currentPage.metrics];
                              next[idx] = { ...metric, note: e.target.value };
                              updateField("metrics", next);
                            }}
                          />
                        </FieldGroup>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <CardTitle>{t("marketingPagesCms.sections.outcomesTitle")}</CardTitle>
                  <CardDescription>
                    {t("marketingPagesCms.sections.outcomesDesc", { max: MAX_OUTCOMES })}
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  variant="light"
                  size="sm"
                  disabled={currentPage.outcomes.length >= MAX_OUTCOMES}
                  onClick={() => updateField("outcomes", [...currentPage.outcomes, ""])}
                >
                  <Plus className="h-3.5 w-3.5" />
                  {t("marketingPagesCms.actions.addOutcome")}
                </Button>
              </CardHeader>
              <CardContent className="space-y-4">
                <FieldGroup label={t("marketingPagesCms.fields.outcomesSectionTitle")}>
                  <Input
                    value={currentPage.outcomesTitle}
                    maxLength={160}
                    placeholder={basePage.outcomesTitle}
                    onChange={(e) => updateField("outcomesTitle", e.target.value)}
                  />
                </FieldGroup>

                {currentPage.outcomes.length === 0 ? (
                  <EmptyArrayNotice
                    message={t("marketingPagesCms.itemLabels.emptyList")}
                    restoreLabel={t("marketingPagesCms.actions.restoreDefaults")}
                    onRestore={() => updateField("outcomes", basePage.outcomes)}
                  />
                ) : (
                  <div className="space-y-2.5">
                    {currentPage.outcomes.map((outcome, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <Input
                          value={outcome}
                          maxLength={240}
                          aria-label={t("marketingPagesCms.fields.outcomeItem", {
                            index: idx + 1,
                          })}
                          placeholder={t("marketingPagesCms.placeholders.outcome")}
                          onChange={(e) => {
                            const next = [...currentPage.outcomes];
                            next[idx] = e.target.value;
                            updateField("outcomes", next);
                          }}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="iconXS"
                          disabled={idx === 0}
                          aria-label={t("marketingPagesCms.actions.moveUp")}
                          onClick={() =>
                            updateField(
                              "outcomes",
                              moveArrayItem(currentPage.outcomes, idx, idx - 1),
                            )
                          }
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="iconXS"
                          disabled={idx >= currentPage.outcomes.length - 1}
                          aria-label={t("marketingPagesCms.actions.moveDown")}
                          onClick={() =>
                            updateField(
                              "outcomes",
                              moveArrayItem(currentPage.outcomes, idx, idx + 1),
                            )
                          }
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="iconXS"
                          aria-label={t("marketingPagesCms.actions.remove")}
                          className="text-destructive hover:text-destructive"
                          onClick={() =>
                            updateField(
                              "outcomes",
                              currentPage.outcomes.filter((_, i) => i !== idx),
                            )
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab 3: Capabilities & Workflow */}
          <TabsContent value="capabilities" className="space-y-4">
            <Card>
              <CardHeader className="flex flex-row items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <CardTitle>{t("marketingPagesCms.sections.capabilitiesTitle")}</CardTitle>
                  <CardDescription>
                    {t("marketingPagesCms.sections.capabilitiesDesc", { max: MAX_CAPABILITIES })}
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  variant="light"
                  size="sm"
                  disabled={currentPage.capabilities.length >= MAX_CAPABILITIES}
                  onClick={() =>
                    updateField("capabilities", [
                      ...currentPage.capabilities,
                      { icon: "sparkles", title: "", description: "", bullets: [] },
                    ])
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  {t("marketingPagesCms.actions.addCapability")}
                </Button>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <FieldGroup label={t("marketingPagesCms.fields.capabilitiesSectionTitle")}>
                    <Input
                      value={currentPage.capabilitiesTitle}
                      maxLength={160}
                      placeholder={basePage.capabilitiesTitle}
                      onChange={(e) => updateField("capabilitiesTitle", e.target.value)}
                    />
                  </FieldGroup>
                  <FieldGroup label={t("marketingPagesCms.fields.capabilitiesSectionSubtitle")}>
                    <Input
                      value={currentPage.capabilitiesSubtitle}
                      maxLength={600}
                      placeholder={basePage.capabilitiesSubtitle}
                      onChange={(e) => updateField("capabilitiesSubtitle", e.target.value)}
                    />
                  </FieldGroup>
                </div>

                {currentPage.capabilities.length === 0 ? (
                  <EmptyArrayNotice
                    message={t("marketingPagesCms.itemLabels.emptyList")}
                    restoreLabel={t("marketingPagesCms.actions.restoreDefaults")}
                    onRestore={() => updateField("capabilities", basePage.capabilities)}
                  />
                ) : (
                  <div className="space-y-3">
                    {currentPage.capabilities.map((cap, idx) => (
                      <div
                        key={idx}
                        className="rounded-[12px] border border-[var(--hairline)] p-4 space-y-3"
                      >
                        <ArrayItemHeader
                          title={t("marketingPagesCms.itemLabels.capabilityItem", {
                            index: idx + 1,
                          })}
                          index={idx}
                          total={currentPage.capabilities.length}
                          onMoveUp={() =>
                            updateField(
                              "capabilities",
                              moveArrayItem(currentPage.capabilities, idx, idx - 1),
                            )
                          }
                          onMoveDown={() =>
                            updateField(
                              "capabilities",
                              moveArrayItem(currentPage.capabilities, idx, idx + 1),
                            )
                          }
                          onRemove={() =>
                            updateField(
                              "capabilities",
                              currentPage.capabilities.filter((_, i) => i !== idx),
                            )
                          }
                          moveUpLabel={t("marketingPagesCms.actions.moveUp")}
                          moveDownLabel={t("marketingPagesCms.actions.moveDown")}
                          removeLabel={t("marketingPagesCms.actions.remove")}
                        />

                        <div className="grid gap-3 md:grid-cols-[200px_minmax(0,1fr)]">
                          <FieldGroup label={t("marketingPagesCms.fields.capabilityIcon")}>
                            <Select
                              value={cap.icon}
                              onValueChange={(val) => {
                                const next = [...currentPage.capabilities];
                                next[idx] = { ...cap, icon: val as MarketingIconKey };
                                updateField("capabilities", next);
                              }}
                            >
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {MARKETING_ICON_KEYS.map((iconKey) => {
                                  const IconComp = MARKETING_ICON_MAP[iconKey] ?? Sparkles;
                                  return (
                                    <SelectItem key={iconKey} value={iconKey}>
                                      <span className="inline-flex items-center gap-2">
                                        <IconComp className="h-3.5 w-3.5 shrink-0" />
                                        <span>{t(`marketingPagesCms.icons.${iconKey}`)}</span>
                                      </span>
                                    </SelectItem>
                                  );
                                })}
                              </SelectContent>
                            </Select>
                          </FieldGroup>

                          <FieldGroup label={t("marketingPagesCms.fields.capabilityTitle")}>
                            <Input
                              value={cap.title}
                              maxLength={120}
                              onChange={(e) => {
                                const next = [...currentPage.capabilities];
                                next[idx] = { ...cap, title: e.target.value };
                                updateField("capabilities", next);
                              }}
                            />
                          </FieldGroup>
                        </div>

                        <FieldGroup label={t("marketingPagesCms.fields.capabilityDescription")}>
                          <Textarea
                            rows={2}
                            value={cap.description}
                            maxLength={500}
                            onChange={(e) => {
                              const next = [...currentPage.capabilities];
                              next[idx] = { ...cap, description: e.target.value };
                              updateField("capabilities", next);
                            }}
                          />
                        </FieldGroup>

                        <FieldGroup
                          label={t("marketingPagesCms.fields.capabilityBullets", {
                            max: MAX_BULLETS,
                          })}
                        >
                          <Textarea
                            rows={3}
                            value={(cap.bullets ?? []).join("\n")}
                            onChange={(e) => {
                              const next = [...currentPage.capabilities];
                              next[idx] = {
                                ...cap,
                                bullets: e.target.value.split("\n").slice(0, MAX_BULLETS),
                              };
                              updateField("capabilities", next);
                            }}
                          />
                        </FieldGroup>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <CardTitle>{t("marketingPagesCms.sections.workflowTitle")}</CardTitle>
                  <CardDescription>
                    {t("marketingPagesCms.sections.workflowDesc", { max: MAX_WORKFLOW_STEPS })}
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  variant="light"
                  size="sm"
                  disabled={currentPage.workflowSteps.length >= MAX_WORKFLOW_STEPS}
                  onClick={() =>
                    updateField("workflowSteps", [
                      ...currentPage.workflowSteps,
                      {
                        step: String(currentPage.workflowSteps.length + 1).padStart(2, "0"),
                        title: "",
                        description: "",
                      },
                    ])
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  {t("marketingPagesCms.actions.addStep")}
                </Button>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <FieldGroup label={t("marketingPagesCms.fields.workflowSectionTitle")}>
                    <Input
                      value={currentPage.workflowTitle}
                      maxLength={160}
                      placeholder={basePage.workflowTitle}
                      onChange={(e) => updateField("workflowTitle", e.target.value)}
                    />
                  </FieldGroup>
                  <FieldGroup label={t("marketingPagesCms.fields.workflowSectionSubtitle")}>
                    <Input
                      value={currentPage.workflowSubtitle}
                      maxLength={600}
                      placeholder={basePage.workflowSubtitle}
                      onChange={(e) => updateField("workflowSubtitle", e.target.value)}
                    />
                  </FieldGroup>
                </div>

                {currentPage.workflowSteps.length === 0 ? (
                  <EmptyArrayNotice
                    message={t("marketingPagesCms.itemLabels.emptyList")}
                    restoreLabel={t("marketingPagesCms.actions.restoreDefaults")}
                    onRestore={() => updateField("workflowSteps", basePage.workflowSteps)}
                  />
                ) : (
                  <div className="space-y-3">
                    {currentPage.workflowSteps.map((stepItem, idx) => (
                      <div
                        key={idx}
                        className="rounded-[12px] border border-[var(--hairline)] p-4 space-y-3"
                      >
                        <ArrayItemHeader
                          title={t("marketingPagesCms.itemLabels.stepItem", { index: idx + 1 })}
                          index={idx}
                          total={currentPage.workflowSteps.length}
                          onMoveUp={() =>
                            updateField(
                              "workflowSteps",
                              moveArrayItem(currentPage.workflowSteps, idx, idx - 1),
                            )
                          }
                          onMoveDown={() =>
                            updateField(
                              "workflowSteps",
                              moveArrayItem(currentPage.workflowSteps, idx, idx + 1),
                            )
                          }
                          onRemove={() =>
                            updateField(
                              "workflowSteps",
                              currentPage.workflowSteps.filter((_, i) => i !== idx),
                            )
                          }
                          moveUpLabel={t("marketingPagesCms.actions.moveUp")}
                          moveDownLabel={t("marketingPagesCms.actions.moveDown")}
                          removeLabel={t("marketingPagesCms.actions.remove")}
                        />
                        <div className="grid gap-3 md:grid-cols-[140px_minmax(0,1fr)]">
                          <FieldGroup label={t("marketingPagesCms.fields.stepBadge")}>
                            <Input
                              value={stepItem.step ?? ""}
                              maxLength={16}
                              placeholder={t("marketingPagesCms.placeholders.stepBadge")}
                              onChange={(e) => {
                                const next = [...currentPage.workflowSteps];
                                next[idx] = { ...stepItem, step: e.target.value };
                                updateField("workflowSteps", next);
                              }}
                            />
                          </FieldGroup>
                          <FieldGroup label={t("marketingPagesCms.fields.stepTitle")}>
                            <Input
                              value={stepItem.title}
                              maxLength={120}
                              onChange={(e) => {
                                const next = [...currentPage.workflowSteps];
                                next[idx] = { ...stepItem, title: e.target.value };
                                updateField("workflowSteps", next);
                              }}
                            />
                          </FieldGroup>
                        </div>
                        <FieldGroup label={t("marketingPagesCms.fields.stepDescription")}>
                          <Textarea
                            rows={2}
                            value={stepItem.description}
                            maxLength={500}
                            onChange={(e) => {
                              const next = [...currentPage.workflowSteps];
                              next[idx] = { ...stepItem, description: e.target.value };
                              updateField("workflowSteps", next);
                            }}
                          />
                        </FieldGroup>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab 4: FAQs & Bottom CTA */}
          <TabsContent value="faqs" className="space-y-4">
            <Card>
              <CardHeader className="flex flex-row items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <CardTitle>{t("marketingPagesCms.sections.faqsTitle")}</CardTitle>
                  <CardDescription>
                    {t("marketingPagesCms.sections.faqsDesc", { max: MAX_FAQS })}
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  variant="light"
                  size="sm"
                  disabled={currentPage.faqs.length >= MAX_FAQS}
                  onClick={() =>
                    updateField("faqs", [...currentPage.faqs, { question: "", answer: "" }])
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  {t("marketingPagesCms.actions.addFaq")}
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                {currentPage.faqs.length === 0 ? (
                  <EmptyArrayNotice
                    message={t("marketingPagesCms.itemLabels.emptyList")}
                    restoreLabel={t("marketingPagesCms.actions.restoreDefaults")}
                    onRestore={() => updateField("faqs", basePage.faqs)}
                  />
                ) : (
                  currentPage.faqs.map((faq, idx) => (
                    <div
                      key={idx}
                      className="rounded-[12px] border border-[var(--hairline)] p-4 space-y-3"
                    >
                      <ArrayItemHeader
                        title={t("marketingPagesCms.itemLabels.faqItem", { index: idx + 1 })}
                        index={idx}
                        total={currentPage.faqs.length}
                        onMoveUp={() =>
                          updateField("faqs", moveArrayItem(currentPage.faqs, idx, idx - 1))
                        }
                        onMoveDown={() =>
                          updateField("faqs", moveArrayItem(currentPage.faqs, idx, idx + 1))
                        }
                        onRemove={() =>
                          updateField(
                            "faqs",
                            currentPage.faqs.filter((_, i) => i !== idx),
                          )
                        }
                        moveUpLabel={t("marketingPagesCms.actions.moveUp")}
                        moveDownLabel={t("marketingPagesCms.actions.moveDown")}
                        removeLabel={t("marketingPagesCms.actions.remove")}
                      />
                      <FieldGroup label={t("marketingPagesCms.fields.faqQuestion")}>
                        <Input
                          value={faq.question}
                          maxLength={240}
                          onChange={(e) => {
                            const next = [...currentPage.faqs];
                            next[idx] = { ...faq, question: e.target.value };
                            updateField("faqs", next);
                          }}
                        />
                      </FieldGroup>
                      <FieldGroup label={t("marketingPagesCms.fields.faqAnswer")}>
                        <Textarea
                          rows={3}
                          value={faq.answer}
                          maxLength={1200}
                          onChange={(e) => {
                            const next = [...currentPage.faqs];
                            next[idx] = { ...faq, answer: e.target.value };
                            updateField("faqs", next);
                          }}
                        />
                      </FieldGroup>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t("marketingPagesCms.sections.bottomCtaTitle")}</CardTitle>
                <CardDescription>{t("marketingPagesCms.sections.bottomCtaDesc")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <FieldGroup label={t("marketingPagesCms.fields.ctaTitle")}>
                  <Input
                    value={currentPage.ctaTitle}
                    maxLength={200}
                    placeholder={basePage.ctaTitle}
                    onChange={(e) => updateField("ctaTitle", e.target.value)}
                  />
                </FieldGroup>
                <FieldGroup label={t("marketingPagesCms.fields.ctaSubtitle")}>
                  <Textarea
                    rows={2}
                    value={currentPage.ctaSubtitle}
                    maxLength={600}
                    placeholder={basePage.ctaSubtitle}
                    onChange={(e) => updateField("ctaSubtitle", e.target.value)}
                  />
                </FieldGroup>
                <div className="grid gap-4 md:grid-cols-2">
                  <FieldGroup label={t("marketingPagesCms.fields.ctaButtonLabel")}>
                    <Input
                      value={currentPage.ctaButtonLabel}
                      maxLength={80}
                      placeholder={basePage.ctaButtonLabel}
                      onChange={(e) => updateField("ctaButtonLabel", e.target.value)}
                    />
                  </FieldGroup>
                  <FieldGroup
                    label={t("marketingPagesCms.fields.ctaButtonHref")}
                    hint={t("marketingPagesCms.fields.hrefHint")}
                  >
                    <Input
                      value={currentPage.ctaButtonHref}
                      maxLength={2048}
                      placeholder={basePage.ctaButtonHref}
                      onChange={(e) => updateField("ctaButtonHref", e.target.value)}
                    />
                  </FieldGroup>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
