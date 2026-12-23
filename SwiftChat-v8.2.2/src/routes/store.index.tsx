import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { listPluginCatalog } from "@/lib/plugins/plugins.functions";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MarketingShell } from "@/components/app/marketing-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Brand } from "@/components/brand";
import { useBrandName } from "@/hooks/use-brand-name";
import {
  ArrowRight,
  ArrowUpDown,
  Download,
  Package,
  Search,
  Star,
  ShieldCheck,
  X,
} from "lucide-react";
import { useTenantCurrency } from "@/hooks/use-currency";
import { useTranslation } from "react-i18next";

/**
 * `currency` is the listing's own, resolved by the caller against the platform
 * default — this helper no longer substitutes dollars for a missing one.
 */
export function formatListingPrice(priceCents: number, currency: string, pricingModel: string) {
  if (!priceCents) return "Free";
  const amount = new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(priceCents / 100);
  return pricingModel === "subscription" ? `${amount}/mo` : `${amount} one-time`;
}

export const Route = createFileRoute("/store/")({
  loader: async () => listPluginCatalog({ data: { limit: 100 } }),
  errorComponent: function RouteErrorComponent() {
    const { t } = useTranslation("public");
    return (
      <main className="mx-auto max-w-3xl p-10 text-center">
        <h1 className="text-2xl font-semibold">{t("page.storeUnavailable")}</h1>
        <p className="text-muted-foreground mt-2">{t("page.pleaseTryAgainInA")}</p>
      </main>
    );
  },
  notFoundComponent: function RouteNotFoundComponent() {
    const { t } = useTranslation("public");
    return <main className="p-10 text-center">{t("page.notFound")}</main>;
  },
  head: () => ({
    meta: [
      { title: "Plugin Store — Plugins, Add-ons & Pricing" },
      {
        name: "description",
        content:
          "Browse plugins for WhatsApp, social scheduling, AI, automation, helpdesk and commerce. See pricing and install pages — no account needed to look.",
      },
      { property: "og:title", content: "Plugin Store — Plugins & Add-ons" },
      {
        property: "og:description",
        content: "Public plugin catalog with pricing and install guides.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PublicStore,
});

const PAGE_SIZE = 12;
type SortKey = "popular" | "rating" | "price_low" | "price_high" | "name";

function PublicStore() {
  const { t } = useTranslation("public");
  const brandName = useBrandName();
  const platformCurrency = useTenantCurrency();
  const initial = Route.useLoaderData();
  const { data } = useQuery({
    queryKey: ["public-store-catalog"],
    queryFn: () => listPluginCatalog({ data: { limit: 100 } }),
    initialData: initial,
  });
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("all");
  const [price, setPrice] = useState<"all" | "free" | "paid">("all");
  const [sort, setSort] = useState<SortKey>("popular");
  const [visible, setVisible] = useState(PAGE_SIZE);

  const all = useMemo(() => (data?.plugins ?? []) as any[], [data]);
  const categories = useMemo(
    () => Array.from(new Set(all.map((p) => String(p.category || "other")))).sort(),
    [all],
  );

  const plugins = useMemo(() => {
    const term = q.trim().toLowerCase();
    const rows = all.filter((p) => {
      if (category !== "all" && String(p.category) !== category) return false;
      if (price === "free" && p.price_cents) return false;
      if (price === "paid" && !p.price_cents) return false;
      return term
        ? `${p.name} ${p.tagline ?? ""} ${p.category}`.toLowerCase().includes(term)
        : true;
    });
    const by: Record<SortKey, (a: any, b: any) => number> = {
      popular: (a, b) =>
        (b.install_count ?? 0) - (a.install_count ?? 0) ||
        Number(b.is_verified) - Number(a.is_verified),
      rating: (a, b) => Number(b.rating_avg ?? 0) - Number(a.rating_avg ?? 0),
      price_low: (a, b) => (a.price_cents ?? 0) - (b.price_cents ?? 0),
      price_high: (a, b) => (b.price_cents ?? 0) - (a.price_cents ?? 0),
      name: (a, b) => String(a.name).localeCompare(String(b.name)),
    };
    return [...rows].sort(by[sort]);
  }, [all, q, category, price, sort]);

  const filtersOn = Boolean(q) || category !== "all" || price !== "all";
  const reset = () => {
    setQ("");
    setCategory("all");
    setPrice("all");
    setVisible(PAGE_SIZE);
  };

  return (
    <MarketingShell>
      <section className="border-b border-border bg-[var(--bg-recessed)] bg-card border">
        <div className="container-marketing space-y-4 py-12">
          <Badge variant="secondary" className="gap-1">
            <Package className="size-3" />
            {t("publicStore.countLabel", { defaultValue: "{{count}} plugins", count: all.length })}
          </Badge>
          <h1 className="text-4xl font-semibold">
            <Brand /> {t("publicStore.store")}
          </h1>
          <p className="max-w-2xl text-lg text-muted-foreground">
            {t("publicStore.everyPluginThatExtendsMessaging", { brandName })}
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button asChild>
              <Link to="/auth">
                {t("publicStore.ctaStart", { defaultValue: "Get started free" })}
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link to="/marketplace/plugins">
                {t("publicStore.ctaOpenApp", { defaultValue: "Open in my workspace" })}
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <div className="container-marketing space-y-6 py-8">
        {/* Toolbar: search + filters + sort in one row */}
        <div className="sticky top-[72px] z-30 flex flex-col gap-2 rounded-control border border-border bg-background/95 p-2 backdrop-blur md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setVisible(PAGE_SIZE);
              }}
              placeholder={t("publicStore.searchPlugins")}
              className="h-10 pl-9"
              aria-label={t("publicStore.searchPlugins")}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={category}
              onValueChange={(v) => {
                setCategory(v);
                setVisible(PAGE_SIZE);
              }}
            >
              <SelectTrigger className="h-10 w-44 capitalize" aria-label="Category">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {t("publicStore.allCategories", { defaultValue: "All categories" })}
                </SelectItem>
                {categories.map((c) => (
                  <SelectItem key={c} value={c} className="capitalize">
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={price} onValueChange={(v) => setPrice(v as typeof price)}>
              <SelectTrigger className="h-10 w-32" aria-label="Price">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {t("publicStore.anyPrice", { defaultValue: "Any price" })}
                </SelectItem>
                <SelectItem value="free">
                  {t("publicStore.free", { defaultValue: "Free" })}
                </SelectItem>
                <SelectItem value="paid">
                  {t("publicStore.paid", { defaultValue: "Paid" })}
                </SelectItem>
              </SelectContent>
            </Select>
            <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
              <SelectTrigger className="h-10 w-44" aria-label="Sort">
                <ArrowUpDown className="size-3.5 text-muted-foreground" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="popular">
                  {t("publicStore.sortPopular", { defaultValue: "Most popular" })}
                </SelectItem>
                <SelectItem value="rating">
                  {t("publicStore.sortRating", { defaultValue: "Top rated" })}
                </SelectItem>
                <SelectItem value="price_low">
                  {t("publicStore.sortPriceLow", { defaultValue: "Price: low to high" })}
                </SelectItem>
                <SelectItem value="price_high">
                  {t("publicStore.sortPriceHigh", { defaultValue: "Price: high to low" })}
                </SelectItem>
                <SelectItem value="name">
                  {t("publicStore.sortName", { defaultValue: "Name A-Z" })}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            {t("publicStore.showing", {
              defaultValue: "Showing {{shown}} of {{total}}",
              shown: Math.min(visible, plugins.length),
              total: plugins.length,
            })}
          </span>
          {filtersOn ? (
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-1 hover:text-foreground"
            >
              <X className="size-3.5" />
              {t("publicStore.clearFilters", { defaultValue: "Clear filters" })}
            </button>
          ) : null}
        </div>

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {plugins.slice(0, visible).map((p: any) => (
            <Link
              key={p.id}
              to="/store/$slug"
              params={{ slug: p.slug }}
              className="group flex flex-col rounded-[14px] border border-border bg-card p-5 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
            >
              <div className="flex items-start gap-3">
                {p.icon_url ? (
                  <img
                    src={p.icon_url}
                    alt=""
                    className="size-11 shrink-0 rounded-[10px] border border-border object-cover"
                  />
                ) : (
                  <span className="grid size-11 shrink-0 place-items-center rounded-[10px] bg-primary/10 text-base font-semibold text-primary">
                    {String(p.name).slice(0, 2).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <h2 className="truncate text-base font-semibold group-hover:text-primary">
                      {p.name}
                    </h2>
                    {p.is_verified ? (
                      <ShieldCheck
                        className="size-4 shrink-0 text-primary"
                        aria-label={t("publicStore.verified")}
                      />
                    ) : null}
                  </div>
                  <span className="text-xs capitalize text-muted-foreground">{p.category}</span>
                </div>
              </div>
              <p className="mt-3 mb-4 line-clamp-2 text-sm text-muted-foreground">{p.tagline}</p>
              <div className="mt-auto flex items-center justify-between border-t border-border pt-3 text-sm">
                <span className="font-semibold">
                  {formatListingPrice(
                    p.price_cents,
                    p.currency || platformCurrency,
                    p.pricing_model,
                  )}
                </span>
                <span className="flex items-center gap-3 text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Star className="size-3.5" />
                    {Number(p.rating_avg ?? 0).toFixed(1)}
                  </span>
                  <span className="flex items-center gap-1">
                    <Download className="size-3.5" />
                    {p.install_count ?? 0}
                  </span>
                </span>
              </div>
            </Link>
          ))}
        </section>

        {!plugins.length ? (
          <div className="rounded-[14px] border border-dashed border-border p-10 text-center">
            <p className="font-medium">{t("publicStore.noListingsMatchYourSearch")}</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={reset}>
              {t("publicStore.clearFilters", { defaultValue: "Clear filters" })}
            </Button>
          </div>
        ) : null}

        {plugins.length > visible ? (
          <div className="flex justify-center">
            <Button variant="outline" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
              {t("publicStore.loadMore", { defaultValue: "Show more" })}
            </Button>
          </div>
        ) : null}

        <section className="mt-6 grid gap-4 rounded-[14px] border border-border bg-[var(--bg-recessed)] bg-card border p-6 md:grid-cols-[1fr_auto] md:items-center">
          <div>
            <h2 className="text-lg font-semibold">
              {t("publicStore.buildTitle", { defaultValue: "Build and sell your own plugin" })}
            </h2>
            <p className="text-sm text-muted-foreground">
              {t("publicStore.buildBody", {
                defaultValue:
                  "Publish to every {{brandName}} workspace and earn from each install.",
                brandName,
              })}
            </p>
          </div>
          <Button variant="outline" asChild>
            <Link to="/developer/plugins">
              {t("publicStore.buildCta", { defaultValue: "Start building" })}
              <ArrowRight className="size-4" />
            </Link>
          </Button>
        </section>
      </div>
    </MarketingShell>
  );
}
