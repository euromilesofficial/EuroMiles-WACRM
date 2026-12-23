-- CRM lifecycle workflow triggers
--
-- Wires ten registered trigger node types that had no emit call site:
--
--   trigger.contact.created        trigger.deal.created
--   trigger.lead.created           trigger.deal.stage_changed
--   trigger.lead.converted         trigger.deal.won
--   trigger.task.created           trigger.deal.lost
--   trigger.conversation.created   trigger.conversation.closed
--
-- Why a database trigger and not another `emitAppointmentTriggers`-style helper
-- next to each mutation: these rows are written from everywhere — the builder's
-- client side through the Supabase client, `src/routes/api/public/v1/*`, the
-- channel bridges (WhatsApp, Messenger, Instagram, Telegram, Viber, LINE,
-- WeChat, email, SMS, live chat, social inbox), imports, the install seeder, and
-- the workflow engine's own `lead.create` / `action.task.create` /
-- `database.update` nodes. Nineteen `contacts` insert sites exist. An
-- application-level hook would have to be added to every one of them and would
-- silently miss the next one somebody writes; a trigger on the table covers all
-- of them by construction, including writes that do not go through this
-- application at all.
--
-- Semantics, and where they had to be decided:
--
--   * `conversation.closed` fires on `status = 'resolved'`. The
--     `conversation_status` enum is ('open','pending','resolved','snoozed') —
--     there is no 'closed' value, and resolving is what the Inbox does when an
--     agent closes a thread.
--   * `deal.lost` fires on 'lost' *and* on 'abandoned', with the real status in
--     the payload. Both mean "this deal is not going to close".
--   * `deal.stage_changed` compares `stage_id`, so it does not fire when only
--     the status changes, and `deal.won`/`deal.lost` do not fire for stage moves.
--   * Transitions are `IS DISTINCT FROM` guarded: re-saving a won deal, or
--     re-resolving a closed conversation, emits nothing.
--   * Only the fan-out columns are read; `trigger_config` filters are not
--     applied here. A graph's own trigger-node conditions (e.g. "only deals over
--     10k") are evaluated by the engine when the run executes, exactly as they
--     are for the event fan-out path.
--
-- Failure isolation: the whole body is wrapped in an exception block. A workflow
-- problem must never fail the CRM mutation that already committed, so a bad
-- automation (or a missing table in a partial schema) logs a warning and returns
-- NEW.
--
-- Loop brake: an automation that creates the record it listens to would feed
-- itself (`deal.created` → `database.update`/`lead.create` → `deal.created`).
-- Each automation may accumulate at most
-- `euromiles.crm_trigger_rate_limit` (default 300) runs for one event type per
-- minute; past that the fan-out for that automation is skipped with a warning.
-- The limit is a GUC so a busy workspace can raise it without a migration:
--   select set_config('euromiles.crm_trigger_rate_limit', '1000', false);
--
-- Escape hatch: a session that sets `euromiles.skip_crm_triggers = 'on'` is not
-- fanned out at all. The workflow engine does not set it today (supabase-js does
-- not pin the connection the mutation runs on), but it is the hook to use if the
-- engine ever needs to write CRM rows without re-triggering itself.
--
-- Rollback:
--   DROP TRIGGER IF EXISTS wf_crm_lifecycle_contacts    ON public.contacts;
--   DROP TRIGGER IF EXISTS wf_crm_lifecycle_leads       ON public.leads;
--   DROP TRIGGER IF EXISTS wf_crm_lifecycle_deals       ON public.deals;
--   DROP TRIGGER IF EXISTS wf_crm_lifecycle_tasks       ON public.tasks;
--   DROP TRIGGER IF EXISTS wf_crm_lifecycle_conversations ON public.conversations;
--   DROP FUNCTION IF EXISTS public.wf_crm_lifecycle_enqueue();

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
  v_limit       integer;
  v_enqueued    integer := 0;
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

  v_payload := jsonb_build_object(
    'event', v_event,
    'table', TG_TABLE_NAME,
    'op', TG_OP,
    'workspace_id', v_workspace,
    'record', to_jsonb(NEW)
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

  INSERT INTO public.workflow_queue (
    workspace_id, automation_id, version, trigger_source, event_type,
    input, run_at, priority, max_attempts
  )
  SELECT
    a.workspace_id,
    a.id,
    COALESCE(a.version, 1),
    'db:' || TG_TABLE_NAME,
    v_event,
    v_payload,
    now(),
    5,
    5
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
  LIMIT 100;

  GET DIAGNOSTICS v_enqueued = ROW_COUNT;
  IF v_enqueued = 0 THEN
    RETURN NEW;
  END IF;

  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'wf_crm_lifecycle_enqueue(%): % — CRM write kept, fan-out skipped',
      TG_TABLE_NAME, SQLERRM;
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.wf_crm_lifecycle_enqueue() FROM PUBLIC;

-- Contact created
DROP TRIGGER IF EXISTS wf_crm_lifecycle_contacts ON public.contacts;
CREATE TRIGGER wf_crm_lifecycle_contacts
  AFTER INSERT ON public.contacts
  FOR EACH ROW
  EXECUTE FUNCTION public.wf_crm_lifecycle_enqueue();

-- Lead created, lead converted
DROP TRIGGER IF EXISTS wf_crm_lifecycle_leads ON public.leads;
CREATE TRIGGER wf_crm_lifecycle_leads
  AFTER INSERT OR UPDATE OF status ON public.leads
  FOR EACH ROW
  EXECUTE FUNCTION public.wf_crm_lifecycle_enqueue();

-- Deal created, stage changed, won, lost
DROP TRIGGER IF EXISTS wf_crm_lifecycle_deals ON public.deals;
CREATE TRIGGER wf_crm_lifecycle_deals
  AFTER INSERT OR UPDATE OF status, stage_id ON public.deals
  FOR EACH ROW
  EXECUTE FUNCTION public.wf_crm_lifecycle_enqueue();

-- Task created
DROP TRIGGER IF EXISTS wf_crm_lifecycle_tasks ON public.tasks;
CREATE TRIGGER wf_crm_lifecycle_tasks
  AFTER INSERT ON public.tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.wf_crm_lifecycle_enqueue();

-- Conversation created, conversation closed (resolved)
DROP TRIGGER IF EXISTS wf_crm_lifecycle_conversations ON public.conversations;
CREATE TRIGGER wf_crm_lifecycle_conversations
  AFTER INSERT OR UPDATE OF status ON public.conversations
  FOR EACH ROW
  EXECUTE FUNCTION public.wf_crm_lifecycle_enqueue();

COMMENT ON FUNCTION public.wf_crm_lifecycle_enqueue() IS
  'Fans CRM row lifecycle events out to workflow_queue for active automations. Never fails the mutation: errors are logged as warnings. See docs/workflow-trigger-wiring-audit.md.';
