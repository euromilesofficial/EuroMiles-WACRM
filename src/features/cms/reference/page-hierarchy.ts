/**
 * Page hierarchy (site tree) — pure, dependency-free logic. Operates on
 * plain objects so it's testable without a database; the server-function
 * wrapper (Arena builds this against the real `cms_entries` table from
 * migrations-sketch/002) just loads rows, calls these, and writes back.
 *
 * Matches the real schema added in 002_cms_enterprise_additions.sql:
 * `cms_entries.parent_page_id`, `cms_entries.slug`, `cms_entries.path`.
 */

export type PageNode = {
  id: string;
  parentPageId: string | null;
  slug: string;
  /** Denormalised full path, e.g. "about/team". Recomputed by `computePath`. */
  path: string;
  title: string;
};

/** Builds a page's full path by walking its parent chain. O(depth), depth is small in practice. */
export function computePath(page: PageNode, allPages: ReadonlyMap<string, PageNode>): string {
  const segments: string[] = [page.slug];
  let current = page;
  const seen = new Set<string>([page.id]); // guards against a corrupted cycle
  while (current.parentPageId) {
    const parent = allPages.get(current.parentPageId);
    if (!parent || seen.has(parent.id)) break; // missing parent or cycle: stop, don't loop forever
    segments.unshift(parent.slug);
    seen.add(parent.id);
    current = parent;
  }
  return segments.join("/");
}

/**
 * Recomputes `path` for a page and every one of its descendants (needed
 * after a move or a slug rename, since children's paths depend on it).
 * Returns `{ pageId: newPath }` for every page that actually changed —
 * only write those rows, and only create redirects (see redirects.ts)
 * for entries whose path changed, not the whole tree.
 */
export function recomputeSubtreePaths(
  rootId: string,
  allPages: ReadonlyMap<string, PageNode>,
): Map<string, string> {
  const changed = new Map<string, string>();
  const byParent = new Map<string, PageNode[]>();
  for (const p of allPages.values()) {
    if (!p.parentPageId) continue;
    const list = byParent.get(p.parentPageId) ?? [];
    list.push(p);
    byParent.set(p.parentPageId, list);
  }

  function visit(pageId: string) {
    const page = allPages.get(pageId);
    if (!page) return;
    const newPath = computePath(page, allPages);
    if (newPath !== page.path) changed.set(page.id, newPath);
    for (const child of byParent.get(pageId) ?? []) visit(child.id);
  }
  visit(rootId);
  return changed;
}

/** Rejects a move that would make a page its own ancestor. Check BEFORE writing parentPageId. */
export function wouldCreateCycle(
  pageId: string,
  newParentId: string,
  allPages: ReadonlyMap<string, PageNode>,
): boolean {
  if (pageId === newParentId) return true;
  let current = allPages.get(newParentId);
  const seen = new Set<string>();
  while (current) {
    if (current.id === pageId || seen.has(current.id)) return true;
    seen.add(current.id);
    current = current.parentPageId ? allPages.get(current.parentPageId) : undefined;
  }
  return false;
}

/** Breadcrumb trail, root first — for the Pages-list tree view and the public page header. */
export function breadcrumb(page: PageNode, allPages: ReadonlyMap<string, PageNode>): PageNode[] {
  const trail: PageNode[] = [page];
  let current = page;
  const seen = new Set<string>([page.id]);
  while (current.parentPageId) {
    const parent = allPages.get(current.parentPageId);
    if (!parent || seen.has(parent.id)) break;
    trail.unshift(parent);
    seen.add(parent.id);
    current = parent;
  }
  return trail;
}

/**
 * Builds the nested tree structure the Pages-list "tree view" renders
 * (the flat searchable table from the original spec stays too — this is
 * the additional tree view enterprise CMSs also offer, per the research).
 */
export type PageTreeNode = PageNode & { children: PageTreeNode[] };

export function buildTree(allPages: ReadonlyMap<string, PageNode>): PageTreeNode[] {
  const nodes = new Map<string, PageTreeNode>();
  for (const p of allPages.values()) nodes.set(p.id, { ...p, children: [] });
  const roots: PageTreeNode[] = [];
  for (const node of nodes.values()) {
    if (node.parentPageId && nodes.has(node.parentPageId)) {
      nodes.get(node.parentPageId)!.children.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}
