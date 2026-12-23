import { createFileRoute } from "@tanstack/react-router";

/**
 * Public delivery endpoint for branding assets (logos, favicon, PWA icons).
 *
 * The `branding` bucket is private (public buckets are disabled on this
 * platform), but favicons, manifest icons, and login-screen logos must load
 * for signed-out visitors and for the OS when installing the PWA. This route
 * streams the object with the service client and long cache headers. Uploads
 * always use a fresh UUID filename, so the bytes at a given path never change.
 */
const BRANDING_EXT_MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  svg: "image/svg+xml",
  gif: "image/gif",
  ico: "image/x-icon",
};

/**
 * Resolves a concrete MIME type for a branding asset so `nosniff` never blocks
 * valid images when storage returns an empty or generic `application/octet-stream` type.
 */
export function resolveBrandingContentType(path: string, blobType?: string | null): string {
  const normalizedBlobType = blobType?.trim();
  if (normalizedBlobType && normalizedBlobType !== "application/octet-stream") {
    return normalizedBlobType;
  }
  const cleanPath = path.split(/[?#]/)[0] ?? "";
  const ext = cleanPath.split(".").pop()?.toLowerCase();
  if (ext && cleanPath.includes(".") && ext in BRANDING_EXT_MIME) {
    return BRANDING_EXT_MIME[ext];
  }
  return "application/octet-stream";
}

export const Route = createFileRoute("/api/public/branding/$")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const raw = (params as { _splat?: string })._splat ?? "";
        let decoded: string;
        try {
          decoded = decodeURIComponent(raw);
        } catch {
          return new Response("Not found", { status: 404 });
        }
        const path = decoded.replace(/^\/+/, "");

        // Only serve the namespaces the uploader writes to, and never
        // allow traversal out of them.
        if (!path || path.includes("..") || !/^(platform|org|workspace)\//.test(path)) {
          return new Response("Not found", { status: 404 });
        }

        try {
          const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
          const { data, error } = await supabaseAdmin.storage.from("branding").download(path);
          if (error || !data) {
            return new Response("Not found", {
              status: 404,
              headers: { "cache-control": "no-store" },
            });
          }

          return new Response(await data.arrayBuffer(), {
            status: 200,
            headers: {
              "content-type": resolveBrandingContentType(path, data.type),
              "cache-control": "public, max-age=31536000, immutable",
              "x-content-type-options": "nosniff",
            },
          });
        } catch {
          return new Response("Failed to load branding asset", {
            status: 500,
            headers: { "cache-control": "no-store" },
          });
        }
      },
    },
  },
});
