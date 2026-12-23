import { createFileRoute, Link } from "@tanstack/react-router";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useMemo, useState } from "react";
import { AppTopbar } from "@/components/app/app-topbar";
import { Button } from "@/components/ui/button";
import { BulkActionBar } from "@/components/ui/bulk-action-bar";
import { ExpandableSearch } from "@/components/ui/expandable-search";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Building2,
  Plus,
  Filter,
  Star,
  Archive,
  ArchiveRestore,
  Trash2,
  Download,
  MoreHorizontal,
  Pencil,
  Globe,
  Mail,
  Phone,
} from "lucide-react";
import { toast } from "sonner";
import {
  useCompanies,
  useCompaniesRealtime,
  useUpdateCompany,
  useDeleteCompany,
  useBulkUpdateCompanies,
  companiesToCsv,
  downloadCsv,
  companyInitials,
  type CompanyFilters,
  type CompanyRow,
} from "@/hooks/use-companies";
import { Trans, useTranslation } from "react-i18next";
import { CompanyFormDialog } from "@/components/app/companies/company-form-dialog";
import { PermissionGate } from "@/components/app/permission-gate";
import { useCanAct } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated/companies/")({
  staticData: { breadcrumb: "Companies" },
  head: () => ({
    meta: [
      { title: "Companies" },
      {
        name: "description",
        content: "Manage your companies, industries, and account relationships.",
      },
    ],
  }),
  component: CompaniesPage,
});

const INDUSTRY_OPTIONS = [
  { value: "Software", labelKey: "companiesPage.industries.software" },
  { value: "SaaS", labelKey: "companiesPage.industries.saas" },
  { value: "E-commerce", labelKey: "companiesPage.industries.ecommerce" },
  { value: "Retail", labelKey: "companiesPage.industries.retail" },
  { value: "Manufacturing", labelKey: "companiesPage.industries.manufacturing" },
  { value: "Healthcare", labelKey: "companiesPage.industries.healthcare" },
  { value: "Finance", labelKey: "companiesPage.industries.finance" },
  { value: "Education", labelKey: "companiesPage.industries.education" },
  { value: "Real Estate", labelKey: "companiesPage.industries.realEstate" },
  { value: "Media", labelKey: "companiesPage.industries.media" },
  { value: "Consulting", labelKey: "companiesPage.industries.consulting" },
  { value: "Hospitality", labelKey: "companiesPage.industries.hospitality" },
  { value: "Logistics", labelKey: "companiesPage.industries.logistics" },
  { value: "Other", labelKey: "companiesPage.industries.other" },
] as const;

const INDUSTRY_LABEL_KEYS = {
  Software: "companiesPage.industries.software",
  SaaS: "companiesPage.industries.saas",
  "E-commerce": "companiesPage.industries.ecommerce",
  Retail: "companiesPage.industries.retail",
  Manufacturing: "companiesPage.industries.manufacturing",
  Healthcare: "companiesPage.industries.healthcare",
  Finance: "companiesPage.industries.finance",
  Education: "companiesPage.industries.education",
  "Real Estate": "companiesPage.industries.realEstate",
  Media: "companiesPage.industries.media",
  Consulting: "companiesPage.industries.consulting",
  Hospitality: "companiesPage.industries.hospitality",
  Logistics: "companiesPage.industries.logistics",
  Other: "companiesPage.industries.other",
} as const;

const STATUS_VALUES = ["active", "prospect", "customer", "partner", "vendor", "inactive"] as const;

const STATUS_LABEL_KEYS = {
  active: "companiesPage.statuses.active",
  prospect: "companiesPage.statuses.prospect",
  customer: "companiesPage.statuses.customer",
  partner: "companiesPage.statuses.partner",
  vendor: "companiesPage.statuses.vendor",
  inactive: "companiesPage.statuses.inactive",
} as const;

const VIEW_LABEL_KEYS = {
  all: "companiesPage.views.all",
  favorites: "companiesPage.views.favorites",
  archived: "companiesPage.views.archived",
} as const;

