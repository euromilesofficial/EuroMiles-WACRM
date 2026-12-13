-- cms_pages: page-builder documents (Mailpurse Page.php shape), distinct
-- from cms_entries (generic content-type entries) — a page IS its
-- builder_data document, not a set of typed fields. Sketch only, same
-- caveats as 001-003 (rename timestamp, confirm is_workspace_member).

CREATE TABLE IF NOT EXISTS public.cms_pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  title text NOT NULL,
  slug text NOT NULL,
  status text NOT NULL DEFAULT 'draft', -- draft | published
  builder_data jsonb NOT NULL DEFAULT '{"builder":"euromiles","version":1,"sections":[]}'::jsonb,
  html_content text, -- cached render (render.ts), refreshed on save/publish
  meta jsonb, -- { title, description, keywords, featuredImage } — BuilderMeta shape
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, slug)
);

-- Site-wide layout blocks (header/footer/mega-menu), reused across pages.
-- Mirrors Mailpurse's SiteLayout.php — see MAILPURSE_CMS_CATALOG.md §1.5.
CREATE TABLE IF NOT EXISTS public.cms_site_layouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  type text NOT NULL, -- header | footer | megamenu
  name text NOT NULL,
  builder_data jsonb NOT NULL DEFAULT '{"builder":"euromiles","version":1,"sections":[]}'::jsonb,
  html_content text,
  status text NOT NULL DEFAULT 'draft',
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.cms_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cms_site_layouts ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.cms_pages TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cms_site_layouts TO authenticated;
GRANT ALL ON public.cms_pages, public.cms_site_layouts TO service_role;

CREATE POLICY "cms_pages by workspace member" ON public.cms_pages
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth.uid()));

CREATE POLICY "cms_site_layouts by workspace member" ON public.cms_site_layouts
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth.uid()));

CREATE INDEX IF NOT EXISTS cms_pages_workspace_idx ON public.cms_pages(workspace_id, status);
