import { useClientPagination } from "@/hooks/use-client-pagination";
import { ProPagination } from "@/components/ui/pro-pagination";
import { createFileRoute, Link, stripSearchParams } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ExpandableSearch } from "@/components/ui/expandable-search";
import { FiltersPopover, FilterField } from "@/components/ui/filters-popover";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ALL_PROVIDERS } from "@/lib/integrations/providers";
import { ProviderAvatar } from "@/components/integrations/provider-avatar";
import { useInstalledIntegrations } from "@/lib/integrations/installed-store";
import {
  CheckCircle2,
  ExternalLink,
  Plug,
  Search,
  Sparkles,
  ShieldCheck,
  Info,
  X,
} from "lucide-react";
import { ProviderDetailsSheet } from "@/components/integrations/provider-details-sheet";
import type { IntegrationProvider } from "@/lib/integrations/core";
import { useTranslation } from "react-i18next";

const searchSchema = z.object({
  q: fallback(z.string(), "").default(""),
  cat: fallback(z.string(), "All").default("All"),
  auth: fallback(z.string(), "all").default("all"),
  state: fallback(z.string(), "all").default("all"),
  sort: fallback(z.string(), "featured").default("featured"),
});

const FILTER_DEFAULTS = { q: "", cat: "All", auth: "all", state: "all", sort: "featured" };

export const Route = createFileRoute("/_authenticated/integrations/marketplace/")({
  staticData: { breadcrumb: "Marketplace" },
  validateSearch: zodValidator(searchSchema),
  component: MarketplacePage,
  head: () => ({
    meta: [
      { title: "Integrations Marketplace" },
      {
        name: "description",
        content:
          "Search and filter providers by name, category, authorization type, and install state.",
      },
    ],
  }),
});

type SortKey = "featured" | "name" | "newest";
const SORTS: SortKey[] = ["featured", "name", "newest"];
const AUTH_TYPES = ["oauth2", "api_key", "webhook_url", "signed_request", "none"] as const;
const STATES = ["all", "installed", "available"] as const;

const authLabel = (a: string) => a.replace("_", " ");

