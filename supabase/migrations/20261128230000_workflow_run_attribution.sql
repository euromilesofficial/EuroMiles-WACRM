-- Write provenance, so a cycle can be attributed instead of only capped.
--
-- What was missing. `20261128220000_workflow_loop_cycles.sql` bounds a
-- cross-automation cycle (A → B → A) with a workspace burst circuit, and says
-- plainly in its header and in docs/workflow-loop-brake.md that the circuit is a
-- blast-radius limit, not attribution: below 120 events/minute a slow cycle still
-- runs. The stated reason was that the engine writes CRM rows through PostgREST,
-- one request per statement, so nothing downstream can tell *which run* produced
-- the row that triggered it.
--
-- That was true of the engine as written, and it is what this migration changes.
-- A run now stamps its own id on every row it writes to a table whose triggers can
-- start another run; the enqueue trigger copies that id onto the queue row; and
-- the run created for that queue row records it as its parent. Following the
-- parent links reconstructs the chain — and a chain that revisits an automation
-- *is* a cycle, named, with the runs and automations that make it up.
--
--   run R1  (automation A, deal.stage_changed)
--     └─ writes task T with automation_run_id = R1
--          └─ trigger enqueues B with parent_run_id = R1
--               └─ run R2 (automation B)
--                    └─ writes deal D with automation_run_id = R2
--                         └─ trigger enqueues A with parent_run_id = R2
--                              └─ run R3 (automation A)  → path A → B → A
--
-- Scope: the five CRM tables whose rows the lifecycle trigger watches
-- (`contacts`, `leads`, `deals`, `tasks`, `conversations`). The burst circuit is
-- untouched and stays the outer bound — attribution answers "what did it do", not
-- "stop it".
--
-- Rollback:
--   DROP VIEW IF EXISTS public.workflow_cycles;
--   DROP VIEW IF EXISTS public.workflow_run_chains;
--   DROP TRIGGER IF EXISTS wf_run_parent_same_workspace ON public.workflow_runs;
--   DROP FUNCTION IF EXISTS public.wf_run_parent_guard();
--   DROP FUNCTION IF EXISTS public.wf_first_repeat(uuid[]);
--   ALTER TABLE public.workflow_runs  DROP COLUMN IF EXISTS parent_run_id;
--   ALTER TABLE public.workflow_queue DROP COLUMN IF EXISTS parent_run_id;
--   ALTER TABLE {contacts,leads,deals,tasks,conversations} DROP COLUMN IF EXISTS automation_run_id;
--   then re-apply 20261128220000_workflow_loop_cycles.sql (it redefines the
--   enqueue function without parent_run_id).

-- ── 1. Provenance on the rows the triggers watch ─────────────────────────────

ALTER TABLE public.contacts
  ADD COLUMN IF NOT EXISTS automation_run_id uuid REFERENCES public.workflow_runs(id) ON DELETE SET NULL;
ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS automation_run_id uuid REFERENCES public.workflow_runs(id) ON DELETE SET NULL;
ALTER TABLE public.deals
  ADD COLUMN IF NOT EXISTS automation_run_id uuid REFERENCES public.workflow_runs(id) ON DELETE SET NULL;
ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS automation_run_id uuid REFERENCES public.workflow_runs(id) ON DELETE SET NULL;
ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS automation_run_id uuid REFERENCES public.workflow_runs(id) ON DELETE SET NULL;

-- Partial: the overwhelming majority of CRM rows are written by people, not runs.
CREATE INDEX IF NOT EXISTS idx_contacts_automation_run
  ON public.contacts (automation_run_id) WHERE automation_run_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_leads_automation_run
  ON public.leads (automation_run_id) WHERE automation_run_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_deals_automation_run
  ON public.deals (automation_run_id) WHERE automation_run_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_tasks_automation_run
  ON public.tasks (automation_run_id) WHERE automation_run_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_conversations_automation_run
  ON public.conversations (automation_run_id) WHERE automation_run_id IS NOT NULL;

COMMENT ON COLUMN public.tasks.automation_run_id IS
  'The workflow run that wrote this row; NULL for human/app writes. Lets workflow_cycles attribute a cross-automation cycle instead of only bounding it.';

-- ── 2. The chain ─────────────────────────────────────────────────────────────

ALTER TABLE public.workflow_queue
  ADD COLUMN IF NOT EXISTS parent_run_id uuid REFERENCES public.workflow_runs(id) ON DELETE SET NULL;
