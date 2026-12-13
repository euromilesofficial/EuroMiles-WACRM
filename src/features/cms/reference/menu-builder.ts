/**
 * Menu builder — deliberately separate data model from page-hierarchy.ts.
 * Confirmed real distinction from research: a page existing in the site
 * tree does not mean it's in the navigation (Getpublii). Matches
 * `cms_menus` / `cms_menu_items` in migrations-sketch/002.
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
