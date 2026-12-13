/**
 * Navigation menu builder — wires cms_menus/cms_menu_items (real tables
 * since migration 00000000000002, previously had zero CRUD or screen).
 * Separate from the page tree by design, same as the real schema comment.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AppTopbar } from "@/components/app/app-topbar";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import {
  useMenus,
  useCreateMenu,
  useDeleteMenu,
  useCreateMenuItem,
  useDeleteMenuItem,
  usePages,
} from "@/features/cms/hooks/use-cms";

export const Route = createFileRoute("/_authenticated/cms/menus")({
  component: MenusPage,
});

function MenusPage() {
  const { data: workspace } = useCurrentWorkspace();
  const { data: menus, isLoading } = useMenus(workspace?.id);
  const { data: pages } = usePages(workspace?.id);
  const createMenu = useCreateMenu();
  const deleteMenu = useDeleteMenu();
  const createMenuItem = useCreateMenuItem();
  const deleteMenuItem = useDeleteMenuItem();

  const [newMenuOpen, setNewMenuOpen] = useState(false);
  const [menuName, setMenuName] = useState("");
  const [itemDialogMenuId, setItemDialogMenuId] = useState<string | null>(null);
  const [itemLabel, setItemLabel] = useState("");
  const [itemTarget, setItemTarget] = useState<"page" | "external">("page");
  const [itemPageId, setItemPageId] = useState("");
  const [itemUrl, setItemUrl] = useState("");

  return (
    <div className="flex h-full flex-col">
      <AppTopbar title="Menus" />
      <div className="flex-1 overflow-y-auto p-6">
        <div className="mb-4 flex justify-end">
          <Dialog open={newMenuOpen} onOpenChange={setNewMenuOpen}>
            <DialogTrigger asChild>
              <Button size="sm">
                <Plus className="mr-1.5 h-4 w-4" /> New menu
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>New menu</DialogTitle>
              </DialogHeader>
              <Input value={menuName} onChange={(e) => setMenuName(e.target.value)} placeholder="e.g. Header Nav" />
              <DialogFooter>
                <Button
                  disabled={!menuName.trim() || !workspace?.id}
                  onClick={async () => {
                    await createMenu.mutateAsync({ data: { workspaceId: workspace!.id, name: menuName.trim() } });
                    toast.success("Menu created");
                    setNewMenuOpen(false);
                    setMenuName("");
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
        ) : !menus || menus.length === 0 ? (
          <p className="text-sm text-muted-foreground">No menus yet.</p>
        ) : (
          <div className="space-y-4">
            {menus.map((menu: any) => (
              <div key={menu.id} className="rounded-md border">
                <div className="flex items-center justify-between border-b px-4 py-2">
                  <h3 className="text-sm font-medium">{menu.name}</h3>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => setItemDialogMenuId(menu.id)}>
                      <Plus className="mr-1.5 h-3.5 w-3.5" /> Add item
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      onClick={async () => {
                        if (!confirm(`Delete menu "${menu.name}"?`)) return;
                        await deleteMenu.mutateAsync({ data: { id: menu.id } });
                        toast.success("Menu deleted");
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                <div className="divide-y">
                  {(menu.cms_menu_items ?? []).length === 0 ? (
                    <p className="px-4 py-3 text-sm text-muted-foreground">No items yet.</p>
                  ) : (
                    menu.cms_menu_items
                      .sort((a: any, b: any) => a.sort_order - b.sort_order)
                      .map((item: any) => (
                        <div key={item.id} className="flex items-center justify-between px-4 py-2 text-sm">
                          <span>
                            {item.label} — {item.page_id ? pages?.find((p: any) => p.id === item.page_id)?.title ?? "(page)" : item.external_url}
                          </span>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 text-muted-foreground hover:text-destructive"
                            onClick={async () => {
                              await deleteMenuItem.mutateAsync({ data: { id: item.id } });
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ))
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Dialog open={!!itemDialogMenuId} onOpenChange={(open) => !open && setItemDialogMenuId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add menu item</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Input value={itemLabel} onChange={(e) => setItemLabel(e.target.value)} placeholder="Label" />
            <Select value={itemTarget} onValueChange={(v) => setItemTarget(v as "page" | "external")}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="page">Link to a page</SelectItem>
                <SelectItem value="external">External URL</SelectItem>
              </SelectContent>
            </Select>
            {itemTarget === "page" ? (
              <Select value={itemPageId} onValueChange={setItemPageId}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose a page" />
                </SelectTrigger>
                <SelectContent>
                  {(pages ?? []).map((p: any) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Input value={itemUrl} onChange={(e) => setItemUrl(e.target.value)} placeholder="https://..." />
            )}
          </div>
          <DialogFooter>
            <Button
              disabled={!itemLabel.trim() || (itemTarget === "page" ? !itemPageId : !itemUrl.trim())}
              onClick={async () => {
                await createMenuItem.mutateAsync({
                  data: {
                    menuId: itemDialogMenuId!,
                    label: itemLabel.trim(),
                    pageId: itemTarget === "page" ? itemPageId : undefined,
                    externalUrl: itemTarget === "external" ? itemUrl.trim() : undefined,
                  },
                });
                toast.success("Item added");
                setItemDialogMenuId(null);
                setItemLabel("");
                setItemPageId("");
                setItemUrl("");
              }}
            >
              Add
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
