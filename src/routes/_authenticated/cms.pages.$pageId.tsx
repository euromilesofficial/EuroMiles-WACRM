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
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { PageBuilderMount } from "@/features/cms/builder/PageBuilderMount";
import type { BuilderDocument } from "@/features/cms/builder/schema";
import { useSavePageDraft, usePublishPage, useUnpublishPage, useSaveAsTemplate } from "@/features/cms/hooks/use-cms";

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
  const { data: page, isLoading } = usePage(pageId);
  const saveDraft = useSavePageDraft();
  const publish = usePublishPage();
  const unpublish = useUnpublishPage();
  const saveAsTemplate = useSaveAsTemplate();

  const [pendingDoc, setPendingDoc] = useState<BuilderDocument | null>(null);
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false);
  const [templateName, setTemplateName] = useState("");

  if (isLoading || !page) {
    return <p className="p-6 text-sm text-muted-foreground">Loading…</p>;
  }

  const handleSave = async () => {
    if (!pendingDoc) return;
    await saveDraft.mutateAsync({ data: { id: pageId, builderData: pendingDoc } });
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
          initialData={page.builder_data as BuilderDocument}
          onChange={setPendingDoc}
          mode="page"
          pageTitle={page.title}
          workspaceId={workspace?.id ?? ""}
          accessToken=""
        />
      </div>
    </div>
  );
}