ALTER TABLE public.workflow_runs
  ADD COLUMN IF NOT EXISTS parent_run_id uuid REFERENCES public.workflow_runs(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_wf_queue_parent_run
  ON public.workflow_queue (parent_run_id) WHERE parent_run_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_wf_runs_parent_run
  ON public.workflow_runs (parent_run_id) WHERE parent_run_id IS NOT NULL;

COMMENT ON COLUMN public.workflow_runs.parent_run_id IS
  'Run whose write triggered this one. NULL for the first run of a chain (a human action, a cron, an external webhook).';

-- A chain may not jump tenants. The engine reads the parent id out of the trigger
-- payload, and payloads are data; a forged or stale id is dropped rather than
-- linking two workspaces together in the attribution views.
CREATE OR REPLACE FUNCTION public.wf_run_parent_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.parent_run_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.parent_run_id = NEW.id THEN
    NEW.parent_run_id := NULL;
    RETURN NEW;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.workflow_runs p
     WHERE p.id = NEW.parent_run_id
       AND p.workspace_id = NEW.workspace_id
  ) THEN
    RAISE WARNING
      'wf_run_parent_guard: dropped parent run % for run in workspace % (different workspace or missing)',
      NEW.parent_run_id, NEW.workspace_id;
    NEW.parent_run_id := NULL;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.wf_run_parent_guard() FROM PUBLIC;

DROP TRIGGER IF EXISTS wf_run_parent_same_workspace ON public.workflow_runs;
CREATE TRIGGER wf_run_parent_same_workspace
  BEFORE INSERT OR UPDATE OF parent_run_id ON public.workflow_runs
  FOR EACH ROW EXECUTE FUNCTION public.wf_run_parent_guard();

-- ── 3. Carry provenance from the written row onto the queue row ──────────────
--
-- Same function as 20261128220000, with one addition: `NEW.automation_run_id`
-- becomes the queue row's `parent_run_id`, and is also placed in `__meta` so a
-- consumer that only has the payload can still see the chain.

CREATE OR REPLACE FUNCTION public.wf_crm_lifecycle_enqueue()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_event       text;
  v_workspace   uuid;
  v_payload     jsonb;
  v_record_id   text;
  v_limit       integer;
BEGIN
  IF current_setting('euromiles.skip_crm_triggers', true) = 'on' THEN
    RETURN NEW;
  END IF;

  v_workspace := NEW.workspace_id;
  IF v_workspace IS NULL THEN
    RETURN NEW;
  END IF;

  CASE TG_TABLE_NAME
    WHEN 'contacts' THEN
      IF TG_OP = 'INSERT' THEN
        v_event := 'trigger.contact.created';
      END IF;

    WHEN 'leads' THEN
      IF TG_OP = 'INSERT' THEN
        v_event := 'trigger.lead.created';
      ELSIF TG_OP = 'UPDATE'
            AND NEW.status = 'converted'
            AND OLD.status IS DISTINCT FROM NEW.status THEN
        v_event := 'trigger.lead.converted';
      END IF;

    WHEN 'deals' THEN
      IF TG_OP = 'INSERT' THEN
        v_event := 'trigger.deal.created';
      ELSIF TG_OP = 'UPDATE' THEN
        IF NEW.status IN ('won') AND OLD.status IS DISTINCT FROM NEW.status THEN
          v_event := 'trigger.deal.won';
        ELSIF NEW.status IN ('lost', 'abandoned') AND OLD.status IS DISTINCT FROM NEW.status THEN
          v_event := 'trigger.deal.lost';
        ELSIF NEW.stage_id IS DISTINCT FROM OLD.stage_id THEN
          v_event := 'trigger.deal.stage_changed';
        END IF;
      END IF;

    WHEN 'tasks' THEN
      IF TG_OP = 'INSERT' THEN
        v_event := 'trigger.task.created';
      END IF;

    WHEN 'conversations' THEN
      IF TG_OP = 'INSERT' THEN
        v_event := 'trigger.conversation.created';
      ELSIF TG_OP = 'UPDATE'
            AND NEW.status = 'resolved'
            AND OLD.status IS DISTINCT FROM NEW.status THEN
        v_event := 'trigger.conversation.closed';
      END IF;

    ELSE
      RETURN NEW;
  END CASE;

  IF v_event IS NULL THEN
    RETURN NEW;
  END IF;

  v_record_id := NEW.id::text;

  -- Outer bound first: a runaway cycle is a workspace-wide burst.
  IF NOT public.wf_crm_burst_allow(v_workspace) THEN
    RETURN NEW;
  END IF;

  v_payload := jsonb_build_object(
    'event', v_event,
    'table', TG_TABLE_NAME,
    'op', TG_OP,
    'workspace_id', v_workspace,
    'record', to_jsonb(NEW),
    '__meta', jsonb_build_object(
      'record_id', v_record_id,
      'source', 'db',
      'parent_run_id', NEW.automation_run_id
    )
  );

  IF TG_OP = 'UPDATE' THEN
    v_payload := v_payload || jsonb_build_object('previous', to_jsonb(OLD));
  END IF;

  v_limit := COALESCE(
    NULLIF(current_setting('euromiles.crm_trigger_rate_limit', true), '')::integer,
    300
  );

  WITH candidates AS (
    SELECT a.workspace_id, a.id, COALESCE(a.version, 1) AS version
      FROM public.automations a
     WHERE a.workspace_id = v_workspace
       AND a.status = 'active'
       AND a.trigger_type = v_event
       AND (
         SELECT count(*)
           FROM public.workflow_queue q
          WHERE q.automation_id = a.id
            AND q.event_type = v_event
            AND q.created_at > now() - interval '1 minute'
       ) < v_limit
     LIMIT 100
  )
  INSERT INTO public.workflow_queue (
    workspace_id, automation_id, version, trigger_source, event_type,
    input, parent_run_id, run_at, priority, max_attempts
  )
  SELECT
    c.workspace_id,
    c.id,
    c.version,
    'db:' || TG_TABLE_NAME,
    v_event,
    v_payload,
    NEW.automation_run_id,
    now(),
    5,
    5
  FROM candidates c
  WHERE public.wf_loop_brake_allow(c.id, v_event, v_record_id);

  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'wf_crm_lifecycle_enqueue(%): % — CRM write kept, fan-out skipped',
      TG_TABLE_NAME, SQLERRM;
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.wf_crm_lifecycle_enqueue() FROM PUBLIC;

