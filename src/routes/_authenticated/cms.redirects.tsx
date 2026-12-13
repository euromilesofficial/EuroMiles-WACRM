/**
 * URL redirects — wires cms_redirects (real table since migration
 * 00000000000002, previously had zero CRUD or screen anywhere) and
 * reference/seo-and-redirects.ts, which was real pure logic with nothing
 * calling it.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AppTopbar } from "@/components/app/app-topbar";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useRedirects, useCreateRedirect, useDeleteRedirect } from "@/features/cms/hooks/use-cms";

export const Route = createFileRoute("/_authenticated/cms/redirects")({
  component: RedirectsPage,
});

function RedirectsPage() {
  const { data: workspace } = useCurrentWorkspace();
  const { data: redirects, isLoading } = useRedirects(workspace?.id);
  const createRedirect = useCreateRedirect();
  const deleteRedirect = useDeleteRedirect();

  const [open, setOpen] = useState(false);
  const [fromPath, setFromPath] = useState("");
  const [toPath, setToPath] = useState("");
  const [statusCode, setStatusCode] = useState<"301" | "302">("301");

  return (
    <div className="flex h-full flex-col">
      <AppTopbar title="Redirects" />
      <div className="flex-1 overflow-y-auto p-6">
        <div className="mb-4 flex justify-end">
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm">
                <Plus className="mr-1.5 h-4 w-4" /> New redirect
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>New redirect</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <Input value={fromPath} onChange={(e) => setFromPath(e.target.value)} placeholder="From path, e.g. old-page" />
                <Input value={toPath} onChange={(e) => setToPath(e.target.value)} placeholder="To path, e.g. new-page" />
                <Select value={statusCode} onValueChange={(v) => setStatusCode(v as "301" | "302")}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="301">301 — Permanent</SelectItem>
                    <SelectItem value="302">302 — Temporary</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <DialogFooter>
                <Button
                  disabled={!fromPath.trim() || !toPath.trim() || !workspace?.id}
                  onClick={async () => {
                    await createRedirect.mutateAsync({
                      data: { workspaceId: workspace!.id, fromPath: fromPath.trim(), toPath: toPath.trim(), statusCode: Number(statusCode) as 301 | 302 },
                    });
                    toast.success("Redirect created");
                    setOpen(false);
                    setFromPath("");
                    setToPath("");
                  }}
                >
                  Create
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : !redirects || redirects.length === 0 ? (
          <p className="text-sm text-muted-foreground">No redirects yet.</p>
        ) : (
          <div className="divide-y rounded-md border">
            {redirects.map((r: any) => (
              <div key={r.id} className="flex items-center justify-between px-4 py-3 text-sm">
                <span>
                  /{r.from_path} → /{r.to_path}
                </span>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">{r.status_code}</Badge>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    onClick={async () => {
                      await deleteRedirect.mutateAsync({ data: { id: r.id } });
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
