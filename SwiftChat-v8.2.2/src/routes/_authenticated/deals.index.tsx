import { BRAND_NAME } from "@/lib/branding/brand";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { AppTopbar } from "@/components/app/app-topbar";
import { Button } from "@/components/ui/button";
import { ExpandableSearch } from "@/components/ui/expandable-search";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import { StatCard } from "@/shared/components/stat-card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import {
  Plus,
  Filter,
  LayoutGrid,
  TrendingUp,
  Loader2,
  DollarSign,
  Settings2,
  BarChart3,
  Trophy,
  Flame,
} from "lucide-react";
import { motion } from "framer-motion";
import {
  useDeals,
  useCreateDefaultPipeline,
  DEAL_PRIORITIES,
  DEAL_STATUSES,
  type DealFilters,
  type DealPriority,
  type DealStatus,
} from "@/hooks/use-deals";
import { usePipelinesFull, useStagesFull, useDealsRealtime } from "@/hooks/use-pipeline";
import { useCurrentWorkspace, useWorkspaceMembers } from "@/hooks/use-workspace";
import { useCurrencyFormatter, useTenantCurrency } from "@/hooks/use-currency";
import { DealFormDialog } from "@/components/app/deals/deal-form-dialog";
import { DealKanban } from "@/components/app/deals/deal-kanban";
import { PipelineManager } from "@/components/app/deals/pipeline-manager";
import { PipelineAnalytics } from "@/components/app/deals/pipeline-analytics";
import { toast } from "sonner";
import { useCanAct } from "@/hooks/use-permissions";

const DEAL_STATUS_KEYS = {
  open: "dealsPage.statuses.open",
  won: "dealsPage.statuses.won",
  lost: "dealsPage.statuses.lost",
  abandoned: "dealsPage.statuses.abandoned",
} as const satisfies Record<DealStatus, string>;

const DEAL_PRIORITY_KEYS = {
  low: "dealsPage.priorities.low",
  normal: "dealsPage.priorities.normal",
  high: "dealsPage.priorities.high",
  urgent: "dealsPage.priorities.urgent",
} as const satisfies Record<DealPriority, string>;

function lookupKey<T extends Record<string, string>>(map: T, value: string): T[keyof T] | null {
  return Object.prototype.hasOwnProperty.call(map, value) ? map[value as keyof T] : null;
}

export const Route = createFileRoute("/_authenticated/deals/")({
  staticData: { breadcrumb: "Deals" },
  head: () => ({
    meta: [
      { title: "Sales Pipeline" },
      {
        name: "description",
        content: `Visual sales pipeline, deals, and revenue in ${BRAND_NAME}.`,
      },
    ],
  }),
  component: DealsPage,
});

