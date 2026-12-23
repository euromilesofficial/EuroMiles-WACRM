-- Extend workflow_variable_scope enum with all remaining app domain scopes
-- so workflow & automation variables cover Leads, Marketing, Social Studio,
-- Booking, Helpdesk, Commerce & Billing, Chatbot, Projects, and Channels.

ALTER TYPE public.workflow_variable_scope ADD VALUE IF NOT EXISTS 'lead';
ALTER TYPE public.workflow_variable_scope ADD VALUE IF NOT EXISTS 'marketing';
ALTER TYPE public.workflow_variable_scope ADD VALUE IF NOT EXISTS 'social';
ALTER TYPE public.workflow_variable_scope ADD VALUE IF NOT EXISTS 'booking';
ALTER TYPE public.workflow_variable_scope ADD VALUE IF NOT EXISTS 'helpdesk';
ALTER TYPE public.workflow_variable_scope ADD VALUE IF NOT EXISTS 'commerce';
ALTER TYPE public.workflow_variable_scope ADD VALUE IF NOT EXISTS 'chatbot';
ALTER TYPE public.workflow_variable_scope ADD VALUE IF NOT EXISTS 'project';
ALTER TYPE public.workflow_variable_scope ADD VALUE IF NOT EXISTS 'channel';
