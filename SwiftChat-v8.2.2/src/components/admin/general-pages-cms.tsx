import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLink, FileText, Plus, RotateCcw, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  getPlatformSettings,
  updatePlatformSetting,
} from "@/lib/admin/platform-settings.functions";
import {
  DEFAULT_GENERAL_PAGES,
  GENERAL_PAGES_QUERY_KEY,
  GENERAL_PAGE_KEYS,
  mergeGeneralPage,
  sanitizeGeneralPagesOverrides,
  type AboutPageConfig,
  type ContactPageConfig,
  type GeneralPageKey,
  type GeneralPagesConfigMap,
  type LegalPageConfig,
} from "@/lib/marketing/general-pages";
import type { Json } from "@/integrations/supabase/types";

const PAGE_META: Record<
  GeneralPageKey,
  { label: string; route: string; kind: "legal" | "about" | "contact" }
> = {
  privacy: { label: "Privacy Policy", route: "/legal/privacy-policy", kind: "legal" },
  terms: { label: "Terms & Conditions", route: "/legal/terms-of-service", kind: "legal" },
  cookies: { label: "Cookie Policy", route: "/legal/cookie-policy", kind: "legal" },
  dpa: { label: "Data Processing (DPA)", route: "/legal/dpa", kind: "legal" },
  about: { label: "About Us", route: "/about", kind: "about" },
  contact: { label: "Contact Us", route: "/contact", kind: "contact" },
};

