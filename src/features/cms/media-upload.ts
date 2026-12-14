/**
 * CMS content-image uploads.
 *
 * Mirrors the real `src/lib/branding/upload.ts` pattern exactly (direct
 * Supabase storage upload from the client, workspace-scoped path, UUID-
 * prefixed filename) rather than inventing a new convention — the only
 * change is the bucket (`cms-media` instead of `branding`) and that a page
 * image is workspace-scoped only, no platform/org tier.
 *
 * NEW: needs a `cms-media` storage bucket created (migration or Supabase
 * dashboard) with the same RLS shape as the `branding` bucket, scoped to
 * `workspace/<workspaceId>/...`. Not created by this file.
 */
import { supabase } from "@/integrations/supabase/client";
import { sbAny } from "@/lib/supabase/untyped";

export const CMS_MEDIA_MAX_BYTES = 10 * 1024 * 1024;

export const CMS_MEDIA_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/svg+xml",
  "image/gif",
] as const;

function safeName(name: string): string {
  const cleaned = name.trim().replace(/[^\w.-]+/g, "-").replace(/-+/g, "-").slice(-80);
  return cleaned.replace(/^[-.]+/, "") || "asset";
}

export function validateCmsImageFile(file: File): string | null {
  if (!(CMS_MEDIA_MIME_TYPES as readonly string[]).includes(file.type || "")) {
    return "Use a PNG, JPG, WEBP, SVG, or GIF image.";
  }
  if (file.size > CMS_MEDIA_MAX_BYTES) return "Image must be 10 MB or smaller.";
  return null;
}

/**
 * SVG-specific XSS content scan, ported from Mailpurse's PageController's
 * upload-image rule (MAILPURSE_CMS_CATALOG.md §1.6: SVG is the one image
 * format that can carry executable script, so it gets a dedicated check
 * the other raster formats don't need). This is a client-side gate only —
 * see cms-media/$.ts for the server-side CSP header that's the actual
 * enforcing control, since a client check alone can't stop a direct
 * Storage write bypassing this function.
 */
export async function scanSvgForXss(file: File): Promise<string | null> {
  if (file.type !== "image/svg+xml") return null;
  const text = await file.text();
  if (/<\s*script|on\w+\s*=|javascript:|<\s*foreignObject/i.test(text)) {
    return "This SVG contains script or event-handler content and can't be uploaded.";
  }
  return null;
}

/**
 * Uploads one CMS content image and returns its delivery URL, in the same
 * `{ url }` shape the Mailpurse components (`imageUploadControl.jsx`,
 * `InlineEditToolbar.jsx`) already expect from their old Laravel endpoint —
 * so those two call sites need only a function swap, not a response-shape
 * rewrite.
 */
export async function uploadCmsImage(file: File, workspaceId: string): Promise<{ url: string }> {
  const invalid = validateCmsImageFile(file);
  if (invalid) throw new Error(invalid);
  const svgIssue = await scanSvgForXss(file);
  if (svgIssue) throw new Error(svgIssue);

  const id =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const path = `workspace/${workspaceId}/${id}-${safeName(file.name)}`;

  const { error } = await supabase.storage.from("cms-media").upload(path, file, {
    contentType: file.type || "application/octet-stream",
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) {
    throw new Error(
      /row-level security|not authorized|permission/i.test(error.message)
        ? "You do not have permission to upload images to this workspace."
        : error.message,
    );
  }

  return { url: `/api/public/cms-media/${path}` };
}

export type CmsMediaAsset = { path: string; url: string; name: string; sizeBytes: number; createdAt: string | null };

/**
 * Lists previously uploaded images for a workspace — there was no "pick an
 * existing asset" UI; every media field/widget could only upload a brand
 * new file (final audit, round 4). Direct storage list, same client-side
 * convention as the upload above (RLS already scopes to the caller's own
 * workspace folder via cms_media_workspace_select).
 */
export async function listCmsMedia(workspaceId: string): Promise<CmsMediaAsset[]> {
  const { data, error } = await supabase.storage.from("cms-media").list(`workspace/${workspaceId}`, {
    limit: 200,
    sortBy: { column: "created_at", order: "desc" },
  });
  if (error) throw error;
  return (data ?? [])
    .filter((item) => item.id)
    .map((item) => ({
      path: `workspace/${workspaceId}/${item.name}`,
      url: `/api/public/cms-media/workspace/${workspaceId}/${item.name}`,
      name: item.name,
      sizeBytes: item.metadata?.size ?? 0,
      createdAt: item.created_at ?? null,
    }));
}

export async function deleteCmsMedia(path: string): Promise<void> {
  const { error } = await supabase.storage.from("cms-media").remove([path]);
  if (error) throw error;
}

export type CmsMediaAssetMetadata = {
  altText: string | null;
  title: string | null;
  caption: string | null;
  description: string | null;
};

/**
 * Ports ElmapiCMS's AssetMetadata (alt text/title/caption/description kept
 * alongside the raw storage object, cms_media_assets). Direct-client reads/
 * writes, same convention as every other function in this file — RLS on
 * cms_media_assets already scopes rows to the caller's workspace.
 */
export async function getCmsMediaMetadata(workspaceId: string, storagePath: string): Promise<CmsMediaAssetMetadata> {
  const { data, error } = await sbAny(supabase)
    .from("cms_media_assets")
    .select("alt_text, title, caption, description")
    .eq("workspace_id", workspaceId)
    .eq("storage_path", storagePath)
    .maybeSingle();
  if (error) throw error;
  return {
    altText: data?.alt_text ?? null,
    title: data?.title ?? null,
    caption: data?.caption ?? null,
    description: data?.description ?? null,
  };
}

export async function saveCmsMediaMetadata(
  workspaceId: string,
  storagePath: string,
  metadata: CmsMediaAssetMetadata,
): Promise<void> {
  const { error } = await sbAny(supabase).from("cms_media_assets").upsert(
    {
      workspace_id: workspaceId,
      storage_path: storagePath,
      alt_text: metadata.altText,
      title: metadata.title,
      caption: metadata.caption,
      description: metadata.description,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "workspace_id,storage_path" },
  );
  if (error) throw error;
}

export async function deleteCmsMediaMetadata(workspaceId: string, storagePath: string): Promise<void> {
  const { error } = await sbAny(supabase).from("cms_media_assets").delete().eq("workspace_id", workspaceId).eq("storage_path", storagePath);
  if (error) throw error;
}
