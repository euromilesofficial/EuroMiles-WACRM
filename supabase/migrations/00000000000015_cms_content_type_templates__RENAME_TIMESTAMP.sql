-- Ports ElmapiCMS's CollectionTemplate (ELMAPICMS_FULL_CATALOG.md §2) — a
-- reusable schema starter kit, distinct from the page-template gallery
-- (cms_templates, which stores page/email BODY content, not field
-- schemas). cms_content_types/cms_fields already exist; nothing let an
-- admin save one content type's field layout and reapply it to a new one.
CREATE TABLE IF NOT EXISTS public.cms_content_type_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  -- Flat array of cms_fields-shaped rows (type/name/label/description/
  -- placeholder/options/validations/sort_order), each field object carrying
  -- an index-based parent reference in "parent_index" instead of a real
  -- parent_field_id, since nested group fields need to be re-parented to
  -- freshly-generated ids on every apply.
  fields jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_singleton boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS cms_content_type_templates_workspace_idx ON public.cms_content_type_templates(workspace_id, created_at);

ALTER TABLE public.cms_content_type_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY cms_content_type_templates_workspace_members
  ON public.cms_content_type_templates FOR ALL
  USING (is_workspace_member(workspace_id, auth.uid()))
  WITH CHECK (is_workspace_member(workspace_id, auth.uid()));
