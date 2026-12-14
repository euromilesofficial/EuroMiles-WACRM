/**
 * Site-wide layout blocks (header/footer/mega-menu) — list + inline
 * builder editor on selection. Closes the gap found during audit: the
 * cms_site_layouts table existed with no server fn or screen wired to it.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, History, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { AppTopbar } from "@/components/app/app-topbar";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useAuth } from "@/hooks/use-auth";
import { PageBuilderMount } from "@/features/cms/builder/PageBuilderMount";
import type { BuilderDocument } from "@/features/cms/builder/schema";
import {
  createSiteLayout,
  saveSiteLayoutDraft,
  publishSiteLayout,
  listSiteLayouts,
  deleteSiteLayout,
  listSiteLayoutVersions,
  revertSiteLayoutToVersion,
} from "@/features/cms/pages/site-layouts.functions";

function useSiteLayoutVersions(siteLayoutId: string | undefined) {
  const fn = useServerFn(listSiteLayoutVersions);
  return useQuery({
    queryKey: ["cms", "site-layout-versions", siteLayoutId],
    queryFn: () => fn({ data: { siteLayoutId: siteLayoutId! } }),
    enabled: !!siteLayoutId,
  });
}

export const Route = createFileRoute("/_authenticated/cms/site-layouts")({
  component: SiteLayoutsPage,
});

function useSiteLayouts(workspaceId: string | undefined) {
  const fn = useServerFn(listSiteLayouts);
  return useQuery({
    queryKey: ["cms", "site-layouts", workspaceId],
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
  });
}

function SiteLayoutsPage() {
  const { data: workspace } = useCurrentWorkspace();
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const { data: layouts, isLoading } = useSiteLayouts(workspace?.id);

  const createFn = useServerFn(createSiteLayout);
  const saveFn = useServerFn(saveSiteLayoutDraft);
  const publishFn = useServerFn(publishSiteLayout);
  const deleteFn = useServerFn(deleteSiteLayout);
  const revertFn = useServerFn(revertSiteLayoutToVersion);

  const create = useMutation({ mutationFn: createFn, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cms", "site-layouts"] }) });
  const save = useMutation({ mutationFn: saveFn });
  const publish = useMutation({ mutationFn: publishFn, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cms", "site-layouts"] }) });
  const del = useMutation({ mutationFn: deleteFn, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cms", "site-layouts"] }) });
  const revert = useMutation({
    mutationFn: revertFn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["cms", "site-layouts"] });
      queryClient.invalidateQueries({ queryKey: ["cms", "site-layout-versions"] });
    },
  });

  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState<"header" | "footer" | "megamenu">("header");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pendingDoc, setPendingDoc] = useState<BuilderDocument | null>(null);
  const [canvasVersion, setCanvasVersion] = useState(0);

  const selected = (layouts ?? []).find((l: any) => l.id === selectedId);
  const { data: versions } = useSiteLayoutVersions(selected?.id);

  return (
    <div className="flex h-full flex-col">
      <AppTopbar title="Site layouts (header / footer / mega-menu)" />
      <div className="flex flex-1 overflow-hidden">
        <div className="w-72 shrink-0 overflow-y-auto border-r p-4">
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="w-full">
                <Plus className="mr-1.5 h-4 w-4" /> New layout block
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>New layout block</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" />
                <Select value={type} onValueChange={(v) => setType(v as typeof type)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="header">Header</SelectItem>
                    <SelectItem value="footer">Footer</SelectItem>
                    <SelectItem value="megamenu">Mega menu</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <DialogFooter>
                <Button
                  disabled={!name.trim() || !workspace?.id}
                  onClick={async () => {
                    const row = await create.mutateAsync({ data: { workspaceId: workspace!.id, type, name: name.trim() } });
                    setOpen(false);
                    setName("");
                    setSelectedId(row.id);
                    toast.success("Layout block created");
                  }}
                >
                  Create
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <div className="mt-4 space-y-1">
            {isLoading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : (
              (layouts ?? []).map((l: any) => (
                <button
                  key={l.id}
                  onClick={() => {
                    setSelectedId(l.id);
                    setPendingDoc(null);
                  }}
                  className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted ${
                    selectedId === l.id ? "bg-muted" : ""
                  }`}
                >
                  <span>{l.name}</span>
                  <span className="flex items-center gap-1.5">
                    <Badge variant="secondary" className="text-[10px]">
                      {l.type}
                    </Badge>
                    <Trash2
                      className="h-3.5 w-3.5 text-muted-foreground hover:text-destructive"
                      onClick={async (e) => {
                        e.stopPropagation();
                        if (!confirm(`Delete "${l.name}"?`)) return;
                        await del.mutateAsync({ data: { id: l.id } });
                        if (selectedId === l.id) setSelectedId(null);
                      }}
                    />
                  </span>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="flex flex-1 flex-col overflow-hidden">
          {!selected ? (
            <p className="p-6 text-sm text-muted-foreground">Select a layout block to edit it.</p>
          ) : (
            <>
              <div className="flex items-center justify-between border-b px-4 py-2">
                <h2 className="text-sm font-medium">{selected.name}</h2>
                <div className="flex gap-2">
                  <Sheet>
                    <SheetTrigger asChild>
                      <Button variant="outline" size="sm">
                        <History className="mr-1.5 h-4 w-4" /> History
                      </Button>
                    </SheetTrigger>
                    <SheetContent>
                      <SheetHeader>
                        <SheetTitle>Version history</SheetTitle>
                      </SheetHeader>
                      <div className="mt-4 space-y-2">
                        {!versions || versions.length === 0 ? (
                          <p className="text-sm text-muted-foreground">No published versions yet.</p>
                        ) : (
                          versions.map((v: any) => (
                            <div key={v.id} className="flex items-center justify-between rounded-md border px-3 py-2">
                              <div>
                                <p className="text-sm font-medium">Version {v.version_number}</p>
                                <p className="text-xs text-muted-foreground">{new Date(v.created_at).toLocaleString()}</p>
                              </div>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={async () => {
                                  await revert.mutateAsync({ data: { id: selected.id, versionNumber: v.version_number } });
                                  setPendingDoc(null);
                                  setCanvasVersion((n) => n + 1);
                                  toast.success(`Reverted to version ${v.version_number}`);
                                }}
                              >
                                <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Revert to this
                              </Button>
                            </div>
                          ))
                        )}
                      </div>
                    </SheetContent>
                  </Sheet>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      if (!pendingDoc) return;
                      await save.mutateAsync({ data: { id: selected.id, builderData: pendingDoc } });
                      toast.success("Saved");
                    }}
                  >
                    Save
                  </Button>
                  <Button
                    size="sm"
                    onClick={async () => {
                      if (pendingDoc) await save.mutateAsync({ data: { id: selected.id, builderData: pendingDoc } });
                      await publish.mutateAsync({ data: { id: selected.id } });
                      toast.success("Published");
                    }}
                  >
                    Publish
                  </Button>
                </div>
              </div>
              <div className="flex-1 overflow-hidden">
                <PageBuilderMount
                  key={`${selected.id}:${canvasVersion}`}
                  initialData={selected.builder_data as BuilderDocument}
                  onChange={setPendingDoc}
                  mode="page"
                  pageTitle={selected.name}
                  workspaceId={workspace?.id ?? ""}
                  accessToken={session?.access_token ?? ""}
                />
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
