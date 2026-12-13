-- ============================================================================
-- CMS core tables — draft/sketch for Arena, follows this repo's existing
-- migration conventions exactly (workspace_id scoping, RLS via
-- is_workspace_member, GRANT to authenticated/service_role).
--
-- Field types and the draft/publish-version rule are ported from
-- ElmapiCMS (see ../reference/field-types.ts and
-- ../reference/content-versioning.ts). Verify this file still matches
-- those two reference files before applying — this SQL was written
-- alongside them, not generated from them automatically.
-- ============================================================================

-- ── Content types (ElmapiCMS: "collections") ───────────────────────────────
CREATE TABLE IF NOT EXISTS public.cms_content_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name text NOT NULL,
  slug text NOT NULL,
  is_singleton boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, slug)
);

-- ── Field definitions (ElmapiCMS: collection_fields) ────────────────────────
-- type is NOT a DB enum — keep it text and validate against CMS_FIELD_TYPES
-- in application code (reference/field-types.ts), same way the rest of
-- this codebase keeps status-like columns as plain text with no CHECK
-- constraint (see workflow_runs.status).
CREATE TABLE IF NOT EXISTS public.cms_fields (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  content_type_id uuid NOT NULL REFERENCES public.cms_content_types(id) ON DELETE CASCADE,
  parent_field_id uuid REFERENCES public.cms_fields(id) ON DELETE CASCADE,
  type text NOT NULL,
  name text NOT NULL,
  label text NOT NULL,
  description text,
  placeholder text,
  options jsonb,
  validations jsonb,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ── Entries (ElmapiCMS: content_entries) ────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.cms_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  content_type_id uuid NOT NULL REFERENCES public.cms_content_types(id) ON DELETE CASCADE,
  locale text NOT NULL DEFAULT 'en',
  state text NOT NULL DEFAULT 'draft', -- draft | published | trashed — plain text, no CHECK, same convention as workflow_runs
  translation_group_id uuid,
  -- The live snapshot this entry currently serves. NULL until first publish.
  published_version_id uuid,
  published_version_number int,
  is_draft_dirty boolean NOT NULL DEFAULT false,
  -- The mutable draft content lives here directly (not as a "version 0") —
  -- publish COPIES this into an immutable cms_entry_versions row.
  draft_content jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ── Immutable published versions (ElmapiCMS: content_entry_versions) ───────
-- NEVER UPDATE snapshot on an existing row. Publish = INSERT a new one,
-- then point cms_entries.published_version_id at it.
CREATE TABLE IF NOT EXISTS public.cms_entry_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  entry_id uuid NOT NULL REFERENCES public.cms_entries(id) ON DELETE CASCADE,
  content_type_id uuid NOT NULL REFERENCES public.cms_content_types(id) ON DELETE CASCADE,
  locale text NOT NULL,
  version_number int NOT NULL,
  label text,
  description text,
  snapshot jsonb NOT NULL, -- frozen field-value payload at publish time
  published_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (entry_id, version_number)
);

ALTER TABLE public.cms_entries
  ADD CONSTRAINT cms_entries_published_version_fk
  FOREIGN KEY (published_version_id) REFERENCES public.cms_entry_versions(id) ON DELETE SET NULL;

-- ── RLS + grants, same pattern as every other workspace-scoped table ──────
ALTER TABLE public.cms_content_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cms_fields ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cms_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cms_entry_versions ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.cms_content_types TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cms_fields TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cms_entries TO authenticated;
GRANT SELECT, INSERT ON public.cms_entry_versions TO authenticated; -- INSERT only: versions are append-only from the client side too
GRANT ALL ON public.cms_content_types, public.cms_fields, public.cms_entries, public.cms_entry_versions TO service_role;

CREATE POLICY "cms_content_types by workspace member" ON public.cms_content_types
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth.uid()));

CREATE POLICY "cms_fields by workspace member" ON public.cms_fields
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth.uid()));

CREATE POLICY "cms_entries by workspace member" ON public.cms_entries
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth.uid()));

CREATE POLICY "cms_entry_versions by workspace member" ON public.cms_entry_versions
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth.uid()));

CREATE INDEX IF NOT EXISTS cms_fields_content_type_idx ON public.cms_fields(content_type_id, sort_order);
CREATE INDEX IF NOT EXISTS cms_entries_content_type_idx ON public.cms_entries(content_type_id, state);
CREATE INDEX IF NOT EXISTS cms_entry_versions_entry_idx ON public.cms_entry_versions(entry_id, version_number DESC);

-- ============================================================================
-- Arena: verify `public.is_workspace_member(workspace_id, user_id)` is the
-- actual function name/signature in this repo before applying — it's used
-- elsewhere in supabase/migrations/ (confirm the exact name there) and this
-- sketch assumes it without re-checking against the live schema.
-- ============================================================================
