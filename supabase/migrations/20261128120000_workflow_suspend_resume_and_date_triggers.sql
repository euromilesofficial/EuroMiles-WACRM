-- ============================================================================
-- Workflow node gaps: suspend/resume primitive + annual date-field triggers
-- ============================================================================
-- Additive only. Nothing here changes the shape of existing rows or the
-- behaviour of existing automations.
--
-- 1. `workflow_runs` grows the parked-run columns. `status` is plain text with
--    no CHECK constraint (see 20260717160252), so the new `waiting` value needs
--    no enum work.
-- 2. `automation_date_fires` is the per-(automation, contact, date) dedupe lock
--    for `trigger.contact.date_field`, mirroring how the birthday runner keeps
--    itself idempotent.
-- 3. Two pg_cron schedules: the wait sweeper (every minute) and the date-field
--    scanner (hourly, so the configured time-of-day only decides *which hour*
--    fires first).
-- ============================================================================

-- ── 1. Parked-run columns ───────────────────────────────────────────────────
ALTER TABLE public.workflow_runs
  ADD COLUMN IF NOT EXISTS waiting_node_id text,
  ADD COLUMN IF NOT EXISTS wait_kind text,
  -- SHA-256 hex of the resume token. The plaintext token is never stored.
  ADD COLUMN IF NOT EXISTS wait_token_hash text,
  ADD COLUMN IF NOT EXISTS wait_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS wait_meta jsonb;

COMMENT ON COLUMN public.workflow_runs.wait_kind IS
  'What the run is parked on: reply | api_call | question.';
COMMENT ON COLUMN public.workflow_runs.wait_token_hash IS
  'SHA-256 hex digest of the public resume token; plaintext is never persisted.';
COMMENT ON COLUMN public.workflow_runs.wait_meta IS
  'Step id + node index needed to re-enter the graph, plus node-specific counters (attempts…).';

-- One live wait per token, and fast lookup by hash.
CREATE UNIQUE INDEX IF NOT EXISTS workflow_runs_wait_token_uidx
  ON public.workflow_runs(wait_token_hash)
  WHERE wait_token_hash IS NOT NULL;

-- The sweeper's query: expired waits, oldest first.
CREATE INDEX IF NOT EXISTS workflow_runs_waiting_idx
  ON public.workflow_runs(wait_expires_at)
  WHERE status = 'waiting';

-- ── 2. Date-field trigger dedupe ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.automation_date_fires (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  automation_id uuid NOT NULL REFERENCES public.automations(id) ON DELETE CASCADE,
  contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  -- The calendar date this contact was fired for (YYYY-MM-DD), not the field's
  -- birth year — so the same contact fires at most once per year per automation.
  fired_for_date date NOT NULL,
  occurrence_year int NOT NULL,
  date_field text NOT NULL,
  date_value text,
  run_id uuid REFERENCES public.workflow_runs(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (automation_id, contact_id, fired_for_date)
);

GRANT SELECT ON public.automation_date_fires TO authenticated;
GRANT ALL ON public.automation_date_fires TO service_role;
ALTER TABLE public.automation_date_fires ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "date fires member read" ON public.automation_date_fires;
CREATE POLICY "date fires member read" ON public.automation_date_fires
  FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));

CREATE INDEX IF NOT EXISTS automation_date_fires_automation_idx
  ON public.automation_date_fires(automation_id, fired_for_date DESC);

-- ── 3. Cron schedules ───────────────────────────────────────────────────────
-- Both go through the existing Vault-backed token helper so no bearer token is
-- embedded in the migration (see 20260731154703_…).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule(
      'workflow-wait-sweeper',
      '* * * * *',
      $$SELECT public._wa_cron_post('/api/public/hooks/workflow-waits');$$
    );
    PERFORM cron.schedule(
      'workflow-date-triggers-hourly',
      '5 * * * *',
      $$SELECT public._wa_cron_post('/api/public/hooks/workflow-date-triggers');$$
    );
  END IF;
END
$$;