export function GeneralPagesCms() {
  const qc = useQueryClient();
  const fetchSettings = useServerFn(getPlatformSettings);
  const saveSetting = useServerFn(updatePlatformSetting);

  const { data: settingsMap, isLoading } = useQuery({
    queryKey: ["platform-settings"],
    queryFn: () => fetchSettings(),
  });

  const savedOverrides = useMemo(
    () => sanitizeGeneralPagesOverrides(settingsMap?.general_pages?.value),
    [settingsMap],
  );

  const [selectedKey, setSelectedKey] = useState<GeneralPageKey>("privacy");
  const [draftOverrides, setDraftOverrides] = useState<GeneralPagesConfigMap | null>(null);

  const activeOverrides = draftOverrides ?? savedOverrides;
  const isDirty = draftOverrides !== null;

  const saveMutation = useMutation({
    mutationFn: async (next: GeneralPagesConfigMap) => {
      const sanitized = sanitizeGeneralPagesOverrides(next);
      await saveSetting({
        data: { key: "general_pages", value: sanitized as unknown as Json },
      });
      return sanitized;
    },
    onSuccess: (sanitized) => {
      setDraftOverrides(null);
      qc.setQueryData(GENERAL_PAGES_QUERY_KEY, sanitized);
      void qc.invalidateQueries({ queryKey: ["platform-settings"] });
      void qc.invalidateQueries({ queryKey: GENERAL_PAGES_QUERY_KEY });
      toast.success("General & legal pages saved");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Failed to save pages");
    },
  });

  const updatePage = <K extends GeneralPageKey>(
    key: K,
    updater: (
      current: ReturnType<typeof mergeGeneralPage<K>>,
    ) => ReturnType<typeof mergeGeneralPage<K>>,
  ) => {
    const current = mergeGeneralPage(key, activeOverrides);
    const updated = updater(current);
    setDraftOverrides({ ...activeOverrides, [key]: updated });
  };

  const resetPage = (key: GeneralPageKey) => {
    const next = { ...activeOverrides };
    delete next[key];
    setDraftOverrides(next);
    toast.info(`${PAGE_META[key].label} reset to default (click Save to publish)`);
  };

  if (isLoading) {
    return <p className="text-base text-muted-foreground">Loading general &amp; legal pages...</p>;
  }

  const meta = PAGE_META[selectedKey];
  const hasOverride = Boolean(activeOverrides[selectedKey]);

  return (
    <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
      <Card className="h-fit">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">General &amp; Legal Pages</CardTitle>
          <CardDescription>
            Edit public legal policies, About, and Contact pages dynamically.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-1.5">
          {GENERAL_PAGE_KEYS.map((key) => {
            const item = PAGE_META[key];
            const selected = key === selectedKey;
            const customized = Boolean(activeOverrides[key]);
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedKey(key)}
                className={`flex w-full items-center justify-between rounded-control px-3 py-2 text-left text-sm transition-colors ${
                  selected
                    ? "bg-primary/10 font-semibold text-primary"
                    : "hover:bg-[var(--bg-row-hover)] text-foreground"
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <FileText className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {customized && (
                  <Badge variant="secondary" className="ml-2 shrink-0 text-[10px]">
                    Edited
                  </Badge>
                )}
              </button>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col gap-3 border-b border-border sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <CardTitle>{meta.label}</CardTitle>
              {hasOverride ? (
                <Badge variant="default">Customized</Badge>
              ) : (
                <Badge variant="outline">Default</Badge>
              )}
            </div>
            <CardDescription className="mt-1">
              Supports <code className="text-xs">{"{{brand}}"}</code> placeholder and{" "}
              <code className="text-xs">- item</code> bullet lines.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <a href={meta.route} target="_blank" rel="noreferrer">
                <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                View
              </a>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => resetPage(selectedKey)}
              disabled={!hasOverride && !isDirty}
            >
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
              Reset
            </Button>
            <Button
              size="sm"
              onClick={() => saveMutation.mutate(activeOverrides)}
              disabled={!isDirty || saveMutation.isPending}
            >
              <Save className="mr-1.5 h-3.5 w-3.5" />
              {saveMutation.isPending ? "Saving..." : "Save changes"}
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-5 pt-6">
          {meta.kind === "legal" && (
            <LegalEditor
              page={mergeGeneralPage(
                selectedKey as "privacy" | "terms" | "cookies" | "dpa",
                activeOverrides,
              )}
              onChange={(next) =>
                updatePage(selectedKey as "privacy" | "terms" | "cookies" | "dpa", () => next)
              }
            />
          )}
          {selectedKey === "about" && (
            <AboutEditor
              page={mergeGeneralPage("about", activeOverrides)}
              onChange={(next) => updatePage("about", () => next)}
            />
          )}
          {selectedKey === "contact" && (
            <ContactEditor
              page={mergeGeneralPage("contact", activeOverrides)}
              onChange={(next) => updatePage("contact", () => next)}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function LegalEditor({
  page,
  onChange,
}: {
  page: LegalPageConfig;
  onChange: (next: LegalPageConfig) => void;
}) {
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>Page title</Label>
          <Input
            value={page.title}
            onChange={(e) => onChange({ ...page, title: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Subtitle / Last updated</Label>
          <Input
            value={page.subtitle}
            onChange={(e) => onChange({ ...page, subtitle: e.target.value })}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label>SEO description</Label>
        <Input
          value={page.seoDescription}
          onChange={(e) => onChange({ ...page, seoDescription: e.target.value })}
        />
      </div>

      <div className="space-y-1.5">
        <Label>Introduction paragraph (optional)</Label>
        <Textarea
          rows={3}
          value={page.intro}
          onChange={(e) => onChange({ ...page, intro: e.target.value })}
        />
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Label className="text-base font-semibold">Sections ({page.sections.length})</Label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              onChange({
                ...page,
                sections: [
                  ...page.sections,
                  { heading: `${page.sections.length + 1}. New section`, body: "Section text..." },
                ],
              })
            }
          >
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            Add section
          </Button>
        </div>

        {page.sections.map((section, idx) => (
          <div key={idx} className="space-y-2 rounded-control border border-border p-4">
            <div className="flex items-center gap-2">
              <Input
                value={section.heading}
                onChange={(e) => {
                  const next = page.sections.slice();
                  next[idx] = { ...section, heading: e.target.value };
                  onChange({ ...page, sections: next });
                }}
                placeholder="Section heading"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => {
                  onChange({
                    ...page,
                    sections: page.sections.filter((_, i) => i !== idx),
                  });
                }}
                aria-label="Remove section"
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
            <Textarea
              rows={4}
              value={section.body}
              onChange={(e) => {
                const next = page.sections.slice();
                next[idx] = { ...section, body: e.target.value };
                onChange({ ...page, sections: next });
              }}
              placeholder="Paragraphs separated by blank lines; start lines with '- ' for bullets."
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function AboutEditor({
  page,
  onChange,
}: {
  page: AboutPageConfig;
  onChange: (next: AboutPageConfig) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>Hero badge</Label>
          <Input
            value={page.badge}
            onChange={(e) => onChange({ ...page, badge: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Principles heading</Label>
          <Input
            value={page.principlesTitle}
            onChange={(e) => onChange({ ...page, principlesTitle: e.target.value })}
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label>Hero headline</Label>
        <Input value={page.title} onChange={(e) => onChange({ ...page, title: e.target.value })} />
      </div>
      <div className="space-y-1.5">
        <Label>Hero lead</Label>
        <Textarea
          rows={3}
          value={page.lead}
          onChange={(e) => onChange({ ...page, lead: e.target.value })}
        />
      </div>
      <div className="space-y-1.5">
        <Label>Story paragraphs (separated by blank lines)</Label>
        <Textarea
          rows={5}
          value={page.storyParagraphs.join("\n\n")}
          onChange={(e) =>
            onChange({
              ...page,
              storyParagraphs: e.target.value
                .split(/\n{2,}/)
                .map((s) => s.trim())
                .filter(Boolean),
            })
          }
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>CTA title</Label>
          <Input
            value={page.ctaTitle}
            onChange={(e) => onChange({ ...page, ctaTitle: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>CTA subtitle</Label>
          <Input
            value={page.ctaSubtitle}
            onChange={(e) => onChange({ ...page, ctaSubtitle: e.target.value })}
          />
        </div>
      </div>
    </div>
  );
}

function ContactEditor({
  page,
  onChange,
}: {
  page: ContactPageConfig;
  onChange: (next: ContactPageConfig) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>Hero badge</Label>
          <Input
            value={page.badge}
            onChange={(e) => onChange({ ...page, badge: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>FAQ section title</Label>
          <Input
            value={page.faqTitle}
            onChange={(e) => onChange({ ...page, faqTitle: e.target.value })}
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label>Hero headline</Label>
        <Input value={page.title} onChange={(e) => onChange({ ...page, title: e.target.value })} />
      </div>
      <div className="space-y-1.5">
        <Label>Hero lead</Label>
        <Textarea
          rows={3}
          value={page.lead}
          onChange={(e) => onChange({ ...page, lead: e.target.value })}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>Form card label</Label>
          <Input
            value={page.formTitle}
            onChange={(e) => onChange({ ...page, formTitle: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Form card heading</Label>
          <Input
            value={page.formSubtitle}
            onChange={(e) => onChange({ ...page, formSubtitle: e.target.value })}
          />
        </div>
      </div>
      <div className="space-y-2">
        <Label className="text-base font-semibold">FAQs</Label>
        {page.faqs.map((faq, idx) => (
          <div key={idx} className="space-y-2 rounded-control border border-border p-3">
            <Input
              value={faq.title}
              onChange={(e) => {
                const next = page.faqs.slice();
                next[idx] = { ...faq, title: e.target.value };
                onChange({ ...page, faqs: next });
              }}
            />
            <Textarea
              rows={2}
              value={faq.body}
              onChange={(e) => {
                const next = page.faqs.slice();
                next[idx] = { ...faq, body: e.target.value };
                onChange({ ...page, faqs: next });
              }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

export { DEFAULT_GENERAL_PAGES };
