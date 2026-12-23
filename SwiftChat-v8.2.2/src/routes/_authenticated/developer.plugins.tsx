import { requireOrgRole } from "@/lib/rbac";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  GitBranch,
  ExternalLink,
  Globe,
  History,
  Layers,
  Package,
  Pencil,
  Plus,
  Rocket,
  Sparkles,
  Star,
  Tag,
  Trash2,
} from "lucide-react";
import {
  listMyPlugins,
  upsertMyPlugin,
  deleteMyPlugin,
  publishPluginVersion,
  type PublisherPlugin,
} from "@/lib/plugins/plugins.functions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { KpiTile } from "@/components/ui/pro-patterns";
import { SearchBox } from "@/shared/components/search-box";
import { EmptyState } from "@/shared/components/empty-state";
import { AppTopbar } from "@/components/app/app-topbar";
import { DeveloperOrgSwitcher } from "@/components/app/developer/developer-org-switcher";

export const Route = createFileRoute("/_authenticated/developer/plugins")({
  beforeLoad: requireOrgRole("owner", "admin"),
  staticData: { breadcrumb: "My Plugins" },
  head: () => ({ meta: [{ title: "My Plugins — Developer Console" }] }),
  component: DeveloperPlugins,
});

const CATEGORIES = [
  "productivity",
  "analytics",
  "ai",
  "communication",
  "crm",
  "commerce",
  "integration",
  "developer",
  "other",
] as const;

const PRICING_MODELS = ["free", "one_time", "subscription", "freemium"] as const;
type PricingModel = (typeof PRICING_MODELS)[number];

const PERMISSION_SCOPES = [
  "ai",
  "analytics",
  "contacts",
  "conversations",
  "files",
  "helpdesk",
  "integrations",
  "marketing",
  "sales",
] as const;

const SEMVER_RE = /^\d+\.\d+\.\d+([+-][\w.]+)?$/;

function slugifyName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function isValidOptionalHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function isValidHttpsUrl(raw: string): boolean {
  try {
    return new URL(raw.trim()).protocol === "https:";
  } catch {
    return false;
  }
}

function statusLabel(t: TFunction<"developer">, status: PublisherPlugin["status"]): string {
  switch (status) {
    case "published":
      return t("developerPlugins.statusPublished");
    case "pending_review":
      return t("developerPlugins.statusPendingReview");
    case "rejected":
      return t("developerPlugins.statusRejected");
    default:
      return t("developerPlugins.statusDraft");
  }
}

function statusVariant(status: PublisherPlugin["status"]) {
  if (status === "published") return "default" as const;
  if (status === "rejected") return "destructive" as const;
  if (status === "pending_review") return "secondary" as const;
  return "outline" as const;
}

function pricingLabel(t: TFunction<"developer">, model: PricingModel, priceCents: number): string {
  if (model === "free" || priceCents <= 0) {
    return t("developerPlugins.pricingFree");
  }
  const usd = `$${(priceCents / 100).toFixed(priceCents % 100 === 0 ? 0 : 2)}`;
  if (model === "subscription") return `${usd} / mo`;
  return usd;
}

type ListingFormState = {
  id?: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  category: string;
  pricing_model: PricingModel;
  price_dollars: string;
  tags: string;
  icon_url: string;
  homepage_url: string;
  repo_url: string;
};

const EMPTY_LISTING: ListingFormState = {
  slug: "",
  name: "",
  tagline: "",
  description: "",
  category: "productivity",
  pricing_model: "free",
  price_dollars: "0",
  tags: "",
  icon_url: "",
  homepage_url: "",
  repo_url: "",
};

