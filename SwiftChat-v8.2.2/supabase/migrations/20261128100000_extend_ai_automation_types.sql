-- Extend ai_automation_type enum with missing domain automations across
-- Inbox/Helpdesk, Leads, Deals, Booking, Social Studio, and Retention.

ALTER TYPE public.ai_automation_type ADD VALUE IF NOT EXISTS 'draft_reply';
ALTER TYPE public.ai_automation_type ADD VALUE IF NOT EXISTS 'ticket_triage';
ALTER TYPE public.ai_automation_type ADD VALUE IF NOT EXISTS 'sentiment_escalation';
ALTER TYPE public.ai_automation_type ADD VALUE IF NOT EXISTS 'qualify_lead';
ALTER TYPE public.ai_automation_type ADD VALUE IF NOT EXISTS 'deal_risk_alert';
ALTER TYPE public.ai_automation_type ADD VALUE IF NOT EXISTS 'booking_followup';
ALTER TYPE public.ai_automation_type ADD VALUE IF NOT EXISTS 'social_caption_optimize';
ALTER TYPE public.ai_automation_type ADD VALUE IF NOT EXISTS 'churn_detection';
