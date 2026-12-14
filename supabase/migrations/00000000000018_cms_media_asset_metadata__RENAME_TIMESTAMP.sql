-- Ports ElmapiCMS's AssetMetadata (ELMAPICMS_FULL_CATALOG.md §4: alt text,
-- title, caption, description kept alongside the raw storage object).
-- listCmsMedia/cms.media.tsx (00000000000009) only ever listed storage
-- objects directly — no alt text or caption has ever been persisted for a
-- CMS image, which is a real accessibility/SEO gap for a page builder.
CREATE TABLE IF NOT EXISTS public.cms_media_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  storage_path text NOT NULL,
  alt_text text,
  title text,
  caption text,
  description text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, storage_path)
);

ALTER TABLE public.cms_media_assets ENABLE ROW LEVEL SECURITY;

CREATE POLICY cms_media_assets_workspace_members
  ON public.cms_media_assets FOR ALL
  USING (is_workspace_member(workspace_id, auth.uid()))
  WITH CHECK (is_workspace_member(workspace_id, auth.uid()));
