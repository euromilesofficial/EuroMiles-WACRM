-- cms_email_campaign_variants (00000000000003) has stored A/B subject/
-- content/split_percentage/is_winner since day 1, but sendEmailCampaign
-- never read it at all — every recipient always got the main campaign's
-- subject and content regardless of variants, making the whole A/B UI a
-- dead feature (the exact "preheader" problem
-- MAILPURSE_EMAIL_BUILDER_CATALOG.md §2 flagged in Mailpurse itself,
-- except this one was self-built, not inherited). This column lets
-- sendEmailCampaign record which variant (if any) each recipient got.
ALTER TABLE public.cms_email_campaign_sends
  ADD COLUMN IF NOT EXISTS variant_id uuid REFERENCES public.cms_email_campaign_variants(id) ON DELETE SET NULL;
