/**
 * Per-workspace sitemap for CMS-published pages. Distinct from the
 * platform's own src/routes/sitemap[.]xml.ts (booking pages, vcards,
 * legal pages on the platform's own marketing domain) — this covers
 * published cms_pages, served per-workspace via ?workspaceId=, the same
 * query-param convention cms-pages/$.ts and cms-media/$.ts already use
 * (this module has no custom-domain mapping yet).
 */
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/cms-sitemap.xml")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const workspaceId = url.searchParams.get("workspaceId");
        if (!workspaceId) {
          return new Response("workspaceId query param is required", { status: 400 });
        }

        const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
        const { data: pages, error } = await supabaseAdmin
          .from("cms_pages")
          .select("path, slug, updated_at")
          .eq("workspace_id", workspaceId)
          .eq("status", "published")
          .eq("seo_noindex", false);
        if (error) return new Response("Lookup failed", { status: 500 });

        const urls = (pages ?? []).map((p) => {
          const path = p.path ?? p.slug;
          const lastmod = p.updated_at ? new Date(p.updated_at).toISOString().split("T")[0] : undefined;
          return [`  <url>`, `    <loc>${url.origin}/${path}</loc>`, lastmod ? `    <lastmod>${lastmod}</lastmod>` : "", `  </url>`]
            .filter(Boolean)
            .join("\n");
        });

        const xml = [`<?xml version="1.0" encoding="UTF-8"?>`, `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`, ...urls, `</urlset>`].join("\n");

        return new Response(xml, { headers: { "Content-Type": "application/xml", "Cache-Control": "public, max-age=3600" } });
      },
    },
  },
});
