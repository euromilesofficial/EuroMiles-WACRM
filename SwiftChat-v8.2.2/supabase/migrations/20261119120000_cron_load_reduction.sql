-- Cron load reduction (v7.6.8)
--
-- Production (Nano compute) went Unhealthy on 2026-11-19: PostgREST logged
-- PGRST003 "Timed out acquiring connection from connection pool" and 57014
-- statement timeouts, and even trivial `settings` reads returned 504. The
-- steady background load came from pg_cron: ~9 jobs fire EVERY minute, and
-- each one makes a pg_net HTTP call into the app, which then opens several
-- PostgREST connections to claim work — even when every queue is empty.
--
-- This migration changes nothing about WHAT the workers do, only WHEN they
-- are woken:
--
--   1. `_cron_has_work(path)` — a cheap EXISTS probe per worker, using the
--      exact same predicate as that worker's claim query (and the partial
--      indexes those queues already have). The per-minute jobs now call the
--      app only when there is something due. Idle minute = one index probe
--      inside Postgres, zero HTTP calls, zero PostgREST connections.
--      Fails OPEN: any error (missing table, renamed column) returns true, so
--      a worker is never starved by this guard — it just isn't saved work.
--
--   2. Duplicate jobs pointing at the same endpoint are collapsed to one
--      (rebrand migrations left e.g. two `flush-scheduled-messages` jobs and
--      two `run-scheduled-syncs` jobs, so those endpoints ran twice).
--
--   3. A few non-latency-critical jobs run less often:
--        process-exports      * * * * *   -> */2   (and gated)
--        run-scheduled-syncs  */2 + */5   -> */5   (single job)
--        gmail-sync           */3         -> */5
--
--   4. `cron.job_run_details` is purged hourly (keeps 2 days). With ~10
--      jobs/minute it grows by ~14k rows/day and is never cleaned up by
--      default, which costs disk and vacuum time on a 2 GB Nano disk.
--
-- Rollback: re-run the original cron.schedule(...) statements from the
-- earlier migrations (commands are plain `SELECT public._wa_cron_post(path)`),
-- `SELECT cron.unschedule('wacrm-cron-history-purge');`, and drop the two
-- helper functions. No table data is modified apart from old cron history.

-- ---------------------------------------------------------------------------
-- 1) Work probe
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._cron_has_work(_path text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  _found boolean := true;
BEGIN
  CASE _path
    -- outbox_claim_batch
    WHEN '/api/public/hooks/process-outbox' THEN
      IF to_regclass('public.message_outbox') IS NULL THEN RETURN true; END IF;
      SELECT EXISTS (
        SELECT 1 FROM public.message_outbox
         WHERE status = 'queued' AND next_attempt_at <= now()
      ) INTO _found;

    -- webhook_events_claim_batch
    WHEN '/api/public/hooks/process-webhooks' THEN
      IF to_regclass('public.webhook_events') IS NULL THEN RETURN true; END IF;
      SELECT EXISTS (
        SELECT 1 FROM public.webhook_events
         WHERE processed = false
           AND dead_letter_at IS NULL
           AND signature_valid = true
           AND next_attempt_at <= now()
      ) INTO _found;

    -- export_jobs_claim_batch
    WHEN '/api/public/hooks/process-exports' THEN
      IF to_regclass('public.export_jobs') IS NULL THEN RETURN true; END IF;
      SELECT EXISTS (
        SELECT 1 FROM public.export_jobs
         WHERE status = 'queued'
           AND (next_run_at IS NULL OR next_run_at <= now())
      ) INTO _found;

    -- wf_queue_lease (due rows + expired leases)
    WHEN '/api/public/hooks/workflow-queue' THEN
      IF to_regclass('public.workflow_queue') IS NULL THEN RETURN true; END IF;
      SELECT EXISTS (
        SELECT 1 FROM public.workflow_queue
         WHERE (status = 'queued' AND run_at <= now())
            OR (status = 'running' AND lease_expires_at IS NOT NULL AND lease_expires_at < now())
      ) INTO _found;

    -- processDueScheduled + flush-scheduled-messages (same predicate)
    WHEN '/api/public/hooks/process-scheduled', '/api/public/hooks/flush-scheduled-messages' THEN
      IF to_regclass('public.scheduled_messages') IS NULL THEN RETURN true; END IF;
      SELECT EXISTS (
        SELECT 1 FROM public.scheduled_messages
         WHERE status = 'pending' AND scheduled_for <= now()
      ) INTO _found;

    -- drip-tick
    WHEN '/api/public/hooks/drip-tick' THEN
      IF to_regclass('public.drip_enrollments') IS NULL THEN RETURN true; END IF;
      SELECT EXISTS (
        SELECT 1 FROM public.drip_enrollments
         WHERE status = 'active' AND next_run_at <= now()
      ) INTO _found;

    -- claim_campaign_dispatch_batch / expire_campaign_dispatch_attempts.
    -- Any `processing` row counts, so stale locks are always recovered.
    WHEN '/api/public/hooks/campaign-dispatch' THEN
      IF to_regclass('public.campaign_dispatch_queue') IS NULL THEN RETURN true; END IF;
      SELECT EXISTS (
        SELECT 1 FROM public.campaign_dispatch_queue
         WHERE (status = 'pending' AND run_at <= now())
            OR status = 'processing'
      ) INTO _found;

    ELSE
      RETURN true; -- unknown worker: never block it
  END CASE;

  RETURN _found;
EXCEPTION WHEN others THEN
  RETURN true; -- fail open: a broken probe must not stop a worker
END;
$fn$;

REVOKE ALL ON FUNCTION public._cron_has_work(text) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2) + 3) Dedupe, gate and re-time the existing jobs
-- ---------------------------------------------------------------------------
DO $do$
DECLARE
  _gated   text[] := ARRAY[
    '/api/public/hooks/process-outbox',
    '/api/public/hooks/process-webhooks',
    '/api/public/hooks/process-exports',
    '/api/public/hooks/workflow-queue',
    '/api/public/hooks/process-scheduled',
    '/api/public/hooks/flush-scheduled-messages',
    '/api/public/hooks/drip-tick',
    '/api/public/hooks/campaign-dispatch'
  ];
  _r        record;
  _path     text;
  _keep     bigint;
  _schedule text;
  _call     text;
