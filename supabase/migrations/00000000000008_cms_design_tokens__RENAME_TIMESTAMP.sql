-- Wires reference/design-system.ts, which had zero callers. The reference
-- file proposed storing this in the shared `settings` table under
-- scope='workspace' — checked the real RLS policies on `settings`
-- (20260717083322_...sql) and there is NO write policy for scope =
-- 'workspace' at all (only a read policy exists for it; writes are only
-- allowed for scope='user' as the user, or scope='organization' by an
-- org admin). Piggybacking there would silently fail every write via the
-- normal authenticated client. Giving CMS design tokens their own real
-- table instead, same workspace-scoped RLS pattern as every other CMS
-- table, rather than touching the shared settings table's RLS.

CREATE TABLE IF NOT EXISTS public.cms_design_tokens (
  workspace_id uuid PRIMARY KEY REFERENCES public.workspaces(id) ON DELETE CASCADE,
  tokens jsonb NOT NULL DEFAULT '{
    "colors": {"primary": "#2563eb", "accent": "#0ea5e9", "neutral": "#64748b"},
    "typography": {"headingFont": "Inter", "bodyFont": "Inter", "scale": {"h1": "48px", "h2": "32px", "h3": "24px", "body": "16px", "small": "14px"}},
    "spacing": {"unit": 8},
    "radius": {"default": "md"}
  }'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.cms_design_tokens ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cms_design_tokens TO authenticated;
GRANT ALL ON public.cms_design_tokens TO service_role;

CREATE POLICY "cms_design_tokens by workspace member" ON public.cms_design_tokens
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth.uid()));
