-- Ports Mailpurse's AiBuilderMessage (MAILPURSE_CMS_CATALOG.md §6) — chat
-- history for the AI page-builder. useAiBuilder.js already has a working
-- aiMessagesUrl read path (and PageBuilderMount.tsx left it pointed at ""
-- with a comment saying this wasn't ported yet) — this closes that gap.
CREATE TABLE IF NOT EXISTS public.cms_ai_builder_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  page_id uuid NOT NULL REFERENCES public.cms_pages(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  type text,
  content text,
  section jsonb,
  plan jsonb,
  scope text,
  model text,
  status text,
  tokens integer,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS cms_ai_builder_messages_page_idx ON public.cms_ai_builder_messages(page_id, created_at);

ALTER TABLE public.cms_ai_builder_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY cms_ai_builder_messages_workspace_members
  ON public.cms_ai_builder_messages FOR ALL
  USING (is_workspace_member(workspace_id, auth.uid()))
  WITH CHECK (is_workspace_member(workspace_id, auth.uid()));
