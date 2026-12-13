/**
 * Menu builder — deliberately separate data model from page-hierarchy.ts.
 * Confirmed real distinction from research: a page existing in the site
 * tree does not mean it's in the navigation (Getpublii). Matches
 * `cms_menus` / `cms_menu_items` in migrations-sketch/002.
 *
 * `resolveNavMenus` at the bottom is the one DB-touching export here — it's
 * what actually consumes cms_menus/cms_menu_items at render time (shared by
 * pages.functions.ts and site-layouts.functions.ts, both of which call
 * builder/render.ts's renderDocument, which has no DB access by design).
 * Before round 5 this was a fully CRUD'able admin screen (cms.menus.tsx)
 * with no consumer anywhere in the app.
 */

export type MenuItem = {
  id: string;
  menuId: string;
  /** Points at a CMS page, OR an external/manual URL — never both, matches the SQL CHECK constraint. */
  pageId: string | null;
  externalUrl: string | null;
  label: string;
  parentItemId: string | null; // nested dropdown
  sortOrder: number;
};

export type Menu = {
  id: string;
  workspaceId: string;
  name: string; // "Header Nav", "Footer Nav", etc. — a workspace can have several
};

export type MenuItemTreeNode = MenuItem & { children: MenuItemTreeNode[] };

/** Builds the nested dropdown structure the menu editor (and the public nav render) both consume. */
export function buildMenuTree(items: readonly MenuItem[]): MenuItemTreeNode[] {
  const nodes = new Map<string, MenuItemTreeNode>();
  for (const item of items) nodes.set(item.id, { ...item, children: [] });
  const roots: MenuItemTreeNode[] = [];
  for (const node of nodes.values()) {
    if (node.parentItemId && nodes.has(node.parentItemId)) {
      nodes.get(node.parentItemId)!.children.push(node);
    } else {
      roots.push(node);
    }
  }
  const bySortOrder = (a: MenuItemTreeNode, b: MenuItemTreeNode) => a.sortOrder - b.sortOrder;
  roots.sort(bySortOrder);
  for (const node of nodes.values()) node.children.sort(bySortOrder);
  return roots;
}

/**
 * Validates a reorder/renest drag-drop operation before writing it.
 * Mirrors page-hierarchy.ts's `wouldCreateCycle` — same shape of bug,
 * same fix: an item can never become its own ancestor.
 */
export function wouldCreateMenuCycle(
  itemId: string,
  newParentItemId: string,
  allItems: ReadonlyMap<string, MenuItem>,
): boolean {
  if (itemId === newParentItemId) return true;
  let current = allItems.get(newParentItemId);
  const seen = new Set<string>();
  while (current) {
    if (current.id === itemId || seen.has(current.id)) return true;
    seen.add(current.id);
    current = current.parentItemId ? allItems.get(current.parentItemId) : undefined;
  }
  return false;
}

/**
 * Resolves a menu item's effective href and whether its target page is
 * missing/unpublished — the editor should show a warning badge for either
 * case rather than silently linking to a 404 or a draft.
 */
export function resolveMenuItemHref(
  item: MenuItem,
  pages: ReadonlyMap<string, { path: string; state: "draft" | "published" | "trashed" }>,
): { href: string; warning: "missing_page" | "unpublished_page" | null } {
  if (item.externalUrl) return { href: item.externalUrl, warning: null };
  if (!item.pageId) return { href: "#", warning: "missing_page" };
  const page = pages.get(item.pageId);
  if (!page) return { href: "#", warning: "missing_page" };
  if (page.state !== "published") return { href: `/${page.path}`, warning: "unpublished_page" };
  return { href: `/${page.path}`, warning: null };
}

type ResolvedMenuNode = { label: string; url: string; children: ResolvedMenuNode[] };

/** Collects every distinct cms_menus id a nav_menu widget in a document is bound to. */
function collectNavMenuIds(doc: { sections?: Array<{ columns?: Array<{ widgets?: Array<{ type: string; props?: Record<string, unknown> }> }> }> }): string[] {
  const ids = new Set<string>();
  for (const section of doc.sections ?? []) {
    for (const column of section.columns ?? []) {
      for (const widget of column.widgets ?? []) {
        const id = widget.type === "nav_menu" ? widget.props?.nav_menu_id : undefined;
        if (typeof id === "string") ids.add(id);
      }
    }
  }
  return [...ids];
}

