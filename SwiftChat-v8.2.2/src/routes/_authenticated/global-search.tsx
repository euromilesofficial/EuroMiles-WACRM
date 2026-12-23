import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState, useEffect } from "react";
import { format } from "date-fns";
import { z } from "zod";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { AppTopbar } from "@/components/app/app-topbar";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { EmptyState as SharedEmptyState } from "@/shared/components/empty-state";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Search,
  MessageSquare,
  User,
  Phone,
  Mail,
  DollarSign,
  FileText,
  CheckSquare,
  Megaphone,
  BookOpen,
  Paperclip,
  Image as ImageIcon,
  Mic,
  File,
  Loader2,
  X,
  Sparkles,
  SlidersHorizontal,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
} from "lucide-react";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useOmnichannelSearch } from "@/hooks/use-omnichannel-search";
import type {
  OmniCategory,
  OmniHit,
  OmniSearchFilters,
} from "@/lib/search/omnichannel-search.functions";
import { cn } from "@/lib/utils";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { useTranslation } from "react-i18next";

const searchSchema = z.object({
  q: fallback(z.string(), "").default(""),
  cat: fallback(z.string(), "all").default("all"),
});

export const Route = createFileRoute("/_authenticated/global-search")({
  staticData: { breadcrumb: "Global Search" },
  head: () => ({
    meta: [
      { title: "Global Omnichannel Search" },
      {
        name: "description",
        content:
          "Instantly search messages, customers, deals, invoices, tasks, campaigns, attachments and more across every channel.",
      },
    ],
  }),
  validateSearch: zodValidator(searchSchema),
  component: GlobalSearchPage,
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

type CatDef = {
  id: OmniCategory | "all";
  label: string;
  icon: React.ComponentType<{ className?: string }>;
};
const CATEGORIES: CatDef[] = [
  { id: "all", label: "All", icon: Sparkles },
  { id: "messages", label: "Messages", icon: MessageSquare },
  { id: "customers", label: "Customers", icon: User },
  { id: "phone_numbers", label: "Phone", icon: Phone },
  { id: "emails", label: "Emails", icon: Mail },
  { id: "deals", label: "Deals / Orders", icon: DollarSign },
  { id: "invoices", label: "Invoices", icon: FileText },
  { id: "tasks", label: "Tasks", icon: CheckSquare },
  { id: "campaigns", label: "Campaigns", icon: Megaphone },
  { id: "knowledge", label: "Knowledge", icon: BookOpen },
  { id: "attachments", label: "Attachments", icon: Paperclip },
  { id: "media", label: "Media", icon: ImageIcon },
  { id: "voice_notes", label: "Voice notes", icon: Mic },
  { id: "documents", label: "Documents", icon: File },
];

const ICON: Record<OmniCategory, React.ComponentType<{ className?: string }>> = {
  messages: MessageSquare,
  customers: User,
  phone_numbers: Phone,
  emails: Mail,
  deals: DollarSign,
  invoices: FileText,
  tasks: CheckSquare,
  campaigns: Megaphone,
  knowledge: BookOpen,
  attachments: Paperclip,
  media: ImageIcon,
  voice_notes: Mic,
  documents: File,
};

const CHANNELS = ["whatsapp", "instagram", "messenger", "telegram", "email", "sms", "live_chat"];
const STATUSES = [
  "open",
  "pending",
  "resolved",
  "closed",
  "active",
  "paused",
  "sent",
  "draft",
  "failed",
];
const PRIORITIES = ["low", "medium", "high", "urgent"];
const LANGUAGES = ["en", "no", "es", "fr", "de", "pt", "it", "ar"];

function GlobalSearchPage() {
  const { t: tx } = useTranslation("features");
  const { q, cat } = Route.useSearch();
  const navigate = Route.useNavigate();
  const ws = useCurrentWorkspace();
  const workspaceId = ws.data?.id;

  const [input, setInput] = useState(q);
  const [debounced, setDebounced] = useState(q);
  const [filters, setFilters] = useState<OmniSearchFilters>({});
  const [page, setPage] = useState(1);

  // Debounce input
  useEffect(() => {
    const t = setTimeout(() => setDebounced(input), 200);
    return () => clearTimeout(t);
  }, [input]);

  // Sync url on debounced commit
  useEffect(() => {
    if (debounced !== q) {
      navigate({
        search: (prev: { q: string; cat: string }) => ({ ...prev, q: debounced }),
        replace: true,
      });
    }
  }, [debounced, q, navigate]);

  const activeCat = (CATEGORIES.find((c) => c.id === cat)?.id ?? "all") as OmniCategory | "all";

  // Reset to page 1 whenever the query, category, or filters change.
  useEffect(() => {
    setPage(1);
  }, [debounced, activeCat, filters]);

  const { data, isFetching, isError } = useOmnichannelSearch(
    workspaceId,
    debounced,
    activeCat,
    filters,
    page,
  );

  const hasQuery = debounced.trim().length >= 2;
  const groups = data?.groups;
  const groupList = useMemo<OmniCategory[]>(
    () => [
      "messages",
      "customers",
      "phone_numbers",
      "emails",
      "deals",
      "invoices",
      "tasks",
      "campaigns",
      "knowledge",
      "attachments",
      "media",
      "voice_notes",
      "documents",
    ],
    [],
  );

  const setFilter = (k: keyof OmniSearchFilters, v: string | null) => {
    setFilters((prev) => ({ ...prev, [k]: v || null }));
  };
  const clearFilters = () => setFilters({});
  const activeFilterCount = Object.values(filters).filter(Boolean).length;

  return (
    <div className="flex h-full flex-col">
      <AppTopbar title={tx("globalSearchPage.globalOmnichannelSearch")} />

      <div className="border-b bg-background px-4 py-2">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 shrink-0 sm:min-w-[320px] md:min-w-[480px] lg:min-w-[660px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={tx("globalSearchPage.searchMessagesCustomersPhoneEmails")}
              className="h-9 pl-9 pr-16 text-base"
              autoFocus
            />
            {isFetching && (
              <Loader2 className="absolute right-9 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
            )}
            {input && (
              <Button
                type="button"
                variant="ghost"
                size="iconXS"
                aria-label={tx("globalSearchPage.clearSearch")}
                className="absolute right-1 top-1/2 -translate-y-1/2"
                onClick={() => setInput("")}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
          <FiltersMenu filters={filters} setFilter={setFilter} />
          <CategoryMenu
            activeCat={activeCat}
            counts={{
              all: data?.totalHits ?? 0,
              ...(groups
                ? Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, v.length]))
                : {}),
            }}
            hasQuery={hasQuery}
            onSelect={(v) =>
              navigate({
                search: (prev: { q: string; cat: string }) => ({ ...prev, cat: v }),
                replace: true,
              })
            }
          />
          {activeFilterCount > 0 && (
            <Button variant="outline" size="sm" onClick={clearFilters} className="ml-auto">
              <X className="mr-1 h-3.5 w-3.5" />{" "}
              {tx("globalSearchPage.clear", { activeFilterCount })}
            </Button>
          )}
        </div>
        {(activeFilterCount > 0 || data) && (
          <div className="mx-auto mt-2 flex max-w-7xl flex-wrap items-center gap-2 border-t border-dashed pt-2">
            <ActiveFilterChips filters={filters} setFilter={setFilter} />
            {data && (
              <span className="ml-auto text-xs text-muted-foreground">
                {tx("globalSearchPage.resultsMs", {
                  totalHits: data.totalHits,
                  tookMs: data.tookMs,
                })}
              </span>
            )}
          </div>
        )}
      </div>

      <Tabs
        value={activeCat}
        onValueChange={(v) =>
          navigate({
            search: (prev: { q: string; cat: string }) => ({ ...prev, cat: v }),
            replace: true,
          })
        }
        className="flex flex-1 flex-col overflow-hidden"
      >
        <div className="flex-1 overflow-auto">
          <div className="mx-auto max-w-7xl p-4">
            {!hasQuery ? (
              <SharedEmptyState
                icon={Search}
                title={tx("globalSearchPage.searchEverything")}
                description={tx("globalSearchPage.instantlyFindMessagesCustomersPhone")}
              />
            ) : isError ? (
              <div className="p-6 text-base text-destructive">
                {tx("globalSearchPage.searchFailedTryAgain")}
              </div>
            ) : !data ? (
              <div className="flex h-40 items-center justify-center text-base text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> {tx("globalSearchPage.searching")}
              </div>
            ) : (
              <TabsContent value={activeCat} className="mt-0 space-y-6">
                {activeCat === "all" ? (
                  groupList.map((g) => (
                    <ResultGroup key={g} category={g} hits={groups?.[g] ?? []} />
                  ))
                ) : (
                  <ResultGroup category={activeCat} hits={groups?.[activeCat] ?? []} expanded />
                )}
                {data.totalHits === 0 && (
                  <div className="rounded-control border border-dashed p-8 text-center text-base text-muted-foreground">
                    {tx("globalSearchPage.noResultsFor", { query: data.query })}
                  </div>
                )}
                {activeCat !== "all" && data.totalHits > 0 && (page > 1 || data.hasMore) && (
                  <div className="flex items-center justify-between border-t pt-4">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft className="mr-1 h-3.5 w-3.5" /> {tx("globalSearchPage.previous")}
                    </Button>
                    <span className="text-xs text-muted-foreground">
                      {tx("globalSearchPage.page", { page })}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!data.hasMore}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      {tx("globalSearchPage.next")} <ChevronRight className="ml-1 h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              </TabsContent>
            )}
          </div>
        </div>
      </Tabs>
    </div>
  );
}

type CatId = OmniCategory | "all";

const CATEGORY_GROUPS: { label: string; items: CatId[] }[] = [
  { label: "Conversations", items: ["messages", "phone_numbers", "emails"] },
  { label: "CRM", items: ["customers", "deals", "invoices", "tasks"] },
  { label: "Marketing", items: ["campaigns", "knowledge"] },
  { label: "Files", items: ["attachments", "media", "voice_notes", "documents"] },
];

function CategoryMenu({
  activeCat,
  counts,
  hasQuery,
  onSelect,
}: {
  activeCat: CatId;
  counts: Record<string, number>;
  hasQuery: boolean;
  onSelect: (v: string) => void;
}) {
  const { t: tx } = useTranslation("features");
  const current = CATEGORIES.find((c) => c.id === activeCat) ?? CATEGORIES[0];
  const CurrentIcon = current.icon;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="atlas-select-trigger control-focus inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium"
        >
          <CurrentIcon className="h-3.5 w-3.5" aria-hidden />
          <span>{current.label}</span>
          {hasQuery && counts[activeCat] > 0 && (
            <Badge variant="secondary" className="ml-0.5 h-5 px-1.5 text-xs">
              {counts[activeCat]}
            </Badge>
          )}
          <ChevronDown className="select-chevron h-3.5 w-3.5 opacity-60" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuItem
          onSelect={() => onSelect("all")}
          className={cn(activeCat === "all" && "bg-muted")}
        >
          <Sparkles className="h-4 w-4 text-muted-foreground" aria-hidden />
          <span className="flex-1">{tx("categoryMenu.all")}</span>
          {hasQuery && counts.all > 0 && (
            <Badge variant="secondary" className="h-5 px-1.5 text-xs">
              {counts.all}
            </Badge>
          )}
          {activeCat === "all" && <Check className="h-4 w-4 text-brand" aria-hidden />}
        </DropdownMenuItem>
        {CATEGORY_GROUPS.map((g) => {
          const total = g.items.reduce((sum, id) => sum + (counts[id] ?? 0), 0);
          const containsActive = g.items.includes(activeCat as OmniCategory);
          return (
            <DropdownMenuSub key={g.label}>
              <DropdownMenuSubTrigger className={cn(containsActive && "bg-muted")}>
                <span className="flex-1">{g.label}</span>
                {hasQuery && total > 0 && (
                  <span className="text-xs text-muted-foreground tabular-nums">{total}</span>
                )}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent backLabel={g.label} className="w-64">
                {g.items.map((id) => {
                  const def = CATEGORIES.find((c) => c.id === id)!;
                  const Icon = def.icon;
                  const selected = activeCat === id;
                  return (
                    <DropdownMenuItem
                      key={id}
                      onSelect={() => onSelect(id)}
                      className={cn(selected && "bg-muted")}
                    >
                      <Icon className="h-4 w-4 text-muted-foreground" aria-hidden />
                      <span className="flex-1">{def.label}</span>
                      {hasQuery && counts[id] > 0 && (
                        <Badge variant="secondary" className="h-5 px-1.5 text-xs">
                          {counts[id]}
                        </Badge>
                      )}
                      {selected && <Check className="h-4 w-4 text-brand" aria-hidden />}
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

type FilterKey = keyof OmniSearchFilters;

type FilterDef =
  | { key: FilterKey; label: string; type: "select"; options: string[] }
  | { key: FilterKey; label: string; type: "text"; placeholder?: string }
  | { key: FilterKey; label: string; type: "date" };

const FILTER_DEFS: FilterDef[] = [
  { key: "channel", label: "Channel", type: "select", options: CHANNELS },
  { key: "status", label: "Status", type: "select", options: STATUSES },
  { key: "priority", label: "Priority", type: "select", options: PRIORITIES },
  { key: "language", label: "Language", type: "select", options: LANGUAGES },
  { key: "tag", label: "Tag", type: "text", placeholder: "Enter tag" },
  { key: "agentId", label: "Agent ID", type: "text", placeholder: "Agent ID" },
  { key: "dateFrom", label: "Date from", type: "date" },
  { key: "dateTo", label: "Date to", type: "date" },
];

function FiltersMenu({
  filters,
  setFilter,
}: {
  filters: OmniSearchFilters;
  setFilter: (k: FilterKey, v: string | null) => void;
}) {
  const { t: tx } = useTranslation("features");
  const activeCount = Object.values(filters).filter(Boolean).length;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="atlas-select-trigger control-focus inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
          <span>{tx("filtersMenu.filters")}</span>
          {activeCount > 0 && (
            <Badge variant="secondary" className="ml-0.5 h-5 px-1.5 text-xs">
              {activeCount}
            </Badge>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        {FILTER_DEFS.map((f) => {
          const val = filters[f.key];
          return (
            <DropdownMenuSub key={f.key}>
              <DropdownMenuSubTrigger>
                <span className="flex-1">{f.label}</span>
                {val ? (
                  <span className="max-w-[96px] truncate text-xs text-muted-foreground capitalize">
                    {String(val).replace(/_/g, " ")}
                  </span>
                ) : null}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent
                backLabel={f.label}
                className={f.type === "date" ? "w-auto min-w-[272px]" : "w-64"}
              >
                {f.type === "select" ? (
                  <>
                    {f.options.map((o) => {
                      const selected = filters[f.key] === o;
                      return (
                        <DropdownMenuItem
                          key={o}
                          onSelect={() => setFilter(f.key, selected ? null : o)}
                          className={cn("capitalize", selected && "bg-muted")}
                        >
                          <span className="flex-1">{o.replace(/_/g, " ")}</span>
                          {selected && <Check className="h-4 w-4 text-brand" aria-hidden />}
                        </DropdownMenuItem>
                      );
                    })}
                    {val && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onSelect={() => setFilter(f.key, null)}
                          className="text-muted-foreground"
                        >
                          {tx("filtersMenu.clear")} {f.label.toLowerCase()}
                        </DropdownMenuItem>
                      </>
                    )}
                  </>
                ) : f.type === "date" ? (
                  <div
                    className="space-y-1 p-1"
                    onKeyDown={(e) => {
                      if (e.key !== "Escape") e.stopPropagation();
                    }}
                  >
                    <Calendar
                      mode="single"
                      selected={val ? new Date(`${val}T00:00:00`) : undefined}
                      onSelect={(d) => setFilter(f.key, d ? format(d, "yyyy-MM-dd") : null)}
                      initialFocus
                      className="p-1 pointer-events-auto"
                    />
                    {val && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        className="w-full justify-center text-muted-foreground"
                        onClick={() => setFilter(f.key, null)}
                      >
                        {tx("filtersMenu.clear")}
                      </Button>
                    )}
                  </div>
                ) : (
                  <div
                    className="p-2 space-y-2"
                    onKeyDown={(e) => {
                      // Prevent Radix menu typeahead and ArrowLeft drill-back while typing in the input.
                      if (e.key !== "Escape") e.stopPropagation();
                    }}
                  >
                    <Input
                      type="text"
                      placeholder={f.placeholder}
                      value={(filters[f.key] as string) ?? ""}
                      onChange={(e) => setFilter(f.key, e.target.value || null)}
                      className="h-9"
                      autoFocus
                    />
                    {val && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        className="w-full justify-center text-muted-foreground"
                        onClick={() => setFilter(f.key, null)}
                      >
                        {tx("filtersMenu.clear")}
                      </Button>
                    )}
                  </div>
                )}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ActiveFilterChips({
  filters,
  setFilter,
}: {
  filters: OmniSearchFilters;
  setFilter: (k: FilterKey, v: string | null) => void;
}) {
  const active = FILTER_DEFS.filter((f) => filters[f.key]);
  if (!active.length) return null;
  return (
    <>
      {active.map((f) => (
        <Badge key={f.key} variant="secondary" className="gap-1">
          <span className="text-muted-foreground">{f.label}:</span>
          <span className="capitalize">{String(filters[f.key]).replace(/_/g, " ")}</span>
          <button
            type="button"
            onClick={() => setFilter(f.key, null)}
            className="ml-0.5 text-muted-foreground hover:text-foreground"
            aria-label={`Remove ${f.label}`}
          >
            <X className="h-3 w-3" />
          </button>
        </Badge>
      ))}
    </>
  );
}

function ResultGroup({
  category,
  hits,
  expanded,
}: {
  category: OmniCategory;
  hits: OmniHit[];
  expanded?: boolean;
}) {
  const { t: tx } = useTranslation("features");
  if (!hits.length && !expanded) return null;
  const Icon = ICON[category];
  const label = CATEGORIES.find((c) => c.id === category)?.label ?? category;
  return (
    <section>
      <div className="mb-2 flex items-center gap-2 text-base font-medium">
        <Icon className="h-4 w-4 text-muted-foreground" />
        <span>{label}</span>
        <Badge variant="secondary" className="h-5 px-1.5 text-xs">
          {hits.length}
        </Badge>
      </div>
      {hits.length === 0 ? (
        <div className="rounded-control border border-dashed p-4 text-xs text-muted-foreground">
          {tx("resultGroup.no")} {label.toLowerCase()} {tx("resultGroup.matchThisQuery")}
        </div>
      ) : (
        <ul className="divide-y rounded-control border">
          {hits.map((h) => (
            <HitRow key={`${h.category}-${h.id}`} hit={h} />
          ))}
        </ul>
      )}
    </section>
  );
}

function HitRow({ hit }: { hit: OmniHit }) {
  const Icon = ICON[hit.category];
  const formatZoned = useZonedDateFormatter();
  return (
    <li>
      <Link
        to={hit.href}
        className={cn("flex items-start gap-3 p-3 transition-colors hover:bg-muted/60")}
      >
        <span className="mt-0.5 rounded-control border bg-background p-1.5">
          <Icon className="h-3.5 w-3.5 text-muted-foreground" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-base font-medium">{hit.title}</div>
          {hit.subtitle && (
            <div className="truncate text-base text-muted-foreground">{hit.subtitle}</div>
          )}
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {hit.meta.channel && (
              <Badge variant="outline" className="h-4 px-1 text-xs capitalize">
                {hit.meta.channel}
              </Badge>
            )}
            {hit.meta.status && (
              <Badge variant="outline" className="h-4 px-1 text-xs capitalize">
                {hit.meta.status}
              </Badge>
            )}
            {hit.meta.priority && (
              <Badge variant="outline" className="h-4 px-1 text-xs capitalize">
                {hit.meta.priority}
              </Badge>
            )}
            {hit.meta.language && (
              <Badge variant="outline" className="h-4 px-1 uppercase text-[11px]">
                {hit.meta.language}
              </Badge>
            )}
            {hit.meta.mimeType && (
              <Badge variant="outline" className="h-4 px-1 text-xs">
                {hit.meta.mimeType}
              </Badge>
            )}
            {hit.extra && <span className="text-xs text-muted-foreground">{hit.extra}</span>}
          </div>
        </div>
        {hit.createdAt && (
          <span className="shrink-0 text-xs text-muted-foreground">
            {formatZoned(new Date(hit.createdAt), { dateStyle: "medium" })}
          </span>
        )}
      </Link>
    </li>
  );
}
