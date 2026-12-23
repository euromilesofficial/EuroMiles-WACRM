-- Per-node workflow funnel
--
-- `workflow_run_steps` already records one row per node execution with status,
-- duration and error. Nothing read it: the builder could tell a customer that an
-- automation ran 300 times, but not where those 300 runs stopped, which is the
-- only question anybody asks ("why did nobody get the WhatsApp?").
--
-- This view is the aggregate, per automation and node, over a rolling window.
-- Ordering and drop-off are the caller's job: the graph knows the node order, and
-- a view that guessed it from `sort_order` would be wrong for every branch.
--
-- `security_invoker = true` so the tenant policies on `workflow_runs` /
-- `workflow_run_steps` apply to whoever queries the view — a view that ran with
-- the owner's rights would be a cross-tenant leak with a nice name.
--
-- Rollback: DROP VIEW IF EXISTS public.workflow_node_funnel;

DROP VIEW IF EXISTS public.workflow_node_funnel;

CREATE VIEW public.workflow_node_funnel
WITH (security_invoker = true) AS
SELECT
  s.workspace_id,
  r.automation_id,
  s.node_id,
  s.node_type,
  count(DISTINCT s.run_id)                                           AS runs_reached,
  count(*) FILTER (WHERE s.status = 'completed')                     AS steps_completed,
  count(*) FILTER (WHERE s.status = 'failed')                        AS steps_failed,
  count(*) FILTER (WHERE s.status IN ('pending', 'running'))         AS steps_pending,
  round(avg(s.duration_ms))::integer                                 AS avg_duration_ms,
  round(percentile_cont(0.95) WITHIN GROUP (ORDER BY s.duration_ms))::integer
                                                                     AS p95_duration_ms,
  max(coalesce(s.finished_at, s.started_at))                         AS last_seen_at,
  min(s.started_at)                                                  AS first_seen_at
FROM public.workflow_run_steps s
JOIN public.workflow_runs r ON r.id = s.run_id
GROUP BY s.workspace_id, r.automation_id, s.node_id, s.node_type;

COMMENT ON VIEW public.workflow_node_funnel IS
  'Per-node funnel: how many runs reached each node, how they ended, how long they took. Read through src/lib/workflows/funnel.server.ts.';