/**
 * Core resolver: given a set of cms_menus ids, fetches their cms_menu_items
 * (+ the pages any item links to, for real href/published-state), builds
 * each menu's nested tree, and resolves every node to a real {label, url,
 * children} link — shared by both real consumers below.
 */
async function fetchResolvedMenus(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  menuIds: string[],
): Promise<Map<string, ResolvedMenuNode[]>> {
  const resolved = new Map<string, ResolvedMenuNode[]>();
  if (menuIds.length === 0) return resolved;

  const { data: itemRows, error: itemsError } = await supabase.from("cms_menu_items").select("*").in("menu_id", menuIds);
  if (itemsError) throw itemsError;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pageIds = [...new Set((itemRows ?? []).map((r: any) => r.page_id).filter((id: unknown): id is string => typeof id === "string"))];
  const pagesMap = new Map<string, { path: string; state: "draft" | "published" | "trashed" }>();
  if (pageIds.length > 0) {
    const { data: pageRows, error: pagesError } = await supabase.from("cms_pages").select("id, path, status").in("id", pageIds);
    if (pagesError) throw pagesError;
    for (const p of pageRows ?? []) pagesMap.set(p.id, { path: p.path, state: p.status === "published" ? "published" : p.status === "draft" ? "draft" : "trashed" });
  }

  const itemsByMenu = new Map<string, MenuItem[]>();
  for (const row of itemRows ?? []) {
    const item: MenuItem = {
      id: row.id,
      menuId: row.menu_id,
      pageId: row.page_id,
      externalUrl: row.external_url,
      label: row.label,
      parentItemId: row.parent_item_id,
      sortOrder: row.sort_order ?? 0,
    };
    const list = itemsByMenu.get(item.menuId) ?? [];
    list.push(item);
    itemsByMenu.set(item.menuId, list);
  }

  function toResolved(node: MenuItemTreeNode): ResolvedMenuNode {
    return { label: node.label, url: resolveMenuItemHref(node, pagesMap).href, children: node.children.map(toResolved) };
  }

  for (const menuId of menuIds) {
    const tree = buildMenuTree(itemsByMenu.get(menuId) ?? []);
    resolved.set(menuId, tree.map(toResolved));
  }
  return resolved;
}

/**
 * Resolves every nav_menu widget's bound cms_menus row into a real nested
 * link tree, for render.ts's RenderContext.menus — one of the two real
 * consumers of cms_menus/cms_menu_items (the other is `listMenusForEditor`
 * below). Before round 5, cms.menus.tsx could CRUD menus but nothing ever
 * read them back.
 */
export async function resolveNavMenus(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  doc: { sections?: Array<{ columns?: Array<{ widgets?: Array<{ type: string; props?: Record<string, unknown> }> }> }> },
): Promise<Map<string, ResolvedMenuNode[]>> {
  return fetchResolvedMenus(supabase, collectNavMenuIds(doc));
}

export type EditorMenuItem = { type: "link" | "dropdown"; label: string; url: string; children: EditorMenuItem[] };
export type EditorMenu = { id: string; name: string; items: EditorMenuItem[] };

function toEditorItem(node: ResolvedMenuNode): EditorMenuItem {
  return { type: node.children.length > 0 ? "dropdown" : "link", label: node.label, url: node.url, children: node.children.map(toEditorItem) };
}

/**
 * Resolves every one of a workspace's saved menus into the shape the real
 * nav_menu widget's own inspector (navMenuInspectors.jsx's `navMenus` prop)
 * expects: `{id, name, items}`, items pre-nested as `{type, label, url,
 * children}`. Without this, the "— Select a menu —" dropdown in the page
 * builder has nothing to show — it has no fetch of its own, it only reads
 * whatever its caller (PageBuilderMount.tsx) passes in as a prop.
 */
export async function listMenusForEditor(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  workspaceId: string,
): Promise<EditorMenu[]> {
  const { data: menuRows, error } = await supabase.from("cms_menus").select("id, name").eq("workspace_id", workspaceId);
  if (error) throw error;
  const menus: Array<{ id: string; name: string }> = menuRows ?? [];
  const resolved = await fetchResolvedMenus(
    supabase,
    menus.map((m) => m.id),
  );
  return menus.map((m) => ({ id: m.id, name: m.name, items: (resolved.get(m.id) ?? []).map(toEditorItem) }));
}
