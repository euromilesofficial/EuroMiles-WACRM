-- Cross-automation loop cycles (A → B → A)
--
-- The per-record brake (20261128160000) stops one automation feeding itself.
-- It cannot see a cycle that hops between automations *and* between records:
--
--   A: on deal.stage_changed → creates a task
--   B: on task.created       → moves the deal's stage
--
-- Every hop is a different automation acting on a different record, so the
-- per-record window never matches. Only the 300/min per-automation cap bounded
-- this, which means up to 300 engine runs and their side effects before the
-- automation went quiet.
--
-- Decision recorded here (and in docs/workflow-loop-brake.md): a **workspace
-- burst circuit**, not cycle detection.
--
-- Why not cycle detection: a cycle is only identifiable if a run's writes can be
-- attributed to that run. The engine writes CRM rows through PostgREST, one
-- request per statement, so there is nowhere to stamp a chain id the trigger
-- could read back (this is the same constraint that ruled out depth-in-payload in
-- the per-record brake). Detecting a cycle after the fact from queue rows alone
-- means guessing at causation from timing.
--
-- What a burst circuit does instead: bound the blast radius. If a workspace
-- enqueues more than `euromiles.crm_burst_max` (default 120) database-triggered
-- runs within `euromiles.crm_burst_window_ms` (default 60000), further fan-out is
-- refused for the rest of the window and a warning names the automations that were
-- participating. 120/minute is well above honest CRM traffic in one workspace and
-- far below what a runaway cycle produces.
--
-- And because a brake that hides the problem is a bad trade, the diagnosis is
-- shipped too: `public.workflow_trigger_bursts` reports abnormal per-table event
-- rates with the automations involved, so "which cycle was it" has an answer
-- before the next one happens.
--
-- Rollback:
--   DROP VIEW IF EXISTS public.workflow_trigger_bursts;
--   DROP FUNCTION IF EXISTS public.wf_crm_burst_allow(uuid);
--   then re-apply 20261128160000_workflow_loop_brake.sql.

CREATE OR REPLACE FUNCTION public.wf_crm_burst_allow(p_workspace uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_window_ms integer;
  v_max       integer;
  v_count     integer;
  v_actors    text;
BEGIN
  v_window_ms := COALESCE(
    NULLIF(current_setting('euromiles.crm_burst_window_ms', true), '')::integer,
    60000
  );
  v_max := COALESCE(
    NULLIF(current_setting('euromiles.crm_burst_max', true), '')::integer,
    120
  );

  IF v_window_ms <= 0 OR v_max <= 0 THEN
    RETURN true;
  END IF;

  SELECT count(*),
         string_agg(DISTINCT a.name || ' [' || q.event_type || ']', ', ' ORDER BY a.name || ' [' || q.event_type || ']')
    INTO v_count, v_actors
    FROM public.workflow_queue q
    JOIN public.automations a ON a.id = q.automation_id
   WHERE q.workspace_id = p_workspace
     AND q.trigger_source LIKE 'db:%'
     AND q.created_at > now() - make_interval(secs => v_window_ms / 1000.0);

  IF v_count >= v_max THEN
    RAISE WARNING
      'wf_crm_burst: workspace % hit % db-triggered runs in % ms (max %) — fan-out refused. Participants: %',
      p_workspace, v_count, v_window_ms, v_max, coalesce(v_actors, 'none');
    RETURN false;
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.wf_crm_burst_allow(uuid) FROM PUBLIC;

-- Same function as 20261128160000, with the burst circuit consulted once per row,
-- before the per-record brake, because the burst is the cheaper question and the
-- outer bound.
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
    '__meta', jsonb_build_object('record_id', v_record_id, 'source', 'db')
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
    input, run_at, priority, max_attempts
  )
  SELECT
    c.workspace_id,
    c.id,
    c.version,
    'db:' || TG_TABLE_NAME,
    v_event,
    v_payload,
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

COMMENT ON FUNCTION public.wf_crm_burst_allow(uuid) IS
  'False when this workspace already enqueued euromiles.crm_burst_max db-triggered runs inside the window. Bounds cross-automation cycles; warns with the participating automations.';

-- Diagnosis, not enforcement. Cycle attribution is not possible from queue rows
-- alone (see the header), so this reports the next best thing: which tables and
-- events are being produced at abnormal rates in a workspace, and by which
-- automations. A cycle shows up here as a table with a high event count inside
-- the hour — including the branch that creates a *new* record each hop, which is
-- the part a per-record brake cannot stop.
CREATE OR REPLACE VIEW public.workflow_trigger_bursts
WITH (security_invoker = true) AS
SELECT
  q.workspace_id,
  q.input ->> 'table'                  AS record_table,
  q.event_type,
  count(*)                             AS events,
  count(DISTINCT q.automation_id)      AS automations,
  count(DISTINCT q.input -> 'record' ->> 'id') AS records,
  min(q.created_at)                    AS first_seen_at,
  max(q.created_at)                    AS last_seen_at
FROM public.workflow_queue q
WHERE q.trigger_source LIKE 'db:%'
  AND q.created_at > now() - interval '1 hour'
GROUP BY q.workspace_id, q.input ->> 'table', q.event_type
HAVING count(*) >= 5;

COMMENT ON VIEW public.workflow_trigger_bursts IS
  'Per workspace + table + event, db-triggered run counts over the last hour. A cross-automation cycle shows here as a table with a high count (>=5); pair with workflow_queue to see which automations were involved.';
