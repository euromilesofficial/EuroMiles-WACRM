/**
 * Pages list — converts Mailpurse's Admin\PageController index screen.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AppTopbar } from "@/components/app/app-topbar";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { usePages, useCreatePage, useDeletePage } from "@/features/cms/hooks/use-cms";

export const Route = createFileRoute("/_authenticated/cms/pages")({
  component: PagesListPage,
});

function PagesListPage() {
  const { data: workspace } = useCurrentWorkspace();
  const { data: pages, isLoading } = usePages(workspace?.id);
  const createPage = useCreatePage();
  const deletePage = useDeletePage();

  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [search, setSearch] = useState("");
  const filteredPages = (pages ?? []).filter((page: any) => page.title.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <div className="flex h-full flex-col">
      <AppTopbar title="Pages" />
      <div className="flex-1 overflow-y-auto p-6">
        <div className="mb-4 flex items-center justify-between">
          <Link to="/cms/templates" search={{ kind: "page" }} className="text-sm text-muted-foreground hover:underline">
            Browse templates
          </Link>
          <div className="flex items-center gap-2">
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search pages…" className="h-8 w-48" />
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm">
                <Plus className="mr-1.5 h-4 w-4" /> New page
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>New page</DialogTitle>
              </DialogHeader>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Page title" />
              <DialogFooter>
                <Button
                  disabled={!title.trim() || !workspace?.id}
                  onClick={async () => {
                    const page = await createPage.mutateAsync({ data: { workspaceId: workspace!.id, title: title.trim() } });
                    toast.success("Page created");
                    setOpen(false);
                    setTitle("");
                    window.location.assign(`/cms/pages/${page.id}`);
                  }}
                >
                  Create
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          </div>
        </div>

        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : filteredPages.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-muted-foreground">
              {search.trim() ? "No pages match your search." : "No pages yet."}
            </CardContent>
          </Card>
        ) : (
          <div className="divide-y rounded-md border">
            {filteredPages.map((page: any) => (
              <div key={page.id} className="flex items-center justify-between px-4 py-3">
                <Link to="/cms/pages/$pageId" params={{ pageId: page.id }} className="text-sm font-medium hover:underline">
                  {page.title}
                </Link>
                <div className="flex items-center gap-2">
                  <Badge variant={page.status === "published" ? "default" : "secondary"}>{page.status}</Badge>
                  {page.status === "published" && (
                    <a
                      href={`/api/public/cms-pages/${page.slug}?workspaceId=${workspace?.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    onClick={async () => {
                      if (!confirm(`Delete page "${page.title}"?`)) return;
                      await deletePage.mutateAsync({ data: { id: page.id } });
                      toast.success("Deleted");
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
