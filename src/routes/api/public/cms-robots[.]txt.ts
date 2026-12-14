/**
 * Per-workspace robots.txt for CMS-published pages — points at
 * cms-sitemap.xml. See that file's header for why this is separate from
 * the platform's own top-level sitemap/robots.
 */
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/cms-robots.txt")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const workspaceId = url.searchParams.get("workspaceId");
        const sitemapLine = workspaceId ? `Sitemap: ${url.origin}/api/public/cms-sitemap.xml?workspaceId=${workspaceId}\n` : "";
        return new Response(`User-agent: *\nAllow: /\n${sitemapLine}`, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
      },
    },
  },
});