function MarketplacePage() {
  const { t } = useTranslation("features");
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const setSearch = (patch: Partial<typeof search>) =>
    navigate({ to: ".", search: { ...search, ...patch }, replace: true });

  const q = search.q.slice(0, 100);
  const sort: SortKey = SORTS.includes(search.sort as SortKey)
    ? (search.sort as SortKey)
    : "featured";
  const auth = search.auth;
  const state = STATES.includes(search.state as (typeof STATES)[number]) ? search.state : "all";

  const [details, setDetails] = useState<IntegrationProvider | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const openDetails = (p: IntegrationProvider) => {
    setDetails(p);
    setDetailsOpen(true);
  };
  const { items: installedList } = useInstalledIntegrations();
  const installedIds = useMemo(
    () => new Set(installedList.map((i) => i.providerId)),
    [installedList],
  );

  // Categories are derived from the manifests so a new provider category never
  // becomes unreachable through the filter strip.
  const CATEGORIES = useMemo(
    () => ["All", ...Array.from(new Set(ALL_PROVIDERS.map((p) => p.category))).sort()],
    [],
  );
  const cat = CATEGORIES.includes(search.cat) ? search.cat : "All";

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: ALL_PROVIDERS.length };
    for (const p of ALL_PROVIDERS) counts[p.category] = (counts[p.category] ?? 0) + 1;
    return counts;
  }, []);

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    const list = ALL_PROVIDERS.filter((p) => {
      if (cat !== "All" && p.category !== cat) return false;
      if (auth !== "all" && p.authType !== auth) return false;
      if (state === "installed" && !installedIds.has(p.id)) return false;
      if (state === "available" && installedIds.has(p.id)) return false;
      if (!query) return true;
      return [p.name, p.tagline, p.vendor, p.category, ...p.capabilities.map((c) => c.label)].some(
        (s) => s.toLowerCase().includes(query),
      );
    });
    if (sort === "name") return [...list].sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "newest") return [...list].sort((a, b) => b.version.localeCompare(a.version));
    return [...list].sort((a, b) => Number(!!b.featured) - Number(!!a.featured));
  }, [q, cat, auth, state, sort, installedIds]);

  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setSlot(document.getElementById("integrations-toolbar-slot"));
  }, []);

  const pager = useClientPagination(filtered, 12);
  const filtersActive =
    q !== "" || cat !== "All" || auth !== "all" || state !== "all" || sort !== "featured";
  const resetFilters = () =>
    setSearch({ q: "", cat: "All", auth: "all", state: "all", sort: "featured" });

  return (
    <>
      {/* The parent `/integrations` layout already renders a single
          <AppTopbar> for every tab (see its header-ownership comment) — a
          second one here stacked a duplicate topbar + breadcrumb under it. */}
      <div className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        {/* Toolbar is portalled into the layout's tab row so tabs, count,
            search and filters sit on ONE line. */}
        {slot &&
          createPortal(
            <>
              <span className="hidden whitespace-nowrap text-xs text-muted-foreground sm:inline">
                {t("marketplacePage.ofIntegrations", {
                  length: filtered.length,
                  length2: ALL_PROVIDERS.length,
                })}
              </span>
              <Select value={cat} onValueChange={(v) => setSearch({ cat: v })}>
                <SelectTrigger className="h-9 w-auto rounded-full" aria-label="Category">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      <span className="flex w-full items-center justify-between gap-3">
                        {c}
                        <span className="text-xs tabular-nums text-muted-foreground">
                          {categoryCounts[c] ?? 0}
                        </span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <ExpandableSearch
                value={q}
                onChange={(v) => setSearch({ q: v.slice(0, 100) })}
                placeholder={t("marketplacePage.searchByNameVendorOr")}
              />
              <FiltersPopover
                count={
                  (auth !== "all" ? 1 : 0) +
                  (state !== "all" ? 1 : 0) +
                  (sort !== "featured" ? 1 : 0)
                }
                onClear={() => setSearch({ auth: "all", state: "all", sort: "featured" })}
                label={t("marketplacePage.filters", { defaultValue: "Filters" })}
                clearLabel={t("marketplacePage.clearFilters", { defaultValue: "Clear filters" })}
              >
                <FilterField label={t("marketplacePage.authType")}>
                  <Select value={auth} onValueChange={(v) => setSearch({ auth: v })}>
                    <SelectTrigger aria-label={t("marketplacePage.filterByAuthorization")}>
                      <SelectValue placeholder={t("marketplacePage.authType")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{t("marketplacePage.anyAuthType")}</SelectItem>
                      {AUTH_TYPES.map((a) => (
                        <SelectItem key={a} value={a} className="capitalize">
                          {authLabel(a)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FilterField>
                <FilterField
                  label={t("marketplacePage.installState", { defaultValue: "Install state" })}
                >
                  <Select value={state} onValueChange={(v) => setSearch({ state: v })}>
                    <SelectTrigger aria-label={t("marketplacePage.filterByInstallState")}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{t("marketplacePage.allStates")}</SelectItem>
                      <SelectItem value="installed">{t("marketplacePage.installed")}</SelectItem>
                      <SelectItem value="available">{t("marketplacePage.notInstalled")}</SelectItem>
                    </SelectContent>
                  </Select>
                </FilterField>
                <FilterField label={t("marketplacePage.sortBy")}>
                  <Select value={sort} onValueChange={(v) => setSearch({ sort: v })}>
                    <SelectTrigger aria-label={t("marketplacePage.sortIntegrations")}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="featured">{t("marketplacePage.featured")}</SelectItem>
                      <SelectItem value="name">{t("marketplacePage.nameAZ")}</SelectItem>
                      <SelectItem value="newest">{t("marketplacePage.newestVersion")}</SelectItem>
                    </SelectContent>
                  </Select>
                </FilterField>
              </FiltersPopover>
            </>,
            slot,
          )}

        {filtersActive && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <>
              {q && (
                <Badge variant="secondary" className="font-normal">
                  “{q}”
                </Badge>
              )}
              {cat !== "All" && (
                <Badge variant="secondary" className="font-normal">
                  {cat}
                </Badge>
              )}
              {auth !== "all" && (
                <Badge variant="secondary" className="font-normal capitalize">
                  {authLabel(auth)}
                </Badge>
              )}
              {state !== "all" && (
                <Badge variant="secondary" className="font-normal capitalize">
                  {state}
                </Badge>
              )}
              <Button size="sm" variant="ghost" className="rounded-full" onClick={resetFilters}>
                {t("marketplacePage.clearAll")}
              </Button>
            </>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {pager.pageItems.map((p) => {
            const isInstalled = installedIds.has(p.id);
            return (
              <Card key={p.id} className="flex flex-col pro-control hover:bg-[var(--bg-row-hover)]">
                <CardHeader className="pb-3">
                  <div className="flex items-start gap-3">
                    <ProviderAvatar id={p.id} name={p.name} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => openDetails(p)}
                          className="hover:text-primary min-w-0 text-left control-focus rounded"
                        >
                          <CardTitle className="text-base truncate">{p.name}</CardTitle>
                        </button>
                        <Badge variant="outline" className="shrink-0">
                          {p.category}
                        </Badge>
                      </div>
                      <CardDescription className="text-xs mt-0.5">
                        {p.vendor} · v{p.version}
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 flex-1 flex flex-col">
                  <p className="text-base text-muted-foreground line-clamp-2">{p.tagline}</p>

                  <div className="flex flex-wrap gap-1">
                    {p.capabilities.slice(0, 3).map((c) => (
                      <Badge key={c.id} variant="secondary" className="text-xs gap-1">
                        {c.kind === "trigger" ? "⚡" : <CheckCircle2 className="h-3 w-3" />}
                        {c.label}
                      </Badge>
                    ))}
                    {p.capabilities.length > 3 && (
                      <Badge variant="secondary" className="text-xs">
                        +{p.capabilities.length - 3}
                      </Badge>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t mt-auto">
                    <span className="uppercase text-[11px] text-muted-foreground inline-flex items-center gap-1">
                      <ShieldCheck className="h-3 w-3" />
                      {p.authType.replace("_", " ")}
                    </span>
                    <div className="flex gap-1">
                      {p.docsUrl && (
                        <Button size="sm" variant="ghost" asChild>
                          <a
                            href={p.docsUrl}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`${p.name} docs`}
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => openDetails(p)}
                        aria-label={`${p.name} details`}
                      >
                        <Info className="h-3.5 w-3.5" />
                      </Button>
                      {isInstalled ? (
                        <Button size="sm" variant="secondary" asChild>
                          <Link to="/integrations/installed">{t("marketplacePage.manage")}</Link>
                        </Button>
                      ) : (
                        <Button size="sm" variant="outline" asChild>
                          <Link
                            to="/integrations/marketplace/$providerId/install"
                            params={{ providerId: p.id }}
                          >
                            <Plug className="h-3.5 w-3.5 mr-1.5" /> {t("marketplacePage.connect")}
                          </Link>
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {filtered.length === 0 && (
          <Card>
            <CardContent className="py-12 flex flex-col items-center text-center gap-3">
              <div className="w-12 h-12 rounded-full bg-muted grid place-items-center">
                <Search className="h-5 w-5 text-muted-foreground" />
              </div>
              <h3 className="font-medium">{t("marketplacePage.noIntegrationsMatchYourSearch")}</h3>
              <p className="text-base text-muted-foreground max-w-sm">
                {t("marketplacePage.tryADifferentKeywordOr")}
              </p>
              <Button variant="outline" size="sm" onClick={resetFilters}>
                {t("marketplacePage.resetFilters")}
              </Button>
            </CardContent>
          </Card>
        )}

        {pager.total > 12 && (
          <ProPagination
            page={pager.page}
            pageSize={pager.pageSize}
            total={pager.total}
            onPage={pager.onPage}
            onPageSize={pager.onPageSize}
          />
        )}

        <ProviderDetailsSheet provider={details} open={detailsOpen} onOpenChange={setDetailsOpen} />
      </div>
    </>
  );
}
