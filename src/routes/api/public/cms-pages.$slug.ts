/**
 * Public page serving — the actual visitor-facing endpoint for a published
 * CMS page. Mirrors PublicPageController::show($slug) (Mailpurse,
 * MAILPURSE_CMS_CATALOG.md §6) — serves the cached html_content rather
 * than re-rendering builder_data on every request.
 *
 * GET /api/public/cms-pages/:slug?workspaceId=<uuid>
 * No auth — published pages are public by definition. Uses the publishable
 * key only (never the service role), matching this repo's /api/public/*
 * delivery-URL convention already established by src/lib/branding/upload.ts.
 */
import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { resolveMetaTags } from "@/features/cms/reference/seo-and-redirects";

export const Route = createFileRoute("/api/public/cms-pages/$slug")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const url = new URL(request.url);
        const workspaceId = url.searchParams.get("workspaceId");
        if (!workspaceId) {
          return new Response("workspaceId query param is required", { status: 400 });
        }

        const supabaseUrl = process.env.SUPABASE_URL;
        const supabaseKey = process.env.SUPABASE_PUBLISHABLE_KEY;
        if (!supabaseUrl || !supabaseKey) {
          return new Response("Server misconfigured", { status: 500 });
        }
        const supabase = createClient<Database>(supabaseUrl, supabaseKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        });

        const { data: page, error } = await supabase
          .from("cms_pages")
          .select("html_content, status, meta, title, path, slug, seo_canonical_url")
          .eq("workspace_id", workspaceId)
          .eq("slug", params.slug)
          .eq("status", "published")
          .maybeSingle();

        if (error) return new Response("Lookup failed", { status: 500 });

        if (!page) {
          // Check cms_redirects before the normal 404, per seo-and-redirects.ts —
          // previously this check didn't exist anywhere, so a renamed page's old
          // URL just 404'd instead of redirecting.
          const { data: redirect } = await supabase
            .from("cms_redirects")
            .select("to_path, status_code")
            .eq("workspace_id", workspaceId)
            .eq("from_path", params.slug)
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
          },
          { siteOrigin: url.origin },
        );

        const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${resolved.title}</title>
  ${resolved.description ? `<meta name="description" content="${resolved.description}" />` : ""}
  <link rel="canonical" href="${resolved.canonical}" />
  ${resolved.ogImage ? `<meta property="og:image" content="${resolved.ogImage}" />` : ""}
  <meta property="og:title" content="${resolved.title}" />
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
