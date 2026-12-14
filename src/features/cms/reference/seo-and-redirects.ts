/**
 * SEO meta-tag generation + redirect handling. Matches the `seo_*` columns
 * on `cms_entries` and the `cms_redirects` table, both in
 * migrations-sketch/002_cms_enterprise_additions.sql.
 */

export type CmsSeoFields = {
  seoTitle: string | null;
  seoDescription: string | null;
  seoOgImageUrl: string | null;
  seoCanonicalUrl: string | null;
  seoNoindex?: boolean;
};

export type ResolvedMetaTags = {
  title: string;
  description: string | null;
  ogImage: string | null;
  canonical: string | null;
  noindex: boolean;
};

/**
 * Falls back sensibly when a page has no explicit SEO fields filled in —
 * use the page title and, optionally, a site-wide default description/
 * image (pass `siteDefaults` from the workspace's branding settings,
 * which this app already has per the base product's white-label system).
 */
export function resolveMetaTags(
  entry: { title: string; path: string } & CmsSeoFields,
  siteDefaults: { defaultDescription?: string; defaultOgImage?: string; siteOrigin: string },
): ResolvedMetaTags {
  return {
    title: entry.seoTitle?.trim() || entry.title,
    description: entry.seoDescription?.trim() || siteDefaults.defaultDescription || null,
    ogImage: entry.seoOgImageUrl?.trim() || siteDefaults.defaultOgImage || null,
    canonical: entry.seoCanonicalUrl?.trim() || `${siteDefaults.siteOrigin}/${entry.path}`,
    noindex: entry.seoNoindex === true,
  };
}

// ── Redirects ────────────────────────────────────────────────────────────

export type CmsRedirect = {
  id: string;
  workspaceId: string;
  fromPath: string;
  toPath: string;
  statusCode: 301 | 302;
};

/**
 * Call this BEFORE the app's normal 404 handling for any unmatched CMS
 * path — a single indexed lookup against `cms_redirects.from_path`
 * (see the unique index in the migration). Chains up to `maxHops` in
 * case of A→B→C redirects, refusing to loop forever.
 */
export function resolveRedirect(
  path: string,
  redirects: ReadonlyMap<string, CmsRedirect>,
  maxHops = 5,
): { to: string; statusCode: 301 | 302 } | null {
  let current = path;
  const seen = new Set<string>();
  for (let i = 0; i < maxHops; i++) {
    const hit = redirects.get(current);
    if (!hit) return seen.size ? { to: current, statusCode: 301 } : null;
    if (seen.has(hit.toPath)) return null; // redirect loop — refuse rather than hang
    seen.add(current);
    current = hit.toPath;
  }
  return { to: current, statusCode: 301 };
}

/**
 * Call this whenever a page's `path` changes (manual slug edit, or a
 * hierarchy move — see page-hierarchy.ts's `recomputeSubtreePaths`).
 * Returns the redirect row to insert; the caller decides whether to
 * prompt the user or create it automatically (the spec says "offer to
 * create," not "always create" — a page that was never published yet
 * doesn't need one).
 */
export function buildRedirectForPathChange(
  workspaceId: string,
  oldPath: string,
  newPath: string,
): Omit<CmsRedirect, "id"> | null {
  if (oldPath === newPath) return null;
  return { workspaceId, fromPath: oldPath, toPath: newPath, statusCode: 301 };
}
