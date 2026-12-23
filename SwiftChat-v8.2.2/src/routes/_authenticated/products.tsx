import { confirmDialog } from "@/components/ui/confirm-dialog-host";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useRef, useState, useEffect } from "react";
import { AppTopbar } from "@/components/app/app-topbar";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ExpandableSearch } from "@/components/ui/expandable-search";
import { ProPagination } from "@/components/ui/pro-pagination";
import { FiltersPopover, FilterField } from "@/components/ui/filters-popover";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ActionBar } from "@/components/app/action-bar";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import {
  Plus,
  Star,
  StarOff,
  Package,
  Wrench,
  Repeat,
  Boxes,
  FolderTree,
  Download,
  Upload,
  Pencil,
  Trash2,
  Store,
} from "lucide-react";
import { toast } from "sonner";
import { productSource, productSourceLabel } from "@/lib/ecommerce/product-source";
import {
  useProducts,
  useProductCategories,
  useFavorites,
  useToggleFavorite,
  useDeleteProduct,
  useUpsertProduct,
  productsToCsv,
  parseProductsCsv,
  type ProductRow,
  type ProductFilters,
} from "@/hooks/use-products";
import { ProductFormDialog } from "@/components/app/products/product-form-dialog";
import { CategoryManager } from "@/components/app/products/category-manager";
import { useCurrencyFormatter } from "@/hooks/use-currency";
import { useTranslation } from "react-i18next";

