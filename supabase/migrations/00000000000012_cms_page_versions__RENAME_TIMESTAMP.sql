-- Content-type entries have a real, immutable version/publish/revert
-- system (cms_entry_versions, entries.functions.ts) — pages, the single
-- most important content type in this module, had none: every save
-- overwrote builder_data/html_content permanently, with no way back if
-- an edit broke a published page. Same shape as cms_entry_versions,
-- scoped to pages instead of typed entries.
CREATE TABLE IF NOT EXISTS public.cms_page_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  page_id uuid NOT NULL REFERENCES public.cms_pages(id) ON DELETE CASCADE,
  version_number int NOT NULL,
  label text,
  builder_data jsonb NOT NULL,
  html_content text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (page_id, version_number)
);

ALTER TABLE public.cms_page_versions ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE ON public.cms_page_versions TO authenticated;
GRANT ALL ON public.cms_page_versions TO service_role;

CREATE POLICY "cms_page_versions by workspace member" ON public.cms_page_versions
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth.uid()));

CREATE INDEX IF NOT EXISTS cms_page_versions_page_idx ON public.cms_page_versions(page_id, version_number DESC);
