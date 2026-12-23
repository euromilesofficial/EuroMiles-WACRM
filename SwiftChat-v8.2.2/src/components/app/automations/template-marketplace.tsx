import * as React from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  listTemplates,
  toggleFavorite,
  cloneTemplateToWorkflow,
  cloneTemplate,
  importTemplate,
  ensureShareSlug,
  deleteTemplate,
  setFeatured,
  upsertTemplate,
} from "@/lib/workflows/marketplace.functions";
import {
  Star,
  Sparkles,
  Upload,
  Download,
  Share2,
  Copy,
  Play,
  Trash2,
  Plus,
  Clock,
  ShieldCheck,
  Workflow as WorkflowIcon,
} from "lucide-react";
import { toast } from "sonner";
import { SelectMenu } from "@/components/ui/select-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { EmptyState } from "@/shared/components/empty-state";
import { SearchBox } from "@/shared/components/search-box";
import { Badge } from "@/components/ui/badge";
import { useTranslation } from "react-i18next";

const CATEGORIES = [
  "All",
  "Sales",
  "Support",
  "Marketing",
  "Customer Success",
  "HR",
  "Internal Automation",
  "Lead Qualification",
  "AI",
  "WhatsApp",
  "CRM",
] as const;

type Template = {
  id: string;
  workspace_id: string | null;
  owner_user_id: string | null;
  name: string;
  description: string | null;
  category: string;
  icon: string;
  tags: string[];
  is_featured: boolean;
  is_public_in_workspace: boolean;
  share_slug: string | null;
  usage_count: number;
  forked_from_template_id: string | null;
  created_at: string;
  updated_at: string;
  is_favorite: boolean;
};

type View = "all" | "featured" | "favorites" | "recent" | "mine";

