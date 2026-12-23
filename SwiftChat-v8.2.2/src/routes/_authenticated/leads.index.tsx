import { createFileRoute, Link, useLocation } from "@tanstack/react-router";
import { useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { AppTopbar } from "@/components/app/app-topbar";
import { Button } from "@/components/ui/button";
import { BulkActionBar } from "@/components/ui/bulk-action-bar";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ExpandableSearch } from "@/components/ui/expandable-search";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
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
  ChevronDown,
  Plus,
  Trash2,
  MoreHorizontal,
  Pencil,
  Download,
  Filter,
  UserPlus2,
  Zap,
  Target,
  Flame,
  Snowflake,
  Thermometer,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  useLeads,
  useRecentLeadsCount,
  useLeadsRealtime,
  useUpdateLead,
  useDeleteLead,
  useBulkUpdateLeads,
  useBulkDeleteLeads,
  leadsToCsv,
  downloadCsv,
  leadDisplayName,
  leadInitials,
  LEAD_STATUSES,
  LEAD_RATINGS,
  LEAD_SOURCES,
  type LeadFilters,
  type LeadRow,
} from "@/hooks/use-leads";
import { useWorkspaceMembers, useCurrentWorkspace } from "@/hooks/use-workspace";
import { useTenantTimezone } from "@/hooks/use-timezone";
import { formatInTimezone } from "@/lib/datetime/timezone";
import { LeadFormDialog } from "@/components/app/leads/lead-form-dialog";
import { ConvertLeadDialog } from "@/components/app/leads/convert-lead-dialog";

const LEAD_STATUS_KEYS = {
  new: "leadsPage.statuses.new",
  contacted: "leadsPage.statuses.contacted",
  working: "leadsPage.statuses.working",
  qualified: "leadsPage.statuses.qualified",
  unqualified: "leadsPage.statuses.unqualified",
  disqualified: "leadsPage.statuses.disqualified",
  nurturing: "leadsPage.statuses.nurturing",
  converted: "leadsPage.statuses.converted",
} as const satisfies Record<(typeof LEAD_STATUSES)[number], string>;

const LEAD_SOURCE_KEYS = {
  website: "leadsPage.sources.website",
  referral: "leadsPage.sources.referral",
  cold_outbound: "leadsPage.sources.coldOutbound",
  event: "leadsPage.sources.event",
  advertising: "leadsPage.sources.advertising",
  social: "leadsPage.sources.social",
  partner: "leadsPage.sources.partner",
  import: "leadsPage.sources.import",
  manual: "leadsPage.sources.manual",
  other: "leadsPage.sources.other",
} as const satisfies Record<(typeof LEAD_SOURCES)[number], string>;

const LEAD_RATING_KEYS = {
  hot: "leadsPage.ratings.hot",
  warm: "leadsPage.ratings.warm",
  cold: "leadsPage.ratings.cold",
} as const satisfies Record<(typeof LEAD_RATINGS)[number], string>;

const LEAD_VIEW_KEYS = {
  active: "leadsPage.views.active",
  converted: "leadsPage.views.converted",
  all: "leadsPage.views.all",
} as const;

function lookupKey<T extends Record<string, string>>(map: T, value: string): T[keyof T] | null {
  return Object.prototype.hasOwnProperty.call(map, value) ? map[value as keyof T] : null;
}

export const Route = createFileRoute("/_authenticated/leads/")({
  staticData: { breadcrumb: "Leads" },
  head: () => ({
    meta: [
      { title: "Leads" },
      { name: "description", content: "Capture, qualify, and convert leads across your pipeline." },
    ],
  }),
  component: LeadsPage,
});

