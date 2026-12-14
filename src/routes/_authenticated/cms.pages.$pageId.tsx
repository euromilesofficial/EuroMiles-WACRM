/**
 * Page editor — mounts the real, prebuilt Mailpurse page-builder
 * (PageBuilderMount -> page-builder.jsx, all 113 original files) in
 * "page" mode. Save/Publish/Save-as-template wired to the real server fns.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Search, Clock, History } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useAuth } from "@/hooks/use-auth";
import { PageBuilderMount } from "@/features/cms/builder/PageBuilderMount";
import { cloneSectionsWithNewIds, type BuilderDocument } from "@/features/cms/builder/schema";
import { BLOCK_LIBRARY } from "@/features/cms/reference/block-library";
import {
  useSavePageDraft,
  usePublishPage,
  useUnpublishPage,
  useSaveAsTemplate,
  useSchedulePagePublish,
  useCreateComponent,
  useComponents,
  usePageVersions,
  useRevertPageToVersion,
} from "@/features/cms/hooks/use-cms";

export const Route = createFileRoute("/_authenticated/cms/pages/$pageId")({
  component: PageEditorPage,
});

function usePage(pageId: string) {
  return useQuery({
    queryKey: ["cms", "page", pageId],
    queryFn: async () => {
      const { data, error } = await supabase.from("cms_pages").select("*").eq("id", pageId).single();
      if (error) throw error;
      return data;
    },
  });
}

function PageEditorPage() {
  const { pageId } = Route.useParams();
  const { data: workspace } = useCurrentWorkspace();
  const { session } = useAuth();
  const { data: page, isLoading, refetch: refetchPage } = usePage(pageId);
  const saveDraft = useSavePageDraft();
  const publish = usePublishPage();
  const unpublish = useUnpublishPage();
  const saveAsTemplate = useSaveAsTemplate();
  const schedulePublish = useSchedulePagePublish();
  const createComponent = useCreateComponent();
  const { data: components } = useComponents(workspace?.id);
  const [historyOpen, setHistoryOpen] = useState(false);
  const { data: versions } = usePageVersions(historyOpen ? pageId : undefined);
  const revertToVersion = useRevertPageToVersion();

  const [pendingDoc, setPendingDoc] = useState<BuilderDocument | null>(null);
  // Bumped on every component insert so PageBuilderMount remounts with the
  // merged document as its initialData — the mounted canvas only reads
  // initialData once, so a plain prop change wouldn't reach it.
  const [canvasVersion, setCanvasVersion] = useState(0);
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [componentDialogOpen, setComponentDialogOpen] = useState(false);
  const [componentName, setComponentName] = useState("");
  const [insertComponentOpen, setInsertComponentOpen] = useState(false);
  const [insertBlockOpen, setInsertBlockOpen] = useState(false);
  const [seoTitle, setSeoTitle] = useState<string | null>(null);
  const [seoDescription, setSeoDescription] = useState<string | null>(null);
  const [seoCanonicalUrl, setSeoCanonicalUrl] = useState<string | null>(null);
  const [seoNoindex, setSeoNoindex] = useState<boolean | null>(null);
  const [scheduledAt, setScheduledAt] = useState<string | null>(null);

  if (isLoading || !page) {
    return <p className="p-6 text-sm text-muted-foreground">Loading…</p>;
  }

  const handleSave = async () => {
    if (!pendingDoc) return;
    const meta = (page.meta ?? {}) as Record<string, unknown>;
    await saveDraft.mutateAsync({
      data: {
        id: pageId,
        builderData: pendingDoc,
        seoMeta: { title: seoTitle ?? (meta.title as string), description: seoDescription ?? (meta.description as string), featuredImage: meta.featuredImage as string },
        seoCanonicalUrl: seoCanonicalUrl ?? page.seo_canonical_url ?? undefined,
        seoNoindex: seoNoindex ?? page.seo_noindex ?? undefined,
      },
    });
    toast.success("Draft saved");
  };

  const handlePublish = async () => {
    if (pendingDoc) await saveDraft.mutateAsync({ data: { id: pageId, builderData: pendingDoc } });
    await publish.mutateAsync({ data: { id: pageId } });
    toast.success("Page published");
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b px-4 py-2">
        <h1 className="text-sm font-medium">{page.title}</h1>
        <div className="flex items-center gap-2">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm">
                <Search className="mr-1.5 h-4 w-4" /> SEO
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-80 space-y-3">
              <div className="space-y-1">
                <Label className="text-xs">SEO title</Label>
                <Input
                  defaultValue={(page.meta as any)?.title ?? ""}
                  onChange={(e) => setSeoTitle(e.target.value)}
                  placeholder="Falls back to the page title"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Meta description</Label>
                <Textarea defaultValue={(page.meta as any)?.description ?? ""} onChange={(e) => setSeoDescription(e.target.value)} rows={3} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Canonical URL</Label>
                <Input defaultValue={page.seo_canonical_url ?? ""} onChange={(e) => setSeoCanonicalUrl(e.target.value)} placeholder="Falls back to this page's own URL" />
              </div>
              <label className="flex items-center gap-2 text-xs">
                <Checkbox defaultChecked={page.seo_noindex ?? false} onCheckedChange={(checked) => setSeoNoindex(checked === true)} />
                Hide from search engines (noindex) and from the sitemap
              </label>
            </PopoverContent>
          </Popover>

          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm">
                <Clock className="mr-1.5 h-4 w-4" />
                {page.scheduled_publish_at ? `Scheduled ${new Date(page.scheduled_publish_at).toLocaleString()}` : "Schedule"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-72 space-y-3">
              <Label className="text-xs">Publish at</Label>
              <Input
                type="datetime-local"
                defaultValue={page.scheduled_publish_at ? page.scheduled_publish_at.slice(0, 16) : ""}
                onChange={(e) => setScheduledAt(e.target.value ? new Date(e.target.value).toISOString() : null)}
              />
              <div className="flex justify-end gap-2">
                {page.scheduled_publish_at && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      await schedulePublish.mutateAsync({ data: { id: pageId, scheduledPublishAt: null } });
                      toast.success("Schedule cleared");
                    }}
                  >
                    Clear
                  </Button>
                )}
                <Button
                  size="sm"
                  disabled={!scheduledAt}
                  onClick={async () => {
                    await schedulePublish.mutateAsync({ data: { id: pageId, scheduledPublishAt: scheduledAt } });
                    toast.success("Scheduled");
                  }}
                >
                  Save
                </Button>
              </div>
            </PopoverContent>
          </Popover>

          <Popover open={insertComponentOpen} onOpenChange={setInsertComponentOpen}>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm">
                Insert component
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-64">
              <p className="mb-2 text-xs font-medium text-muted-foreground">Insert into canvas</p>
              {!components || components.length === 0 ? (
                <p className="text-xs text-muted-foreground">No saved components yet.</p>
              ) : (
                <div className="flex flex-col gap-1">
                  {components.map((c: { id: string; name: string; content: BuilderDocument }) => (
                    <Button
                      key={c.id}
                      variant="ghost"
                      size="sm"
                      className="justify-start"
                      onClick={() => {
                        const base = pendingDoc ?? (page.builder_data as BuilderDocument);
                        const incomingSections = cloneSectionsWithNewIds(c.content?.sections ?? []);
                        setPendingDoc({ ...base, sections: [...base.sections, ...incomingSections] });
                        setCanvasVersion((v) => v + 1);
                        setInsertComponentOpen(false);
                        toast.success(`Inserted "${c.name}" — click Save draft to persist it`);
                      }}
                    >
                      {c.name}
                    </Button>
                  ))}
                </div>
              )}
            </PopoverContent>
          </Popover>

          <Popover open={insertBlockOpen} onOpenChange={setInsertBlockOpen}>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm">
                Insert block
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-64">
              <p className="mb-2 text-xs font-medium text-muted-foreground">Starter blocks</p>
              <div className="flex flex-col gap-1">
                {BLOCK_LIBRARY.map((block) => (
                  <Button
                    key={block.key}
                    variant="ghost"
                    size="sm"
                    className="justify-start"
                    onClick={() => {
                      const base = pendingDoc ?? (page.builder_data as BuilderDocument);
                      setPendingDoc({ ...base, sections: [...base.sections, block.build()] });
                      setCanvasVersion((v) => v + 1);
                      setInsertBlockOpen(false);
                      toast.success(`Inserted "${block.label}" — click Save draft to persist it`);
                    }}
                  >
                    {block.label}
                  </Button>
                ))}
              </div>
            </PopoverContent>
          </Popover>

          <Dialog open={componentDialogOpen} onOpenChange={setComponentDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm">
                Save as component
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Save as reusable component</DialogTitle>
              </DialogHeader>
              <Input value={componentName} onChange={(e) => setComponentName(e.target.value)} placeholder="Component name" />
              <DialogFooter>
                <Button
                  disabled={!componentName.trim() || !workspace?.id}
                  onClick={async () => {
                    await createComponent.mutateAsync({
                      data: { workspaceId: workspace!.id, name: componentName.trim(), content: (pendingDoc ?? page.builder_data) as Record<string, unknown> },
                    });
                    toast.success("Saved to component library");
                    setComponentDialogOpen(false);
                    setComponentName("");
                  }}
                >
                  Save
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Dialog open={templateDialogOpen} onOpenChange={setTemplateDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm">
                Save as template
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Save as template</DialogTitle>
              </DialogHeader>
              <Input value={templateName} onChange={(e) => setTemplateName(e.target.value)} placeholder="Template name" />
              <DialogFooter>
                <Button
                  disabled={!templateName.trim() || !workspace?.id}
                  onClick={async () => {
                    await saveAsTemplate.mutateAsync({
                      data: {
                        workspaceId: workspace!.id,
                        kind: "page",
                        name: templateName.trim(),
                        builderData: pendingDoc ?? page.builder_data,
                      },
                    });
                    toast.success("Saved to template gallery");
                    setTemplateDialogOpen(false);
                    setTemplateName("");
                  }}
                >
                  Save
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm">
                <History className="mr-1.5 h-4 w-4" /> History
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>Version history</DialogTitle>
              </DialogHeader>
              {!versions ? (
                <p className="text-sm text-muted-foreground">Loading…</p>
              ) : versions.length === 0 ? (
                <p className="text-sm text-muted-foreground">No published versions yet — publishing this page creates the first one.</p>
              ) : (
                <div className="max-h-96 space-y-2 overflow-y-auto">
                  {versions.map((v: { id: string; version_number: number; label: string | null; created_at: string }) => (
                    <div key={v.id} className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
                      <div>
                        <div className="font-medium">v{v.version_number}{v.label ? ` — ${v.label}` : ""}</div>
                        <div className="text-xs text-muted-foreground">{new Date(v.created_at).toLocaleString()}</div>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={revertToVersion.isPending}
                        onClick={async () => {
                          await revertToVersion.mutateAsync({ data: { id: pageId, versionNumber: v.version_number } });
                          setPendingDoc(null);
                          setCanvasVersion((n) => n + 1);
                          await refetchPage();
                          toast.success(`Reverted to v${v.version_number} and republished`);
                          setHistoryOpen(false);
                        }}
                      >
                        Revert
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </DialogContent>
          </Dialog>
          {page.status === "published" ? (
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                await unpublish.mutateAsync({ data: { id: pageId } });
                toast.success("Unpublished");
              }}
            >
              Unpublish
            </Button>
          ) : null}
          <Button variant="outline" size="sm" onClick={handleSave} disabled={saveDraft.isPending}>
            Save draft
          </Button>
          <Button size="sm" onClick={handlePublish} disabled={publish.isPending}>
            Publish
          </Button>
        </div>
      </div>
      <div className="flex-1 overflow-hidden">
        <PageBuilderMount
          key={canvasVersion}
          initialData={pendingDoc ?? (page.builder_data as BuilderDocument)}
          onChange={setPendingDoc}
          mode="page"
          pageTitle={page.title}
          pageId={pageId}
          workspaceId={workspace?.id ?? ""}
          accessToken={session?.access_token ?? ""}
        />
      </div>
    </div>
  );
}
