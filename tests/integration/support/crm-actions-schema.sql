-- ============================================================================
-- Applied AFTER the real migrations: `leads`, plus the columns the handoff
-- router reads but the bare harness does not otherwise have.
-- ============================================================================
-- `executeAutomation` records the conversation/contact a run belongs to; those
-- columns are added by the suspend/resume migration, which this suite does not
-- apply (it drags in the park/resume machinery the other suite already covers).
ALTER TABLE public.workflow_runs
  ADD COLUMN IF NOT EXISTS conversation_id uuid,
  ADD COLUMN IF NOT EXISTS contact_id uuid;

-- The real `contacts` table has `name` and `email`; the stub only carries
-- `display_name`, `phone` and `whatsapp` because that is all the WhatsApp path
-- needed. The lead node reads name/email/phone, so add the two real columns.
ALTER TABLE public.contacts
  ADD COLUMN IF NOT EXISTS name text,
  ADD COLUMN IF NOT EXISTS email text;

ALTER TABLE public.agent_availability
  ADD COLUMN IF NOT EXISTS languages text[],
  ADD COLUMN IF NOT EXISTS last_assigned_at timestamptz;

CREATE TABLE IF NOT EXISTS public.conversation_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  assigned_to uuid,
  assigned_by uuid,
  assigned_team_id uuid,
  reason text,
  is_current boolean NOT NULL DEFAULT true,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  unassigned_at timestamptz
);

ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS is_archived boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS resolved_at timestamptz,
  ADD COLUMN IF NOT EXISTS assigned_to uuid,
  ADD COLUMN IF NOT EXISTS assigned_at timestamptz,
  ADD COLUMN IF NOT EXISTS handoff_state text NOT NULL DEFAULT 'ai';

CREATE TABLE IF NOT EXISTS public.leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid,
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  owner_id uuid,
  first_name text, last_name text, full_name text, email text, phone text,
  company_name text, job_title text, source text,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','working','nurturing','qualified','unqualified','converted')),
  score int NOT NULL DEFAULT 0,
  rating text CHECK (rating IN ('hot','warm','cold') OR rating IS NULL),
  notes text, tags text[] DEFAULT '{}',
  custom_fields jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- Added in production by 20261128230000_workflow_run_attribution.sql.
  automation_run_id uuid,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