function DealsPage() {
  const { t, i18n } = useTranslation("crm");
  const locale = i18n.language || "en";
  const money = useCurrencyFormatter({ locale, maximumFractionDigits: 0 });
  const { active } = useCurrentWorkspace();
  const { data: pipelines, isLoading: pipesLoading } = usePipelinesFull();
  const [pipelineId, setPipelineId] = useState<string | null>(null);
  const activePipelineId =
    pipelineId ?? pipelines?.find((p) => p.is_default)?.id ?? pipelines?.[0]?.id ?? null;
  const activePipeline = pipelines?.find((p) => p.id === activePipelineId) ?? null;
  const { data: stages } = useStagesFull(activePipelineId);
  const { data: members } = useWorkspaceMembers(active?.id);

  const [search, setSearch] = useState("");
  const [ownerId, setOwnerId] = useState<string>("all");
  const [priority, setPriority] = useState<string>("all");
  const [status, setStatus] = useState<string>("open");
  const [tag, setTag] = useState<string>("");
  const [openCreate, setOpenCreate] = useState(false);
  // Enforced in the database too (migration 20261129200100).
  const canCreateDeals = useCanAct("deals.create");
  const [openManager, setOpenManager] = useState(false);
  const [view, setView] = useState<"board" | "analytics">("board");
  const createDefault = useCreateDefaultPipeline();

  // Live updates
  useDealsRealtime(active?.id, activePipelineId);

  const filters: DealFilters = {
    search,
    pipelineId: activePipelineId ?? undefined,
    ownerId: ownerId !== "all" ? ownerId : undefined,
    priority: priority !== "all" ? (priority as DealFilters["priority"]) : undefined,
    status: status !== "all" ? (status as DealFilters["status"]) : undefined,
  };
  const { data: allDeals = [], isLoading } = useDeals(filters);

  // Client-side tag refine
  const deals = useMemo(
    () => (tag ? allDeals.filter((d) => d.tags?.includes(tag)) : allDeals),
    [allDeals, tag],
  );

  const availableTags = useMemo(() => {
    const set = new Set<string>();
    allDeals.forEach((d) => d.tags?.forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [allDeals]);

  const membersById = useMemo(() => {
    const m = new Map<
      string,
      { display_name: string | null; avatar_url: string | null; email: string | null }
    >();
    (members ?? []).forEach((mm) =>
      m.set(mm.user_id, {
        display_name: mm.display_name,
        avatar_url: mm.avatar_url,
        email: mm.email,
      }),
    );
    return m;
  }, [members]);

  const tenantCurrency = useTenantCurrency();

  const totals = useMemo(() => {
    const open = deals.filter((d) => d.status === "open");
    const won = deals.filter((d) => d.status === "won");
    const currency = activePipeline?.default_currency ?? deals[0]?.currency ?? tenantCurrency;
    return {
      count: deals.length,
      openCount: open.length,
      wonCount: won.length,
      openValue: open.reduce((a, d) => a + Number(d.amount || 0), 0),
      wonValue: won.reduce((a, d) => a + Number(d.amount || 0), 0),
      weightedValue: open.reduce(
        (a, d) => a + (Number(d.amount || 0) * Number(d.probability || 0)) / 100,
        0,
      ),
      currency,
    };
  }, [deals, activePipeline, tenantCurrency]);

  const hasFilters = search || ownerId !== "all" || priority !== "all" || tag || status !== "open";

  const handleCreateDefault = async () => {
    try {
      await createDefault.mutateAsync();
      toast.success(t("dealsPage.toasts.defaultPipelineCreated"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("dealsPage.errors.createPipelineFailed"));
    }
  };

  const clearFilters = () => {
    setSearch("");
    setOwnerId("all");
    setPriority("all");
    setTag("");
    setStatus("open");
  };

  const statusPillKey = lookupKey(DEAL_STATUS_KEYS, status);
  const priorityPillKey = lookupKey(DEAL_PRIORITY_KEYS, priority);

  const activeFilterCount =
    (status !== "open" ? 1 : 0) +
    (ownerId !== "all" ? 1 : 0) +
    (priority !== "all" ? 1 : 0) +
    (tag ? 1 : 0);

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
        <div>
          <label className="text-xs font-medium text-muted-foreground">
            {t("dealsPage.filters.statusLabel")}
          </label>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="open">{t("dealsPage.filters.openOnly")}</SelectItem>
              <SelectItem value="all">{t("dealsPage.filters.allStatuses")}</SelectItem>
              {DEAL_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {t(DEAL_STATUS_KEYS[s])}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground">
            {t("dealsPage.filters.ownerPlaceholder")}
          </label>
          <Select value={ownerId} onValueChange={setOwnerId}>
            <SelectTrigger>
              <SelectValue placeholder={t("dealsPage.filters.ownerPlaceholder")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("dealsPage.filters.allOwners")}</SelectItem>
              {(members ?? []).map((m) => (
                <SelectItem key={m.user_id} value={m.user_id}>
                  {m.display_name ?? m.email ?? m.user_id.slice(0, 6)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground">
            {t("dealsPage.filters.priorityPlaceholder")}
          </label>
          <Select value={priority} onValueChange={setPriority}>
            <SelectTrigger>
              <SelectValue placeholder={t("dealsPage.filters.priorityPlaceholder")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("dealsPage.filters.anyPriority")}</SelectItem>
              {DEAL_PRIORITIES.map((p) => (
                <SelectItem key={p} value={p}>
                  <span className="inline-flex items-center gap-1.5">
                    {p === "urgent" && <Flame className="w-3 h-3 text-destructive" />}
                    {t(DEAL_PRIORITY_KEYS[p])}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {availableTags.length > 0 && (
          <div>
            <label className="text-xs font-medium text-muted-foreground">
              {t("dealsPage.filters.tagPlaceholder")}
            </label>
            <Select
              value={tag || "__none__"}
              onValueChange={(v) => setTag(v === "__none__" ? "" : v)}
            >
              <SelectTrigger>
                <SelectValue placeholder={t("dealsPage.filters.tagPlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">{t("dealsPage.filters.anyTag")}</SelectItem>
                {availableTags.map((tagName) => (
                  <SelectItem key={tagName} value={tagName}>
                    #{tagName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <Button variant="ghost" size="sm" className="w-full" onClick={clearFilters}>
          {t("dealsPage.filters.clear")}
        </Button>
      </PopoverContent>
    </Popover>
  );

  return (
    <>
      <AppTopbar
        title={t("dealsPage.title")}
        subtitle={activePipeline?.name ?? t("dealsPage.subtitleFallback")}
        actions={
          <>
            <Button size="sm" variant="outline" onClick={() => setOpenManager(true)}>
              <Settings2 className="w-4 h-4 mr-1.5" /> {t("dealsPage.actions.managePipelines")}
            </Button>
            <Button
              size="sm"
              onClick={() => setOpenCreate(true)}
              disabled={!stages?.length || !canCreateDeals}
            >
              <Plus className="w-4 h-4 mr-1.5" /> {t("dealsPage.actions.newDeal")}
            </Button>
          </>
        }
      />

      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        {/* KPI cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatCard
            label={t("dealsPage.stats.open")}
            value={money(totals.openValue, totals.currency)}
            timeframe={t("dealsPage.stats.dealsCount", { count: totals.openCount })}
          />
          <StatCard
            label={t("dealsPage.stats.weighted")}
            value={money(totals.weightedValue, totals.currency)}
            timeframe={t("dealsPage.stats.expected")}
            icon={<TrendingUp className="h-4.5 w-4.5" />}
          />
          <StatCard
            label={t("dealsPage.stats.won")}
            value={money(totals.wonValue, totals.currency)}
            timeframe={t("dealsPage.stats.dealsCount", { count: totals.wonCount })}
            icon={<Trophy className="h-4.5 w-4.5" />}
            tone="success"
          />
          <StatCard
            label={t("dealsPage.stats.total")}
            value={new Intl.NumberFormat(locale).format(totals.count)}
            timeframe={t("dealsPage.stats.dealsInView")}
          />
        </div>

        {/* Board / Analytics */}
        <Tabs value={view} onValueChange={(v) => setView(v as "board" | "analytics")}>
          {/* One toolbar row: view tabs left, search + pipeline + filters right */}
          <div className="flex flex-wrap items-center gap-2">
            <TabsList>
              <TabsTrigger value="board">
                <LayoutGrid className="w-3.5 h-3.5 mr-1.5" /> {t("dealsPage.tabs.board")}
              </TabsTrigger>
              <TabsTrigger value="analytics">
                <BarChart3 className="w-3.5 h-3.5 mr-1.5" /> {t("dealsPage.tabs.analytics")}
              </TabsTrigger>
            </TabsList>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <ExpandableSearch
                value={search}
                onChange={setSearch}
                placeholder={t("dealsPage.filters.searchPlaceholder")}
              />
              {pipelines && pipelines.length > 0 && (
                <Select value={activePipelineId ?? ""} onValueChange={(v) => setPipelineId(v)}>
                  <SelectTrigger className="w-[180px] h-9 rounded-full">
                    <SelectValue placeholder={t("dealsPage.filters.pipelinePlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    {pipelines.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: p.color ?? "#6366f1" }}
                          />
                          {p.is_default
                            ? t("dealsPage.filters.defaultPipelineLabel", { name: p.name })
                            : p.name}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {filtersNode}
            </div>
          </div>

          {hasFilters && (
            <div className="flex flex-wrap gap-1.5 mt-3">
              {search && (
                <FilterPill
                  label={t("dealsPage.filters.searchPill", { query: search })}
                  onClear={() => setSearch("")}
                />
              )}
              {status !== "open" && (
                <FilterPill
                  label={t("dealsPage.filters.statusPill", {
                    status: statusPillKey ? t(statusPillKey) : status,
                  })}
                  onClear={() => setStatus("open")}
                />
              )}
              {ownerId !== "all" && (
                <FilterPill
                  label={t("dealsPage.filters.ownerPill")}
                  onClear={() => setOwnerId("all")}
                />
              )}
              {priority !== "all" && (
                <FilterPill
                  label={t("dealsPage.filters.priorityPill", {
                    priority: priorityPillKey ? t(priorityPillKey) : priority,
                  })}
                  onClear={() => setPriority("all")}
                />
              )}
              {tag && <FilterPill label={`#${tag}`} onClear={() => setTag("")} />}
            </div>
          )}

          <TabsContent value="board" className="mt-4">
            {pipesLoading || isLoading ? (
              <div className="flex items-center justify-center py-16 text-base text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" /> {t("dealsPage.loadingPipeline")}
              </div>
            ) : !pipelines?.length ? (
              <Card className="p-8 text-center space-y-3">
                <LayoutGrid className="w-10 h-10 mx-auto text-muted-foreground/50" />
                <div>
                  <p className="font-medium">{t("dealsPage.empty.noPipelineTitle")}</p>
                  <p className="text-base text-muted-foreground">
                    {t("dealsPage.empty.noPipelineDescription")}
                  </p>
                </div>
                <div className="flex gap-2 justify-center">
                  <Button
                    size="sm"
                    onClick={handleCreateDefault}
                    disabled={createDefault.isPending}
                  >
                    {createDefault.isPending && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
                    {t("dealsPage.actions.createDefaultPipeline")}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setOpenManager(true)}>
                    {t("dealsPage.actions.browseTemplates")}
                  </Button>
                </div>
              </Card>
            ) : !stages?.length ? (
              <Card className="p-8 text-center space-y-3">
                <p className="text-base text-muted-foreground">
                  {t("dealsPage.empty.noStagesDescription")}
                </p>
                <Button size="sm" onClick={() => setOpenManager(true)}>
                  <Settings2 className="w-4 h-4 mr-1.5" /> {t("dealsPage.actions.configureStages")}
                </Button>
              </Card>
            ) : (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.2 }}
              >
                <DealKanban
                  stages={stages}
                  deals={deals}
                  membersById={membersById}
                  pipelineStaleAfter={activePipeline?.stale_after_days ?? 14}
                />
              </motion.div>
            )}
          </TabsContent>

          <TabsContent value="analytics" className="mt-4">
            <PipelineAnalytics pipelineId={activePipelineId} />
          </TabsContent>
        </Tabs>
      </main>

      <DealFormDialog
        open={openCreate}
        onOpenChange={setOpenCreate}
        defaults={{ pipeline_id: activePipelineId ?? undefined }}
      />

      <PipelineManager
        open={openManager}
        onOpenChange={setOpenManager}
        initialPipelineId={activePipelineId}
        onPipelineChange={(id) => setPipelineId(id)}
      />
    </>
  );
}

function FilterPill({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <Badge variant="secondary" className="gap-1 pl-2 pr-1 py-0.5">
      {label}
      <button onClick={onClear} className="hover:text-destructive p-0.5">
        <XIcon className="w-2.5 h-2.5" />
      </button>
    </Badge>
  );
}
