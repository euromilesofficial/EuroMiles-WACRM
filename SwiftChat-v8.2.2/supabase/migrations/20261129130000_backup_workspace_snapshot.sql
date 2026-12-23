-- Workspace backups: one-call snapshot + private storage bucket.
--
-- backup_workspace_snapshot returns every row of the given tables that belongs
-- to one workspace, as JSON, in a single database call. The app's backup engine
-- (src/lib/backup/engine.server.ts) gzips it and stores it in the private
-- `workspace-backups` bucket. One call matters on Cloudflare Workers Free,
-- which allows only 50 outbound requests per invocation.
--
-- Only tables that exist and have a workspace_id column are read; others are
-- reported in `skipped`. Callable by service_role only.

create or replace function public.backup_workspace_snapshot(
  _workspace_id uuid,
  _tables text[],
  _max_rows integer default 200000
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  t text;
  table_rows jsonb;
  n bigint;
  result_tables jsonb := '{}'::jsonb;
  result_counts jsonb := '{}'::jsonb;
  skipped text[] := '{}';
begin
  if _workspace_id is null then
    raise exception 'workspace id is required';
  end if;

  foreach t in array coalesce(_tables, '{}') loop
    if not exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
        and table_name = t
        and column_name = 'workspace_id'
    ) then
      skipped := skipped || t;
      continue;
    end if;

    execute format(
      'select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb), count(*)
         from (select * from public.%I where workspace_id = $1 limit $2) x',
      t
    )
    into table_rows, n
    using _workspace_id, _max_rows;

    result_tables := result_tables || jsonb_build_object(t, table_rows);
    result_counts := result_counts || jsonb_build_object(t, n);
  end loop;

  return jsonb_build_object(
    'tables', result_tables,
    'counts', result_counts,
    'skipped', to_jsonb(skipped)
  );
end;
$$;

revoke all on function public.backup_workspace_snapshot(uuid, text[], integer) from public;
revoke all on function public.backup_workspace_snapshot(uuid, text[], integer) from anon, authenticated;
grant execute on function public.backup_workspace_snapshot(uuid, text[], integer) to service_role;

-- Private bucket for backup files (the engine also creates it on first use).
insert into storage.buckets (id, name, public)
values ('workspace-backups', 'workspace-backups', false)
on conflict (id) do nothing;

-- Scheduled backups: call the app's backup worker every 5 minutes, but only
-- when a schedule is due or a run was cut off. Uses the same Vault-backed
-- helper as the other cron hooks; skipped where pg_cron isn't set up.
do $do$
begin
  if to_regnamespace('cron') is null then
    raise notice 'pg_cron not installed - skipping process-backups job';
    return;
  end if;
  if not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = '_wa_cron_post'
  ) then
    raise notice '_wa_cron_post helper missing - skipping process-backups job';
    return;
  end if;

  perform cron.unschedule(jobid) from cron.job where jobname = 'process-backups';
  perform cron.schedule(
    'process-backups',
    '*/5 * * * *',
    $cmd$
      SELECT public._wa_cron_post('/api/public/hooks/process-backups')
       WHERE EXISTS (
               SELECT 1 FROM public.backup_schedules
                WHERE is_active AND next_run_at <= now()
             )
          OR EXISTS (
               SELECT 1 FROM public.backup_jobs
                WHERE status = 'running' AND started_at < now() - interval '15 minutes'
             )
    $cmd$
  );
end;
$do$;
