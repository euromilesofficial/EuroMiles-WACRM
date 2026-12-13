-- ============================================================================
-- CMS enterprise additions — page hierarchy, menu builder, reusable
-- components, SEO fields, scheduled publishing, redirects.
-- Additive on top of 001_cms_core.sql. Same conventions (workspace_id
-- scoping, RLS via is_workspace_member, GRANT to authenticated/service_role
-- — verify that function name against the live schema, same caveat as 001).
-- ============================================================================

-- ── Page hierarchy (site tree) ──────────────────────────────────────────────
ALTER TABLE public.cms_entries
  ADD COLUMN IF NOT EXISTS parent_page_id uuid REFERENCES public.cms_entries(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS slug text,
  -- Full nested path computed from parent chain, e.g. "about/team". Denormalised
  -- for fast lookup/redirect-checking; recompute on any parent/slug change.
  ADD COLUMN IF NOT EXISTS path text,
  -- SEO fields — first-class on every page, not an afterthought.
  ADD COLUMN IF NOT EXISTS seo_title text,
  ADD COLUMN IF NOT EXISTS seo_description text,
  ADD COLUMN IF NOT EXISTS seo_og_image_url text,
  ADD COLUMN IF NOT EXISTS seo_canonical_url text,
  -- Scheduled publishing — reuse the app's EXISTING scheduled-dispatch cron
  -- pattern (already used for scheduled messages); this column is just the
  -- data side, no new cron infrastructure.
  ADD COLUMN IF NOT EXISTS scheduled_publish_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS cms_entries_workspace_path_uidx
  ON public.cms_entries(workspace_id, path)
  WHERE path IS NOT NULL;

CREATE INDEX IF NOT EXISTS cms_entries_scheduled_idx
  ON public.cms_entries(scheduled_publish_at)
  WHERE scheduled_publish_at IS NOT NULL AND state = 'draft';

-- ── Reusable components ("symbols" / "global widgets") ─────────────────────
-- Generalised, unlike v1's fixed header/footer/announcement-bar idea: ANY
-- saved block can be a component. Pages reference a component by id inside
-- their draft_content/snapshot JSON; editing the component here is what
-- the builder reads at render time for every placement.
CREATE TABLE IF NOT EXISTS public.cms_components (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name text NOT NULL,
  -- Same block-schema shape the page builder already uses for an ordinary
  -- section — a component is just a named, shared instance of that shape.
  content jsonb NOT NULL,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ── Menu builder (separate from the page tree, by design) ───────────────────
CREATE TABLE IF NOT EXISTS public.cms_menus (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name text NOT NULL, -- e.g. "Header Nav", "Footer Nav"
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.cms_menu_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  menu_id uuid NOT NULL REFERENCES public.cms_menus(id) ON DELETE CASCADE,
  -- A menu item either points at a CMS page, or an arbitrary external/manual URL.
  page_id uuid REFERENCES public.cms_entries(id) ON DELETE CASCADE,
  external_url text,
  label text NOT NULL, -- can differ from the page's own title
  parent_item_id uuid REFERENCES public.cms_menu_items(id) ON DELETE CASCADE, -- nested dropdowns
  sort_order int NOT NULL DEFAULT 0,
  CHECK (page_id IS NOT NULL OR external_url IS NOT NULL)
);

-- ── Redirects ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.cms_redirects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  from_path text NOT NULL,
  to_path text NOT NULL,
  status_code int NOT NULL DEFAULT 301,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, from_path)
);
-- Check this table BEFORE the app's normal 404 handling for any unmatched path.

-- ── RLS + grants, same pattern as 001 ───────────────────────────────────────
ALTER TABLE public.cms_components ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cms_menus ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cms_menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cms_redirects ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.cms_components TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cms_menus TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cms_menu_items TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cms_redirects TO authenticated;
GRANT ALL ON public.cms_components, public.cms_menus, public.cms_menu_items, public.cms_redirects TO service_role;

CREATE POLICY "cms_components by workspace member" ON public.cms_components
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth.uid()));

CREATE POLICY "cms_menus by workspace member" ON public.cms_menus
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth.uid()));

CREATE POLICY "cms_menu_items by workspace member" ON public.cms_menu_items
  FOR ALL TO authenticated
  USING (menu_id IN (SELECT id FROM public.cms_menus WHERE public.is_workspace_member(workspace_id, auth.uid())))
  WITH CHECK (menu_id IN (SELECT id FROM public.cms_menus WHERE public.is_workspace_member(workspace_id, auth.uid())));

CREATE POLICY "cms_redirects by workspace member" ON public.cms_redirects
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth.uid()));

-- ============================================================================
-- Arena: the scheduled-publish sweeper should reuse whatever existing
-- pg_cron + /api/public/hooks/* pattern already drains scheduled messages
-- in this codebase (same "every minute" cron convention used throughout) —
-- find that existing scheduler before writing a new one.
-- ============================================================================
