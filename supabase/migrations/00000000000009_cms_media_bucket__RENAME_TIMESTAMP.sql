-- media-upload.ts has uploaded to the `cms-media` bucket and returned
-- `/api/public/cms-media/<path>` URLs since this module's first commit, but
-- no migration ever created the bucket, and no route ever served that URL
-- (final audit, round 4 — found while wiring the entry editor's upload
-- button, the first real call site to actually exercise this path).
-- Every "uploaded" image would have failed at upload (bucket not found)
-- and, had the bucket existed anyway, 404'd when displayed.
--
-- Private bucket, served through a server-side route (see
-- src/routes/api/public/cms-media/$.ts), same shape as the existing
-- `branding` bucket/route pair.
INSERT INTO storage.buckets (id, name, public)
VALUES ('cms-media', 'cms-media', false)
ON CONFLICT (id) DO NOTHING;

-- Uses is_workspace_member (any member), matching every other CMS table's
-- RLS — not has_workspace_role(owner/admin) like the stricter white-label
-- `branding` bucket, since CMS content editing isn't owner/admin-only here.
CREATE POLICY "cms_media_workspace_insert" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'cms-media'
  AND split_part(name, '/', 1) = 'workspace'
  AND public.is_workspace_member(nullif(split_part(name, '/', 2), '')::uuid, auth.uid())
);

CREATE POLICY "cms_media_workspace_select" ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'cms-media'
  AND split_part(name, '/', 1) = 'workspace'
  AND public.is_workspace_member(nullif(split_part(name, '/', 2), '')::uuid, auth.uid())
);

CREATE POLICY "cms_media_workspace_delete" ON storage.objects
FOR DELETE TO authenticated
USING (
  bucket_id = 'cms-media'
  AND split_part(name, '/', 1) = 'workspace'
  AND public.is_workspace_member(nullif(split_part(name, '/', 2), '')::uuid, auth.uid())
);
