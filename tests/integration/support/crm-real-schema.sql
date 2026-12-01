-- A realistic slice of the CRM schema for the lifecycle-trigger test.
--
-- The shared `tests/integration/support/schema.sql` is a loose harness stub: no
-- enums, no RLS, no policies. The CRM trigger migration is `SECURITY DEFINER`
-- and reads `automations` / writes `workflow_queue` past RLS, so the only way to
-- test what it will actually do in production is to create the tables the way
-- production has them — real enum types, RLS enabled, policies enforced for a
-- non-superuser role — and then insert as that role.
--
-- Column names and constraints are taken from the migration files that create
-- these tables; nothing here is invented.

CREATE TYPE public.conversation_status AS ENUM ('open', 'pending', 'resolved', 'snoozed');
CREATE TYPE public.automation_status AS ENUM ('draft', 'active', 'paused');

CREATE TABLE public.workspaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL DEFAULT 'Workspace',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.workspace_members (
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  PRIMARY KEY (workspace_id, user_id)
);

-- Membership check, as production defines it (a SECURITY DEFINER helper so the
-- policy does not recurse into workspace_members' own RLS).
CREATE FUNCTION public.is_workspace_member(ws uuid, uid uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$ SELECT EXISTS (SELECT 1 FROM public.workspace_members m WHERE m.workspace_id = ws AND m.user_id = uid); $$;

-- Production reads `auth.uid()` from Supabase's auth schema, which a bare
-- Postgres does not have. The tests set `request.jwt.claim.sub` instead, which
-- is what auth.uid() resolves under PostgREST.
CREATE FUNCTION public.auth_uid() RETURNS uuid
LANGUAGE sql STABLE
AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid; $$;

CREATE TABLE public.contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name text,
  phone text,
  email text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','working','nurturing','qualified','unqualified','converted')),
  converted_contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  converted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.deals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  title text,
  amount numeric,
  stage_id uuid,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','won','lost','abandoned')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  title text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','completed','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE CASCADE,
  channel text NOT NULL DEFAULT 'whatsapp',
  status public.conversation_status NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.automations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT 'Automation',
  status public.automation_status NOT NULL DEFAULT 'draft',
  trigger_type text,
  trigger_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  graph jsonb NOT NULL DEFAULT '{"nodes":[],"edges":[]}'::jsonb,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Columns from 20260717160252 (the migration that creates it in production).
-- Runs are what write provenance into, and what the attribution views walk.
-- No outbound FKs here: the funnel suite defines its own FK-free `workflow_runs`
-- (it inserts run rows with placeholder automation ids) and creates it with
-- `IF NOT EXISTS`, so whichever definition lands first wins. Attribution only needs
-- `workflow_runs.id` to be a key.
CREATE TABLE public.workflow_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  automation_id uuid NOT NULL,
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

CREATE TABLE public.workflow_queue (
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
  idempotency_key text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- RLS on, exactly like production. A member of a workspace may read/write its
-- rows and nothing else.
ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workflow_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workflow_runs ENABLE ROW LEVEL SECURITY;

CREATE POLICY contacts_tenant ON public.contacts
  USING (public.is_workspace_member(workspace_id, auth_uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth_uid()));
CREATE POLICY deals_tenant ON public.deals
  USING (public.is_workspace_member(workspace_id, auth_uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth_uid()));
CREATE POLICY leads_tenant ON public.leads
  USING (public.is_workspace_member(workspace_id, auth_uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth_uid()));
CREATE POLICY tasks_tenant ON public.tasks
  USING (public.is_workspace_member(workspace_id, auth_uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth_uid()));
CREATE POLICY conversations_tenant ON public.conversations
  USING (public.is_workspace_member(workspace_id, auth_uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth_uid()));
CREATE POLICY automations_tenant ON public.automations
  USING (public.is_workspace_member(workspace_id, auth_uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth_uid()));
CREATE POLICY workflow_queue_tenant ON public.workflow_queue
  USING (public.is_workspace_member(workspace_id, auth_uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth_uid()));
CREATE POLICY workflow_runs_tenant ON public.workflow_runs
  USING (public.is_workspace_member(workspace_id, auth_uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth_uid()));

-- A non-superuser application role, so RLS is actually enforced. The trigger
-- migration's function is SECURITY DEFINER and runs as its owner, which is how
-- it can write workflow_queue on behalf of that role.
-- Roles are cluster-wide while the test database is not, so this has to survive
-- a rerun against a cluster that already has the role.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
    CREATE ROLE app_user NOLOGIN;
  END IF;
END $$;
GRANT USAGE ON SCHEMA public TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user;
GRANT EXECUTE ON FUNCTION public.is_workspace_member(uuid, uuid) TO app_user;
GRANT EXECUTE ON FUNCTION public.auth_uid() TO app_user;
