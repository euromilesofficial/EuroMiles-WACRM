/**
 * Reusable component library — wires cms_components (real table since
 * migration 00000000000002, previously had zero CRUD or screen). A
 * component is a saved builder section (same shape the page builder
 * already uses). "Save current page as component" lives on the page
 * editor; this screen is the library itself — view, rename via re-save,
 * delete. Placing a saved component back into a page's canvas (as a live
 * reference rather than a one-off copy) is not wired — see
 * docs/cms/CMS_MANIFEST.md.
 */
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AppTopbar } from "@/components/app/app-topbar";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useComponents, useDeleteComponent } from "@/features/cms/hooks/use-cms";

export const Route = createFileRoute("/_authenticated/cms/components")({
  component: ComponentsPage,
});

function ComponentsPage() {
  const { data: workspace } = useCurrentWorkspace();
  const { data: components, isLoading } = useComponents(workspace?.id);
  const deleteComponent = useDeleteComponent();

  return (
    <div className="flex h-full flex-col">
      <AppTopbar title="Reusable components" />
      <div className="flex-1 overflow-y-auto p-6">
        <p className="mb-4 text-sm text-muted-foreground">
          Saved sections you can reuse across pages. Save one from a page's builder toolbar.
        </p>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : !components || components.length === 0 ? (
          <p className="text-sm text-muted-foreground">No saved components yet.</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {components.map((c: any) => (
              <Card key={c.id}>
                <CardHeader className="flex-row items-center justify-between space-y-0">
                  <CardTitle className="text-base">{c.name}</CardTitle>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    onClick={async () => {
                      await deleteComponent.mutateAsync({ data: { id: c.id } });
                      toast.success("Deleted");
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </CardHeader>
                <CardContent>
                  <p className="text-xs text-muted-foreground">Updated {new Date(c.updated_at).toLocaleDateString()}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