function lookupKey<T extends Record<string, string>>(map: T, key: string): T[keyof T] | null {
  return Object.prototype.hasOwnProperty.call(map, key) ? map[key as keyof T] : null;
}

function CompaniesPage() {
  const { t } = useTranslation(["crm", "common"]);
  useCompaniesRealtime();
  const [search, setSearch] = useState("");
  const [view, setView] = useState<"all" | "favorites" | "archived">("all");
  const [filters, setFilters] = useState<Omit<CompanyFilters, "search" | "favorite" | "archived">>(
    {},
  );
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [openForm, setOpenForm] = useState(false);
  const [editing, setEditing] = useState<CompanyRow | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<CompanyRow | null>(null);

  const activeFilters: CompanyFilters = useMemo(
    () => ({
      ...filters,
      search,
      favorite: view === "favorites" ? true : undefined,
      archived: view === "archived" ? true : false,
    }),
    [filters, search, view],
  );
  const { data: rows = [], isLoading } = useCompanies(activeFilters);
  const update = useUpdateCompany();
  const bulk = useBulkUpdateCompanies();
  const del = useDeleteCompany();
  const canDelete = useCanAct("companies.delete");
  // Enforced in the database too (migration 20261129200100).
  const canCreate = useCanAct("companies.create");
  const canUpdate = useCanAct("companies.update");

  const allChecked = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const toggleAll = () => setSelected(allChecked ? new Set() : new Set(rows.map((r) => r.id)));
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) {
        n.delete(id);
      } else {
        n.add(id);
      }
      return n;
    });

  const exportCsv = () => {
    downloadCsv(`companies-${new Date().toISOString().slice(0, 10)}.csv`, companiesToCsv(rows));
    toast.success(t("companiesPage.toasts.exportedCsv"));
  };

  const bulkArchive = async (archived: boolean) => {
    await bulk.mutateAsync({ ids: [...selected], patch: { is_archived: archived } });
    setSelected(new Set());
    toast.success(
      t(archived ? "companiesPage.toasts.archived" : "companiesPage.toasts.unarchived"),
    );
  };
  const bulkFavorite = async (fav: boolean) => {
    await bulk.mutateAsync({ ids: [...selected], patch: { is_favorite: fav } });
    setSelected(new Set());
  };

  const activeFilterCount = (filters.industry ? 1 : 0) + (filters.status ? 1 : 0);

  const filtersNode = (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-9 gap-2 rounded-full">
          <Filter className="w-4 h-4" /> {t("contactsPage.filters.button")}
          {activeFilterCount > 0 && (
            <Badge variant="secondary" className="ml-1 h-4 px-1">
              {activeFilterCount}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 space-y-3">
        <div>
          <label className="text-xs font-medium text-muted-foreground">
            {t("companiesPage.filters.industryPlaceholder")}
          </label>
          <Select
            value={filters.industry ?? "all"}
            onValueChange={(v) =>
              setFilters((f) => ({ ...f, industry: v === "all" ? undefined : v }))
            }
          >
            <SelectTrigger>
              <SelectValue placeholder={t("companiesPage.filters.industryPlaceholder")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("companiesPage.filters.allIndustries")}</SelectItem>
              {INDUSTRY_OPTIONS.map((i) => (
                <SelectItem key={i.value} value={i.value}>
                  {t(i.labelKey)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground">
            {t("companiesPage.filters.statusPlaceholder")}
          </label>
          <Select
            value={filters.status ?? "all"}
            onValueChange={(v) =>
              setFilters((f) => ({ ...f, status: v === "all" ? undefined : v }))
            }
          >
            <SelectTrigger>
              <SelectValue placeholder={t("companiesPage.filters.statusPlaceholder")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("companiesPage.filters.allStatuses")}</SelectItem>
              {STATUS_VALUES.map((s) => (
                <SelectItem key={s} value={s}>
                  {t(STATUS_LABEL_KEYS[s])}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button variant="ghost" size="sm" className="w-full" onClick={() => setFilters({})}>
          {t("contactsPage.filters.clear")}
        </Button>
      </PopoverContent>
    </Popover>
  );

  return (
    <>
      <AppTopbar
        title={t("companiesPage.title")}
        subtitle={t("companiesPage.subtitle")}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={exportCsv}>
              <Download className="w-4 h-4 mr-1.5" /> {t("companiesPage.actions.export")}
            </Button>
            <Button
              size="sm"
              disabled={!canCreate}
              onClick={() => {
                setEditing(null);
                setOpenForm(true);
              }}
            >
              <Plus className="w-4 h-4 mr-1.5" /> {t("companiesPage.actions.newCompany")}
            </Button>
          </>
        }
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        {/* One toolbar row: view tabs left, search + filters right */}
        <div className="flex flex-wrap items-center gap-2">
          <Tabs value={view} onValueChange={(v) => setView(v as typeof view)}>
            <TabsList>
              {(["all", "favorites", "archived"] as const).map((v) => (
                <TabsTrigger key={v} value={v}>
                  {t(VIEW_LABEL_KEYS[v])}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <div className="ml-auto flex items-center gap-2">
            <ExpandableSearch
              value={search}
              onChange={setSearch}
              placeholder={t("companiesPage.searchPlaceholder")}
            />
            {filtersNode}
          </div>
        </div>

        {selected.size > 0 && (
          <BulkActionBar
            selectedLabel={t("companiesPage.bulk.selected", { count: selected.size })}
            onClear={() => setSelected(new Set())}
            clearLabel={t("companiesPage.actions.clear")}
          >
            <Button size="sm" variant="white" onClick={() => bulkFavorite(true)}>
              <Star className="w-4 h-4 " /> {t("companiesPage.actions.favorite")}
            </Button>
            <Button size="sm" variant="white" onClick={() => bulkArchive(true)}>
              <Archive className="w-4 h-4 " /> {t("companiesPage.actions.archive")}
            </Button>
            <Button size="sm" variant="white" onClick={() => bulkArchive(false)}>
              <ArchiveRestore className="w-4 h-4 " /> {t("companiesPage.actions.unarchive")}
            </Button>
          </BulkActionBar>
        )}

        {/* Table */}
        <div className="layer-2 overflow-hidden">
          <div className="grid grid-cols-[36px_1fr_120px_120px_100px_100px_40px] items-center gap-3 px-4 py-2.5 text-xs font-medium text-muted-foreground border-b border-border bg-muted/30">
            <Checkbox checked={allChecked} onCheckedChange={toggleAll} />
            <div>{t("companiesPage.table.company")}</div>
            <div className="hidden md:block">{t("companiesPage.table.industry")}</div>
            <div className="hidden md:block">{t("companiesPage.table.size")}</div>
            <div className="hidden md:block">{t("companiesPage.table.status")}</div>
            <div className="hidden md:block">{t("companiesPage.table.country")}</div>
            <div />
          </div>
          {isLoading ? (
            <div className="p-10 text-center text-base text-muted-foreground">
              {t("common:actions.loading")}
            </div>
          ) : rows.length === 0 ? (
            <div className="p-12 text-center">
              <Building2 className="w-10 h-10 mx-auto text-muted-foreground/50 mb-3" />
              <p className="text-base text-muted-foreground">{t("companiesPage.empty.title")}</p>
              <Button
                className="mt-3"
                disabled={!canCreate}
                onClick={() => {
                  setEditing(null);
                  setOpenForm(true);
                }}
              >
                <Plus className="w-4 h-4 mr-1.5" /> {t("companiesPage.empty.createFirst")}
              </Button>
            </div>
          ) : (
            rows.map((c) => {
              const industryKey = c.industry ? lookupKey(INDUSTRY_LABEL_KEYS, c.industry) : null;
              const statusKey = lookupKey(STATUS_LABEL_KEYS, c.status);
              return (
                <div
                  key={c.id}
                  className="grid grid-cols-[36px_1fr_120px_120px_100px_100px_40px] items-center gap-3 px-4 py-2.5 border-b border-border/50 last:border-0 hover:bg-muted/30 transition-colors group"
                >
                  <Checkbox checked={selected.has(c.id)} onCheckedChange={() => toggle(c.id)} />
                  <Link
                    to="/companies/$companyId"
                    params={{ companyId: c.id }}
                    className="flex items-center gap-3 min-w-0"
                  >
                    <Avatar className="w-8 h-8 rounded-control">
                      {c.logo_url ? <AvatarImage src={c.logo_url} alt={c.name} /> : null}
                      <AvatarFallback className="rounded-control text-xs bg-(--brand-soft) text-accent">
                        {companyInitials(c)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <div className="text-base font-medium truncate flex items-center gap-1.5">
                        {c.name}
                        {c.is_favorite && (
                          <Star className="w-3 h-3 fill-yellow-400 text-yellow-400" />
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground truncate flex items-center gap-2">
                        {c.domain && <span>{c.domain}</span>}
                        {c.website && (
                          <>
                            <Globe className="w-3 h-3" />
                          </>
                        )}
                      </div>
                    </div>
                  </Link>
                  <div className="hidden md:block text-base text-muted-foreground">
                    {industryKey ? t(industryKey) : (c.industry ?? "—")}
                  </div>
                  <div className="hidden md:block text-base text-muted-foreground">
                    {c.company_size ?? "—"}
                  </div>
                  <div className="hidden md:block">
                    <Badge variant="secondary" className="text-xs">
                      {statusKey ? t(statusKey) : c.status}
                    </Badge>
                  </div>
                  <div className="hidden md:block text-base text-muted-foreground truncate">
                    {c.country ?? c.address?.country ?? "—"}
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="outline"
                        size="icon"
                        className="opacity-0 group-hover:opacity-100"
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        disabled={!canUpdate}
                        onClick={() => {
                          setEditing(c);
                          setOpenForm(true);
                        }}
                      >
                        <Pencil className="w-4 h-4" /> {t("common:actions.edit")}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() =>
                          update.mutate({ id: c.id, patch: { is_favorite: !c.is_favorite } })
                        }
                      >
                        <Star className="w-4 h-4" />{" "}
                        {t(
                          c.is_favorite
                            ? "companiesPage.actions.unfavorite"
                            : "companiesPage.actions.favorite",
                        )}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() =>
                          update.mutate({ id: c.id, patch: { is_archived: !c.is_archived } })
                        }
                      >
                        {c.is_archived ? (
                          <ArchiveRestore className="w-4 h-4" />
                        ) : (
                          <Archive className="w-4 h-4" />
                        )}
                        {t(
                          c.is_archived
                            ? "companiesPage.actions.unarchive"
                            : "companiesPage.actions.archive",
                        )}
                      </DropdownMenuItem>
                      <PermissionGate permission="companies.delete">
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          className="text-destructive"
                          onClick={() => setConfirmDelete(c)}
                        >
                          <Trash2 className="w-4 h-4" /> {t("common:actions.delete")}
                        </DropdownMenuItem>
                      </PermissionGate>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              );
            })
          )}
        </div>

        <p className="text-xs text-muted-foreground">
          {t("companiesPage.count", { count: rows.length })}
        </p>
      </main>

      <CompanyFormDialog open={openForm} onOpenChange={setOpenForm} initial={editing} />

      <AlertDialog open={!!confirmDelete} onOpenChange={(v) => !v && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("companiesPage.deleteDialog.title")}</AlertDialogTitle>
            <AlertDialogDescription>
              <Trans
                t={t}
                i18nKey="companiesPage.deleteDialog.description"
                values={{ name: confirmDelete?.name ?? "" }}
                components={{ b: <b /> }}
              />
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common:actions.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!confirmDelete) return;
                if (!canDelete) return;
                await del.mutateAsync({ id: confirmDelete.id });
                toast.success(t("companiesPage.toasts.deleted"));
                setConfirmDelete(null);
              }}
            >
              {t("common:actions.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