export function LeadsPage({ topbarTabs }: { topbarTabs?: ReactNode } = {}) {
  const { t, i18n } = useTranslation(["crm", "common"]);
  const locale = i18n.language || "en";
  useLeadsRealtime();
  const location = useLocation();
  const tz = useTenantTimezone();
  const { active } = useCurrentWorkspace();
  const { data: members } = useWorkspaceMembers(active?.id);

  const [search, setSearch] = useState("");
  const [recentSince, setRecentSince] = useState<string | undefined>(() =>
    location.hash?.replace(/^#/, "") === "new-7d"
      ? new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
      : undefined,
  );
  const [view, setView] = useState<"active" | "converted" | "all">(recentSince ? "all" : "active");
  const [filters, setFilters] = useState<Omit<LeadFilters, "search" | "converted">>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [openForm, setOpenForm] = useState(false);
  const [editing, setEditing] = useState<LeadRow | null>(null);
  const [converting, setConverting] = useState<LeadRow | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<LeadRow | null>(null);

  const activeFilters: LeadFilters = useMemo(
    () => ({
      ...filters,
      search,
      createdAfter: recentSince,
      converted: view === "converted" ? true : view === "active" ? false : undefined,
    }),
    [filters, search, recentSince, view],
  );
  const { data: rows = [], isLoading } = useLeads(activeFilters);
  const recentCount = useRecentLeadsCount(recentSince);
  const update = useUpdateLead();
  const bulk = useBulkUpdateLeads();
  const bulkDel = useBulkDeleteLeads();
  const del = useDeleteLead();

  const stats = useMemo(() => {
    const total = rows.length;
    const qualified = rows.filter((r) => r.status === "qualified").length;
    const converted = rows.filter((r) => r.converted_at).length;
    const avgScore = total ? Math.round(rows.reduce((s, r) => s + (r.score || 0), 0) / total) : 0;
    return { total, qualified, converted, avgScore };
  }, [rows]);

  const allChecked = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const toggleAll = () => setSelected(allChecked ? new Set() : new Set(rows.map((r) => r.id)));
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const exportCsv = () => {
    downloadCsv(`leads-${new Date().toISOString().slice(0, 10)}.csv`, leadsToCsv(rows));
    toast.success(t("leadsPage.toasts.exportedCsv"));
  };

  const getStatusLabel = (status: string) => {
    const key = lookupKey(LEAD_STATUS_KEYS, status);
    return key ? t(key) : status;
  };

  const getSourceLabel = (source: string) => {
    const key = lookupKey(LEAD_SOURCE_KEYS, source);
    return key ? t(key) : source.replace(/_/g, " ");
  };

  const recentSummary = recentCount.isLoading
    ? t("leadsPage.recentBanner.loadingTotal")
    : recentCount.isError
      ? t("leadsPage.recentBanner.totalUnavailable")
      : t("leadsPage.recentBanner.total", { count: recentCount.data ?? 0 });

  const activeFilterCount =
    (filters.status ? 1 : 0) +
    (filters.source ? 1 : 0) +
    (filters.rating ? 1 : 0) +
    (filters.ownerId ? 1 : 0) +
    (filters.minScore ? 1 : 0);

  const viewTabs = (
    <Tabs value={view} onValueChange={(v) => setView(v as typeof view)}>
      <TabsList aria-label={t("leadsPage.views.ariaLabel")}>
        {(["active", "converted", "all"] as const).map((v) => (
          <TabsTrigger key={v} value={v} className="capitalize">
            {t(LEAD_VIEW_KEYS[v])}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );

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
      <PopoverContent align="end" className="w-80 space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-xs font-medium text-muted-foreground">
              {t("leadsPage.filters.statusPlaceholder")}
            </label>
            <Select
              value={filters.status ?? "any"}
              onValueChange={(v) =>
                setFilters((f) => ({ ...f, status: v === "any" ? undefined : v }))
              }
            >
              <SelectTrigger>
                <SelectValue placeholder={t("leadsPage.filters.statusPlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="any">{t("leadsPage.filters.anyStatus")}</SelectItem>
                {LEAD_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {t(LEAD_STATUS_KEYS[s])}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">
              {t("leadsPage.filters.sourcePlaceholder")}
            </label>
            <Select
              value={filters.source ?? "any"}
              onValueChange={(v) =>
                setFilters((f) => ({ ...f, source: v === "any" ? undefined : v }))
              }
            >
              <SelectTrigger>
                <SelectValue placeholder={t("leadsPage.filters.sourcePlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="any">{t("leadsPage.filters.anySource")}</SelectItem>
                {LEAD_SOURCES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {t(LEAD_SOURCE_KEYS[s])}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">
              {t("leadsPage.filters.ratingPlaceholder")}
            </label>
            <Select
              value={filters.rating ?? "any"}
              onValueChange={(v) =>
                setFilters((f) => ({ ...f, rating: v === "any" ? undefined : v }))
              }
            >
              <SelectTrigger>
                <SelectValue placeholder={t("leadsPage.filters.ratingPlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="any">{t("leadsPage.filters.anyRating")}</SelectItem>
                {LEAD_RATINGS.map((s) => (
                  <SelectItem key={s} value={s}>
                    {t(LEAD_RATING_KEYS[s])}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">
              {t("leadsPage.filters.ownerPlaceholder")}
            </label>
            <Select
              value={filters.ownerId ?? "any"}
              onValueChange={(v) =>
                setFilters((f) => ({ ...f, ownerId: v === "any" ? undefined : v }))
              }
            >
              <SelectTrigger>
                <SelectValue placeholder={t("leadsPage.filters.ownerPlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="any">{t("leadsPage.filters.anyOwner")}</SelectItem>
                {(members ?? []).map((m) => (
                  <SelectItem key={m.user_id} value={m.user_id}>
                    {m.display_name || m.user_id.slice(0, 8)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div>
          <Label className="text-xs">
            {t("leadsPage.filters.minimumScoreLabel", { score: filters.minScore ?? 0 })}
          </Label>
          <Slider
            className="mt-2"
            value={[filters.minScore ?? 0]}
            min={0}
            max={100}
            step={5}
            onValueChange={([v]) => setFilters((f) => ({ ...f, minScore: v || undefined }))}
          />
        </div>
        <Button variant="ghost" size="sm" className="w-full" onClick={() => setFilters({})}>
          {t("contactsPage.filters.clear")}
        </Button>
      </PopoverContent>
    </Popover>
  );

  // One toolbar row: view tabs left, search + filters right.
  const toolbarRight = (
    <div className="ml-auto flex items-center gap-2">
      <ExpandableSearch
        value={search}
        onChange={setSearch}
        placeholder={t("leadsPage.filters.searchPlaceholder")}
      />
      {filtersNode}
    </div>
  );

  // Inside CRM the page-switch tabs live in the topbar: fold the toolbar into
  // that same row instead of stacking more rows under it.
  const topbarRow = topbarTabs ? (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-1.5">
      <div className="max-w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {topbarTabs}
      </div>
      <span className="hidden h-5 w-px bg-border sm:block" aria-hidden />
      {viewTabs}
      {toolbarRight}
    </div>
  ) : undefined;

  return (
    <>
      <AppTopbar
        title={t("leadsPage.title")}
        subtitle={t("leadsPage.subtitle")}
        tabs={topbarRow}
        actions={
          <>
            <Button
              size="sm"
              onClick={() => {
                setEditing(null);
                setOpenForm(true);
              }}
            >
              <Plus className="w-4 h-4 mr-1.5" /> {t("leadsPage.actions.newLead")}
            </Button>
            <Button variant="outline" size="sm" onClick={exportCsv}>
              <Download className="w-4 h-4 mr-1.5" /> {t("leadsPage.actions.export")}
            </Button>
          </>
        }
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        {recentSince && (
          <div className="flex items-center justify-between gap-3  rounded-[12px] bg-card border px-4 py-2 text-base">
            <span>{t("leadsPage.recentBanner.label", { summary: recentSummary })}</span>
            <Button variant="ghost" size="sm" onClick={() => setRecentSince(undefined)}>
              {t("leadsPage.recentBanner.clearFilter")}
            </Button>
          </div>
        )}
        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Stat
            label={recentSince ? t("leadsPage.stats.leadsShown") : t("leadsPage.stats.totalLeads")}
            value={new Intl.NumberFormat(locale).format(stats.total)}
            icon={<Target className="w-4 h-4 text-accent" />}
          />
          <Stat
            label={t("leadsPage.stats.qualified")}
            value={new Intl.NumberFormat(locale).format(stats.qualified)}
            icon={<CheckCircle2 className="w-4 h-4 text-green-500" />}
          />
          <Stat
            label={t("leadsPage.stats.converted")}
            value={new Intl.NumberFormat(locale).format(stats.converted)}
            icon={<UserPlus2 className="w-4 h-4 text-blue-500" />}
          />
          <Stat
            label={t("leadsPage.stats.avgScore")}
            value={new Intl.NumberFormat(locale).format(stats.avgScore)}
            icon={<Zap className="w-4 h-4 text-yellow-500" />}
          />
        </div>

        {/* Standalone use (no CRM topbar tabs): same toolbar, in the page body */}
        {!topbarTabs && (
          <div className="flex flex-wrap items-center gap-2">
            {viewTabs}
            {toolbarRight}
          </div>
        )}

        {selected.size > 0 && (
          <BulkActionBar
            selectedLabel={t("leadsPage.bulk.selected", { count: selected.size })}
            onClear={() => setSelected(new Set())}
            clearLabel={t("leadsPage.bulk.clear")}
          >
            <BulkStatus
              onSet={async (status) => {
                await bulk.mutateAsync({ ids: [...selected], patch: { status } });
                setSelected(new Set());
                toast.success(t("leadsPage.toasts.statusSet", { status: getStatusLabel(status) }));
              }}
            />
            <BulkOwner
              members={members ?? []}
              onSet={async (owner_id) => {
                await bulk.mutateAsync({ ids: [...selected], patch: { owner_id } });
                setSelected(new Set());
                toast.success(t("leadsPage.toasts.ownerReassigned"));
              }}
            />
            <Button
              size="sm"
              variant="white"
              className="text-destructive"
              onClick={async () => {
                await bulkDel.mutateAsync({ ids: [...selected] });
                setSelected(new Set());
                toast.success(t("leadsPage.toasts.leadsDeleted"));
              }}
            >
              <Trash2 className="w-4 h-4 " /> {t("common:actions.delete")}
            </Button>
          </BulkActionBar>
        )}

        <div className="layer-2 overflow-hidden">
          <div className="grid grid-cols-[36px_1fr_120px_110px_90px_90px_100px_40px] gap-3 px-4 py-2.5 text-xs font-medium text-muted-foreground border-b border-border bg-muted/30">
            <Checkbox checked={allChecked} onCheckedChange={toggleAll} />
            <div>{t("leadsPage.table.lead")}</div>
            <div className="hidden md:block">{t("leadsPage.table.status")}</div>
            <div className="hidden md:block">{t("leadsPage.table.source")}</div>
            <div className="hidden md:block">{t("leadsPage.table.score")}</div>
            <div className="hidden md:block">{t("leadsPage.table.rating")}</div>
            <div className="hidden md:block">{t("leadsPage.table.updated")}</div>
            <div />
          </div>
          {isLoading ? (
            <div className="p-10 text-center text-base text-muted-foreground">
              {t("common:actions.loading")}
            </div>
          ) : rows.length === 0 ? (
            <div className="p-12 text-center">
              <Target className="w-10 h-10 mx-auto text-muted-foreground/50 mb-3" />
              <p className="text-base text-muted-foreground">{t("leadsPage.empty.title")}</p>
              <Button
                className="mt-3"
                size="sm"
                onClick={() => {
                  setEditing(null);
                  setOpenForm(true);
                }}
              >
                <Plus className="w-4 h-4 mr-1.5" /> {t("leadsPage.actions.newLead")}
              </Button>
            </div>
          ) : (
            rows.map((l) => (
              <div
                key={l.id}
                className="grid grid-cols-[36px_1fr_120px_110px_90px_90px_100px_40px] gap-3 px-4 py-2.5 border-b border-border/50 last:border-0 hover:bg-muted/30 group items-center"
              >
                <Checkbox checked={selected.has(l.id)} onCheckedChange={() => toggle(l.id)} />
                <Link
                  to="/leads/$leadId"
                  params={{ leadId: l.id }}
                  className="flex items-center gap-3 min-w-0"
                >
                  <Avatar className="w-8 h-8">
                    <AvatarFallback className="text-xs bg-(--brand-soft) text-accent">
                      {leadInitials(l)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <div className="text-base font-medium truncate">{leadDisplayName(l)}</div>
                    <div className="text-xs text-muted-foreground truncate">
                      {l.company_name ?? ""}
                      {l.job_title ? ` · ${l.job_title}` : ""}
                      {l.email ? ` · ${l.email}` : ""}
                    </div>
                  </div>
                </Link>
                <div className="hidden md:block">
                  <Badge variant={l.converted_at ? "default" : "secondary"} className="text-xs">
                    {l.converted_at ? t("leadsPage.statuses.converted") : getStatusLabel(l.status)}
                  </Badge>
                </div>
                <div className="hidden md:block text-xs text-muted-foreground capitalize">
                  {l.source ? getSourceLabel(l.source) : "—"}
                </div>
                <div className="hidden md:flex items-center gap-1.5">
                  <ScoreBar score={l.score} />
                  <span className="text-xs w-6 text-right">{l.score}</span>
                </div>
                <div className="hidden md:block">
                  <RatingBadge rating={l.rating} />
                </div>
                <div className="hidden md:block text-xs text-muted-foreground">
                  {timeago(l.updated_at, tz, locale)}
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
                      onClick={() => {
                        setEditing(l);
                        setOpenForm(true);
                      }}
                    >
                      <Pencil className="w-4 h-4" /> {t("common:actions.edit")}
                    </DropdownMenuItem>
                    <DropdownMenuItem disabled={!!l.converted_at} onClick={() => setConverting(l)}>
                      <UserPlus2 className="w-4 h-4" /> {t("leadsPage.rowMenu.convertToCustomer")}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel className="">
                      {t("leadsPage.rowMenu.setStatus")}
                    </DropdownMenuLabel>
                    {LEAD_STATUSES.filter((s) => s !== "converted").map((s) => (
                      <DropdownMenuItem
                        key={s}
                        onClick={() => update.mutate({ id: l.id, patch: { status: s } })}
                      >
                        {t(LEAD_STATUS_KEYS[s])}
                      </DropdownMenuItem>
                    ))}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-destructive"
                      onClick={() => setConfirmDelete(l)}
                    >
                      <Trash2 className="w-4 h-4" /> {t("common:actions.delete")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ))
          )}
        </div>

        <p className="text-xs text-muted-foreground">
          {t("leadsPage.count", { count: rows.length })}
        </p>
      </main>

      <LeadFormDialog open={openForm} onOpenChange={setOpenForm} initial={editing} />
      <ConvertLeadDialog
        open={!!converting}
        onOpenChange={(v) => !v && setConverting(null)}
        lead={converting}
      />

      <AlertDialog open={!!confirmDelete} onOpenChange={(v) => !v && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("leadsPage.deleteDialog.title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("leadsPage.deleteDialog.description")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common:actions.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!confirmDelete) return;
                await del.mutateAsync({ id: confirmDelete.id });
                toast.success(t("leadsPage.toasts.leadDeleted"));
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

function Stat({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return (
    <div className="layer-2 p-3">
      <div className="text-xs text-muted-foreground flex items-center gap-1.5">
        {icon} {label}
      </div>
      <div className="text-xl font-display font-semibold mt-1">{value}</div>
    </div>
  );
}

function ScoreBar({ score }: { score: number }) {
  const pct = Math.max(0, Math.min(100, score));
  const color = pct >= 70 ? "bg-green-500" : pct >= 40 ? "bg-yellow-500" : "bg-muted-foreground/40";
  return (
    <div className="w-14 h-1.5 rounded-full bg-muted overflow-hidden">
      <div className={`h-full ${color}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

function RatingBadge({ rating }: { rating: string | null }) {
  const { t } = useTranslation("crm");
  if (!rating) return <span className="text-xs text-muted-foreground">—</span>;
  const icon =
    rating === "hot" ? (
      <Flame className="w-3 h-3" />
    ) : rating === "warm" ? (
      <Thermometer className="w-3 h-3" />
    ) : (
      <Snowflake className="w-3 h-3" />
    );
  const variant = rating === "hot" ? "danger" : rating === "warm" ? "warning" : "info";
  const key = lookupKey(LEAD_RATING_KEYS, rating);
  return (
    <Badge variant={variant} className="gap-1">
      {icon}
      {key ? t(key) : rating}
    </Badge>
  );
}

function BulkStatus({ onSet }: { onSet: (s: string) => void }) {
  const { t } = useTranslation("crm");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" variant="white" className="gap-1.5">
          {t("leadsPage.bulk.setStatus")}
          <ChevronDown className="h-3.5 w-3.5 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {LEAD_STATUSES.filter((s) => s !== "converted").map((s) => (
          <DropdownMenuItem key={s} onClick={() => onSet(s)}>
            {t(LEAD_STATUS_KEYS[s])}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function BulkOwner({
  members,
  onSet,
}: {
  members: Array<{ user_id: string; display_name: string | null }>;
  onSet: (id: string | null) => void;
}) {
  const { t } = useTranslation("crm");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" variant="white" className="gap-1.5">
          {t("leadsPage.bulk.reassign")}
          <ChevronDown className="h-3.5 w-3.5 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => onSet(null)}>
          {t("leadsPage.bulk.unassigned")}
        </DropdownMenuItem>
        {members.map((m) => (
          <DropdownMenuItem key={m.user_id} onClick={() => onSet(m.user_id)}>
            {m.display_name || m.user_id.slice(0, 8)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function timeago(iso: string, tz: string, locale: string) {
  const d = new Date(iso).getTime();
  const s = Math.floor((Date.now() - d) / 1000);
  const rtf = new Intl.RelativeTimeFormat(locale || "en", { numeric: "auto", style: "narrow" });
  if (s < 60) return rtf.format(0, "second");
  if (s < 3600) return rtf.format(-Math.floor(s / 60), "minute");
  if (s < 86400) return rtf.format(-Math.floor(s / 3600), "hour");
  if (s < 604800) return rtf.format(-Math.floor(s / 86400), "day");
  return formatInTimezone(iso, tz, {}, locale || "en");
}

function Label({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={className}>{children}</div>;
}
