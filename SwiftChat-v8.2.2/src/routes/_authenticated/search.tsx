import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState, useEffect, useRef } from "react";
import { z } from "zod";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { AppTopbar } from "@/components/app/app-topbar";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { FilterChip } from "@/components/ui/filter-chip";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Search,
  User,
  Building2,
  Target,
  DollarSign,
  CheckSquare,
  MessageSquare,
  Megaphone,
  BookOpen,
  X,
  Sparkles,
  Clock,
  Bookmark,
  BookmarkPlus,
  Loader2,
  TrendingUp,
  Lightbulb,
  AlertTriangle,
  Pin,
  Share2,
  Trash2,
  ArrowRight,
} from "lucide-react";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import {
  useGlobalSearch,
  useRecentSearches,
  useClearRecentSearches,
  useSavedSearches,
  useSaveSearch,
  useDeleteSavedSearch,
  useUpdateSavedSearch,
  useSearchInsights,
} from "@/hooks/use-global-search";
import type { SearchScope, SearchHit } from "@/lib/search/global-search.functions";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useTranslation } from "react-i18next";

const searchSchema = z.object({
  q: fallback(z.string(), "").default(""),
  scope: fallback(z.string(), "all").default("all"),
  tab: fallback(z.string(), "results").default("results"),
});

type ScopeDef = {
  id: SearchScope;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
};
const SCOPES: ScopeDef[] = [
  { id: "all", label: "All", icon: Sparkles },
  { id: "contact", label: "Contacts", icon: User },
  { id: "company", label: "Companies", icon: Building2 },
  { id: "lead", label: "Leads", icon: Target },
  { id: "deal", label: "Deals", icon: DollarSign },
  { id: "task", label: "Tasks", icon: CheckSquare },
  { id: "conversation", label: "Conversations", icon: MessageSquare },
  { id: "campaign", label: "Campaigns", icon: Megaphone },
  { id: "knowledge", label: "Knowledge", icon: BookOpen },
];

const ENTITY_ICON: Record<
  Exclude<SearchScope, "all">,
  React.ComponentType<{ className?: string }>
> = {
  contact: User,
  company: Building2,
  lead: Target,
  deal: DollarSign,
  task: CheckSquare,
  conversation: MessageSquare,
  campaign: Megaphone,
  knowledge: BookOpen,
};

export const Route = createFileRoute("/_authenticated/search")({
  staticData: { breadcrumb: "Search" },
  head: () => ({
    meta: [
      { title: "AI Search" },
      {
        name: "description",
        content:
          "Natural language search across every contact, deal, conversation and knowledge article.",
      },
    ],
  }),
  validateSearch: zodValidator(searchSchema),
  component: SearchPage,
  errorComponent: function RouteErrorComponent({ error }) {
    const { t: tx } = useTranslation("features");
    return (
      <div className="p-8 text-base text-destructive">
        {tx("page.searchFailed")} {(error as Error).message}
      </div>
    );
  },
  notFoundComponent: function RouteNotFoundComponent() {
    const { t: tx } = useTranslation("features");
    return <div className="p-8">{tx("page.notFound")}</div>;
  },
});

