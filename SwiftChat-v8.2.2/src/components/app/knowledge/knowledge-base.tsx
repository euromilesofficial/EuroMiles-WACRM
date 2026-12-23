import { confirmDialog } from "@/components/ui/confirm-dialog-host";
import { useState, useRef, useEffect } from "react";
import ReactMarkdown from "react-markdown";
import {
  Plus,
  Search,
  RefreshCw,
  Trash2,
  Save,
  Upload,
  Sparkles,
  FileText,
  MessageCircleQuestion,
  GraduationCap,
  Tag as TagIcon,
  Loader2,
  Archive,
  Send,
  History,
  Eye,
  X,
  Link as LinkIcon,
  Boxes,
  MoreHorizontal,
  Bold,
  Italic,
  Strikethrough,
  Heading2,
  List,
  ListOrdered,
  Code,
  Quote,
  ChevronLeft,
  ChevronRight,
  BadgeDollarSign,
} from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { syncMarketplaceLiveData } from "@/lib/commerce/marketplace-live.functions";
import { IngestUrlDialog } from "./ingest-url-dialog";
import { CollectionsPanel } from "./collections-panel";
import { ActionBar } from "@/components/app/action-bar";
import { TopbarActions } from "@/components/app/topbar-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ExpandableSearch } from "@/components/ui/expandable-search";
import { FiltersPopover, FilterField } from "@/components/ui/filters-popover";
import { ProPagination } from "@/components/ui/pro-pagination";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  useKbArticles,
  useKbCategories,
  useUpsertKbArticle,
  useDeleteKbArticle,
  useUpsertKbCategory,
  useReindexKbArticle,
  useReindexKbWorkspace,
  useSearchKb,
  useGenerateKbAnswer,
  useKbAnalytics,
  useImportKbFromStorage,
  useKbArticleVersions,
  type KbArticle,
  type KbStatus,
} from "@/hooks/use-kb";
import { supabase } from "@/integrations/supabase/client";
import { htmlToMarkdown, looksLikeHtml } from "@/lib/kb/paste-to-markdown";
// extract is dynamically imported at call time — see line 623.
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";

const STATUS_META: Record<KbStatus, { label: string; className: string }> = {
  draft: { label: "Draft", className: "bg-muted text-muted-foreground" },
  published: {
    label: "Published",
    className: "bg-(--brand-soft) text-emerald-600 dark:text-emerald-400",
  },
  archived: {
    label: "Archived",
    className: "bg-orange-500/10 text-orange-600 dark:text-orange-400",
  },
};

const LIST_PAGE_SIZE = 8;

type MarkdownFormatAction =
  "heading" | "bold" | "italic" | "strike" | "code" | "quote" | "bullet" | "ordered" | "link";

function applyMarkdownFormat(
  text: string,
  selectionStart: number,
  selectionEnd: number,
  action: MarkdownFormatAction,
): { text: string; selectionStart: number; selectionEnd: number } {
  const selected = text.slice(selectionStart, selectionEnd);
  const wrapWith = (open: string, close: string, fallback: string) => {
    const inner = selected || fallback;
    const next = text.slice(0, selectionStart) + open + inner + close + text.slice(selectionEnd);
    return {
      text: next,
      selectionStart: selectionStart + open.length,
      selectionEnd: selectionStart + open.length + inner.length,
    };
  };
  const prefixLines = (prefix: string | ((idx: number) => string), fallback: string) => {
    const raw = selected || fallback;
    const lines = raw.split("\n");
    const formatted = lines
      .map((line, i) => `${typeof prefix === "function" ? prefix(i) : prefix}${line}`)
      .join("\n");
    const needsLeadingNewline = selectionStart > 0 && text[selectionStart - 1] !== "\n" ? "\n" : "";
    const inserted = needsLeadingNewline + formatted;
    return {
      text: text.slice(0, selectionStart) + inserted + text.slice(selectionEnd),
      selectionStart: selectionStart + needsLeadingNewline.length,
      selectionEnd: selectionStart + inserted.length,
    };
  };

  switch (action) {
    case "heading":
      return prefixLines("## ", "Heading");
    case "bold":
      return wrapWith("**", "**", "bold text");
    case "italic":
      return wrapWith("_", "_", "italic text");
    case "strike":
      return wrapWith("~~", "~~", "strikethrough");
    case "code":
      return selected.includes("\n")
        ? wrapWith("```\n", "\n```", "code")
        : wrapWith("`", "`", "code");
    case "quote":
      return prefixLines("> ", "Quote");
    case "bullet":
      return prefixLines("- ", "List item");
    case "ordered":
      return prefixLines((i) => `${i + 1}. `, "List item");
    case "link": {
      const label = selected || "link text";
      const inserted = `[${label}](https://)`;
      return {
        text: text.slice(0, selectionStart) + inserted + text.slice(selectionEnd),
        selectionStart: selectionStart + label.length + 3,
        selectionEnd: selectionStart + inserted.length - 1,
      };
    }
  }
}

