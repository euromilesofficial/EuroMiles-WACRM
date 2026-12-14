-- cms_page_versions (00000000000012) gave pages real publish/revert
-- versioning; site layouts (header/footer/mega-menu, global chrome reused
-- on every page) never got the same treatment — arguably higher blast
-- radius than a single page, since a broken header/footer breaks every
-- page that uses it. Same shape, same invariant (snapshot on publish
-- only, revert re-publishes as a new version).
CREATE TABLE IF NOT EXISTS public.cms_site_layout_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  site_layout_id uuid NOT NULL REFERENCES public.cms_site_layouts(id) ON DELETE CASCADE,
  version_number int NOT NULL,
  label text,
  builder_data jsonb NOT NULL,
  html_content text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (site_layout_id, version_number)
);

CREATE INDEX IF NOT EXISTS cms_site_layout_versions_layout_idx ON public.cms_site_layout_versions(site_layout_id, version_number DESC);

ALTER TABLE public.cms_site_layout_versions ENABLE ROW LEVEL SECURITY;

CREATE POLICY cms_site_layout_versions_workspace_members
  ON public.cms_site_layout_versions FOR ALL
  USING (is_workspace_member(workspace_id, auth.uid()))
  WITH CHECK (is_workspace_member(workspace_id, auth.uid()));