function SearchPage() {
  const { t: tx } = useTranslation("features");
  const { q, scope, tab } = Route.useSearch();
  const navigate = useNavigate({ from: "/search" });
  const ws = useCurrentWorkspace();
  const workspaceId = ws.data?.id;

  const [input, setInput] = useState(q);
  const [committed, setCommitted] = useState(q);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeScope = (SCOPES.find((s) => s.id === scope)?.id ?? "all") as SearchScope;

  // Debounce input -> committed query -> URL
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setCommitted(input);
      navigate({
        search: (prev: { q: string; scope: string; tab: string }) =>
          ({ ...prev, q: input }) as never,
        replace: true,
      });
    }, 350);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input]);

  const { data: results, isFetching } = useGlobalSearch(workspaceId, committed, activeScope);
  const recent = useRecentSearches(workspaceId);
  const saved = useSavedSearches(workspaceId);
  const clearRecent = useClearRecentSearches(workspaceId);
  const insights = useSearchInsights(workspaceId);
  const deleteSaved = useDeleteSavedSearch(workspaceId);
  const updateSaved = useUpdateSavedSearch(workspaceId);

  const [saveDialogOpen, setSaveDialogOpen] = useState(false);

  const totalHits = results?.totalHits ?? 0;
  const hasQuery = committed.trim().length >= 2;

  function setScope(s: SearchScope) {
    navigate({
      search: (prev: { q: string; scope: string; tab: string }) => ({ ...prev, scope: s }) as never,
      replace: true,
    });
  }

  function setTab(t: string) {
    navigate({
      search: (prev: { q: string; scope: string; tab: string }) => ({ ...prev, tab: t }) as never,
      replace: true,
    });
  }

  function runQuery(v: string) {
    setInput(v);
    setCommitted(v);
    navigate({
      search: (prev: { q: string; scope: string; tab: string }) =>
        ({ ...prev, q: v, tab: "results" }) as never,
      replace: true,
    });
  }

  const visibleGroups = useMemo(() => {
    if (!results) return [] as { scope: Exclude<SearchScope, "all">; hits: SearchHit[] }[];
    const scopes: Exclude<SearchScope, "all">[] = [
      "contact",
      "company",
      "lead",
      "deal",
      "task",
      "conversation",
      "campaign",
      "knowledge",
    ];
    return scopes
      .filter((s) => activeScope === "all" || activeScope === s)
      .map((s) => ({ scope: s, hits: results.groups[s] ?? [] }))
      .filter((g) => g.hits.length > 0);
  }, [results, activeScope]);

  return (
    <>
      <AppTopbar
        title={tx("searchPage.aiSearch")}
        subtitle={
          hasQuery
            ? `Results for "${committed}"`
            : "Search across your entire workspace with natural language"
        }
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <div className="layer-2 p-4 mb-4 shadow-sm">
          <div className="relative">
            <Sparkles className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-accent" />
            <Input
              autoFocus
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") runQuery(input);
              }}
              placeholder={tx("searchPage.tryVipDealsClosingThis")}
              className="pl-10 pr-24 h-12 text-base"
            />
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
              {isFetching && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
              {input && (
                <button
                  onClick={() => runQuery("")}
                  className="text-muted-foreground hover:text-foreground p-1"
                  aria-label={tx("searchPage.clear")}
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              {hasQuery && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setSaveDialogOpen(true)}
                  className="gap-1.5"
                >
                  <BookmarkPlus className="h-3.5 w-3.5" /> {tx("searchPage.save")}
                </Button>
              )}
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {SCOPES.map((s) => {
              const isActive = s.id === activeScope;
              const Icon = s.icon;
              const count =
                results && s.id !== "all" ? (results.groups[s.id]?.length ?? 0) : undefined;
              return (
                <FilterChip key={s.id} active={isActive} onClick={() => setScope(s.id)}>
                  <Icon className="h-3.5 w-3.5" /> {s.label}
                  {count !== undefined && count > 0 && (
                    <span className="opacity-60">({count})</span>
                  )}
                </FilterChip>
              );
            })}
          </div>

          {results?.suggestions && results.suggestions.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5 items-center">
              <Lightbulb className="h-3.5 w-3.5 text-muted-foreground" />
              <span className="text-xs text-muted-foreground ">Try:</span>
              {results.suggestions.map((sg, i) => (
                <FilterChip key={i} onClick={() => runQuery(sg)}>
                  {sg}
                </FilterChip>
              ))}
            </div>
          )}
        </div>

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="results">
              {tx("searchPage.results")}
              {hasQuery && totalHits > 0 && ` (${totalHits})`}
            </TabsTrigger>
            <TabsTrigger value="saved">
              {tx("searchPage.saved")}
              {saved.data?.length ? ` (${saved.data.length})` : ""}
            </TabsTrigger>
            <TabsTrigger value="insights">{tx("searchPage.insights")}</TabsTrigger>
          </TabsList>

          {/* ============== RESULTS TAB ============== */}
          <TabsContent value="results" className="mt-4 space-y-4">
            {!hasQuery && (
              <>
                {(recent.data?.length ?? 0) > 0 && (
                  <section className="layer-2 p-4">
                    <header className="flex items-center justify-between mb-3">
                      <h3 className="text-md font-medium flex items-center gap-2">
                        <Clock className="h-4 w-4 text-muted-foreground" />{" "}
                        {tx("searchPage.recentSearches")}
                      </h3>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-xs"
                        onClick={() => clearRecent.mutate()}
                        disabled={clearRecent.isPending}
                      >
                        {tx("searchPage.clearAll")}
                      </Button>
                    </header>
                    <ul className="flex flex-wrap gap-1.5">
                      {recent.data!.map((r) => (
                        <li key={r.id}>
                          <FilterChip onClick={() => runQuery(r.query)}>
                            <Clock className="h-3 w-3 text-muted-foreground" /> {r.query}
                            {r.resultCount > 0 && (
                              <span className="text-muted-foreground">· {r.resultCount}</span>
                            )}
                          </FilterChip>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {(saved.data?.length ?? 0) > 0 && (
                  <section className="layer-2 p-4">
                    <header className="flex items-center gap-2 mb-3">
                      <Bookmark className="h-4 w-4 text-muted-foreground" />
                      <h3 className="text-md font-semibold">{tx("searchPage.savedSearches")}</h3>
                    </header>
                    <ul className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
                      {saved.data!.map((s) => (
                        <li
                          key={s.id}
                          className="group layer-2 p-3 hover:border-border-strong transition-colors"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              className="text-left flex-1 min-w-0"
                              onClick={() => runQuery(s.query)}
                            >
                              <div className="flex items-center gap-1.5">
                                {s.isPinned && <Pin className="h-3 w-3 text-accent" />}
                                {s.isShared && <Share2 className="h-3 w-3 text-muted-foreground" />}
                                <p className="text-base font-medium truncate">{s.name}</p>
                              </div>
                              <p className="text-xs text-muted-foreground truncate mt-0.5">
                                {s.query}
                              </p>
                            </button>
                            <div className="opacity-0 group-hover:opacity-100 transition-opacity flex gap-0.5">
                              <button
                                title={s.isPinned ? "Unpin" : "Pin"}
                                onClick={() =>
                                  updateSaved.mutate({ id: s.id, isPinned: !s.isPinned })
                                }
                                className="p-1 rounded hover:bg-muted"
                              >
                                <Pin
                                  className={cn("h-3 w-3", s.isPinned && "text-accent fill-accent")}
                                />
                              </button>
                              <button
                                title={tx("searchPage.delete")}
                                onClick={() => deleteSaved.mutate(s.id)}
                                className="p-1 rounded hover:bg-muted text-destructive"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                <div className="rounded-control border border-dashed border-border bg-surface/40 p-10 text-center">
                  <Sparkles className="w-8 h-8 mx-auto mb-2 text-accent" />
                  <p className="text-base font-semibold">{tx("searchPage.aiPoweredGlobalSearch")}</p>
                  <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto">
                    {tx("searchPage.typeAtLeast2Characters")}
                    <br />
                    {tx("searchPage.press")}{" "}
                    <kbd className="mx-1 rounded border border-border bg-background px-1 py-0.5 text-xs font-mono">
                      ⌘K
                    </kbd>{" "}
                    {tx("searchPage.anywhereForInstantSearch")}
                  </p>
                </div>
              </>
            )}

            {hasQuery && (
              <>
                {results?.aiSummary && (
                  <div className="rounded-control border border-accent/30 bg-accent/5 p-4 flex gap-3">
                    <Sparkles className="h-4 w-4 text-accent shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <p className="text-xs font-medium text-accent mb-0.5">
                        {tx("searchPage.aiSummary")}
                      </p>
                      <p className="text-base">{results.aiSummary}</p>
                    </div>
                  </div>
                )}

                {isFetching && !results && (
                  <div className="layer-2 p-8 text-center text-base text-muted-foreground">
                    <Loader2 className="w-5 h-5 mx-auto mb-2 animate-spin" />{" "}
                    {tx("searchPage.searchingAcrossYourWorkspace")}
                  </div>
                )}

                {!isFetching && totalHits === 0 && (
                  <div className="layer-2 p-10 text-center">
                    <Search className="w-8 h-8 mx-auto mb-2 text-muted-foreground/40" />
                    <p className="text-base font-semibold">
                      {tx("searchPage.noResultsFor", { committed })}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {tx("searchPage.tryBroaderTermsOrA")}
                    </p>
                  </div>
                )}

                {activeScope === "all" && (results?.groups.all.length ?? 0) > 0 && (
                  <section className="layer-2 overflow-hidden">
                    <header className="flex items-center gap-2 px-4 py-2 border-b border-border bg-muted/30">
                      <Sparkles className="w-4 h-4 text-accent" />
                      <h3 className="font-semibold text-base">{tx("searchPage.suggestedResults")}</h3>
                      <Badge variant="outline" className="text-xs">
                        {results!.groups.all.length}
                      </Badge>
                    </header>
                    <ul>
                      {results!.groups.all.map((h) => (
                        <HitRow
                          key={`sug-${h.entity}-${h.id}`}
                          hit={h}
                          query={committed}
                          navigate={navigate}
                        />
                      ))}
                    </ul>
                  </section>
                )}

                {visibleGroups.map((g) => {
                  const Icon = ENTITY_ICON[g.scope];
                  const label = SCOPES.find((s) => s.id === g.scope)?.label ?? g.scope;
                  return (
                    <section key={g.scope} className="layer-2 overflow-hidden">
                      <header className="flex items-center gap-2 px-4 py-2 border-b border-border">
                        <Icon className="w-4 h-4 text-muted-foreground" />
                        <h3 className="font-semibold text-base">{label}</h3>
                        <Badge variant="outline" className="text-xs">
                          {g.hits.length}
                        </Badge>
                      </header>
                      <ul>
                        {g.hits.map((h) => (
                          <HitRow
                            key={`${g.scope}-${h.id}`}
                            hit={h}
                            query={committed}
                            navigate={navigate}
                          />
                        ))}
                      </ul>
                    </section>
                  );
                })}
              </>
            )}
          </TabsContent>

          {/* ============== SAVED TAB ============== */}
          <TabsContent value="saved" className="mt-4">
            <SavedSearchesPanel
              items={saved.data ?? []}
              onRun={runQuery}
              onDelete={(id) => deleteSaved.mutate(id)}
              onTogglePin={(s) => updateSaved.mutate({ id: s.id, isPinned: !s.isPinned })}
              onToggleShare={(s) => updateSaved.mutate({ id: s.id, isShared: !s.isShared })}
            />
          </TabsContent>

          {/* ============== INSIGHTS TAB ============== */}
          <TabsContent value="insights" className="mt-4 space-y-4">
            <InsightsDashboard data={insights.data} loading={insights.isLoading} />
          </TabsContent>
        </Tabs>
      </main>

      <SaveSearchDialog
        open={saveDialogOpen}
        onOpenChange={setSaveDialogOpen}
        workspaceId={workspaceId}
        query={committed}
        scope={activeScope}
      />
    </>
  );
}

// ==================== Sub-components ====================

function HitRow({
  hit,
  query,
  navigate,
}: {
  hit: SearchHit;
  query: string;
  navigate: ReturnType<typeof useNavigate>;
}) {
  const Icon = ENTITY_ICON[hit.entity as Exclude<SearchScope, "all">] ?? Sparkles;
  return (
    <li>
      <button
        onClick={() => navigate({ to: hit.href as string, replace: false } as never)}
        className="list-row-hover w-full flex items-start gap-3 px-4 py-2.5 text-left border-b border-[var(--hairline)] last:border-b-0"
      >
        <div className="w-9 h-9 shrink-0 rounded-control bg-(--brand-soft) text-accent flex items-center justify-center">
          <Icon className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-base font-medium truncate">{highlight(hit.title, query)}</p>
          {(hit.subtitle || hit.extra) && (
            <p className="text-xs text-muted-foreground truncate">
              {[hit.subtitle, hit.extra].filter(Boolean).join(" · ")}
            </p>
          )}
        </div>
        <ArrowRight className="w-4 h-4 text-muted-foreground/40 shrink-0 mt-2" />
      </button>
    </li>
  );
}

function SavedSearchesPanel({
  items,
  onRun,
  onDelete,
  onTogglePin,
  onToggleShare,
}: {
  items: import("@/lib/search/global-search.functions").SavedSearch[];
  onRun: (q: string) => void;
  onDelete: (id: string) => void;
  onTogglePin: (s: import("@/lib/search/global-search.functions").SavedSearch) => void;
  onToggleShare: (s: import("@/lib/search/global-search.functions").SavedSearch) => void;
}) {
  const { t: tx } = useTranslation("features");
  if (items.length === 0) {
    return (
      <div className="rounded-control border border-dashed border-border bg-surface p-10 text-center">
        <Bookmark className="w-8 h-8 mx-auto mb-2 text-muted-foreground/40" />
        <p className="text-base font-semibold">{tx("savedSearchesPanel.noSavedSearchesYet")}</p>
        <p className="text-xs text-muted-foreground mt-1">
          {tx("savedSearchesPanel.runASearchAndClick")}
        </p>
      </div>
    );
  }
  return (
    <ul className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
      {items.map((s) => (
        <li key={s.id} className="group layer-2 p-3 hover:border-border-strong transition-colors">
          <div className="flex items-start justify-between gap-2">
            <button className="text-left flex-1 min-w-0" onClick={() => onRun(s.query)}>
              <div className="flex items-center gap-1.5">
                {s.isPinned && <Pin className="h-3 w-3 text-accent" />}
                {s.isShared && <Share2 className="h-3 w-3 text-muted-foreground" />}
                <p className="text-base font-medium truncate">{s.name}</p>
              </div>
              <p className="text-xs text-muted-foreground truncate mt-0.5">"{s.query}"</p>
              {s.scope && s.scope !== "all" && (
                <Badge variant="outline" className="text-xs mt-1.5">
                  {s.scope}
                </Badge>
              )}
            </button>
            <div className="flex flex-col gap-0.5">
              <button
                title={s.isPinned ? "Unpin" : "Pin"}
                onClick={() => onTogglePin(s)}
                className="p-1 rounded hover:bg-muted"
              >
                <Pin className={cn("h-3 w-3", s.isPinned && "text-accent fill-accent")} />
              </button>
              <button
                title={s.isShared ? "Make private" : "Share with team"}
                onClick={() => onToggleShare(s)}
                className="p-1 rounded hover:bg-muted"
              >
                <Share2 className={cn("h-3 w-3", s.isShared && "text-accent")} />
              </button>
              <button
                title={tx("savedSearchesPanel.delete")}
                onClick={() => onDelete(s.id)}
                className="p-1 rounded hover:bg-muted text-destructive"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

function InsightsDashboard({
  data,
  loading,
}: {
  data: import("@/lib/search/global-search.functions").SearchInsightsResult | undefined;
  loading: boolean;
}) {
  const { t: tx } = useTranslation("features");
  const formatZoned = useZonedDateFormatter();
  if (loading || !data) {
    return (
      <div className="layer-2 p-8 text-center text-base text-muted-foreground">
        <Loader2 className="w-5 h-5 mx-auto mb-2 animate-spin" />{" "}
        {tx("insightsDashboard.generatingInsights")}
      </div>
    );
  }
  const t = data.totals;
  const stat = (
    label: string,
    value: number,
    Icon: React.ComponentType<{ className?: string }>,
  ) => (
    <div key={label} className="layer-2 p-3">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <p className="text-2xl font-semibold mt-1">{value.toLocaleString()}</p>
    </div>
  );
  return (
    <>
      <section>
        <h3 className="text-md font-medium mb-2">{tx("insightsDashboard.workspaceTotals")}</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {stat("Contacts", t.contacts, User)}
          {stat("Companies", t.companies, Building2)}
          {stat("Leads", t.leads, Target)}
          {stat("Deals", t.deals, DollarSign)}
          {stat("Tasks", t.tasks, CheckSquare)}
          {stat("Conversations", t.conversations, MessageSquare)}
          {stat("Campaigns", t.campaigns, Megaphone)}
          {stat("Knowledge", t.knowledge, BookOpen)}
        </div>
      </section>

      <section className="grid gap-3 lg:grid-cols-2">
        <div className="layer-2 p-4">
          <header className="flex items-center gap-2 mb-3">
            <TrendingUp className="h-4 w-4 text-accent" />
            <h3 className="text-md font-semibold">{tx("insightsDashboard.trendDetection")}</h3>
          </header>
          {data.trends.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {tx("insightsDashboard.notEnoughActivityToDetect")}
            </p>
          ) : (
            <ul className="space-y-3">
              {data.trends.map((t, i) => (
                <li key={i} className="border-l-2 border-accent/60 pl-3">
                  <p className="text-base font-semibold">{t.title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{t.detail}</p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="layer-2 p-4">
          <header className="flex items-center gap-2 mb-3">
            <Lightbulb className="h-4 w-4 text-accent" />
            <h3 className="text-md font-semibold">{tx("insightsDashboard.businessInsights")}</h3>
          </header>
          {data.businessInsights.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {tx("insightsDashboard.insightsWillAppearAsYour")}
            </p>
          ) : (
            <ul className="space-y-3">
              {data.businessInsights.map((t, i) => {
                const Icon =
                  t.kind === "risk"
                    ? AlertTriangle
                    : t.kind === "opportunity"
                      ? TrendingUp
                      : Lightbulb;
                const color =
                  t.kind === "risk"
                    ? "text-destructive"
                    : t.kind === "opportunity"
                      ? "text-emerald-500"
                      : "text-accent";
                return (
                  <li key={i} className="flex gap-2">
                    <Icon className={cn("h-4 w-4 mt-0.5 shrink-0", color)} />
                    <div>
                      <p className="text-base font-semibold">{t.title}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{t.detail}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {data.topQueries.length > 0 && (
        <section className="layer-2 p-4">
          <header className="flex items-center gap-2 mb-3">
            <Search className="h-4 w-4 text-muted-foreground" />
            <h3 className="text-md font-semibold">
              {tx("insightsDashboard.yourTopQueriesLast30")}
            </h3>
          </header>
          <ul className="flex flex-wrap gap-1.5">
            {data.topQueries.map((q) => (
              <li
                key={q.query}
                className="inline-flex items-center gap-1.5 layer-2 px-2.5 py-1 text-xs"
              >
                {q.query}
                <span className="text-muted-foreground">· {q.count}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="text-xs text-muted-foreground text-right">
        {tx("insightsDashboard.generated")}{" "}
        {formatZoned(new Date(data.generatedAt), { dateStyle: "medium", timeStyle: "short" })}
      </p>
    </>
  );
}

function SaveSearchDialog({
  open,
  onOpenChange,
  workspaceId,
  query,
  scope,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  workspaceId: string | undefined;
  query: string;
  scope: SearchScope;
}) {
  const { t: tx } = useTranslation("features");
  const save = useSaveSearch(workspaceId);
  const [name, setName] = useState("");
  const [shared, setShared] = useState(false);
  const [pinned, setPinned] = useState(false);

  useEffect(() => {
    if (open) {
      setName(query.slice(0, 60));
      setShared(false);
      setPinned(false);
    }
  }, [open, query]);

  async function submit() {
    if (!name.trim() || !query.trim()) return;
    try {
      await save.mutateAsync({
        name: name.trim(),
        query,
        scope,
        isShared: shared,
        isPinned: pinned,
      });
      toast.success(tx("saveSearchDialog.toastSearchSaved"));
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save search");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{tx("saveSearchDialog.saveSearch")}</DialogTitle>
          <DialogDescription>{tx("saveSearchDialog.bookmarkThisQueryToRun")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label htmlFor="ss-name">{tx("saveSearchDialog.name")}</Label>
            <Input
              id="ss-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={tx("saveSearchDialog.eGHotLeadsThis")}
            />
          </div>
          <div className="rounded-control border border-border bg-muted/30 px-3 py-2 text-xs">
            <span className="text-muted-foreground">Query:</span> "{query}"
            {scope !== "all" && (
              <>
                {" "}
                · <span className="text-muted-foreground">Scope:</span> {scope}
              </>
            )}
          </div>
          <div className="flex items-center justify-between">
            <Label htmlFor="ss-pin" className="cursor-pointer">
              {tx("saveSearchDialog.pinToTop")}
            </Label>
            <Switch id="ss-pin" checked={pinned} onCheckedChange={setPinned} />
          </div>
          <div className="flex items-center justify-between">
            <Label htmlFor="ss-share" className="cursor-pointer">
              {tx("saveSearchDialog.shareWithTeam")}
            </Label>
            <Switch id="ss-share" checked={shared} onCheckedChange={setShared} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {tx("saveSearchDialog.cancel")}
          </Button>
          <Button onClick={submit} disabled={!name.trim() || save.isPending}>
            {save.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />}{" "}
            {tx("saveSearchDialog.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function highlight(text: string, q: string) {
  if (!q) return text;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx < 0) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="bg-accent/25 text-foreground rounded px-0.5">
        {text.slice(idx, idx + q.length)}
      </mark>
      {text.slice(idx + q.length)}
    </>
  );
}
