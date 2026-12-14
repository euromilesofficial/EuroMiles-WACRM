/**
 * Content types list — the ElmapiCMS "collections" screen, converted
 * stack (Laravel/Inertia -> React/TanStack), same real feature: create a
 * content type, mark it singleton (single-entry) vs. repeatable, open it
 * to manage fields + entries. See docs/cms/ELMAPICMS_FULL_CATALOG.md §2.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, Layers, BookmarkPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AppTopbar } from "@/components/app/app-topbar";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import {
  useContentTypes,
  useCreateContentType,
  useDeleteContentType,
  useContentTypeTemplates,
  useCreateContentTypeTemplate,
  useDeleteContentTypeTemplate,
  useCreateContentTypeFromTemplate,
} from "@/features/cms/hooks/use-cms";

export const Route = createFileRoute("/_authenticated/cms/content-types")({
  component: ContentTypesPage,
});

function ContentTypesPage() {
  const { data: workspace } = useCurrentWorkspace();
  const { data: contentTypes, isLoading } = useContentTypes(workspace?.id);
  const createContentType = useCreateContentType();
  const deleteContentType = useDeleteContentType();
  const { data: templates } = useContentTypeTemplates(workspace?.id);
  const createTemplate = useCreateContentTypeTemplate();
  const deleteTemplate = useDeleteContentTypeTemplate();
  const createFromTemplate = useCreateContentTypeFromTemplate();

  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [isSingleton, setIsSingleton] = useState(false);
  const [templateId, setTemplateId] = useState<string>("");
  const [saveTemplateFor, setSaveTemplateFor] = useState<{ id: string; name: string } | null>(null);
  const [templateName, setTemplateName] = useState("");

  const handleCreate = async () => {
    if (!workspace?.id || !name.trim()) return;
    try {
      if (templateId) {
        await createFromTemplate.mutateAsync({ data: { workspaceId: workspace.id, templateId, name: name.trim() } });
      } else {
        await createContentType.mutateAsync({ data: { workspaceId: workspace.id, name: name.trim(), isSingleton } });
      }
      toast.success(`Content type "${name}" created`);
      setOpen(false);
      setName("");
      setIsSingleton(false);
      setTemplateId("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create content type");
    }
  };

  const handleSaveTemplate = async () => {
    if (!workspace?.id || !saveTemplateFor || !templateName.trim()) return;
    try {
      await createTemplate.mutateAsync({
        data: { workspaceId: workspace.id, contentTypeId: saveTemplateFor.id, name: templateName.trim() },
      });
      toast.success(`Saved "${templateName}" as a template`);
      setSaveTemplateFor(null);
      setTemplateName("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save template");
    }
  };

  return (
    <div className="flex h-full flex-col">
      <AppTopbar title="Content types" />
      <div className="flex-1 overflow-y-auto p-6">
        <div className="mb-4 flex items-center justify-between">
          <p className="text-sm text-muted-foreground">Define the kinds of content this workspace manages.</p>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm">
                <Plus className="mr-1.5 h-4 w-4" /> New content type
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>New content type</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-2">
                <div className="space-y-1.5">
                  <Label htmlFor="ct-name">Name</Label>
                  <Input id="ct-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Blog Post" />
                </div>
                {templates && templates.length > 0 && (
                  <div className="space-y-1.5">
                    <Label>Start from a template (optional)</Label>
                    <Select value={templateId} onValueChange={setTemplateId}>
                      <SelectTrigger>
                        <SelectValue placeholder="Blank content type" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="">Blank content type</SelectItem>
                        {templates.map((t: { id: string; name: string }) => (
                          <SelectItem key={t.id} value={t.id}>
                            {t.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                {!templateId && (
                  <div className="flex items-center gap-2">
                    <Checkbox id="ct-singleton" checked={isSingleton} onCheckedChange={(v) => setIsSingleton(!!v)} />
                    <Label htmlFor="ct-singleton" className="font-normal">
                      Singleton (a single entry, e.g. "Homepage Settings") instead of a repeatable list
                    </Label>
                  </div>
                )}
              </div>
              <DialogFooter>
                <Button onClick={handleCreate} disabled={createContentType.isPending || createFromTemplate.isPending || !name.trim()}>
                  Create
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        <Dialog open={!!saveTemplateFor} onOpenChange={(v) => !v && setSaveTemplateFor(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Save "{saveTemplateFor?.name}" as a template</DialogTitle>
            </DialogHeader>
            <div className="space-y-1.5 py-2">
              <Label htmlFor="tpl-name">Template name</Label>
              <Input id="tpl-name" value={templateName} onChange={(e) => setTemplateName(e.target.value)} placeholder="e.g. Blog Post schema" />
            </div>
            <DialogFooter>
              <Button onClick={handleSaveTemplate} disabled={createTemplate.isPending || !templateName.trim()}>
                Save template
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : !contentTypes || contentTypes.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
              <Layers className="h-8 w-8 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">No content types yet. Create one to get started.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {contentTypes.map((ct: any) => (
              <Card key={ct.id}>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-base">
                    <Link to="/cms/content-types/$contentTypeId" params={{ contentTypeId: ct.id }} className="hover:underline">
                      {ct.name}
                    </Link>
                  </CardTitle>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground"
                      title="Save as template"
                      onClick={() => setSaveTemplateFor({ id: ct.id, name: ct.name })}
                    >
                      <BookmarkPlus className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      onClick={async () => {
                        if (!confirm(`Delete content type "${ct.name}"? This also deletes its fields and entries.`)) return;
                        await deleteContentType.mutateAsync({ data: { id: ct.id } });
                        toast.success("Deleted");
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-xs text-muted-foreground">{ct.is_singleton ? "Singleton" : "Repeatable"} · /{ct.slug}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {templates && templates.length > 0 && (
          <div className="mt-8">
            <h2 className="mb-2 text-sm font-medium">Saved content-type templates</h2>
            <div className="space-y-2">
              {templates.map((t: { id: string; name: string; description: string | null; is_singleton: boolean }) => (
                <div key={t.id} className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
                  <div>
                    <div className="font-medium">{t.name}</div>
                    <div className="text-xs text-muted-foreground">{t.is_singleton ? "Singleton" : "Repeatable"}</div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    onClick={async () => {
                      if (!confirm(`Delete template "${t.name}"?`)) return;
                      await deleteTemplate.mutateAsync({ data: { id: t.id } });
                      toast.success("Deleted");
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
