-- Ports ElmapiCMS's ColumnSetting (ELMAPICMS_FULL_CATALOG.md §2) — per-
-- user, per-page customizable list-view columns. This is a personal UI
-- preference (which field columns to show on the entries list), not
-- workspace-shared content, so it's scoped to the owning user only, not
-- is_workspace_member like every other cms_* table.
CREATE TABLE IF NOT EXISTS public.cms_column_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  page text NOT NULL, -- e.g. "entries:<content_type_id>"
  settings jsonb NOT NULL DEFAULT '{}'::jsonb, -- { "columns": ["title", "field_x", ...] }
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, page)
);

ALTER TABLE public.cms_column_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY cms_column_settings_own_rows
  ON public.cms_column_settings FOR ALL
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