export function TemplateMarketplace() {
  const { t: tx } = useTranslation("automations");
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [category, setCategory] = React.useState<(typeof CATEGORIES)[number]>("All");
  const [search, setSearch] = React.useState("");
  const [view, setView] = React.useState<View>("all");
  const [userId, setUserId] = React.useState<string | null>(null);
  const [isAdmin, setIsAdmin] = React.useState(false);
  const [editing, setEditing] = React.useState<Template | null>(null);

  React.useEffect(() => {
    let mounted = true;
    supabase.auth.getUser().then(async ({ data }) => {
      if (!mounted || !data.user) return;
      setUserId(data.user.id);
      const { data: m } = await supabase
        .from("workspace_members")
        .select("role")
        .eq("user_id", data.user.id)
        .limit(1)
        .maybeSingle();
      if (mounted) setIsAdmin(!!m && ["owner", "admin"].includes(m.role));
    });
    return () => {
      mounted = false;
    };
  }, []);

  const listFn = useServerFn(listTemplates);
  const { data, isLoading } = useQuery({
    queryKey: ["wf-templates"],
    queryFn: () => listFn(),
  });

  // realtime
  React.useEffect(() => {
    const ch = supabase
      .channel("wf-marketplace")
      .on("postgres_changes", { event: "*", schema: "public", table: "workflow_templates" }, () =>
        qc.invalidateQueries({ queryKey: ["wf-templates"] }),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "workflow_template_favorites" },
        () => qc.invalidateQueries({ queryKey: ["wf-templates"] }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [qc]);

  const templates = React.useMemo(() => (data?.templates ?? []) as Template[], [data?.templates]);
  const recentIds = React.useMemo(
    () => new Set(data?.recentlyUsedIds ?? []),
    [data?.recentlyUsedIds],
  );

  const filtered = React.useMemo(() => {
    let list = templates;
    if (category !== "All") list = list.filter((t) => t.category === category);
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          (t.description ?? "").toLowerCase().includes(q) ||
          t.tags.some((tag) => tag.toLowerCase().includes(q)),
      );
    }
    if (view === "featured") list = list.filter((t) => t.is_featured);
    if (view === "favorites") list = list.filter((t) => t.is_favorite);
    if (view === "recent") list = list.filter((t) => recentIds.has(t.id));
    if (view === "mine") list = list.filter((t) => t.owner_user_id === userId);
    return list;
  }, [templates, category, search, view, recentIds, userId]);

  const featured = templates.filter((t) => t.is_featured).slice(0, 6);

  const favFn = useServerFn(toggleFavorite);
  const favMut = useMutation({
    mutationFn: (v: { templateId: string; favorite: boolean }) => favFn({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["wf-templates"] }),
  });

  const cloneToWfFn = useServerFn(cloneTemplateToWorkflow);
  const useMut = useMutation({
    mutationFn: (templateId: string) => cloneToWfFn({ data: { templateId } }),
    onSuccess: (res) => {
      toast.success(tx("templateMarketplace.toastWorkflowCreatedFromTemplate"));
      navigate({ to: "/automations/$workflowId", params: { workflowId: res.automationId } });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const cloneFn = useServerFn(cloneTemplate);
  const cloneMut = useMutation({
    mutationFn: (templateId: string) => cloneFn({ data: { templateId } }),
    onSuccess: () => {
      toast.success(tx("templateMarketplace.toastTemplateClonedToYourWorkspace"));
      qc.invalidateQueries({ queryKey: ["wf-templates"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const shareFn = useServerFn(ensureShareSlug);
  const shareMut = useMutation({
    mutationFn: (id: string) => shareFn({ data: { id } }),
    onSuccess: async ({ slug }) => {
      const url = `${window.location.origin}/templates/${slug}`;
      try {
        await navigator.clipboard.writeText(url);
        toast.success(tx("templateMarketplace.toastShareLinkCopiedToClipboard"));
      } catch {
        toast.success(`Share link: ${url}`);
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteFn = useServerFn(deleteTemplate);
  const delMut = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { id } }),
    onSuccess: () => {
      toast.success(tx("templateMarketplace.toastTemplateDeleted"));
      qc.invalidateQueries({ queryKey: ["wf-templates"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const featFn = useServerFn(setFeatured);
  const featMut = useMutation({
    mutationFn: (v: { id: string; featured: boolean }) => featFn({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["wf-templates"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const importFn = useServerFn(importTemplate);
  const importMut = useMutation({
    mutationFn: (json: unknown) => importFn({ data: { json: json as never } }),
    onSuccess: () => {
      toast.success(tx("templateMarketplace.toastTemplateImported"));
      qc.invalidateQueries({ queryKey: ["wf-templates"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function handleImport() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/json";
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const json = JSON.parse(text);
        importMut.mutate(json);
      } catch (err) {
        toast.error(`Invalid JSON: ${(err as Error).message}`);
      }
    };
    input.click();
  }

  function handleExport(t: Template) {
    // Need to fetch graph via getTemplate — do inline via supabase for simplicity.
    supabase
      .from("workflow_templates")
      .select("name, description, category, icon, tags, graph")
      .eq("id", t.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!data) return toast.error(tx("templateMarketplace.toastCannotExport"));
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${t.name.replace(/[^\w]+/g, "-").toLowerCase()}.json`;
        a.click();
        URL.revokeObjectURL(url);
      });
  }

  return (
    <section aria-label={tx("templateMarketplace.templateMarketplace")} className="space-y-5">
      {/* Header + Inline Controls */}
      <header className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="min-w-0 xl:max-w-[330px]">
          <div className="text-base font-semibold">
            {tx("templateMarketplace.templateMarketplace")}
          </div>
          <div className="text-xs text-muted-foreground">
            {tx("templateMarketplace.discoverShareAndCloneWorkflow")}
          </div>
        </div>
        <div className="flex flex-wrap xl:flex-nowrap items-center gap-2 xl:shrink-0">
          <SearchBox
            size="sm"
            value={search}
            onValueChange={setSearch}
            placeholder={tx("templateMarketplace.searchTemplates")}
            aria-label={tx("templateMarketplace.searchTemplates")}
            className="w-full sm:w-44"
          />
          <SelectMenu
            value={view}
            onChange={(e) => setView(e.target.value as View)}
            aria-label={tx("templateMarketplace.viewFilter")}
            className="h-9 rounded-full text-xs w-auto min-w-[156px]"
          >
            <option value="all">{tx("templateMarketplace.allViews")}</option>
            <option value="featured">{tx("templateMarketplace.featured")}</option>
            <option value="favorites">{tx("templateMarketplace.favoritesView")}</option>
            <option value="recent">{tx("templateMarketplace.recentView")}</option>
            <option value="mine">{tx("templateMarketplace.mineView")}</option>
          </SelectMenu>
          <SelectMenu
            value={category}
            onChange={(e) => setCategory(e.target.value as (typeof CATEGORIES)[number])}
            aria-label={tx("templateMarketplace.categoryFilter")}
            className="h-9 rounded-full text-xs w-auto min-w-[172px]"
          >
            <option value="All">{tx("templateMarketplace.allCategories")}</option>
            {CATEGORIES.filter((c) => c !== "All").map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </SelectMenu>
          <Button size="sm" variant="outline" className="h-9 rounded-full" onClick={handleImport}>
            <Upload className="w-3.5 h-3.5" /> {tx("templateMarketplace.import")}
          </Button>
          <Button size="sm" className="h-9 rounded-full" onClick={() => setEditing(newTemplate())}>
            <Plus className="w-3.5 h-3.5" /> {tx("templateMarketplace.newTemplate")}
          </Button>
        </div>
      </header>

      {/* Featured strip */}
      {featured.length > 0 && view === "all" && category === "All" && !search && (
        <div>
          <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground mb-2">
            <Sparkles className="w-3.5 h-3.5" /> {tx("templateMarketplace.featured")}
          </div>
          <ScrollArea orientation="horizontal" type="hover" className="w-full">
            <div className="flex w-max gap-3 pb-1">
              {featured.map((t) => (
                <FeaturedCard
                  key={t.id}
                  tpl={t}
                  onUse={() => useMut.mutate(t.id)}
                  onFav={() => favMut.mutate({ templateId: t.id, favorite: !t.is_favorite })}
                />
              ))}
            </div>
          </ScrollArea>
        </div>
      )}

      {/* Grid */}
      {isLoading ? (
        <div className="layer-2 p-8 text-center text-base text-muted-foreground">
          {tx("templateMarketplace.loadingTemplates")}
        </div>
      ) : filtered.length === 0 ? (
        <div className="layer-2">
          <EmptyState
            icon={WorkflowIcon}
            variant="compact"
            title={
              category !== "All" || search || view !== "all"
                ? tx("templateMarketplace.noTemplatesMatch")
                : tx("templateMarketplace.noTemplatesYet")
            }
            description={
              category !== "All" || search || view !== "all"
                ? tx("templateMarketplace.tryADifferentCategoryOr")
                : tx("templateMarketplace.createOrImportTemplateHint")
            }
            action={
              category !== "All" || search || view !== "all" ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-full"
                  onClick={() => {
                    setSearch("");
                    setCategory("All");
                    setView("all");
                  }}
                >
                  {tx("templateMarketplace.clearFilters")}
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((t) => (
            <TemplateCard
              key={t.id}
              tpl={t}
              recent={recentIds.has(t.id)}
              ownerIsMe={t.owner_user_id === userId}
              isAdmin={isAdmin}
              onUse={() => useMut.mutate(t.id)}
              onFav={() => favMut.mutate({ templateId: t.id, favorite: !t.is_favorite })}
              onClone={() => cloneMut.mutate(t.id)}
              onShare={() => shareMut.mutate(t.id)}
              onExport={() => handleExport(t)}
              onDelete={() => delMut.mutate(t.id)}
              onFeature={() => featMut.mutate({ id: t.id, featured: !t.is_featured })}
              onEdit={() => setEditing(t)}
            />
          ))}
        </div>
      )}

      {editing && (
        <TemplateEditor
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            qc.invalidateQueries({ queryKey: ["wf-templates"] });
          }}
        />
      )}
    </section>
  );
}

/* --------------------------------- cards --------------------------------- */

function TemplateCard({
  tpl,
  recent,
  ownerIsMe,
  isAdmin,
  onUse,
  onFav,
  onClone,
  onShare,
  onExport,
  onDelete,
  onFeature,
  onEdit,
}: {
  tpl: Template;
  recent: boolean;
  ownerIsMe: boolean;
  isAdmin: boolean;
  onUse: () => void;
  onFav: () => void;
  onClone: () => void;
  onShare: () => void;
  onExport: () => void;
  onDelete: () => void;
  onFeature: () => void;
  onEdit: () => void;
}) {
  const { t: tx } = useTranslation("automations");
  return (
    <article className="layer-2 p-4 transition group">
      <header className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-control bg-(--brand-soft) text-accent grid place-items-center">
          <WorkflowIcon className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <div className="font-medium truncate">{tpl.name}</div>
            {tpl.is_featured && (
              <Badge variant="warning" className="gap-0.5">
                <Sparkles className="w-2.5 h-2.5" /> {tx("templateCard.featured")}
              </Badge>
            )}
            {recent && (
              <Badge variant="neutral" className="gap-0.5">
                <Clock className="w-2.5 h-2.5" /> {tx("templateCard.recent")}
              </Badge>
            )}
          </div>
          <div className="text-xs text-muted-foreground truncate">{tpl.category}</div>
        </div>
        <button
          onClick={onFav}
          className={`p-1.5 rounded-control hover:bg-muted transition ${tpl.is_favorite ? "text-amber-500" : "text-muted-foreground"}`}
          aria-label={tpl.is_favorite ? "Unfavorite" : "Favorite"}
        >
          <Star className={`w-4 h-4 ${tpl.is_favorite ? "fill-current" : ""}`} />
        </button>
      </header>
      {tpl.description && (
        <p className="mt-2 text-xs text-muted-foreground line-clamp-2">{tpl.description}</p>
      )}
      {tpl.tags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {tpl.tags.slice(0, 5).map((tag) => (
            <span
              key={tag}
              className="text-xs px-1.5 py-0.5 rounded-control bg-muted text-muted-foreground"
            >
              {tag}
            </span>
          ))}
        </div>
      )}
      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="text-xs text-muted-foreground ">
          {tx("templateCard.uses", { usage_count: tpl.usage_count })}
        </div>
        <div className="flex items-center gap-1">
          <IconBtn title={tx("templateCard.cloneToMyTemplates")} onClick={onClone}>
            <Copy className="w-3.5 h-3.5" />
          </IconBtn>
          <IconBtn title={tx("templateCard.share")} onClick={onShare}>
            <Share2 className="w-3.5 h-3.5" />
          </IconBtn>
          <IconBtn title={tx("templateCard.exportJson")} onClick={onExport}>
            <Download className="w-3.5 h-3.5" />
          </IconBtn>
          {isAdmin && tpl.workspace_id && (
            <IconBtn title={tpl.is_featured ? "Unfeature" : "Feature (admin)"} onClick={onFeature}>
              <ShieldCheck className={`w-3.5 h-3.5 ${tpl.is_featured ? "text-amber-500" : ""}`} />
            </IconBtn>
          )}
          {ownerIsMe && (
            <>
              <IconBtn title={tx("templateCard.edit")} onClick={onEdit}>
                <Sparkles className="w-3.5 h-3.5" />
              </IconBtn>
              <IconBtn title={tx("templateCard.delete")} onClick={onDelete}>
                <Trash2 className="w-3.5 h-3.5" />
              </IconBtn>
            </>
          )}
          <Button size="sm" className="rounded-full" onClick={onUse}>
            <Play className="w-3 h-3" /> {tx("templateCard.use")}
          </Button>
        </div>
      </div>
    </article>
  );
}

function FeaturedCard({
  tpl,
  onUse,
  onFav,
}: {
  tpl: Template;
  onUse: () => void;
  onFav: () => void;
}) {
  const { t: tx } = useTranslation("automations");
  return (
    <div className="min-w-[260px] max-w-[300px] rounded-control border border-amber-500/20 bg-gradient-to-br from-amber-500/5 to-transparent p-3">
      <div className="flex items-center gap-2">
        <Sparkles className="w-4 h-4 text-amber-500" />
        <div className="font-medium text-base truncate">{tpl.name}</div>
        <button
          onClick={onFav}
          className={`ml-auto p-1 rounded hover:bg-muted ${tpl.is_favorite ? "text-amber-500" : "text-muted-foreground"}`}
        >
          <Star className={`w-3.5 h-3.5 ${tpl.is_favorite ? "fill-current" : ""}`} />
        </button>
      </div>
      <div className="text-xs text-muted-foreground mt-0.5">{tpl.category}</div>
      {tpl.description && (
        <p className="mt-2 text-xs text-muted-foreground line-clamp-2">{tpl.description}</p>
      )}
      <Button size="sm" onClick={onUse} className="mt-3 w-full rounded-full">
        <Play className="w-3 h-3" /> {tx("featuredCard.useTemplate")}
      </Button>
    </div>
  );
}

function IconBtn({
  title,
  onClick,
  children,
}: {
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button
      size="iconSM"
      variant="ghost"
      onClick={onClick}
      title={title}
      aria-label={title}
      className="rounded-full text-muted-foreground hover:text-foreground"
    >
      {children}
    </Button>
  );
}

/* -------------------------------- editor -------------------------------- */

function newTemplate(): Template {
  return {
    id: "",
    workspace_id: null,
    owner_user_id: null,
    name: "",
    description: "",
    category: "Internal Automation",
    icon: "Workflow",
    tags: [],
    is_featured: false,
    is_public_in_workspace: true,
    share_slug: null,
    usage_count: 0,
    forked_from_template_id: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    is_favorite: false,
  };
}

function TemplateEditor({
  initial,
  onClose,
  onSaved,
}: {
  initial: Template;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t: tx } = useTranslation("automations");
  const [name, setName] = React.useState(initial.name);
  const [description, setDescription] = React.useState(initial.description ?? "");
  const [category, setCategory] = React.useState(initial.category);
  const [tags, setTags] = React.useState(initial.tags.join(", "));
  const [isPublic, setIsPublic] = React.useState(initial.is_public_in_workspace);
  const [graphText, setGraphText] = React.useState<string>(() => {
    return JSON.stringify({ nodes: [], edges: [] }, null, 2);
  });

  React.useEffect(() => {
    if (initial.id) {
      supabase
        .from("workflow_templates")
        .select("graph")
        .eq("id", initial.id)
        .maybeSingle()
        .then(({ data }) => {
          if (data?.graph) setGraphText(JSON.stringify(data.graph, null, 2));
        });
    }
  }, [initial.id]);

  const upsertFn = useServerFn(upsertTemplate);
  const saveMut = useMutation({
    mutationFn: () => {
      let graph;
      try {
        graph = JSON.parse(graphText);
      } catch {
        throw new Error("Graph must be valid JSON");
      }
      return upsertFn({
        data: {
          id: initial.id || undefined,
          name,
          description: description || null,
          category,
          icon: initial.icon,
          tags: tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
          graph,
          is_public_in_workspace: isPublic,
        },
      });
    },
    onSuccess: () => {
      toast.success(initial.id ? "Template updated" : "Template created");
      onSaved();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Sheet
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <SheetContent side="right" className="sm:max-w-xl p-0">
        <header className="sticky top-0 z-10 bg-[var(--bg-layer-1)] border-b border-border px-4 py-3 flex items-center justify-between">
          <SheetTitle className="text-base">
            {initial.id ? "Edit template" : "New template"}
          </SheetTitle>
          <Button size="xs" variant="outline" onClick={onClose}>
            {tx("templateEditor.close")}
          </Button>
        </header>
        <div className="p-4 space-y-3">
          <Field label={tx("templateEditor.name")}>
            <Input value={name} onChange={(e) => setName(e.target.value)} className="w-full" />
          </Field>
          <Field label={tx("templateEditor.description")}>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="w-full"
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={tx("templateEditor.category")}>
              <SelectMenu
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full text-base"
              >
                {CATEGORIES.filter((c) => c !== "All").map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </SelectMenu>
            </Field>
            <Field label={tx("templateEditor.tagsCommaSeparated")}>
              <Input value={tags} onChange={(e) => setTags(e.target.value)} className="w-full" />
            </Field>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <Checkbox
              id="publish-to-workspace"
              checked={isPublic}
              onCheckedChange={(v) => setIsPublic(v === true)}
            />
            <Label htmlFor="publish-to-workspace" className="font-normal text-xs">
              {tx("templateEditor.publishToWorkspaceVisibleTo")}
            </Label>
          </div>
          <Field label={tx("templateEditor.graphJson")}>
            <Textarea
              value={graphText}
              onChange={(e) => setGraphText(e.target.value)}
              rows={12}
              className="w-full text-xs font-mono"
              spellCheck={false}
            />
          </Field>
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button size="sm" variant="outline" onClick={onClose}>
              {tx("templateEditor.cancel")}
            </Button>
            <Button
              size="sm"
              onClick={() => saveMut.mutate()}
              disabled={saveMut.isPending || !name}
            >
              {saveMut.isPending ? "Saving" : "Save template"}
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="uppercase text-[11px] text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