BEGIN
  IF to_regnamespace('cron') IS NULL THEN
    RAISE NOTICE 'pg_cron not installed - skipping cron load reduction';
    RETURN;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname = '_wa_cron_post'
  ) THEN
    RAISE NOTICE '_wa_cron_post helper missing - skipping cron load reduction';
    RETURN;
  END IF;

  -- Collapse duplicates: one job per app endpoint (lowest jobid survives).
  FOR _r IN
    SELECT jobid, jobname,
           substring(command FROM '(/api/public/[A-Za-z0-9/_.-]+)') AS path,
           row_number() OVER (
             PARTITION BY substring(command FROM '(/api/public/[A-Za-z0-9/_.-]+)')
             ORDER BY jobid
           ) AS rn
      FROM cron.job
     WHERE command ~ '/api/public/'
  LOOP
    IF _r.path IS NOT NULL AND _r.rn > 1 THEN
      PERFORM cron.unschedule(_r.jobid);
      RAISE NOTICE 'unscheduled duplicate job % (%) for %', _r.jobid, _r.jobname, _r.path;
    END IF;
  END LOOP;

  -- Gate the per-minute queue workers.
  FOREACH _path IN ARRAY _gated LOOP
    SELECT jobid INTO _keep FROM cron.job
     WHERE substring(command FROM '(/api/public/[A-Za-z0-9/_.-]+)') = _path
     ORDER BY jobid LIMIT 1;
    CONTINUE WHEN _keep IS NULL;

    _schedule := CASE _path
                   WHEN '/api/public/hooks/process-exports' THEN '*/2 * * * *'
                   ELSE '* * * * *'
                 END;
    _call := CASE _path
               WHEN '/api/public/hooks/process-exports'
                 THEN format('public._wa_cron_post(%L, %L::jsonb)', _path, '{"source":"pg_cron"}')
               ELSE format('public._wa_cron_post(%L)', _path)
             END;

    PERFORM cron.alter_job(
      job_id   := _keep,
      schedule := _schedule,
      command  := format('SELECT %s WHERE public._cron_has_work(%L);', _call, _path)
    );
  END LOOP;

  -- Re-time non-latency-critical syncs.
  FOR _r IN
    SELECT jobid, substring(command FROM '(/api/public/[A-Za-z0-9/_.-]+)') AS path
      FROM cron.job
     WHERE command ~ '/api/public/hooks/(run-scheduled-syncs|gmail-sync)'
  LOOP
    PERFORM cron.alter_job(job_id := _r.jobid, schedule := '*/5 * * * *');
  END LOOP;
END;
$do$;

-- ---------------------------------------------------------------------------
-- 4) Keep cron history small
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._cron_purge_history(_keep interval DEFAULT interval '2 days',
                                                      _batch integer DEFAULT 20000)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, cron
AS $fn$
DECLARE
  _deleted integer;
BEGIN
  -- Batched so the first run on a large backlog cannot hold locks for long;
  -- the hourly schedule works through any backlog over a few runs.
  DELETE FROM cron.job_run_details
   WHERE runid IN (
     SELECT runid FROM cron.job_run_details
      WHERE end_time < now() - _keep
      LIMIT _batch
   );
  GET DIAGNOSTICS _deleted = ROW_COUNT;
  RETURN _deleted;
END;
$fn$;

REVOKE ALL ON FUNCTION public._cron_purge_history(interval, integer) FROM PUBLIC, anon, authenticated;

DO $do$
BEGIN
  IF to_regnamespace('cron') IS NULL THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'wacrm-cron-history-purge') THEN
    PERFORM cron.unschedule('wacrm-cron-history-purge');
  END IF;
  PERFORM cron.schedule(
    'wacrm-cron-history-purge',
    '23 * * * *',
    $job$SELECT public._cron_purge_history();$job$
  );
END;
$do$;
