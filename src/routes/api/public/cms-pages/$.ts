/**
 * Public page serving — the actual visitor-facing endpoint for a published
 * CMS page. Mirrors PublicPageController::show($slug) (Mailpurse,
 * MAILPURSE_CMS_CATALOG.md §6) — serves the cached html_content rather
 * than re-rendering builder_data on every request.
 *
 * GET /api/public/cms-pages/<path>?workspaceId=<uuid> — a splat route
 * (same real convention as src/routes/api/public/branding/$.ts's
 * `params._splat`), not a single `$slug` segment. Replaces the earlier
 * flat cms-pages.$slug.ts: a page's real `path` (from movePage's
 * hierarchy — "about/team") is multi-segment, and a single-segment
 * route can never resolve it. Root-level pages still work the same way
 * since their path equals their slug (one segment).
 */
import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { resolveMetaTags } from "@/features/cms/reference/seo-and-redirects";
import { tokensToCssVariables } from "@/features/cms/design/design-tokens.functions";
import { DEFAULT_DESIGN_TOKENS } from "@/features/cms/reference/design-system";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

export const Route = createFileRoute("/api/public/cms-pages/$")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const url = new URL(request.url);
        const workspaceId = url.searchParams.get("workspaceId");
        if (!workspaceId) {
          return new Response("workspaceId query param is required", { status: 400 });
        }
        const path = decodeURIComponent((params as { _splat?: string })._splat ?? "").replace(/^\/+|\/+$/g, "");
        if (!path) return new Response("Not found", { status: 404 });

        const supabaseUrl = process.env.SUPABASE_URL;
        const supabaseKey = process.env.SUPABASE_PUBLISHABLE_KEY;
        if (!supabaseUrl || !supabaseKey) {
          return new Response("Server misconfigured", { status: 500 });
        }
        const supabase = createClient<Database>(supabaseUrl, supabaseKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        });

        // Resolve by the real nested path first (set by movePage), falling back
        // to slug for pages that predate path being populated or sit at root.
        const { data: page, error } = await supabase
          .from("cms_pages")
          .select("html_content, status, meta, title, path, slug, seo_canonical_url, seo_noindex")
          .eq("workspace_id", workspaceId)
          .or(`path.eq.${path},slug.eq.${path}`)
          .eq("status", "published")
          .maybeSingle();

        if (error) return new Response("Lookup failed", { status: 500 });

        if (!page) {
          const { data: redirect } = await supabase
            .from("cms_redirects")
            .select("to_path, status_code")
            .eq("workspace_id", workspaceId)
            .eq("from_path", path)
            .maybeSingle();
          if (redirect) {
            return new Response(null, { status: redirect.status_code, headers: { Location: `/${redirect.to_path}` } });
          }
          return new Response("Not found", { status: 404 });
        }

        const meta = (page.meta ?? {}) as { title?: string; description?: string; featuredImage?: string };
        const resolved = resolveMetaTags(
          {
            title: page.title,
            path: page.path ?? page.slug,
            seoTitle: meta.title ?? null,
            seoDescription: meta.description ?? null,
            seoOgImageUrl: meta.featuredImage ?? null,
            seoCanonicalUrl: page.seo_canonical_url ?? null,
            seoNoindex: page.seo_noindex === true,
          },
          { siteOrigin: url.origin },
        );

        const { data: tokensRow } = await supabase.from("cms_design_tokens").select("tokens").eq("workspace_id", workspaceId).maybeSingle();
        const designCss = tokensToCssVariables((tokensRow?.tokens as Any) ?? DEFAULT_DESIGN_TOKENS);

        const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${resolved.title}</title>
  ${resolved.noindex ? `<meta name="robots" content="noindex,nofollow" />` : ""}
  ${resolved.description ? `<meta name="description" content="${resolved.description}" />` : ""}
  <link rel="canonical" href="${resolved.canonical}" />
  ${resolved.ogImage ? `<meta property="og:image" content="${resolved.ogImage}" />` : ""}
  <meta property="og:title" content="${resolved.title}" />
  <style>${designCss}</style>
</head>
<body>
${page.html_content ?? ""}
</body>
</html>`;

        return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
      },
    },
  },
});
