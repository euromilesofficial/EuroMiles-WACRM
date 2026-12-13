-- Self-hosted template gallery — explicitly NOT Mailpurse's own gallery
-- (that one proxies to a vendor API with a hardcoded product secret, not
-- portable — see docs/cms/MAILPURSE_CMS_CATALOG.md §3). This is the
-- PublicTemplate/PublicTemplateCategory data-model shape that section
-- recommended building instead, generalized to serve both page and email
-- templates via `kind`. Sketch only, same rename/is_workspace_member
-- caveats as 001-004.

CREATE TABLE IF NOT EXISTS public.cms_template_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid REFERENCES public.workspaces(id) ON DELETE CASCADE, -- NULL = global/built-in category, available to every workspace
  name text NOT NULL,
  slug text NOT NULL,
  sort_order int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS public.cms_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid REFERENCES public.workspaces(id) ON DELETE CASCADE, -- NULL = built-in, available to every workspace
  category_id uuid REFERENCES public.cms_template_categories(id) ON DELETE SET NULL,
  kind text NOT NULL, -- page | email
  name text NOT NULL,
  description text,
  thumbnail_url text,
  builder_data jsonb NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  is_built_in boolean NOT NULL DEFAULT false,
  usage_count int NOT NULL DEFAULT 0,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.cms_template_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cms_templates ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.cms_template_categories TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cms_templates TO authenticated;
GRANT ALL ON public.cms_template_categories, public.cms_templates TO service_role;

-- Built-ins (workspace_id IS NULL) are readable by everyone; a workspace's
-- own custom templates are scoped to its members same as every other table.
CREATE POLICY "cms_template_categories readable" ON public.cms_template_categories
  FOR SELECT TO authenticated
  USING (workspace_id IS NULL OR public.is_workspace_member(workspace_id, auth.uid()));

CREATE POLICY "cms_template_categories writable by workspace member" ON public.cms_template_categories
  FOR INSERT TO authenticated WITH CHECK (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "cms_template_categories updatable by workspace member" ON public.cms_template_categories
  FOR UPDATE TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "cms_template_categories deletable by workspace member" ON public.cms_template_categories
  FOR DELETE TO authenticated USING (public.is_workspace_member(workspace_id, auth.uid()));

CREATE POLICY "cms_templates readable" ON public.cms_templates
  FOR SELECT TO authenticated
  USING (workspace_id IS NULL OR public.is_workspace_member(workspace_id, auth.uid()));

CREATE POLICY "cms_templates writable by workspace member" ON public.cms_templates
  FOR INSERT TO authenticated WITH CHECK (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "cms_templates updatable by workspace member" ON public.cms_templates
  FOR UPDATE TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "cms_templates deletable by workspace member" ON public.cms_templates
  FOR DELETE TO authenticated USING (public.is_workspace_member(workspace_id, auth.uid()));

CREATE INDEX IF NOT EXISTS cms_templates_kind_idx ON public.cms_templates(kind, is_active);