function DeveloperPlugins() {
  const { t } = useTranslation("developer");
  const qc = useQueryClient();
  const listFn = useServerFn(listMyPlugins);
  const upsertFn = useServerFn(upsertMyPlugin);
  const deleteFn = useServerFn(deleteMyPlugin);

  const [editorOpen, setEditorOpen] = useState(false);
  const [slugTouched, setSlugTouched] = useState(false);
  const [editingStatus, setEditingStatus] = useState<PublisherPlugin["status"] | null>(null);
  const [justCreatedSlug, setJustCreatedSlug] = useState<string | null>(null);
  const [form, setForm] = useState<ListingFormState>(EMPTY_LISTING);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | PublisherPlugin["status"]>("all");

  const { data, isLoading } = useQuery({
    queryKey: ["my-plugins"],
    queryFn: () => listFn(),
  });

  const plugins = useMemo(() => data?.plugins ?? [], [data?.plugins]);

  const stats = useMemo(() => {
    let published = 0;
    let inProgress = 0;
    let installs = 0;
    for (const p of plugins) {
      if (p.status === "published") published += 1;
      else inProgress += 1;
      installs += p.install_count ?? 0;
    }
    return { total: plugins.length, published, inProgress, installs };
  }, [plugins]);

  const filteredPlugins = useMemo(() => {
    const q = search.trim().toLowerCase();
    return plugins.filter((p) => {
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (!q) return true;
      const inTags = (p.tags ?? []).some((tag) => tag.toLowerCase().includes(q));
      return (
        p.name.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        (p.tagline ?? "").toLowerCase().includes(q) ||
        inTags
      );
    });
  }, [plugins, search, statusFilter]);

  const iconUrlValid = isValidOptionalHttpUrl(form.icon_url);
  const homepageUrlValid = isValidOptionalHttpUrl(form.homepage_url);
  const repoUrlValid = isValidOptionalHttpUrl(form.repo_url);
  const urlsValid = iconUrlValid && homepageUrlValid && repoUrlValid;
  const slugValid = /^[a-z0-9-]{2,80}$/.test(form.slug);
  const priceValid = form.pricing_model === "free" || Number.parseFloat(form.price_dollars) > 0;
  const canSaveListing = slugValid && form.name.trim().length >= 2 && urlsValid && priceValid;

  const openCreate = () => {
    setForm(EMPTY_LISTING);
    setEditingStatus(null);
    setSlugTouched(false);
    setEditorOpen(true);
  };

  const openEdit = (plugin: PublisherPlugin) => {
    setForm({
      id: plugin.id,
      slug: plugin.slug,
      name: plugin.name,
      tagline: plugin.tagline ?? "",
      description: plugin.description ?? "",
      category: plugin.category || "productivity",
      pricing_model: plugin.pricing_model ?? "free",
      price_dollars: plugin.price_cents > 0 ? (plugin.price_cents / 100).toString() : "0",
      tags: (plugin.tags ?? []).join(", "),
      icon_url: plugin.icon_url ?? "",
      homepage_url: plugin.homepage_url ?? "",
      repo_url: plugin.repo_url ?? "",
    });
    setEditingStatus(plugin.status);
    setSlugTouched(true);
    setEditorOpen(true);
  };

  const closeEditor = () => {
    setEditorOpen(false);
    setEditingStatus(null);
    setSlugTouched(false);
    setForm(EMPTY_LISTING);
  };

  const upsert = useMutation({
    mutationFn: () => {
      const parsedDollars = Number.parseFloat(form.price_dollars);
      const priceCents =
        form.pricing_model === "free" || Number.isNaN(parsedDollars) || parsedDollars < 0
          ? 0
          : Math.round(parsedDollars * 100);
      const tags = form.tags
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      return upsertFn({
        data: {
          ...(form.id ? { id: form.id } : {}),
          slug: form.slug,
          name: form.name.trim(),
          tagline: form.tagline.trim() || null,
          description: form.description.trim() || null,
          category: form.category,
          tags,
          icon_url: form.icon_url.trim() || null,
          homepage_url: form.homepage_url.trim() || null,
          repo_url: form.repo_url.trim() || null,
          pricing_model: form.pricing_model,
          price_cents: priceCents,
        },
      });
    },
    onSuccess: () => {
      const isEdit = Boolean(form.id);
      toast.success(
        isEdit
          ? t("developerPlugins.toastListingUpdated")
          : t("developerPlugins.toastListingSavedNowAddYour"),
      );
      if (!isEdit) setJustCreatedSlug(form.slug);
      closeEditor();
      qc.invalidateQueries({ queryKey: ["my-plugins"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: (pluginId: string) => deleteFn({ data: { pluginId } }),
    onSuccess: () => {
      toast.success(t("developerPlugins.toastDeleted"));
      qc.invalidateQueries({ queryKey: ["my-plugins"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const slugLocked = Boolean(form.id && editingStatus && editingStatus !== "draft");

  return (
    <>
      <AppTopbar
        title={t("developerPlugins.myPlugins")}
        subtitle={t("developerPlugins.buildAndPublishPluginsFor")}
        actions={
          <div className="flex items-center gap-2">
            <DeveloperOrgSwitcher />
            <Button variant="outline" asChild>
              <Link to="/developer/vendor-dashboard">
                <BarChart3 className="size-4" />
                {t("developerPlugins.vendorDashboardLink")}
              </Link>
            </Button>
            <Button onClick={openCreate}>
              <Plus className="size-4" />
              {t("developerPlugins.newPlugin")}
            </Button>
          </div>
        }
      />

      <main className="p-6 max-w-6xl mx-auto w-full space-y-6">
        {/* Summary KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiTile
            label={t("developerPlugins.kpiTotal")}
            value={isLoading ? "--" : stats.total}
            icon={<Package className="size-4" />}
            tone="brand"
          />
          <KpiTile
            label={t("developerPlugins.kpiPublished")}
            value={isLoading ? "--" : stats.published}
            icon={<CheckCircle2 className="size-4" />}
            tone="emerald"
          />
          <KpiTile
            label={t("developerPlugins.kpiInProgress")}
            value={isLoading ? "--" : stats.inProgress}
            icon={<Clock className="size-4" />}
            tone="amber"
          />
          <KpiTile
            label={t("developerPlugins.kpiInstalls")}
            value={isLoading ? "--" : stats.installs}
            icon={<Layers className="size-4" />}
            tone="slate"
          />
        </div>

        {/* Listing editor (create & edit) — right-side drawer */}
        <Sheet open={editorOpen} onOpenChange={(o) => !o && closeEditor()}>
          <SheetContent side="right" showClose className="flex flex-col gap-0 p-0 sm:max-w-[640px]">
            <SheetHeader className="border-b border-[var(--hairline)] px-6 py-4">
              <SheetTitle className="flex items-center gap-2">
                {!form.id && <Badge variant="brand">{t("developerPlugins.step1Of2")}</Badge>}
                {form.id
                  ? t("developerPlugins.editTheListing")
                  : t("developerPlugins.createTheListing")}
              </SheetTitle>
              {!form.id && (
                <SheetDescription className="text-sm">
                  {t("developerPlugins.drawerIntro", {
                    defaultValue:
                      "Name and describe your plugin. After saving, add the code bundle from its card (Step 2).",
                  })}
                </SheetDescription>
              )}
            </SheetHeader>
            <div className="flex-1 overflow-y-auto px-6 py-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="plugin-name">
                    {t("developerPlugins.displayName")} <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="plugin-name"
                    value={form.name}
                    onChange={(e) => {
                      const name = e.target.value;
                      setForm((f) => ({
                        ...f,
                        name,
                        slug: !f.id && !slugTouched ? slugifyName(name) : f.slug,
                      }));
                    }}
                    placeholder={t("developerPlugins.myAwesomePlugin2")}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="plugin-slug">
                    {t("developerPlugins.slug")} <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="plugin-slug"
                    value={form.slug}
                    disabled={slugLocked}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setForm((f) => ({
                        ...f,
                        slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"),
                      }));
                    }}
                    placeholder={t("developerPlugins.myAwesomePlugin")}
                  />
                  {form.slug.length > 0 && !slugValid ? (
                    <p className="text-xs text-destructive">{t("developerPlugins.slugHint")}</p>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      {slugLocked
                        ? t("developerPlugins.slugLockedHint", {
                            defaultValue: "Locked after the first review.",
                          })
                        : t("developerPlugins.slugHelp", {
                            defaultValue:
                              "Used in the marketplace link. Can't change after review.",
                          })}
                    </p>
                  )}
                </div>

                <div className="md:col-span-2 space-y-1.5">
                  <Label htmlFor="plugin-tagline">{t("developerPlugins.tagline")}</Label>
                  <Input
                    id="plugin-tagline"
                    value={form.tagline}
                    onChange={(e) => setForm((f) => ({ ...f, tagline: e.target.value }))}
                    placeholder={t("developerPlugins.oneLinePitch")}
                    maxLength={120}
                  />
                  <p className="text-right text-[11px] text-muted-foreground tabular-nums">
                    {form.tagline.length}/120
                  </p>
                </div>

                <div className="md:col-span-2 space-y-1.5">
                  <Label htmlFor="plugin-description">{t("developerPlugins.description")}</Label>
                  <Textarea
                    id="plugin-description"
                    rows={3}
                    value={form.description}
                    onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>{t("developerPlugins.category")}</Label>
                  <Select
                    value={form.category}
                    onValueChange={(v) => setForm((f) => ({ ...f, category: v }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CATEGORIES.map((c) => (
                        <SelectItem key={c} value={c} className="capitalize">
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>{t("developerPlugins.pricingModel")}</Label>
                    <Select
                      value={form.pricing_model}
                      onValueChange={(v) =>
                        setForm((f) => ({
                          ...f,
                          pricing_model: v as PricingModel,
                          price_dollars: v === "free" ? "0" : f.price_dollars,
                        }))
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="free">{t("developerPlugins.pricingFree")}</SelectItem>
                        <SelectItem value="one_time">
                          {t("developerPlugins.pricingOneTime")}
                        </SelectItem>
                        <SelectItem value="subscription">
                          {t("developerPlugins.pricingSubscription")}
                        </SelectItem>
                        <SelectItem value="freemium">
                          {t("developerPlugins.pricingFreemium")}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="plugin-price">{t("developerPlugins.priceUsd")}</Label>
                    <Input
                      id="plugin-price"
                      type="number"
                      min={0}
                      step="0.01"
                      disabled={form.pricing_model === "free"}
                      value={form.pricing_model === "free" ? "0" : form.price_dollars}
                      onChange={(e) => setForm((f) => ({ ...f, price_dollars: e.target.value }))}
                      aria-invalid={!priceValid}
                    />
                    {!priceValid && (
                      <p className="text-xs text-destructive">
                        {t("developerPlugins.priceRequired", {
                          defaultValue: "Enter a price above 0.",
                        })}
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="plugin-tags">{t("developerPlugins.tags")}</Label>
                  <Input
                    id="plugin-tags"
                    value={form.tags}
                    onChange={(e) => setForm((f) => ({ ...f, tags: e.target.value }))}
                    placeholder={t("developerPlugins.tagsPlaceholder")}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="plugin-icon-url">{t("developerPlugins.iconUrl")}</Label>
                  <Input
                    id="plugin-icon-url"
                    type="url"
                    value={form.icon_url}
                    onChange={(e) => setForm((f) => ({ ...f, icon_url: e.target.value }))}
                    placeholder="https://example.com/icon.png"
                    aria-invalid={!iconUrlValid}
                  />
                  {form.icon_url.trim() && iconUrlValid && (
                    <img
                      src={form.icon_url.trim()}
                      alt=""
                      className="mt-1 size-10 rounded-[8px] border border-[var(--control-border)] object-cover"
                    />
                  )}
                  {!iconUrlValid && (
                    <p className="text-xs text-destructive">{t("developerPlugins.invalidUrl")}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="plugin-homepage-url">{t("developerPlugins.homepageUrl")}</Label>
                  <Input
                    id="plugin-homepage-url"
                    type="url"
                    value={form.homepage_url}
                    onChange={(e) => setForm((f) => ({ ...f, homepage_url: e.target.value }))}
                    placeholder="https://example.com"
                    aria-invalid={!homepageUrlValid}
                  />
                  {!homepageUrlValid && (
                    <p className="text-xs text-destructive">{t("developerPlugins.invalidUrl")}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="plugin-repo-url">{t("developerPlugins.repoUrl")}</Label>
                  <Input
                    id="plugin-repo-url"
                    type="url"
                    value={form.repo_url}
                    onChange={(e) => setForm((f) => ({ ...f, repo_url: e.target.value }))}
                    placeholder="https://github.com/org/plugin"
                    aria-invalid={!repoUrlValid}
                  />
                  {!repoUrlValid && (
                    <p className="text-xs text-destructive">{t("developerPlugins.invalidUrl")}</p>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-[var(--hairline)] px-6 py-4">
              <Button variant="outline" onClick={closeEditor}>
                {t("developerPlugins.cancel")}
              </Button>
              <Button
                onClick={() => upsert.mutate()}
                disabled={upsert.isPending || !canSaveListing}
              >
                {form.id ? t("developerPlugins.saveChanges") : t("developerPlugins.saveDraft")}
              </Button>
            </div>
          </SheetContent>
        </Sheet>

        {/* Filter & tools toolbar */}
        <div className="layer-2 p-3 flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex-1 min-w-0">
            <SearchBox
              size="sm"
              value={search}
              onValueChange={setSearch}
              placeholder={t("developerPlugins.searchPlaceholder")}
              aria-label={t("developerPlugins.searchPlaceholder")}
            />
          </div>
          <div className="flex items-center gap-2">
            <Select
              value={statusFilter}
              onValueChange={(v) => setStatusFilter(v as "all" | PublisherPlugin["status"])}
            >
              <SelectTrigger className="w-full sm:w-[175px] h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("developerPlugins.statusAll")}</SelectItem>
                <SelectItem value="published">{t("developerPlugins.statusPublished")}</SelectItem>
                <SelectItem value="pending_review">
                  {t("developerPlugins.statusPendingReview")}
                </SelectItem>
                <SelectItem value="draft">{t("developerPlugins.statusDraft")}</SelectItem>
                <SelectItem value="rejected">{t("developerPlugins.statusRejected")}</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" className="h-9" asChild>
              <Link to="/developer-tools/plugin-generator">
                <Sparkles className="size-3.5" />
                {t("developerPlugins.pluginGeneratorLink")}
              </Link>
            </Button>
          </div>
        </div>

        {/* Listings */}
        {isLoading ? (
          <Card>
            <CardContent className="p-8 text-center text-base text-muted-foreground">
              {t("developerPlugins.loading")}
            </CardContent>
          </Card>
        ) : plugins.length === 0 ? (
          <Card>
            <CardContent className="p-0">
              <EmptyState
                icon={Package}
                title={t("developerPlugins.emptyTitle")}
                description={t("developerPlugins.emptyDesc")}
                action={
                  <Button onClick={openCreate}>
                    <Plus className="size-4" />
                    {t("developerPlugins.newPlugin")}
                  </Button>
                }
                secondary={
                  <Button variant="outline" size="sm" asChild>
                    <Link to="/developer-tools/plugin-generator">
                      <Sparkles className="size-3.5" />
                      {t("developerPlugins.pluginGeneratorLink")}
                    </Link>
                  </Button>
                }
              />
            </CardContent>
          </Card>
        ) : filteredPlugins.length === 0 ? (
          <Card>
            <CardContent className="p-0">
              <EmptyState
                variant="filter"
                title={t("developerPlugins.emptyFiltered")}
                action={
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearch("");
                      setStatusFilter("all");
                    }}
                  >
                    {t("developerPlugins.clearFilters")}
                  </Button>
                }
              />
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredPlugins.map((p) => (
              <PluginRow
                key={p.id}
                plugin={p}
                defaultOpen={p.slug === justCreatedSlug}
                onEdit={() => openEdit(p)}
                onDelete={() => remove.mutate(p.id)}
                deleting={remove.isPending}
                onChange={() => qc.invalidateQueries({ queryKey: ["my-plugins"] })}
              />
            ))}
          </div>
        )}
      </main>
    </>
  );
}

function PluginRow({
  plugin,
  onEdit,
  onDelete,
  deleting,
  onChange,
  defaultOpen = false,
}: {
  plugin: PublisherPlugin;
  onEdit: () => void;
  onDelete: () => void;
  deleting: boolean;
  onChange: () => void;
  defaultOpen?: boolean;
}) {
  const { t, i18n } = useTranslation("developer");
  const publishFn = useServerFn(publishPluginVersion);
  const [showPublish, setShowPublish] = useState(defaultOpen);
  const [showReleases, setShowReleases] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const versions = plugin.plugin_versions ?? [];
  const latestVersion = versions[0];
  const needsCode = plugin.status === "draft" && versions.length === 0;
  const canDelete = plugin.status !== "published" && (plugin.install_count ?? 0) === 0;

  const [ver, setVer] = useState({
    version: latestVersion ? "" : "1.0.0",
    changelog: "",
    permissions: (latestVersion?.permissions ?? []).join(", "),
    entryUrl: latestVersion?.entry_url ?? "",
    minAppVersion: latestVersion?.min_app_version ?? "",
    isStable: true,
  });

  const validSemver = SEMVER_RE.test(ver.version.trim());
  const validEntryUrl = isValidHttpsUrl(ver.entryUrl);

  const activePermissions = useMemo(
    () =>
      new Set(
        ver.permissions
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    [ver.permissions],
  );

  const toggleScope = (scope: string) => {
    const next = new Set(activePermissions);
    if (next.has(scope)) next.delete(scope);
    else next.add(scope);
    setVer((v) => ({ ...v, permissions: Array.from(next).join(", ") }));
  };

  const publish = useMutation({
    mutationFn: () =>
      publishFn({
        data: {
          pluginId: plugin.id,
          version: ver.version.trim(),
          entry_url: ver.entryUrl.trim(),
          changelog: ver.changelog.trim() || undefined,
          permissions: Array.from(activePermissions),
          min_app_version: ver.minAppVersion.trim() || undefined,
          manifest: { slug: plugin.slug, name: plugin.name, version: ver.version.trim() },
          is_stable: ver.isStable,
        },
      }),
    onSuccess: () => {
      toast.success(
        plugin.status === "published"
          ? t("pluginRow.toastUpdatePublished")
          : t("pluginRow.toastSubmittedForReview"),
      );
      setShowPublish(false);
      onChange();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const dateFmt = new Intl.DateTimeFormat(i18n.language || "en", { dateStyle: "medium" });

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            {plugin.icon_url ? (
              <img
                src={plugin.icon_url}
                alt={plugin.name}
                className="size-10 rounded-[8px] border border-[var(--control-border)] object-cover shrink-0 bg-muted"
              />
            ) : (
              <span className="flex size-10 shrink-0 items-center justify-center rounded-[8px] badge-soft-brand">
                <Package className="size-5" />
              </span>
            )}
            <div className="min-w-0">
              <CardTitle className="text-base truncate">{plugin.name}</CardTitle>
              <p className="text-xs text-muted-foreground font-mono truncate mt-0.5">
                {plugin.slug}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Badge variant="outline" className="capitalize">
              {plugin.category}
            </Badge>
            <Badge variant={statusVariant(plugin.status)}>{statusLabel(t, plugin.status)}</Badge>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-3">
        {plugin.tagline || plugin.description ? (
          <p className="text-base text-muted-foreground line-clamp-2">
            {plugin.tagline || plugin.description}
          </p>
        ) : (
          <button
            type="button"
            onClick={onEdit}
            className="self-start text-sm italic text-muted-foreground hover:text-primary"
          >
            {t("pluginRow.addTaglineHint", {
              defaultValue: "No description yet — add a short tagline",
            })}
          </button>
        )}

        {plugin.tags && plugin.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {plugin.tags.slice(0, 4).map((tag) => (
              <Badge key={tag} variant="secondary" className="text-[11px]">
                {tag}
              </Badge>
            ))}
          </div>
        )}

        <dl className="grid grid-cols-4 divide-x divide-[var(--hairline)] rounded-control border border-[var(--hairline)] text-center">
          {[
            {
              icon: Download,
              label: t("pluginRow.statInstalls", { defaultValue: "Installs" }),
              value: String(plugin.install_count ?? 0),
            },
            {
              icon: Star,
              label: t("pluginRow.statRating", { defaultValue: "Rating" }),
              value: `${Number(plugin.rating_avg ?? 0).toFixed(1)} (${plugin.rating_count ?? 0})`,
            },
            {
              icon: Tag,
              label: t("pluginRow.statPrice", { defaultValue: "Price" }),
              value: pricingLabel(t, plugin.pricing_model ?? "free", plugin.price_cents ?? 0),
            },
            {
              icon: GitBranch,
              label: t("pluginRow.statVersion", { defaultValue: "Version" }),
              value: latestVersion ? `v${latestVersion.version}` : "—",
            },
          ].map((s) => (
            <div key={s.label} className="px-2 py-2">
              <dt className="flex items-center justify-center gap-1 text-[11px] text-muted-foreground">
                <s.icon className="size-3" />
                {s.label}
              </dt>
              <dd className="mt-0.5 truncate text-sm font-semibold text-foreground tabular-nums">
                {s.value}
              </dd>
            </div>
          ))}
        </dl>

        {plugin.status === "pending_review" && (
          <div className="flex items-start gap-2 rounded-control border border-sky-500/30 bg-sky-500/10 p-2.5 text-xs">
            <Clock className="mt-0.5 size-3.5 shrink-0 text-sky-600" />
            <span>
              {t("pluginRow.pendingReviewHint", {
                defaultValue:
                  "Waiting for review. It goes live in the marketplace once approved — you'll get a notification.",
              })}
            </span>
          </div>
        )}

        {(plugin.homepage_url || plugin.repo_url) && (
          <div className="flex flex-wrap items-center gap-3 text-xs">
            {plugin.homepage_url && (
              <a
                href={plugin.homepage_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-primary hover:underline"
              >
                <Globe className="size-3" />
                {t("pluginRow.homepage")}
              </a>
            )}
            {plugin.repo_url && (
              <a
                href={plugin.repo_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-primary hover:underline"
              >
                <ExternalLink className="size-3" />
                {t("pluginRow.repository")}
              </a>
            )}
          </div>
        )}

        {needsCode && !showPublish && (
          <div className="flex items-start gap-2 rounded-control border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
            <span>
              <strong>{t("pluginRow.noCodeAddedYet")}</strong> {t("pluginRow.thisIsOnlyTheListing")}
            </span>
          </div>
        )}

        <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-[var(--hairline)] pt-3">
          <Button
            size="sm"
            variant={needsCode ? "default" : "outline"}
            onClick={() => setShowPublish((v) => !v)}
          >
            <Rocket className="size-3.5" />
            {needsCode ? t("pluginRow.addCodeStep") : t("pluginRow.addRelease")}
          </Button>
          {versions.length > 0 && (
            <Button size="sm" variant="outline" onClick={() => setShowReleases((v) => !v)}>
              <History className="size-3.5" />
              {t("pluginRow.releasesCount", { count: versions.length })}
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={onEdit}>
            <Pencil className="size-3.5" />
            {t("pluginRow.editListing")}
          </Button>
          {plugin.status === "published" && plugin.is_public && (
            <Button size="sm" variant="ghost" asChild>
              <Link to="/marketplace/plugins/$slug" params={{ slug: plugin.slug }}>
                <ExternalLink className="size-3.5" />
                {t("pluginRow.viewMarketplace")}
              </Link>
            </Button>
          )}
          {canDelete &&
            (confirmingDelete ? (
              <div className="flex items-center gap-1 ml-auto">
                <Button size="sm" variant="destructive" disabled={deleting} onClick={onDelete}>
                  {t("pluginRow.confirmDelete")}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirmingDelete(false)}>
                  {t("developerPlugins.cancel")}
                </Button>
              </div>
            ) : (
              <Button
                size="sm"
                variant="ghost"
                className="ml-auto text-destructive hover:text-destructive"
                onClick={() => setConfirmingDelete(true)}
              >
                <Trash2 className="size-3.5" />
                {t("pluginRow.deletePlugin")}
              </Button>
            ))}
        </div>

        {/* Version history */}
        {showReleases && versions.length > 0 && (
          <ul className="layer-2 divide-y divide-[var(--hairline)] overflow-hidden text-xs">
            {versions.map((v) => (
              <li key={v.id} className="p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-foreground">{`v${v.version}`}</span>
                    <Badge variant={v.is_stable ? "default" : "secondary"} className="text-[11px]">
                      {v.is_stable ? t("pluginRow.stable") : t("pluginRow.prerelease")}
                    </Badge>
                  </div>
                  <span className="text-muted-foreground">
                    {dateFmt.format(new Date(v.published_at || v.created_at))}
                  </span>
                </div>
                {v.entry_url && (
                  <a
                    href={v.entry_url}
                    target="_blank"
                    rel="noreferrer"
                    className="block truncate text-primary hover:underline font-mono"
                  >
                    {v.entry_url}
                  </a>
                )}
                {v.changelog && <p className="text-muted-foreground">{v.changelog}</p>}
                {v.permissions && v.permissions.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {v.permissions.map((perm) => (
                      <Badge key={perm} variant="outline" className="text-[11px]">
                        {perm}
                      </Badge>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}

        {/* Step 2: Code release form */}
        {showPublish && (
          <div className="space-y-3 border-t border-[var(--hairline)] pt-3">
            <div className="rounded-[12px] bg-[var(--bg-recessed)] bg-card border p-2.5 text-xs text-muted-foreground">
              <p className="font-medium text-foreground">{t("pluginRow.pluginCodeIsLinkedNot")}</p>
              <p className="mt-1">
                {t("pluginRow.bundleYourPluginFunctionsInto")}{" "}
                <strong>{t("pluginRow.commonjsJavascriptFile")}</strong>
                {t("pluginRow.hostItAnywhereOver")} <strong>HTTPS</strong>{" "}
                {t("pluginRow.yourOwnServerACdn")}
              </p>
              <p className="mt-1">
                {t("pluginRow.noStarterYetUseThe")}{" "}
                <Link to="/developer-tools/plugin-generator" className="text-primary underline">
                  {t("pluginRow.pluginGenerator")}
                </Link>{" "}
                {t("pluginRow.toDownloadOneOrRead")}{" "}
                <Link to="/developer-tools/publishing" className="text-primary underline">
                  {t("pluginRow.publishingGuide")}
                </Link>
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor={`plugin-ver-${plugin.id}`} className="text-xs">
                  {t("pluginRow.versionLabel")}
                </Label>
                <Input
                  id={`plugin-ver-${plugin.id}`}
                  placeholder={t("pluginRow.semverEG10")}
                  value={ver.version}
                  onChange={(e) => setVer((v) => ({ ...v, version: e.target.value }))}
                  aria-invalid={ver.version.length > 0 && !validSemver}
                />
                {ver.version.length > 0 && !validSemver && (
                  <p className="text-xs text-destructive">{t("pluginRow.invalidSemver")}</p>
                )}
              </div>

              <div className="space-y-1">
                <Label htmlFor={`plugin-min-ver-${plugin.id}`} className="text-xs">
                  {t("pluginRow.minAppVersion")}
                </Label>
                <Input
                  id={`plugin-min-ver-${plugin.id}`}
                  placeholder="7.0.0"
                  value={ver.minAppVersion}
                  onChange={(e) => setVer((v) => ({ ...v, minAppVersion: e.target.value }))}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor={`plugin-entry-${plugin.id}`} className="text-xs">
                {t("pluginRow.codeBundleUrl")}
              </Label>
              <Input
                id={`plugin-entry-${plugin.id}`}
                type="url"
                placeholder="https://example.com/my-plugin.js"
                value={ver.entryUrl}
                onChange={(e) => setVer((v) => ({ ...v, entryUrl: e.target.value }))}
                aria-invalid={ver.entryUrl.length > 0 && !validEntryUrl}
              />
              {ver.entryUrl.length > 0 && !validEntryUrl && (
                <p className="text-xs text-destructive">{t("pluginRow.enterAnHttpsUrlFor")}</p>
              )}
            </div>

            <div className="space-y-1">
              <Label htmlFor={`plugin-changelog-${plugin.id}`} className="text-xs">
                {t("pluginRow.changelog")}
              </Label>
              <Textarea
                id={`plugin-changelog-${plugin.id}`}
                placeholder={t("pluginRow.changelog")}
                rows={2}
                value={ver.changelog}
                onChange={(e) => setVer((v) => ({ ...v, changelog: e.target.value }))}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={`plugin-perms-${plugin.id}`} className="text-xs">
                {t("pluginRow.permissionsCommaSeparated")}
              </Label>
              <Input
                id={`plugin-perms-${plugin.id}`}
                placeholder={t("pluginRow.permissionsCommaSeparated")}
                value={ver.permissions}
                onChange={(e) => setVer((v) => ({ ...v, permissions: e.target.value }))}
              />
              <div className="space-y-1">
                <p className="text-[11px] text-muted-foreground">
                  {t("pluginRow.permissionsQuickAdd")}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {PERMISSION_SCOPES.map((scope) => {
                    const selected = activePermissions.has(scope);
                    return (
                      <button
                        key={scope}
                        type="button"
                        onClick={() => toggleScope(scope)}
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                          selected
                            ? "border-[var(--brand-border)] bg-[var(--brand-soft)] text-foreground"
                            : "border-[var(--control-border)] text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {scope}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <Label htmlFor={`plugin-stable-${plugin.id}`} className="text-xs">
                {t("pluginRow.stableRelease")}
              </Label>
              <Switch
                id={`plugin-stable-${plugin.id}`}
                checked={ver.isStable}
                onCheckedChange={(v) => setVer((prev) => ({ ...prev, isStable: v }))}
              />
            </div>

            <Button
              size="sm"
              onClick={() => publish.mutate()}
              disabled={publish.isPending || !validEntryUrl || !validSemver}
            >
              {plugin.status === "published"
                ? t("pluginRow.publishUpdate")
                : t("pluginRow.submitForReview")}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
