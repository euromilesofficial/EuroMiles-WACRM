/**
 * Public delivery endpoint for CMS media (images used in entries, pages,
 * emails). media-upload.ts has returned `/api/public/cms-media/<path>`
 * URLs since this module's first commit, but this route never existed —
 * every uploaded image 404'd (final audit, round 4). Mirrors the real
 * src/routes/api/public/branding/$.ts pattern exactly: private bucket,
 * streamed with the service client, long cache headers (uploads always use
 * a fresh UUID filename, so the bytes at a given path never change).
 */
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/cms-media/$")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const raw = (params as { _splat?: string })._splat ?? "";
        const path = decodeURIComponent(raw).replace(/^\/+/, "");

        if (!path || path.includes("..") || !/^workspace\//.test(path)) {
          return new Response("Not found", { status: 404 });
        }

        const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
        const { data, error } = await supabaseAdmin.storage.from("cms-media").download(path);
        if (error || !data) {
          return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
        }

        const contentType = data.type || "application/octet-stream";
        return new Response(await data.arrayBuffer(), {
          status: 200,
          headers: {
            "content-type": contentType,
            "cache-control": "public, max-age=31536000, immutable",
            "x-content-type-options": "nosniff",
            // SVG is the one format here that can carry a <script> — media-upload.ts
            // scans for it client-side, but that's bypassable by a direct Storage
            // write, so this CSP is the real enforcing control: it disables script
            // execution for this response even if malicious SVG content got stored.
            ...(contentType === "image/svg+xml" ? { "content-security-policy": "script-src 'none'; sandbox" } : {}),
          },
        });
      },
    },
  },
});
