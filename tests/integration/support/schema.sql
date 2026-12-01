-- ============================================================================
-- Bootstrap schema for the workflow integration test.
-- ============================================================================
-- The repo has ~400 migrations and they assume a Supabase project: the `auth`
-- schema, the `authenticated`/`service_role` roles, `auth.uid()`, pg_cron,
-- Vault and Realtime. None of that exists in a bare Postgres, so this file
-- creates the minimum SUPABASE-SHAPED scaffolding, then the test applies the
-- real migration under `supabase/migrations/` on top of it.
--
-- Scope, stated plainly:
--   * The tables below are hand-written stubs of the base schema, not the full
--     migration history. They carry every column the workflow code touches and
--     the same constraints those columns actually have.
--   * The migration under test is applied VERBATIM (no filtering), which is the
--     part that must be proven against real SQL.
--   * RLS policies are created by the migrations but never exercised: the test
--     connects as a superuser, which bypasses RLS.
-- ============================================================================

-- ── Supabase-shaped scaffolding ─────────────────────────────────────────────
CREATE SCHEMA IF NOT EXISTS auth;

CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
LANGUAGE sql STABLE AS $$ SELECT NULL::uuid $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
  END IF;
END $$;

-- ── Core tenant tables ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL DEFAULT 'Test org',
  timezone text NOT NULL DEFAULT 'UTC'
);

CREATE TABLE IF NOT EXISTS public.workspaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT 'Test workspace',
  -- Added by 20260717101218 in the real schema; the resume behaviour setting
  -- lives here under preferences.automation_resume_suppresses_chatbot.
  preferences jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.workspace_members (
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  PRIMARY KEY (workspace_id, user_id)
);

CREATE OR REPLACE FUNCTION public.is_workspace_member(_workspace uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.workspace_members m WHERE m.workspace_id = _workspace AND m.user_id = _user)
$$;

CREATE TABLE IF NOT EXISTS public.contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  display_name text,
  phone text,
  whatsapp text,
  created_at timestamptz NOT NULL DEFAULT now()
);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'messaging_provider') THEN
    CREATE TYPE public.messaging_provider AS ENUM ('whatsapp_cloud', 'whatsapp_baileys', 'twilio', 'meta_cloud');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'outbox_status') THEN
    CREATE TYPE public.outbox_status AS ENUM ('queued', 'sending', 'sent', 'delivered', 'read', 'failed');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.channel_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  inbox_id uuid,
  provider public.messaging_provider NOT NULL DEFAULT 'whatsapp_cloud',
  status text NOT NULL DEFAULT 'connected',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE CASCADE,
  channel_account_id uuid REFERENCES public.channel_accounts(id) ON DELETE SET NULL,
  inbox_id uuid,
  external_conversation_id text,
  channel text NOT NULL DEFAULT 'whatsapp',
  status text NOT NULL DEFAULT 'open',
  priority text NOT NULL DEFAULT 'normal',
  last_message_at timestamptz,
  last_message_preview text,
  last_message_from text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.message_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  channel_account_id uuid NOT NULL REFERENCES public.channel_accounts(id) ON DELETE CASCADE,
  conversation_id uuid REFERENCES public.conversations(id) ON DELETE SET NULL,
  message_id uuid,
  provider public.messaging_provider NOT NULL,
  to_address text NOT NULL,
  payload jsonb NOT NULL,
  idempotency_key text,
  status public.outbox_status NOT NULL DEFAULT 'queued',
  attempts int NOT NULL DEFAULT 0,
  max_attempts int NOT NULL DEFAULT 6,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- Mirrors the real partial unique index that keeps the outbox idempotent.
  CONSTRAINT message_outbox_idem UNIQUE (workspace_id, idempotency_key)
);

-- ── Campaign tables (only the columns the link-click path touches) ──────────
-- Stubs of the base schema, added for `link_clicks`, whose foreign keys
-- reference them. Same shape as the base migration: `campaign_recipients` has no
-- `workspace_id` of its own (it is scoped through its campaign), which is
-- exactly why the click table carries `workspace_id` explicitly.
CREATE TABLE IF NOT EXISTS public.campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT 'Campaign',
  status text NOT NULL DEFAULT 'draft',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.campaign_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  variant text,
  status text NOT NULL DEFAULT 'pending',
  message_id uuid,
  clicked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ── Workflow tables (columns copied from the base migrations) ───────────────
