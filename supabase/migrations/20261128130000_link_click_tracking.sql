-- ============================================================================
-- Link-click tracking
-- ============================================================================
-- Additive only: one new table, no changes to existing rows or behaviour.
--
-- Why a new table instead of the obvious-looking columns:
--
--   * `campaign_recipients.clicked_at` exists but is never written, and it can
--     only ever answer "did this recipient click", not "what did they click".
--   * `campaign_events` is written elsewhere with columns (`workspace_id`,
--     `payload`) that the table does not actually have — inserts there fail —
--     and its only real discriminator is `event_type`. Building reporting on it
--     would inherit that breakage.
--
-- So clicks get their own append-only table, keyed by workspace, which is
-- also what the `campaigns.clicks` / `campaigns.ctr` metrics read.
--
-- The token itself is stateless (`l1.<claims>.<sig>`, see
-- `src/lib/tracking/links.server.ts`); only the click is stored.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.link_clicks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  -- The URL the recipient was actually sent to. Kept verbatim so a report can
  -- show what was clicked without decoding a token.
  url text NOT NULL,
  link_label text,
  campaign_id uuid REFERENCES public.campaigns(id) ON DELETE SET NULL,
  campaign_recipient_id uuid REFERENCES public.campaign_recipients(id) ON DELETE SET NULL,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  conversation_id uuid REFERENCES public.conversations(id) ON DELETE SET NULL,
  workflow_run_id uuid REFERENCES public.workflow_runs(id) ON DELETE SET NULL,
  -- Per-link-instance nonce from the token: repeated taps of the same link are
  -- separate rows here (a real click is a real click) but deduplicate at the
  -- workflow fan-out, which uses it as an idempotency key.
  token_nonce text NOT NULL,
  user_agent text,
  -- Salted hash, never the raw address: enough to group a visitor's clicks,
  -- not enough to recover the IP.
  ip_hash text,
  clicked_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.link_clicks TO authenticated;
GRANT ALL ON public.link_clicks TO service_role;

ALTER TABLE public.link_clicks ENABLE ROW LEVEL SECURITY;

-- Reads only: rows are written by the service role inside the redirect
-- endpoint, so no INSERT/UPDATE/DELETE policy for `authenticated`. A member
-- cannot forge or delete analytics.
CREATE POLICY "link clicks member read" ON public.link_clicks
  FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));

CREATE INDEX IF NOT EXISTS link_clicks_workspace_time_idx
  ON public.link_clicks(workspace_id, clicked_at DESC);
CREATE INDEX IF NOT EXISTS link_clicks_campaign_time_idx
  ON public.link_clicks(campaign_id, clicked_at DESC)
  WHERE campaign_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS link_clicks_contact_time_idx
  ON public.link_clicks(contact_id, clicked_at DESC)
  WHERE contact_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS link_clicks_nonce_idx
  ON public.link_clicks(token_nonce);

COMMENT ON TABLE public.link_clicks IS
  'Append-only link-click log written by /api/public/links/click. Source of truth for campaign click and CTR metrics.';
