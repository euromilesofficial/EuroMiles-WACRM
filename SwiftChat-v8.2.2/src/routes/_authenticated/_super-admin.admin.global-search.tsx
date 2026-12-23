import * as React from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  ArrowRight,
  Bookmark,
  History,
  Pin,
  PinOff,
  RefreshCw,
  Search,
  Share2,
  Sparkles,
  Trash2,
} from "lucide-react";

import {
  getSearchGovernanceOverview,
  mutateSavedSearchAdmin,
  purgeSearchHistoryAdmin,
  runAdminGlobalSearch,
  type AdminSearchEntityScope,
} from "@/lib/admin/global-search.functions";
import { AdminPageShell } from "@/components/admin/admin-page-shell";
import {
  OP_STATUS_TONE,
  OpErrorBanner,
  OpKpiCard,
  OpNoticesBanner,
  fmtWhen,
} from "@/components/admin/operations/shared-ui";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ProPagination } from "@/components/ui/pro-pagination";
import { clampPage, pageSlice } from "@/components/app/admin/admin-pagination";
import { SearchBox } from "@/shared/components/search-box";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const Route = createFileRoute("/_authenticated/_super-admin/admin/global-search")({
  head: () => ({
    meta: [
      { title: "Global Search & Terms — Super Admin" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminGlobalSearchPage,
});

const SCOPE_OPTIONS: Array<{ value: AdminSearchEntityScope; label: string }> = [
  { value: "all", label: "All entities" },
  { value: "workspaces", label: "Tenants" },
  { value: "users", label: "Users" },
  { value: "contacts", label: "Contacts" },
  { value: "leads", label: "Leads" },
  { value: "deals", label: "Deals" },
  { value: "campaigns", label: "Campaigns" },
  { value: "automations", label: "Automations" },
  { value: "chatbots", label: "Chatbots" },
  { value: "projects", label: "Projects" },
  { value: "api_keys", label: "API Keys" },
];

function AdminGlobalSearchPage() {
  const qc = useQueryClient();
  const fetchGovernance = useServerFn(getSearchGovernanceOverview);
  const searchFn = useServerFn(runAdminGlobalSearch);
  const mutateSavedFn = useServerFn(mutateSavedSearchAdmin);
  const purgeFn = useServerFn(purgeSearchHistoryAdmin);

  const [tab, setTab] = React.useState<"search" | "terms" | "saved">("search");
  const [queryText, setQueryText] = React.useState("");
  const [submittedQuery, setSubmittedQuery] = React.useState("");
  const [scope, setScope] = React.useState<AdminSearchEntityScope>("all");

  const [termsFilter, setTermsFilter] = React.useState("");
  const [termsMode, setTermsMode] = React.useState<"top" | "zero">("top");
  const [termsPage, setTermsPage] = React.useState(1);
  const [termsPageSize, setTermsPageSize] = React.useState(10);

  const [savedSearchFilter, setSavedSearchFilter] = React.useState("");
  const [savedPage, setSavedPage] = React.useState(1);
  const [savedPageSize, setSavedPageSize] = React.useState(10);

  const [confirmPurge, setConfirmPurge] = React.useState(false);

  const govQuery = useQuery({
    queryKey: ["admin", "global-search-governance"],
    queryFn: () => fetchGovernance(),
    staleTime: 30_000,
  });

  const liveSearchQuery = useQuery({
    queryKey: ["admin", "global-search-live", submittedQuery, scope],
    queryFn: () => searchFn({ data: { query: submittedQuery, scope } }),
    enabled: submittedQuery.trim().length > 0,
  });

  const mutateSaved = useMutation({
    mutationFn: (input: { id: string; action: "pin" | "unpin" | "unshare" | "delete" }) =>
      mutateSavedFn({ data: input }),
    onSuccess: () => {
      toast.success("Saved search updated.");
      void qc.invalidateQueries({ queryKey: ["admin", "global-search-governance"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const purgeMutation = useMutation({
    mutationFn: () => purgeFn({ data: { olderThanDays: 30 } }),
    onSuccess: (res) => {
      toast.success(`Removed ${res.removed} search history records older than 30 days.`);
      setConfirmPurge(false);
      void qc.invalidateQueries({ queryKey: ["admin", "global-search-governance"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const handleSubmitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = queryText.trim();
    if (!trimmed) {
      toast.error("Enter a search term first.");
      return;
    }
    setSubmittedQuery(trimmed);
  };

  const k = govQuery.data?.kpis;
  const termList = React.useMemo(() => {
    const base =
      termsMode === "zero"
        ? (govQuery.data?.zeroResultTerms ?? [])
        : (govQuery.data?.topTerms ?? []);
    const q = termsFilter.trim().toLowerCase();
    if (!q) return base;
    return base.filter((t) => t.term.toLowerCase().includes(q));
  }, [govQuery.data, termsMode, termsFilter]);

  const savedList = React.useMemo(() => {
    const q = savedSearchFilter.trim().toLowerCase();
    const base = govQuery.data?.savedSearches ?? [];
    if (!q) return base;
    return base.filter((s) =>
      [s.name, s.query, s.workspaceName, s.scope ?? ""].some((v) => v.toLowerCase().includes(q)),
    );
  }, [govQuery.data?.savedSearches, savedSearchFilter]);

  const safeTermsPage = clampPage(termsPage, termList.length, termsPageSize);
  const pagedTerms = React.useMemo(
    () => pageSlice(termList, safeTermsPage, termsPageSize),
    [termList, safeTermsPage, termsPageSize],
  );

  const safeSavedPage = clampPage(savedPage, savedList.length, savedPageSize);
  const pagedSaved = React.useMemo(
    () => pageSlice(savedList, safeSavedPage, savedPageSize),
    [savedList, safeSavedPage, savedPageSize],
  );

  if (govQuery.error) {
    return (
      <AdminPageShell
        title="Global Search & Terms"
        description="Search across all tenant entities and govern platform search terms and saved searches."
      >
        <OpErrorBanner
          message={(govQuery.error as Error).message}
          onRetry={() => govQuery.refetch()}
        />
      </AdminPageShell>
    );
  }

  const hits = liveSearchQuery.data?.hits ?? [];

  return (
    <AdminPageShell
      title="Global Search & Terms"
      description="Instant cross-tenant discovery across workspaces, CRM, marketing, bots, projects, and platform search term analytics."
    >
      <div className="space-y-5">
        <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
          <OpKpiCard
            label="Logged Searches"
            value={govQuery.isLoading ? null : String(k?.totalHistoryEvents ?? 0)}
            icon={History}
            hint={`${k?.uniqueTerms ?? 0} distinct query terms`}
          />
          <OpKpiCard
            label="Zero-Result Queries"
            value={govQuery.isLoading ? null : String(k?.zeroResultEvents ?? 0)}
            icon={Search}
            tone={
              (k?.zeroResultEvents ?? 0) > 0
                ? "text-amber-600 dark:text-amber-400"
                : "text-muted-foreground"
            }
            hint="Missed terms needing indexing or data"
          />
          <OpKpiCard
            label="Saved Searches"
            value={govQuery.isLoading ? null : String(k?.savedSearchesCount ?? 0)}
            icon={Bookmark}
            tone="text-sky-600 dark:text-sky-400"
            hint={`${k?.pinnedCount ?? 0} pinned · ${k?.sharedCount ?? 0} shared`}
          />
          <OpKpiCard
            label="Entity Indexes"
            value="10"
            icon={Sparkles}
            tone="text-emerald-600 dark:text-emerald-400"
            hint="Workspaces, CRM, Ops, Bots, API Keys"
          />
        </div>

        <OpNoticesBanner notices={govQuery.data?.tableNotices ?? []} />

        <Tabs value={tab} onValueChange={(v) => setTab(v as "search" | "terms" | "saved")}>
          <TabsList className="h-10">
            <TabsTrigger value="search">Cross-Tenant Search</TabsTrigger>
            <TabsTrigger value="terms">
              Search Terms Analytics ({govQuery.data?.topTerms.length ?? 0})
            </TabsTrigger>
            <TabsTrigger value="saved">
              Saved Searches ({govQuery.data?.savedSearches.length ?? 0})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="search" className="mt-4 space-y-4">
            <form onSubmit={handleSubmitSearch} className="flex flex-wrap items-center gap-2.5">
              <SearchBox
                value={queryText}
                onValueChange={setQueryText}
                placeholder="Search any tenant, user email, contact, lead, deal, campaign, bot, project, API key..."
                className="flex-1 min-w-[240px] [&_input]:!h-10"
              />
              <Select value={scope} onValueChange={(v) => setScope(v as AdminSearchEntityScope)}>
                <SelectTrigger className="h-10 w-[180px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SCOPE_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button type="submit" className="h-10 px-5" disabled={liveSearchQuery.isFetching}>
                <Search className="w-4 h-4 mr-1.5" />
                {liveSearchQuery.isFetching ? "Searching..." : "Search"}
              </Button>
            </form>

            {!submittedQuery ? (
              <Card>
                <CardContent className="p-10 text-center space-y-2 text-muted-foreground">
                  <Search className="w-7 h-7 mx-auto opacity-60" />
                  <div className="font-medium text-foreground">
                    Search across every tenant &amp; platform module
                  </div>
                  <p className="text-xs max-w-lg mx-auto">
                    Type a name, email, phone number, workspace slug, campaign name, chatbot name,
                    or API key prefix above to jump directly to the owning admin console.
                  </p>
                </CardContent>
              </Card>
            ) : liveSearchQuery.isFetching ? (
              <Card>
                <CardContent className="p-8 text-center text-muted-foreground">
                  Querying cross-tenant entities for &ldquo;{submittedQuery}&rdquo;...
                </CardContent>
              </Card>
            ) : hits.length === 0 ? (
              <Card>
                <CardContent className="p-10 text-center text-muted-foreground">
                  No records matched &ldquo;{submittedQuery}&rdquo; in scope &ldquo;{scope}&rdquo;.
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-2.5">
                <div className="text-xs text-muted-foreground">
                  Showing {hits.length} match{hits.length === 1 ? "" : "es"} for &ldquo;
                  {submittedQuery}&rdquo;
                </div>
                {hits.map((hit) => (
                  <Card key={`${hit.entity}:${hit.id}`}>
                    <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="secondary" className="uppercase text-[11px]">
                            {hit.entity.replace("_", " ")}
                          </Badge>
                          <span className="font-medium truncate">{hit.title}</span>
                          {hit.status && (
                            <Badge variant="outline" className={OP_STATUS_TONE[hit.status] ?? ""}>
                              {hit.status}
                            </Badge>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                          {hit.workspaceName && (
                            <span className="font-medium text-foreground/80">
                              {hit.workspaceName}
                            </span>
                          )}
                          {hit.subtitle && <span>· {hit.subtitle}</span>}
                        </div>
                      </div>
                      <Button asChild variant="outline" size="sm">
                        <Link to={hit.adminRoute}>
                          Open console
                          <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                        </Link>
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="terms" className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <SearchBox
                value={termsFilter}
                onValueChange={(next) => {
                  setTermsFilter(next);
                  setTermsPage(1);
                }}
                placeholder="Filter recorded search terms..."
                className="flex-1 min-w-[220px] [&_input]:!h-10"
              />
              <Select
                value={termsMode}
                onValueChange={(v) => {
                  setTermsMode(v as "top" | "zero");
                  setTermsPage(1);
                }}
              >
                <SelectTrigger className="h-10 w-[195px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="top">Top search terms</SelectItem>
                  <SelectItem value="zero">Zero-result terms only</SelectItem>
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                className="h-10 text-destructive hover:text-destructive"
                onClick={() => setConfirmPurge(true)}
                disabled={purgeMutation.isPending}
              >
                <Trash2 className="w-4 h-4 mr-1.5" />
                Prune &gt;30d history
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="h-10 w-10 shrink-0"
                onClick={() => govQuery.refetch()}
                disabled={govQuery.isFetching}
                aria-label="Refresh search terms"
              >
                <RefreshCw className={`w-4 h-4 ${govQuery.isFetching ? "animate-spin" : ""}`} />
              </Button>
            </div>

            {pagedTerms.length === 0 ? (
              <Card>
                <CardContent className="p-10 text-center text-muted-foreground">
                  No search terms recorded yet.
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-2">
                {pagedTerms.map((item) => (
                  <Card key={item.term.toLowerCase()}>
                    <CardContent className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">&ldquo;{item.term}&rdquo;</span>
                          <Badge variant="secondary" className="text-xs">
                            {item.count} search{item.count === 1 ? "" : "es"}
                          </Badge>
                          {item.zeroResults > 0 && (
                            <Badge variant="outline" className={OP_STATUS_TONE.overdue}>
                              {item.zeroResults} zero-hit
                            </Badge>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                          <span>Last run {fmtWhen(item.lastSearchedAt)}</span>
                          {item.scopes.length > 0 && (
                            <span>· Scopes: {item.scopes.join(", ")}</span>
                          )}
                        </div>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setQueryText(item.term);
                          setSubmittedQuery(item.term);
                          setScope("all");
                          setTab("search");
                        }}
                      >
                        Run in Search
                      </Button>
                    </CardContent>
                  </Card>
                ))}
                <div className="pt-2 border-t border-[var(--hairline)]">
                  <ProPagination
                    page={safeTermsPage}
                    pageSize={termsPageSize}
                    total={termList.length}
                    onPage={setTermsPage}
                    onPageSize={(n) => {
                      setTermsPageSize(n);
                      setTermsPage(1);
                    }}
                    pageSizes={[10, 25, 50]}
                    itemLabel="terms"
                  />
                </div>
              </div>
            )}
          </TabsContent>

          <TabsContent value="saved" className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <SearchBox
                value={savedSearchFilter}
                onValueChange={(next) => {
                  setSavedSearchFilter(next);
                  setSavedPage(1);
                }}
                placeholder="Search saved searches by name, query, or workspace..."
                className="flex-1 min-w-[220px] [&_input]:!h-10"
              />
              <Button
                variant="outline"
                size="icon"
                className="h-10 w-10 shrink-0"
                onClick={() => govQuery.refetch()}
                disabled={govQuery.isFetching}
                aria-label="Refresh saved searches"
              >
                <RefreshCw className={`w-4 h-4 ${govQuery.isFetching ? "animate-spin" : ""}`} />
              </Button>
            </div>

            {pagedSaved.length === 0 ? (
              <Card>
                <CardContent className="p-10 text-center text-muted-foreground">
                  No saved searches match your filter.
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-2.5">
                {pagedSaved.map((s) => (
                  <Card key={s.id}>
                    <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{s.name}</span>
                          {s.isPinned && <Badge variant="secondary">Pinned</Badge>}
                          {s.isShared && <Badge variant="outline">Shared</Badge>}
                        </div>
                        <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                          <span className="font-medium text-foreground/80">{s.workspaceName}</span>
                          <span>· Query: &ldquo;{s.query}&rdquo;</span>
                          {s.scope && <span>· Scope: {s.scope}</span>}
                          <span>· Used {fmtWhen(s.lastUsedAt ?? s.createdAt)}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={mutateSaved.isPending}
                          onClick={() =>
                            mutateSaved.mutate({
                              id: s.id,
                              action: s.isPinned ? "unpin" : "pin",
                            })
                          }
                        >
                          {s.isPinned ? (
                            <>
                              <PinOff className="w-3.5 h-3.5 mr-1.5" /> Unpin
                            </>
                          ) : (
                            <>
                              <Pin className="w-3.5 h-3.5 mr-1.5" /> Pin
                            </>
                          )}
                        </Button>
                        {s.isShared && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={mutateSaved.isPending}
                            onClick={() => mutateSaved.mutate({ id: s.id, action: "unshare" })}
                          >
                            <Share2 className="w-3.5 h-3.5 mr-1.5" />
                            Unshare
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-destructive hover:text-destructive"
                          disabled={mutateSaved.isPending}
                          onClick={() => mutateSaved.mutate({ id: s.id, action: "delete" })}
                          aria-label={`Delete saved search ${s.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
                <div className="pt-2 border-t border-[var(--hairline)]">
                  <ProPagination
                    page={safeSavedPage}
                    pageSize={savedPageSize}
                    total={savedList.length}
                    onPage={setSavedPage}
                    onPageSize={(n) => {
                      setSavedPageSize(n);
                      setSavedPage(1);
                    }}
                    pageSizes={[10, 25, 50]}
                    itemLabel="saved searches"
                  />
                </div>
              </div>
            )}
          </TabsContent>
        </Tabs>

        <AlertDialog open={confirmPurge} onOpenChange={setConfirmPurge}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Prune search history older than 30 days?</AlertDialogTitle>
              <AlertDialogDescription>
                Older entries in <code>search_history</code> across all workspaces will be
                permanently removed. Saved searches will not be touched.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                disabled={purgeMutation.isPending}
                onClick={() => purgeMutation.mutate()}
              >
                {purgeMutation.isPending ? "Pruning..." : "Prune history"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </AdminPageShell>
  );
}