export function KnowledgeBase({ workspaceId }: { workspaceId: string }) {
  const { t: tx } = useTranslation("features");
  const [tab, setTab] = useState<"articles" | "collections" | "search" | "analytics">("articles");
  const [statusFilter, setStatusFilter] = useState<KbStatus | "all">("all");
  const [categoryFilter, setCategoryFilter] = useState<string | "all" | "none">("all");
  const [search, setSearch] = useState("");
  const [listPage, setListPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [urlOpen, setUrlOpen] = useState(false);

  const articlesQ = useKbArticles(workspaceId, {
    status: statusFilter === "all" ? undefined : statusFilter,
    categoryId:
      categoryFilter === "all" ? undefined : categoryFilter === "none" ? null : categoryFilter,
    search: search.trim() || undefined,
  });
  const categoriesQ = useKbCategories(workspaceId);
  const reindexWs = useReindexKbWorkspace();
  const upsertArticle = useUpsertKbArticle();
  const qc = useQueryClient();
  const syncLiveFn = useServerFn(syncMarketplaceLiveData);
  const syncLive = useMutation({
    mutationFn: () => syncLiveFn({ data: { workspaceId } }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["kb", "articles", workspaceId] });
      const items = res.sources.reduce((n, s) => n + s.items, 0);
      const failed = res.sources.filter((s) => s.error);
      if (failed.length) {
        toast.warning(
          tx("knowledgeBase.liveSyncPartial", {
            sources: failed.map((s) => `${s.source} (${s.error})`).join(", "),
          }),
        );
      } else {
        toast.success(tx("knowledgeBase.liveSyncDone", { items, products: res.productsUpdated }));
      }
      if (res.newItems.length) {
        toast.info(tx("knowledgeBase.liveSyncNewItems", { names: res.newItems.join(", ") }));
      }
      if (res.indexError) toast.warning(tx("knowledgeBase.liveSyncIndexFailed"));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  useEffect(() => {
    setListPage(1);
  }, [search, statusFilter, categoryFilter, workspaceId]);

  const articles = articlesQ.data ?? [];
  const listTotalPages = Math.max(1, Math.ceil(articles.length / LIST_PAGE_SIZE));
  const safeListPage = Math.min(listPage, listTotalPages);
  const pagedArticles = articles.slice(
    (safeListPage - 1) * LIST_PAGE_SIZE,
    safeListPage * LIST_PAGE_SIZE,
  );
  const selected = articles.find((a) => a.id === selectedId) ?? null;

  const startNew = async () => {
    const row = await upsertArticle.mutateAsync({
      workspaceId,
      title: "Untitled article",
      contentMd: "",
      status: "draft",
    });
    setListPage(1);
    setSelectedId(row.id);
  };

  return (
    <div className="flex h-full flex-col gap-4">
      <TopbarActions>
        <ActionBar
          primary={[
            <Button key="new" size="sm" onClick={startNew} disabled={upsertArticle.isPending}>
              <Plus className="h-4 w-4" />
              {tx("knowledgeBase.newArticle")}
            </Button>,
            <Button
              key="reindex"
              variant="outline"
              size="sm"
              onClick={() => reindexWs.mutate({ workspaceId })}
              disabled={reindexWs.isPending}
            >
              {reindexWs.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              {tx("knowledgeBase.reindex")}
            </Button>,
          ]}
          overflow={[
            <DropdownMenuItem key="url" onClick={() => setUrlOpen(true)}>
              <LinkIcon className="h-4 w-4" />
              URL
            </DropdownMenuItem>,
            <DropdownMenuItem key="import" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" />
              {tx("knowledgeBase.import")}
            </DropdownMenuItem>,
            <DropdownMenuItem
              key="live-sync"
              onClick={() => syncLive.mutate()}
              disabled={syncLive.isPending}
            >
              {syncLive.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <BadgeDollarSign className="h-4 w-4" />
              )}
              {tx("knowledgeBase.liveSync")}
            </DropdownMenuItem>,
          ]}
        />
      </TopbarActions>

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="flex-1 min-h-0">
        <TabsList>
          <TabsTrigger value="articles">{tx("knowledgeBase.articles")}</TabsTrigger>
          <TabsTrigger value="collections">
            <Boxes className="h-3.5 w-3.5" /> {tx("knowledgeBase.collections")}
          </TabsTrigger>
          <TabsTrigger value="search">{tx("knowledgeBase.aiSearch")}</TabsTrigger>
          <TabsTrigger value="analytics">{tx("knowledgeBase.analytics")}</TabsTrigger>
        </TabsList>

        <TabsContent value="articles" className="flex-1 min-h-0 mt-4">
          <div className="grid grid-cols-1 md:grid-cols-[320px_minmax(0,1fr)] gap-4 h-full min-h-0 min-w-0">
            {/* Article list */}
            <Card className="flex flex-col min-h-0 overflow-hidden">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--hairline)] bg-muted/30 p-3">
                <span className="shrink-0 text-xs font-medium text-muted-foreground tabular-nums">
                  {articles.length.toLocaleString()}
                </span>
                <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
                  <ExpandableSearch
                    value={search}
                    onChange={setSearch}
                    placeholder={tx("knowledgeBase.filterArticles")}
                    className="[&:has(input)]:min-w-0 [&:has(input)]:flex-1 [&:has(input)]:w-auto"
                  />
                  <FiltersPopover
                    count={(statusFilter !== "all" ? 1 : 0) + (categoryFilter !== "all" ? 1 : 0)}
                    onClear={() => {
                      setStatusFilter("all");
                      setCategoryFilter("all");
                    }}
                    label={tx("knowledgeBase.filters", { defaultValue: "Filters" })}
                    clearLabel={tx("knowledgeBase.clearFilters", { defaultValue: "Clear filters" })}
                    className="w-72"
                  >
                    <FilterField label={tx("knowledgeBase.status")}>
                      <Select
                        value={statusFilter}
                        onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder={tx("knowledgeBase.status")} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">{tx("knowledgeBase.allStatuses")}</SelectItem>
                          <SelectItem value="draft">{tx("knowledgeBase.draft")}</SelectItem>
                          <SelectItem value="published">{tx("knowledgeBase.published")}</SelectItem>
                          <SelectItem value="archived">{tx("knowledgeBase.archived")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </FilterField>
                    <FilterField label={tx("knowledgeBase.category")}>
                      <Select
                        value={categoryFilter}
                        onValueChange={(v) => setCategoryFilter(v as typeof categoryFilter)}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder={tx("knowledgeBase.category")} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">{tx("knowledgeBase.allCategories")}</SelectItem>
                          <SelectItem value="none">{tx("knowledgeBase.uncategorized")}</SelectItem>
                          {(categoriesQ.data ?? []).map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FilterField>
                  </FiltersPopover>
                </div>
              </div>
              <ScrollArea className="flex-1">
                <div className="p-2 space-y-1">
                  {articlesQ.isLoading && (
                    <div className="p-6 text-center text-base text-muted-foreground">
                      <Loader2 className="mx-auto h-4 w-4 animate-spin" />
                    </div>
                  )}
                  {!articlesQ.isLoading && articles.length === 0 && (
                    <div className="p-6 text-center text-base text-muted-foreground">
                      {tx("knowledgeBase.noArticlesYetCreateOne")}
                    </div>
                  )}
                  {pagedArticles.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setSelectedId(a.id)}
                      className={cn(
                        "w-full text-left rounded-control px-3 py-2 transition-all",
                        "hover:bg-muted/60",
                        selectedId === a.id && "bg-[var(--bg-row-active)]",
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-medium text-base line-clamp-1">{a.title}</span>
                        {a.is_faq && (
                          <MessageCircleQuestion className="h-3.5 w-3.5 shrink-0 text-primary" />
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <Badge
                          variant="outline"
                          className={cn("text-xs h-4 px-1", STATUS_META[a.status].className)}
                        >
                          {STATUS_META[a.status].label}
                        </Badge>
                        {a.needs_reindex && (
                          <span className="text-xs text-orange-500">
                            {tx("knowledgeBase.reindexPending")}
                          </span>
                        )}
                        <span className="text-xs text-muted-foreground ml-auto">v{a.version}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </ScrollArea>
              {articles.length > LIST_PAGE_SIZE && (
                <div className="flex items-center justify-between gap-2 border-t border-[var(--hairline)] px-3 py-2">
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {(safeListPage - 1) * LIST_PAGE_SIZE + 1}–
                    {Math.min(safeListPage * LIST_PAGE_SIZE, articles.length)} / {articles.length}
                  </span>
                  <nav aria-label="Articles pagination" className="flex items-center gap-1">
                    <button
                      type="button"
                      className="atlas-page-btn h-7 min-w-7 px-1.5"
                      disabled={safeListPage <= 1}
                      onClick={() => setListPage((p) => Math.max(1, p - 1))}
                      aria-label="Previous articles page"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <span className="px-1.5 text-xs font-medium text-muted-foreground tabular-nums">
                      {safeListPage} / {listTotalPages}
                    </span>
                    <button
                      type="button"
                      className="atlas-page-btn h-7 min-w-7 px-1.5"
                      disabled={safeListPage >= listTotalPages}
                      onClick={() => setListPage((p) => Math.min(listTotalPages, p + 1))}
                      aria-label="Next articles page"
                    >
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </nav>
                </div>
              )}
            </Card>

            {/* Editor */}
            <div className="min-h-0">
              {selected ? (
                <ArticleEditor
                  key={selected.id}
                  article={selected}
                  workspaceId={workspaceId}
                  categories={categoriesQ.data ?? []}
                  onDelete={() => setSelectedId(null)}
                  onCreateCategory={async (name) => {
                    // handled inline in editor
                    void name;
                  }}
                />
              ) : (
                <Card className="flex h-full items-center justify-center p-12">
                  <div className="text-center space-y-3">
                    <FileText className="h-10 w-10 mx-auto text-muted-foreground" />
                    <div>
                      <p className="font-medium">{tx("knowledgeBase.selectAnArticle")}</p>
                      <p className="text-base text-muted-foreground">
                        {tx("knowledgeBase.orCreateANewOne")}
                      </p>
                    </div>
                  </div>
                </Card>
              )}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="collections" className="flex-1 min-h-0 mt-4">
          <CollectionsPanel workspaceId={workspaceId} />
        </TabsContent>

        <TabsContent value="search" className="mt-4">
          <KbSearchPanel workspaceId={workspaceId} />
        </TabsContent>

        <TabsContent value="analytics" className="mt-4">
          <KbAnalyticsPanel workspaceId={workspaceId} />
        </TabsContent>
      </Tabs>

      {importOpen && (
        <ImportDialog
          workspaceId={workspaceId}
          categories={(categoriesQ.data ?? []).map((c) => ({ id: c.id, name: c.name }))}
          onClose={() => setImportOpen(false)}
        />
      )}

      <IngestUrlDialog workspaceId={workspaceId} open={urlOpen} onOpenChange={setUrlOpen} />
    </div>
  );
}

/* -------------------------- Article Editor -------------------------- */

function ArticleEditor({
  article,
  workspaceId,
  categories,
  onDelete,
}: {
  article: KbArticle;
  workspaceId: string;
  categories: { id: string; name: string; slug: string; description?: string | null }[];
  onDelete: () => void;
  onCreateCategory: (name: string) => Promise<void>;
}) {
  const { t: tx } = useTranslation("features");
  const upsert = useUpsertKbArticle();
  const del = useDeleteKbArticle(workspaceId);
  const reindex = useReindexKbArticle();
  const upsertCat = useUpsertKbCategory();

  const [title, setTitle] = useState(article.title);
  const [summary, setSummary] = useState(article.summary ?? "");
  const [contentMd, setContentMd] = useState(article.content_md);
  const [categoryId, setCategoryId] = useState<string | null>(article.category_id);
  const [tags, setTags] = useState<string[]>(article.tags);
  const [tagDraft, setTagDraft] = useState("");
  const [isFaq, setIsFaq] = useState(article.is_faq);
  const [faqQuestion, setFaqQuestion] = useState(article.faq_question ?? "");
  const [isTraining, setIsTraining] = useState(article.is_training);
  const [status, setStatus] = useState<KbStatus>(article.status);
  const [preview, setPreview] = useState(false);
  const [showVersions, setShowVersions] = useState(false);
  const contentRef = useRef<HTMLTextAreaElement>(null);

  const formatMarkdown = (action: MarkdownFormatAction) => {
    const el = contentRef.current;
    const start = el ? el.selectionStart : contentMd.length;
    const end = el ? el.selectionEnd : contentMd.length;
    const next = applyMarkdownFormat(contentMd, start, end, action);
    setContentMd(next.text);
    requestAnimationFrame(() => {
      const node = contentRef.current;
      if (!node) return;
      node.focus();
      node.setSelectionRange(next.selectionStart, next.selectionEnd);
    });
  };

  useEffect(() => {
    setTitle(article.title);
    setSummary(article.summary ?? "");
    setContentMd(article.content_md);
    setCategoryId(article.category_id);
    setTags(article.tags);
    setIsFaq(article.is_faq);
    setFaqQuestion(article.faq_question ?? "");
    setIsTraining(article.is_training);
    setStatus(article.status);
  }, [article.id]);

  const dirty =
    title !== article.title ||
    (summary || "") !== (article.summary ?? "") ||
    contentMd !== article.content_md ||
    categoryId !== article.category_id ||
    JSON.stringify(tags) !== JSON.stringify(article.tags) ||
    isFaq !== article.is_faq ||
    (faqQuestion || "") !== (article.faq_question ?? "") ||
    isTraining !== article.is_training ||
    status !== article.status;

  const save = async (targetStatus?: KbStatus) => {
    await upsert.mutateAsync({
      id: article.id,
      workspaceId,
      title: title.trim() || "Untitled",
      summary: summary.trim() || null,
      contentMd,
      status: targetStatus ?? status,
      categoryId,
      tags,
      isFaq,
      faqQuestion: isFaq ? faqQuestion.trim() || null : null,
      isTraining,
    });
    if (targetStatus) setStatus(targetStatus);
  };

  const addTag = () => {
    const t = tagDraft.trim().toLowerCase();
    if (!t) return;
    if (!tags.includes(t)) setTags([...tags, t]);
    setTagDraft("");
  };

  // In-app dialog instead of window.prompt, which some embedded browsers block.
  const [catDialogOpen, setCatDialogOpen] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const createCategory = async () => {
    const name = newCatName.trim();
    if (!name) return;
    const row = await upsertCat.mutateAsync({ workspaceId, name });
    setCategoryId(row.id);
    setNewCatName("");
    setCatDialogOpen(false);
  };

  return (
    <Card className="flex flex-col h-full min-h-0 overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b p-3 bg-muted/30">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <Badge variant="outline" className={`shrink-0 ${STATUS_META[article.status].className}`}>
            {STATUS_META[article.status].label}
          </Badge>
          <span className="text-xs text-muted-foreground">
            {tx("articleEditor.vUpdated", { version: article.version })}{" "}
            {new Date(article.updated_at).toLocaleString()}
          </span>
          {article.needs_reindex && (
            <Badge
              variant="outline"
              className="shrink-0 text-xs bg-orange-500/10 text-orange-600 dark:text-orange-400"
            >
              {tx("articleEditor.reindexPending")}
            </Badge>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-1.5 min-w-0">
          {/* Primary actions stay visible; everything else lives in the menu. */}
          {/* A published article keeps its status when saved, so the label says it
              updates the live article rather than implying a draft copy. */}
          <Button
            size="sm"
            variant="outline"
            onClick={() => save()}
            disabled={!dirty || upsert.isPending}
            title={
              status === "published"
                ? "Updates the live article. It stays published."
                : "Saves your changes without publishing."
            }
          >
            <Save className="mr-1.5 h-3.5 w-3.5" />
            {status === "published" ? "Save changes" : "Save draft"}
          </Button>
          {status !== "published" ? (
            <Button size="sm" onClick={() => save("published")} disabled={upsert.isPending}>
              <Send className="mr-1.5 h-3.5 w-3.5" />
              {tx("articleEditor.publish")}
            </Button>
          ) : (
            <Button
              size="sm"
              variant="outline"
              className="rounded-full"
              onClick={() => save("archived")}
              disabled={upsert.isPending}
            >
              <Archive className="mr-1.5 h-3.5 w-3.5" />
              {tx("articleEditor.archive")}
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="iconSM"
                variant="ghost"
                className="rounded-full"
                aria-label={tx("articleEditor.moreActions")}
              >
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem onSelect={() => setPreview((v) => !v)}>
                <Eye className="mr-2 h-3.5 w-3.5" />
                {preview ? "Edit" : "Preview"}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setShowVersions(true)}>
                <History className="mr-2 h-3.5 w-3.5" />
                {tx("articleEditor.history")}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={reindex.isPending}
                onSelect={() => reindex.mutate(article.id)}
              >
                {reindex.isPending ? (
                  <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="mr-2 h-3.5 w-3.5" />
                )}
                {tx("articleEditor.reindex")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onSelect={async () => {
                  if (await confirmDialog(`Delete "${article.title}"? This cannot be undone.`)) {
                    del.mutate(article.id, { onSuccess: onDelete });
                  }
                }}
              >
                <Trash2 className="mr-2 h-3.5 w-3.5" />
                {tx("articleEditor.delete")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Body */}
      <ScrollArea className="flex-1">
        <div className="w-full p-5 space-y-4">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={tx("articleEditor.articleTitle")}
            className="h-11 px-3 text-lg font-semibold"
          />
          <Textarea
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder={tx("articleEditor.oneLineSummaryShownIn")}
            rows={2}
            className="resize-none"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
            <div className="space-y-1.5">
              <Label className="text-xs">{tx("articleEditor.category")}</Label>
              <div className="flex items-center gap-2">
                <Select
                  value={categoryId ?? "none"}
                  onValueChange={(v) => setCategoryId(v === "none" ? null : v)}
                >
                  <SelectTrigger className="flex-1 min-w-0">
                    <SelectValue placeholder={tx("articleEditor.uncategorized")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{tx("articleEditor.uncategorized")}</SelectItem>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-10 w-10 shrink-0 rounded-[8px]"
                  aria-label={tx("articleEditor.newCategory")}
                  onClick={() => setCatDialogOpen(true)}
                >
                  <Plus className="h-4 w-4" />
                </Button>
                <Dialog open={catDialogOpen} onOpenChange={setCatDialogOpen}>
                  <DialogContent className="sm:max-w-sm">
                    <DialogHeader>
                      <DialogTitle>{tx("articleEditor.newCategory")}</DialogTitle>
                      <DialogDescription>
                        {tx("articleEditor.giveTheCategoryAShort")}
                      </DialogDescription>
                    </DialogHeader>
                    <Input
                      autoFocus
                      value={newCatName}
                      placeholder={tx("articleEditor.eGShippingReturns")}
                      onChange={(e) => setNewCatName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void createCategory();
                        }
                      }}
                    />
                    <DialogFooter>
                      <Button variant="outline" onClick={() => setCatDialogOpen(false)}>
                        {tx("articleEditor.cancel")}
                      </Button>
                      <Button
                        onClick={() => void createCategory()}
                        disabled={!newCatName.trim() || upsertCat.isPending}
                      >
                        {upsertCat.isPending && (
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        )}
                        {tx("articleEditor.create")}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">{tx("articleEditor.tags")}</Label>
              <div className="pro-input flex min-h-10 flex-wrap items-center gap-1.5 rounded-[8px] px-3 py-1.5">
                {tags.map((t) => (
                  <Badge key={t} variant="secondary" className="gap-1">
                    <TagIcon className="h-3 w-3" />
                    {t}
                    <button
                      type="button"
                      onClick={() => setTags(tags.filter((x) => x !== t))}
                      className="hover:text-destructive"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
                <input
                  value={tagDraft}
                  onChange={(e) => setTagDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") {
                      e.preventDefault();
                      addTag();
                    }
                    if (e.key === "Backspace" && !tagDraft && tags.length) {
                      setTags(tags.slice(0, -1));
                    }
                  }}
                  placeholder={tx("articleEditor.addTag")}
                  className="flex-1 min-w-[80px] bg-transparent text-base outline-none"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex items-center justify-between gap-3 rounded-control border p-3">
              <div className="flex items-center gap-2">
                <MessageCircleQuestion className="h-4 w-4 text-primary" />
                <div>
                  <div className="text-base font-semibold">{tx("articleEditor.markAsFaq")}</div>
                  <div className="text-xs text-muted-foreground">
                    {tx("articleEditor.showInTheFaqList")}
                  </div>
                </div>
              </div>
              <Switch checked={isFaq} onCheckedChange={setIsFaq} />
            </label>
            <label className="flex items-center justify-between gap-3 rounded-control border p-3">
              <div className="flex items-center gap-2">
                <GraduationCap className="h-4 w-4 text-primary" />
                <div>
                  <div className="text-base font-semibold">
                    {tx("articleEditor.aiTrainingDocument")}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {tx("articleEditor.prioritizeForReplyGrounding")}
                  </div>
                </div>
              </div>
              <Switch checked={isTraining} onCheckedChange={setIsTraining} />
            </label>
          </div>

          {isFaq && (
            <div className="space-y-1.5">
              <Label className="text-xs">{tx("articleEditor.faqQuestion")}</Label>
              <Input
                value={faqQuestion}
                onChange={(e) => setFaqQuestion(e.target.value)}
                placeholder={tx("articleEditor.eGHowDoI")}
              />
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-xs">{tx("articleEditor.contentMarkdown")}</Label>
              <span className="text-xs text-muted-foreground tabular-nums">
                {contentMd.length.toLocaleString()} {tx("articleEditor.chars")} ·{" "}
                {Math.ceil(contentMd.length / 4).toLocaleString()} {tx("articleEditor.tokens")}
              </span>
            </div>
            <div className="pro-input overflow-hidden rounded-[12px]">
              <div
                role="toolbar"
                aria-label="Rich editor toolbar"
                className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] bg-[var(--bg-layer-2)]/60 px-2.5 py-1.5"
              >
                <div className="flex flex-wrap items-center gap-0.5">
                  {(
                    [
                      { key: "heading", icon: Heading2, label: "Heading" },
                      { key: "bold", icon: Bold, label: "Bold" },
                      { key: "italic", icon: Italic, label: "Italic" },
                      { key: "strike", icon: Strikethrough, label: "Strikethrough" },
                      { key: "code", icon: Code, label: "Code" },
                      { key: "quote", icon: Quote, label: "Quote" },
                      { key: "bullet", icon: List, label: "Bulleted list" },
                      { key: "ordered", icon: ListOrdered, label: "Numbered list" },
                      { key: "link", icon: LinkIcon, label: "Link" },
                    ] as const
                  ).map(({ key, icon: Icon, label }) => (
                    <button
                      key={key}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => formatMarkdown(key)}
                      disabled={preview}
                      title={label}
                      aria-label={label}
                      className="flex h-7 w-7 items-center justify-center rounded-[6px] text-muted-foreground pro-control hover:bg-[var(--bg-row-hover)] hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setPreview((v) => !v)}
                  aria-pressed={preview}
                  className={cn(
                    "inline-flex h-7 items-center gap-1.5 rounded-[6px] px-2.5 text-xs font-medium pro-control",
                    preview
                      ? "bg-[var(--brand-soft)] text-primary"
                      : "text-muted-foreground hover:bg-[var(--bg-row-hover)] hover:text-foreground",
                  )}
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{preview ? "Edit" : "Preview"}</span>
                </button>
              </div>
              {preview ? (
                // Preview scrolls inside its own box and wraps long lines, so nothing
                // is clipped by the card when the content is long or unbroken.
                // The project has no typography plugin, so spacing is set on each element here.
                <div className="max-w-none p-4 min-h-[320px] max-h-[60vh] overflow-y-auto overflow-x-hidden text-base leading-relaxed [overflow-wrap:anywhere] [&_p]:my-3 [&_h1]:mt-5 [&_h1]:mb-3 [&_h1]:text-xl [&_h1]:font-semibold [&_h2]:mt-5 [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-semibold [&_h3]:mt-4 [&_h3]:mb-2 [&_h3]:text-base [&_h3]:font-semibold [&_h4]:mt-3 [&_h4]:mb-1 [&_h4]:font-semibold [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-1 [&_strong]:font-semibold [&_a]:text-primary [&_a]:underline [&_blockquote]:my-3 [&_blockquote]:border-l-4 [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground [&_hr]:my-4 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:font-mono [&_code]:text-xs [&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded [&_pre]:bg-muted [&_pre]:p-3 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_table]:my-3 [&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:px-2 [&_th]:py-1 [&_th]:text-left [&_td]:border [&_td]:px-2 [&_td]:py-1">
                  <ReactMarkdown>{contentMd || "*Nothing to preview yet.*"}</ReactMarkdown>
                </div>
              ) : (
                <Textarea
                  ref={contentRef}
                  value={contentMd}
                  onChange={(e) => setContentMd(e.target.value)}
                  onPaste={(e) => {
                    // Rich text (from a web page or doc) arrives as HTML. Convert it to
                    // Markdown and insert at the cursor. Plain text falls through as-is.
                    // Rich HTML clipboard, or plain text that is itself HTML source
                    // (e.g. copied from a code view) — both get converted.
                    const rich = e.clipboardData.getData("text/html");
                    const plain = e.clipboardData.getData("text/plain");
                    const source = rich || (looksLikeHtml(plain) ? plain : "");
                    if (!source) return;
                    e.preventDefault();
                    const md = htmlToMarkdown(source);
                    const el = e.currentTarget;
                    const start = el.selectionStart;
                    const end = el.selectionEnd;
                    const next = contentMd.slice(0, start) + md + contentMd.slice(end);
                    setContentMd(next);
                    requestAnimationFrame(() => {
                      el.focus();
                      el.setSelectionRange(start + md.length, start + md.length);
                    });
                  }}
                  placeholder={tx("articleEditor.writeInMarkdownHeadingsLists")}
                  rows={16}
                  className="min-h-[320px] resize-y border-0 bg-transparent px-3.5 py-3 font-mono text-base shadow-none focus-visible:ring-0"
                />
              )}
            </div>
          </div>
        </div>
      </ScrollArea>

      {showVersions && (
        <VersionHistoryDialog
          articleId={article.id}
          onClose={() => setShowVersions(false)}
          onRestore={(v) => {
            setTitle(v.title);
            setSummary(v.summary ?? "");
            setContentMd(v.content_md);
            setShowVersions(false);
            toast.message(tx("articleEditor.toastVersionLoadedSaveToKeep"));
          }}
        />
      )}
    </Card>
  );
}

/* -------------------------- Version history -------------------------- */

function VersionHistoryDialog({
  articleId,
  onClose,
  onRestore,
}: {
  articleId: string;
  onClose: () => void;
  onRestore: (v: { title: string; summary: string | null; content_md: string }) => void;
}) {
  const { t: tx } = useTranslation("features");
  const q = useKbArticleVersions(articleId);
  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{tx("versionHistoryDialog.versionHistory")}</DialogTitle>
          <DialogDescription>
            {tx("versionHistoryDialog.olderSnapshotsOfThisArticle")}
          </DialogDescription>
        </DialogHeader>
        <ScrollArea className="max-h-[60vh]">
          <div className="space-y-2">
            {q.isLoading && (
              <div className="text-base text-muted-foreground">
                {tx("versionHistoryDialog.loading")}
              </div>
            )}
            {(q.data ?? []).map((v) => (
              <div
                key={v.id}
                className="flex items-start justify-between gap-3 rounded-control border p-3"
              >
                <div className="min-w-0">
                  <div className="text-base font-semibold">
                    v{v.version} · {v.title}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {new Date(v.created_at).toLocaleString()}
                  </div>
                  {v.note && (
                    <div className="text-xs text-muted-foreground mt-1">Note: {v.note}</div>
                  )}
                </div>
                <Button size="sm" variant="outline" onClick={() => onRestore(v)}>
                  {tx("versionHistoryDialog.load")}
                </Button>
              </div>
            ))}
            {q.data && q.data.length === 0 && (
              <div className="text-base text-muted-foreground py-6 text-center">
                {tx("versionHistoryDialog.noOlderVersionsYet")}
              </div>
            )}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

/* -------------------------- Import dialog -------------------------- */

function ImportDialog({
  workspaceId,
  categories,
  onClose,
}: {
  workspaceId: string;
  categories: { id: string; name: string }[];
  onClose: () => void;
}) {
  const { t: tx } = useTranslation("features");
  const importMut = useImportKbFromStorage();
  const [busy, setBusy] = useState(false);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [progress, setProgress] = useState<string>("");
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFiles = async (files: FileList) => {
    setBusy(true);
    try {
      for (const file of Array.from(files)) {
        setProgress(`Extracting ${file.name}`);
        const { extractText } = await import("@/lib/kb/extract");
        const { text, sourceType } = await extractText(file);
        if (!text || text.length < 20) {
          toast.error(`No readable text found in ${file.name}`);
          continue;
        }
        setProgress(`Uploading ${file.name}`);
        const path = `${workspaceId}/${Date.now()}-${file.name.replace(/[^\w.-]+/g, "_")}`;
        const { error: upErr } = await supabase.storage.from("kb-sources").upload(path, file, {
          contentType: file.type || undefined,
          upsert: false,
        });
        if (upErr) throw new Error(upErr.message);
        setProgress(`Importing ${file.name}`);
        await importMut.mutateAsync({
          workspaceId,
          storagePath: path,
          filename: file.name,
          categoryId,
          extractedText: text,
          sourceType,
        });
      }
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
      setProgress("");
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o && !busy) onClose();
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{tx("importDialog.importDocuments")}</DialogTitle>
          <DialogDescription>{tx("importDialog.uploadPdfDocxOrMarkdown")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label className="text-xs">{tx("importDialog.category")}</Label>
            <Select
              value={categoryId ?? "none"}
              onValueChange={(v) => setCategoryId(v === "none" ? null : v)}
            >
              <SelectTrigger>
                <SelectValue placeholder={tx("importDialog.uncategorized")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{tx("importDialog.uncategorized")}</SelectItem>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer.files?.length && !busy) handleFiles(e.dataTransfer.files);
            }}
            onClick={() => inputRef.current?.click()}
            className={cn(
              "rounded-control border-2 border-dashed p-8 text-center cursor-pointer transition-colors",
              busy ? "opacity-50 pointer-events-none" : "hover:border-primary/60 hover:bg-muted/40",
            )}
          >
            <Upload className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
            <p className="text-base font-semibold">{tx("importDialog.dropFilesHereOrClick")}</p>
            <p className="text-xs text-muted-foreground">{tx("importDialog.pdfDocxMdTxt")}</p>
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,.docx,.md,.markdown,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/markdown,text/plain"
              multiple
              className="hidden"
              onChange={(e) => e.target.files && handleFiles(e.target.files)}
            />
          </div>

          {busy && (
            <div className="flex items-center gap-2 text-base text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> {progress || "Working"}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {tx("importDialog.close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* -------------------------- Search / AI Answer -------------------------- */

function KbSearchPanel({ workspaceId }: { workspaceId: string }) {
  const { t: tx } = useTranslation("features");
  const [q, setQ] = useState("");
  const search = useSearchKb();
  const answer = useGenerateKbAnswer();

  const run = () => {
    const query = q.trim();
    if (!query) return;
    search.mutate({ workspaceId, query });
    answer.mutate({ workspaceId, question: query });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_1fr] gap-4">
      <Card className="p-4 space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          <h3 className="font-medium">{tx("kbSearchPanel.aiAnswer")}</h3>
        </div>
        <div className="flex gap-2">
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") run();
            }}
            placeholder={tx("kbSearchPanel.askAnyQuestionYourCustomers")}
          />
          <Button onClick={run} disabled={search.isPending || answer.isPending}>
            {search.isPending || answer.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              "Ask"
            )}
          </Button>
        </div>
        <div className="layer-2 p-4 min-h-[220px]">
          {answer.data ? (
            <div className="prose prose-sm dark:prose-invert max-w-none">
              <ReactMarkdown>{answer.data.answer}</ReactMarkdown>
              {answer.data.sources.length > 0 && (
                <>
                  <hr />
                  <p className="text-muted-foreground uppercase text-[11px]">
                    {tx("kbSearchPanel.groundedIn")}
                  </p>
                  <ul className="text-xs">
                    {answer.data.sources.slice(0, 5).map((s, i) => (
                      <li key={s.chunk_id}>
                        [{i + 1}] {s.title} — {(s.similarity * 100).toFixed(0)}%
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          ) : (
            <div className="text-base text-muted-foreground">
              {tx("kbSearchPanel.askAQuestionToPreview")}
            </div>
          )}
        </div>
      </Card>

      <Card className="p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Search className="h-4 w-4 text-primary" />
          <h3 className="font-medium">{tx("kbSearchPanel.semanticSearchResults")}</h3>
        </div>
        <ScrollArea className="h-[380px] pr-2">
          <div className="space-y-2">
            {search.data?.length ? (
              search.data.map((h, i) => (
                <div key={h.chunk_id} className="layer-2 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-base">
                      {i + 1}. {h.title}
                    </span>
                    <Badge variant="outline" className="text-xs">
                      {(h.similarity * 100).toFixed(0)}%
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-3 mt-1">{h.content}</p>
                </div>
              ))
            ) : (
              <div className="text-base text-muted-foreground text-center py-8">
                {search.isPending ? "Searching" : "No results yet."}
              </div>
            )}
          </div>
        </ScrollArea>
      </Card>
    </div>
  );
}

/* -------------------------- Analytics -------------------------- */

function KbAnalyticsPanel({ workspaceId }: { workspaceId: string }) {
  const { t: tx } = useTranslation("features");
  const q = useKbAnalytics(workspaceId);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);
  const totals = q.data?.totals;
  const top = q.data?.top ?? [];
  const totalPages = Math.max(1, Math.ceil(top.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedTop = top.slice((safePage - 1) * pageSize, safePage * pageSize);

  const stat = (label: string, value: number) => (
    <Card className="p-4">
      <div className="text-muted-foreground uppercase text-[11px]">{label}</div>
      <div className="text-2xl font-semibold mt-1">{value.toLocaleString()}</div>
    </Card>
  );
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {stat("Articles", totals?.articles ?? 0)}
        {stat("Views", totals?.views ?? 0)}
        {stat("Helpful", totals?.helpful ?? 0)}
        {stat("Unhelpful", totals?.unhelpful ?? 0)}
        {stat("AI grounding", totals?.aiUses ?? 0)}
      </div>
      <Card className="p-4">
        <h3 className="font-medium mb-3">{tx("kbAnalyticsPanel.topArticles")}</h3>
        <div className="space-y-2">
          {top.length === 0 && (
            <div className="text-base text-muted-foreground py-6 text-center">
              {tx("kbAnalyticsPanel.noArticleActivityYet")}
            </div>
          )}
          {pagedTop.map((a) => (
            <div key={a.id} className="flex items-center gap-3 rounded-control border p-2.5">
              <div className="min-w-0 flex-1">
                <div className="text-base font-medium truncate">{a.title}</div>
                <div className="text-xs text-muted-foreground">
                  {tx("kbAnalyticsPanel.viewsHelpfulAiUses", {
                    view_count: a.view_count,
                    helpful_count: a.helpful_count,
                    ai_use_count: a.ai_use_count,
                  })}
                </div>
              </div>
              <Badge variant="outline" className={STATUS_META[a.status].className}>
                {STATUS_META[a.status].label}
              </Badge>
            </div>
          ))}
        </div>
        {top.length > 0 && (
          <ProPagination
            page={safePage}
            pageSize={pageSize}
            total={top.length}
            onPage={setPage}
            onPageSize={(size) => {
              setPageSize(size);
              setPage(1);
            }}
            pageSizes={[8, 15, 25]}
            itemLabel="articles"
            className="mt-4 border-t border-[var(--hairline)] pt-4"
          />
        )}
      </Card>
    </div>
  );
}