/** Plain-text preview of a (possibly HTML / markdown) product description for card display. */
function descriptionPreview(raw: string | null | undefined, max = 220): string {
  if (!raw) return "";
  const text = raw
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6])\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/[*_~`#>]+/g, "")
    .replace(/^\s*[-+]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > max ? text.slice(0, max).trimEnd() + "…" : text;
}

export const Route = createFileRoute("/_authenticated/products")({
  component: ProductsPage,
  staticData: { breadcrumb: "Products" },
  head: () => ({
    meta: [
      { title: "Products & Services" },
      {
        name: "description",
        content: "Manage your product and service catalog for quotes and invoices.",
      },
    ],
  }),
});

const KIND_ICONS = {
  product: Package,
  service: Wrench,
  subscription: Repeat,
  bundle: Boxes,
} as const;

function ProductsPage() {
  const { t } = useTranslation("salesdocs");
  const money = useCurrencyFormatter();
  const [filters, setFilters] = useState<ProductFilters>({});
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ProductRow | null>(null);
  const [catOpen, setCatOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const { data: products, isLoading } = useProducts(filters);

  // Client-side pagination: the product list is already fully loaded, so just
  // slice it. Page resets whenever the filters change.
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);
  useEffect(() => {
    setPage(1);
  }, [filters]);
  const totalProducts = products?.length ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalProducts / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pagedProducts = (products ?? []).slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );
  const { data: cats } = useProductCategories();
  const { data: favs } = useFavorites();
  const toggleFav = useToggleFavorite();
  const del = useDeleteProduct();
  const upsert = useUpsertProduct();

  const catMap = useMemo(() => new Map((cats ?? []).map((c) => [c.id, c])), [cats]);
  const stats = useMemo(() => {
    const rows = products ?? [];
    return {
      total: rows.length,
      products: rows.filter((p) => p.kind === "product").length,
      services: rows.filter((p) => p.kind === "service").length,
      bundles: rows.filter((p) => p.kind === "bundle").length,
    };
  }, [products]);

  const exportCsv = () => {
    if (!products?.length) {
      toast.error(t("productsPage.toastNothingToExport"));
      return;
    }
    const csv = productsToCsv(products);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `products-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${products.length} products`);
  };

  const onImportFile = async (f: File) => {
    try {
      const text = await f.text();
      const rows = parseProductsCsv(text);
      if (!rows.length) {
        toast.error(t("productsPage.toastNoRowsFound"));
        return;
      }
      let ok = 0;
      for (const r of rows) {
        if (!r.name) continue;
        await upsert.mutateAsync(r as Partial<ProductRow> & { name: string });
        ok++;
      }
      toast.success(`Imported ${ok} products`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Import failed");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <AppTopbar
        title={t("productsPage.productsServices")}
        actions={
          <ActionBar
            primary={[
              <Button
                key="new"
                size="sm"
                onClick={() => {
                  setEditing(null);
                  setDialogOpen(true);
                }}
              >
                <Plus className="h-4 w-4 " /> {t("productsPage.newProduct")}
              </Button>,
              <Button key="export" variant="outline" size="sm" onClick={exportCsv}>
                <Download className="h-4 w-4 " /> {t("productsPage.export")}
              </Button>,
            ]}
            overflow={[
              <DropdownMenuItem key="categories" onClick={() => setCatOpen(true)}>
                <FolderTree className="h-4 w-4 mr-2" /> {t("productsPage.categories")}
              </DropdownMenuItem>,
              <DropdownMenuItem key="quick-import" onClick={() => fileRef.current?.click()}>
                <Upload className="h-4 w-4 mr-2" /> {t("productsPage.quickImport")}
              </DropdownMenuItem>,
              <DropdownMenuItem key="bulk-csv" asChild>
                <Link to="/commerce/import">
                  <Upload className="h-4 w-4 mr-2" /> {t("productsPage.bulkCsv")}
                </Link>
              </DropdownMenuItem>,
            ]}
          />
        }
      />
      <div className="flex-1 overflow-auto p-6 space-y-6 max-w-7xl w-full mx-auto">
        {/* KPI strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: "Total", value: stats.total, icon: Boxes },
            { label: "Products", value: stats.products, icon: Package },
            { label: "Services", value: stats.services, icon: Wrench },
            { label: "Bundles", value: stats.bundles, icon: Boxes },
          ].map((k) => (
            <Card key={k.label} className="p-4 flex items-center gap-3">
              <div className="h-10 w-10 rounded-control bg-primary/10 text-primary grid place-items-center">
                <k.icon className="h-5 w-5" />
              </div>
              <div>
                <div className="text-xs text-muted-foreground">{k.label}</div>
                <div className="text-2xl font-semibold">{k.value}</div>
              </div>
            </Card>
          ))}
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap gap-2 items-center">
          <div className="ml-auto flex items-center gap-2">
            <ExpandableSearch
              value={filters.search ?? ""}
              onChange={(v) => setFilters((f) => ({ ...f, search: v }))}
              placeholder={t("productsPage.searchByNameSkuDescription")}
            />
            <Button
              variant={filters.favoritesOnly ? "default" : "white"}
              size="sm"
              className="h-9 gap-2 rounded-full"
              aria-pressed={!!filters.favoritesOnly}
              onClick={() => setFilters((f) => ({ ...f, favoritesOnly: !f.favoritesOnly }))}
            >
              <Star className="h-4 w-4 " /> {t("productsPage.favorites")}
            </Button>
            <FiltersPopover
              count={
                (filters.kind ? 1 : 0) + (filters.categoryId ? 1 : 0) + (filters.status ? 1 : 0)
              }
              onClear={() =>
                setFilters((f) => ({
                  ...f,
                  kind: undefined,
                  categoryId: undefined,
                  status: undefined,
                }))
              }
              label={t("productsPage.filters", { defaultValue: "Filters" })}
              clearLabel={t("productsPage.clearFilters", { defaultValue: "Clear filters" })}
            >
              <FilterField label={t("productsPage.kind")}>
                <Select
                  value={filters.kind ?? "all"}
                  onValueChange={(v) =>
                    setFilters((f) => ({ ...f, kind: v === "all" ? undefined : v }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t("productsPage.kind")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("productsPage.allKinds")}</SelectItem>
                    <SelectItem value="product">{t("productsPage.products")}</SelectItem>
                    <SelectItem value="service">{t("productsPage.services")}</SelectItem>
                    <SelectItem value="subscription">{t("productsPage.subscriptions")}</SelectItem>
                    <SelectItem value="bundle">{t("productsPage.bundles")}</SelectItem>
                  </SelectContent>
                </Select>
              </FilterField>
              <FilterField label={t("productsPage.category")}>
                <Select
                  value={filters.categoryId ?? "all"}
                  onValueChange={(v) =>
                    setFilters((f) => ({ ...f, categoryId: v === "all" ? undefined : v }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t("productsPage.category")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("productsPage.allCategories")}</SelectItem>
                    {(cats ?? []).map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FilterField>
              <FilterField label={t("productsPage.status")}>
                <Select
                  value={filters.status ?? "all"}
                  onValueChange={(v) =>
                    setFilters((f) => ({ ...f, status: v === "all" ? undefined : v }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t("productsPage.status")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("productsPage.anyStatus")}</SelectItem>
                    <SelectItem value="active">{t("productsPage.active")}</SelectItem>
                    <SelectItem value="draft">{t("productsPage.draft")}</SelectItem>
                    <SelectItem value="archived">{t("productsPage.archived")}</SelectItem>
                  </SelectContent>
                </Select>
              </FilterField>
            </FiltersPopover>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".csv"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && onImportFile(e.target.files[0])}
          />
        </div>

        {/* Grid */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-40" />
            ))}
          </div>
        ) : (products?.length ?? 0) === 0 ? (
          <Card className="p-12 text-center">
            <Package className="h-10 w-10 mx-auto text-muted-foreground mb-2" />
            <div className="font-medium">{t("productsPage.noProductsYet")}</div>
            <p className="text-base text-muted-foreground mt-1">
              {t("productsPage.createYourFirstProductTo")}
            </p>
            <Button
              className="mt-4"
              onClick={() => {
                setEditing(null);
                setDialogOpen(true);
              }}
            >
              <Plus className="h-4 w-4 " /> {t("productsPage.newProduct")}
            </Button>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {pagedProducts.map((p) => {
              const Icon = KIND_ICONS[p.kind as keyof typeof KIND_ICONS] ?? Package;
              const isFav = favs?.has(p.id) ?? false;
              const cat = p.category_id ? catMap.get(p.category_id) : null;
              const images = (p.images as string[] | null)?.length
                ? (p.images as string[])
                : p.image_url
                  ? [p.image_url]
                  : [];
              return (
                <Card
                  key={p.id}
                  className="group flex h-full animate-fade-in flex-col p-4 transition hover:border-(--control-border-hover) hover:shadow-sm"
                >
                  <div className="flex flex-1 items-start gap-3">
                    <div className="h-14 w-14 rounded-control bg-muted overflow-hidden shrink-0 grid place-items-center">
                      {images[0] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={images[0]} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <Icon className="h-6 w-6 text-muted-foreground" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium truncate">{p.name}</div>
                          <div className="text-xs capitalize text-muted-foreground truncate">
                            {p.sku ? `SKU ${p.sku} • ` : ""}
                            {p.kind}
                          </div>
                        </div>
                        <Button
                          size="iconSM"
                          variant="ghost"
                          className="shrink-0"
                          aria-label={isFav ? "Remove from favorites" : "Add to favorites"}
                          aria-pressed={isFav}
                          onClick={() => toggleFav.mutate({ productId: p.id, favored: isFav })}
                        >
                          {isFav ? (
                            <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                          ) : (
                            <StarOff className="h-4 w-4" />
                          )}
                        </Button>
                      </div>
                      {descriptionPreview(p.description) && (
                        <p className="mt-2 line-clamp-2 break-words text-xs leading-relaxed text-muted-foreground">
                          {descriptionPreview(p.description)}
                        </p>
                      )}
                      <div className="flex items-center gap-2 mt-2 flex-wrap">
                        <Badge variant="secondary" className="font-mono">
                          {money(Number(p.price ?? 0), p.currency)}
                        </Badge>
                        {cat && (
                          <Badge
                            variant="outline"
                            style={
                              cat.color ? { borderColor: cat.color, color: cat.color } : undefined
                            }
                          >
                            {cat.name}
                          </Badge>
                        )}
                        {p.status && p.status !== "active" && (
                          <Badge variant="outline">{p.status}</Badge>
                        )}
                        {(() => {
                          // Which store this was imported from. Woo product ids
                          // repeat across stores, so with more than one connected
                          // the name is the only way to tell two "#42"s apart.
                          const src = productSource(p);
                          if (!src) return null;
                          return (
                            <Badge variant="outline" className="gap-1 text-muted-foreground">
                              <Store className="h-3 w-3" />
                              {productSourceLabel(src)}
                            </Badge>
                          );
                        })()}
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-(--hairline) pt-3">
                    <div className="min-w-0 text-xs text-muted-foreground">
                      {p.track_inventory ? (
                        <Badge variant={(p.stock_quantity ?? 0) > 0 ? "outline" : "destructive"}>
                          {t("productsPage.stock")} {p.stock_quantity ?? 0}
                        </Badge>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="white"
                        className="gap-1.5"
                        onClick={() => {
                          setEditing(p);
                          setDialogOpen(true);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        {t("productsPage.edit", { defaultValue: "Edit" })}
                      </Button>
                      <Button
                        size="sm"
                        variant="white"
                        className="gap-1.5 text-destructive"
                        onClick={async () => {
                          if (await confirmDialog(`Archive "${p.name}"?`)) del.mutate(p.id);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {t("productsPage.delete", { defaultValue: "Delete" })}
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        {totalProducts > 0 && (
          <ProPagination
            page={currentPage}
            pageSize={pageSize}
            total={totalProducts}
            onPage={setPage}
            onPageSize={(n) => {
              setPageSize(n);
              setPage(1);
            }}
            pageSizes={[12, 24, 48]}
            itemLabel={t("productsPage.itemLabel", { defaultValue: "products" })}
          />
        )}
      </div>

      <ProductFormDialog open={dialogOpen} onOpenChange={setDialogOpen} product={editing} />
      <CategoryManager open={catOpen} onOpenChange={setCatOpen} />
    </div>
  );
}
