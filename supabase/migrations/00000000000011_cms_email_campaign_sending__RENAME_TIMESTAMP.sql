-- campaigns.functions.ts shipped content-only (subject/builder_data/
-- variants), with its own header comment correctly deferring sending to
-- "this CRM's own automation/workflow layer" — but that layer
-- (src/features/marketing/campaigns, src/features/marketing/automation)
-- is an empty README scaffold, no code. A newsletter composer that can
-- never send isn't an email system. Reuses this CRM's REAL existing
-- sending infra instead of building a parallel one: the same
-- `email_accounts` table + `sendResendEmail()` (src/lib/email/send.server.ts)
-- the inbox's outbound email channel already uses, and the real
-- `contacts` table as the only audience source (no parallel "subscriber"
-- table).
ALTER TABLE public.contacts
  ADD COLUMN IF NOT EXISTS email_unsubscribed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS email_unsubscribed_at timestamptz;

ALTER TABLE public.cms_email_campaigns
  ADD COLUMN IF NOT EXISTS email_account_id uuid REFERENCES public.email_accounts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS audience_tags text[],
  ADD COLUMN IF NOT EXISTS sent_at timestamptz;

-- One row per recipient per send. Doubles as the unsubscribe-link token
-- (the row's own id — unguessable UUID, no separate token column needed)
-- and as the delivery report `marketing/campaigns`'s own README already
-- promises ("templates, scheduling, delivery reports") — this table is
-- that report's real data source, not a second one.
CREATE TABLE IF NOT EXISTS public.cms_email_campaign_sends (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.cms_email_campaigns(id) ON DELETE CASCADE,
  contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending', -- pending|sent|failed
  error text,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.cms_email_campaign_sends ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON public.cms_email_campaign_sends TO authenticated;
GRANT ALL ON public.cms_email_campaign_sends TO service_role;

-- Sent by the logged-in workspace member who clicks "Send" (unlike
-- cms_form_submissions, there is a real authenticated user here), so
-- this uses the normal authenticated-client RLS pattern, joined through
-- the campaign since this table has no workspace_id column of its own.
CREATE POLICY "cms_email_campaign_sends by workspace member" ON public.cms_email_campaign_sends
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.cms_email_campaigns c WHERE c.id = campaign_id AND public.is_workspace_member(c.workspace_id, auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.cms_email_campaigns c WHERE c.id = campaign_id AND public.is_workspace_member(c.workspace_id, auth.uid())));

-- The public unsubscribe link (src/routes/api/public/cms-email/unsubscribe.ts)
-- resolves a send row and flips the matching contact's email_unsubscribed —
-- through the admin client (no logged-in user clicking a link in an
-- email), same precedent as cms_form_submissions/cms-forms/submit.ts.
-- No public RLS policy is added here on purpose; the admin client bypasses
-- RLS by design and that stays the only path for an anonymous unsubscribe.

CREATE INDEX IF NOT EXISTS cms_email_campaign_sends_campaign_idx ON public.cms_email_campaign_sends(campaign_id);
CREATE INDEX IF NOT EXISTS cms_email_campaign_sends_contact_idx ON public.cms_email_campaign_sends(contact_id);