CREATE TABLE IF NOT EXISTS public.automations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT 'Automation',
  status text NOT NULL DEFAULT 'active',
  trigger_type text,
  trigger_config jsonb,
  graph jsonb,
  version integer NOT NULL DEFAULT 1,
  runs_count integer NOT NULL DEFAULT 0,
  last_run_at timestamptz,
  last_run_status text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.workflow_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  automation_id uuid NOT NULL REFERENCES public.automations(id) ON DELETE CASCADE,
  version integer NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'pending',
  trigger_source text,
  input jsonb NOT NULL DEFAULT '{}'::jsonb,
  output jsonb,
  error jsonb,
  duration_ms integer,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
CREATE INDEX IF NOT EXISTS idx_wf_runs_workspace_status
  ON public.workflow_runs(workspace_id, status, started_at DESC);

CREATE TABLE IF NOT EXISTS public.workflow_run_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL REFERENCES public.workflow_runs(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  node_id text NOT NULL,
  node_type text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  input jsonb,
  output jsonb,
  error jsonb,
  duration_ms integer,
  attempts integer NOT NULL DEFAULT 0,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  sort_order integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_wf_run_steps_run ON public.workflow_run_steps(run_id, sort_order);

CREATE TABLE IF NOT EXISTS public.workflow_variables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  automation_id uuid REFERENCES public.automations(id) ON DELETE CASCADE,
  scope text NOT NULL DEFAULT 'global',
  key text NOT NULL,
  value jsonb,
  is_secret boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS public.workflow_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  automation_id uuid NOT NULL REFERENCES public.automations(id) ON DELETE CASCADE,
  version integer NOT NULL DEFAULT 1,
  trigger_source text NOT NULL DEFAULT 'event',
  event_type text,
  input jsonb NOT NULL DEFAULT '{}'::jsonb,
  priority smallint NOT NULL DEFAULT 5,
  status text NOT NULL DEFAULT 'queued',
  attempts integer NOT NULL DEFAULT 0,
  max_attempts integer NOT NULL DEFAULT 5,
  run_at timestamptz NOT NULL DEFAULT now(),
  lease_expires_at timestamptz,
  leased_by text,
  last_error jsonb,
  run_id uuid,
  idempotency_key text,
  dead_lettered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Verbatim copy of `wf_queue_lease` from
-- 20260717160746_ccdf7ad5-40e0-4782-ab89-f9d8045582df.sql: the test relies on
-- the real lease semantics (a parked job must never be re-leased).
CREATE OR REPLACE FUNCTION public.wf_queue_lease(_worker TEXT, _batch INT, _lease_seconds INT)
RETURNS SETOF public.workflow_queue
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  WITH ready AS (
    SELECT id FROM public.workflow_queue
    WHERE (
        (status = 'queued' AND run_at <= now())
        OR (status = 'running' AND lease_expires_at IS NOT NULL AND lease_expires_at < now())
    )
    ORDER BY priority ASC, run_at ASC
    FOR UPDATE SKIP LOCKED
    LIMIT _batch
  )
  UPDATE public.workflow_queue q
  SET status = 'running',
      leased_by = _worker,
      lease_expires_at = now() + make_interval(secs => _lease_seconds),
      attempts = q.attempts + 1,
      updated_at = now()
  FROM ready
  WHERE q.id = ready.id
  RETURNING q.*;
END;
$$;

-- ── Write provenance (20261128230000_workflow_run_attribution.sql) ──────────
-- The engine stamps `automation_run_id` on rows it writes and records the run that
-- triggered it as `parent_run_id`. Suites that replay that migration get these from
-- it; the rest need the columns here or every engine run fails at the first insert.
ALTER TABLE public.workflow_runs ADD COLUMN IF NOT EXISTS parent_run_id uuid;
ALTER TABLE public.workflow_queue ADD COLUMN IF NOT EXISTS parent_run_id uuid;
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS automation_run_id uuid;
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS automation_run_id uuid;

DO $$
BEGIN
  IF to_regclass('public.deals') IS NOT NULL THEN
    ALTER TABLE public.deals ADD COLUMN IF NOT EXISTS automation_run_id uuid;
  END IF;
  IF to_regclass('public.tasks') IS NOT NULL THEN
    ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS automation_run_id uuid;
  END IF;
  IF to_regclass('public.leads') IS NOT NULL THEN
    ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS automation_run_id uuid;
  END IF;
END $$;