-- ── 4. Attribution ───────────────────────────────────────────────────────────

-- First id that appears twice in a path, or NULL. Used to spot a repeat without
-- a nested loop in the view.
CREATE OR REPLACE FUNCTION public.wf_first_repeat(p_path uuid[])
RETURNS uuid
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
  SELECT p_path[i]
    FROM generate_subscripts(p_path, 1) i
   WHERE p_path[i] = ANY (p_path[1:i - 1])
   ORDER BY i
   LIMIT 1
$$;

COMMENT ON FUNCTION public.wf_first_repeat(uuid[]) IS
  'First uuid in the array that also appears earlier in it; NULL when every id is distinct.';

-- Every run, with its full ancestry. The recursive walk produces one row per
-- prefix (a run's chain, its parent's chain, …), so the outermost select keeps the
-- deepest one per run: exactly one row per run, holding the whole path to its root.
-- Depth is capped at 25 — a longer chain is already pathological, and the cap is
-- what makes the walk terminate even if the data ever formed a loop.
CREATE OR REPLACE VIEW public.workflow_run_chains
WITH (security_invoker = true) AS
WITH RECURSIVE chains AS (
  SELECT
    r.id            AS run_id,
    r.workspace_id  AS workspace_id,
    r.automation_id AS automation_id,
    r.parent_run_id AS parent_run_id,
    0               AS depth,
    ARRAY[r.automation_id] AS automation_path,
    ARRAY[r.id]            AS run_path
  FROM public.workflow_runs r

  UNION ALL

  SELECT
    ch.run_id,
    ch.workspace_id,
    p.automation_id,
    p.parent_run_id,
    ch.depth + 1,
    ch.automation_path || p.automation_id,
    ch.run_path || p.id
  FROM chains ch
  JOIN public.workflow_runs p
    ON p.id = ch.parent_run_id
   AND p.workspace_id = ch.workspace_id
  WHERE ch.depth < 25
)
SELECT DISTINCT ON (ch.run_id)
  ch.run_id,
  ch.workspace_id,
  ch.depth,
  ch.parent_run_id,
  ch.automation_path,
  ch.run_path,
  public.wf_first_repeat(ch.automation_path) AS repeated_automation_id
FROM chains ch
ORDER BY ch.run_id, ch.depth DESC;

COMMENT ON VIEW public.workflow_run_chains IS
  'One row per run: its full ancestry in order, root last (depth <= 25). repeated_automation_id is non-null when the chain revisits an automation.';

-- The deliverable: a cycle, named. One row per run whose ancestry revisits an
-- automation, with the path that proves it.
CREATE OR REPLACE VIEW public.workflow_cycles
WITH (security_invoker = true) AS
SELECT
  ch.workspace_id,
  ch.run_id,
  ch.repeated_automation_id,
  a.name        AS repeated_automation_name,
  ch.depth      AS chain_depth,
  ch.automation_path,
  ch.run_path
FROM public.workflow_run_chains ch
LEFT JOIN public.automations a ON a.id = ch.repeated_automation_id
WHERE ch.repeated_automation_id IS NOT NULL;

COMMENT ON VIEW public.workflow_cycles IS
  'Runs whose ancestry revisits an automation — an attributed cross-automation cycle. automation_path is the chain in order (e.g. {A,B,A}); pair with workflow_run_chains for the full ancestry.';

GRANT SELECT ON public.workflow_run_chains TO authenticated;
GRANT SELECT ON public.workflow_cycles TO authenticated;
GRANT SELECT ON public.workflow_run_chains TO service_role;
GRANT SELECT ON public.workflow_cycles TO service_role;
