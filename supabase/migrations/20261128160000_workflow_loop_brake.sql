-- Workflow loop brake
--
-- The CRM lifecycle triggers can feed themselves. An automation on
-- `trigger.deal.stage_changed` that sets a deal's stage, or on
-- `trigger.conversation.closed` that resolves the conversation, writes the very
-- row it is listening to. Before this migration the only brake was a volume cap:
-- `euromiles.crm_trigger_rate_limit` (300 runs per automation per event type per
-- minute). A cap is not a brake —
--
--   * it lets 300 self-triggered runs through first, which is 300 executions and
--     potentially 300 outbound messages, billed to the customer;
--   * then it goes quiet, so the automation looks broken rather than looping;
--   * and it says nothing about which record looped.
--
-- The decision recorded here (and in docs/workflow-loop-brake.md): brake on
-- **re-entry for the same record**, not on cascade depth.
--
-- Why not depth-in-payload: depth needs the writer to know how deep it is. The
-- workflow engine writes CRM rows through PostgREST (supabase-js), one HTTP
-- request per statement; there is no session to pin a GUC on, so the trigger
-- cannot be told "this write came from run X at depth 2". Threading a depth
-- through the payload would work only for writes the engine makes with a query
-- it composes itself, which is not how `database.update` / `action.task.create` /
-- `lead.create` work today. A depth counter that covers half the write paths is
-- worse than one that covers the loop: the honest loop is always the same
-- automation writing the same row again.
--
-- What this brake does: an automation may not enqueue a second run for the same
-- event type and the same record within `euromiles.crm_trigger_suppress_ms`
-- (default 5000). Self-triggered writes land inside that window; a genuinely new
-- customer action on a *different* record is unaffected, and a different event on
-- the same record (stage change on a deal that then gets won) is unaffected
-- because the window is keyed by event type.
--
-- Cost, stated plainly: two legitimate state changes of the same kind on the same
-- record within five seconds collapse into one run. In practice that is a double
-- click or a bulk import touching a row twice, and one run is the better answer
-- there too. `0` disables the brake:
--   select set_config('euromiles.crm_trigger_suppress_ms', '0', false);
--
-- The rate limit stays, as the outer bound for what the brake cannot see (events
-- spread across many records).
--
-- Rollback: re-apply the previous definition of public.wf_crm_lifecycle_enqueue()
-- from 20261128140000_crm_lifecycle_workflow_triggers.sql, then:
--   DROP INDEX IF EXISTS public.workflow_queue_crm_record_idx;
--   DROP FUNCTION IF EXISTS public.wf_loop_brake_allow(uuid, text, text);

-- ARRAY['deals']-style lookups by automation + event + record within a window
-- would otherwise sequentially scan the whole queue table on every CRM write.
CREATE INDEX IF NOT EXISTS workflow_queue_crm_record_idx
  ON public.workflow_queue (
    automation_id,
    event_type,
    ((input -> 'record' ->> 'id')),
    created_at DESC
  )
  WHERE trigger_source LIKE 'db:%';

-- True when this automation may enqueue another run for this record right now.
CREATE OR REPLACE FUNCTION public.wf_loop_brake_allow(
  p_automation_id uuid,
  p_event_type    text,
  p_record_id     text
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_window_ms integer;
BEGIN
  v_window_ms := COALESCE(
    NULLIF(current_setting('euromiles.crm_trigger_suppress_ms', true), '')::integer,
    5000
  );
  IF v_window_ms <= 0 OR p_record_id IS NULL THEN
    RETURN true;
  END IF;

  IF EXISTS (
    SELECT 1
      FROM public.workflow_queue q
     WHERE q.automation_id = p_automation_id
       AND q.event_type = p_event_type
       AND q.input -> 'record' ->> 'id' = p_record_id
       AND q.created_at > now() - make_interval(secs => v_window_ms / 1000.0)
  ) THEN
    RAISE WARNING 'wf_loop_brake: suppressed % for automation % on record % (window % ms)',
      p_event_type, p_automation_id, p_record_id, v_window_ms;
    RETURN false;
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.wf_loop_brake_allow(uuid, text, text) FROM PUBLIC;

-- Same function as 20261128140000, with two additions:
--   * the brake is evaluated per candidate automation, and
--   * the record id travels in `__meta` so forensics do not have to guess which
--     key in `record` was the identity (it is `id` for all five CRM tables, but
--     saying so once beats reading it five times).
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
  v_braked      integer := 0;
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

  v_payload := jsonb_build_object(
    'event', v_event,
    'table', TG_TABLE_NAME,
    'op', TG_OP,
    'workspace_id', v_workspace,
    'record', to_jsonb(NEW),
    '__meta', jsonb_build_object('record_id', v_record_id, 'source', 'db')
  );

  -- A transition payload carries the row as it was, so a graph can compare
  -- ("moved from Qualified to Proposal") without a second lookup.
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

COMMENT ON FUNCTION public.wf_crm_lifecycle_enqueue() IS
  'Fans CRM row lifecycle events out to workflow_queue for active automations. Never fails the mutation: errors are logged as warnings. Loop-braked per record — see docs/workflow-loop-brake.md.';
COMMENT ON FUNCTION public.wf_loop_brake_allow(uuid, text, text) IS
  'False when this automation already enqueued this event type for this record within euromiles.crm_trigger_suppress_ms (default 5000). 0 disables.';
