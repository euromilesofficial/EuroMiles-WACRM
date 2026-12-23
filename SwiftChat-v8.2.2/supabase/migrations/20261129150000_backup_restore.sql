-- Workspace restore from a backup file, in one transaction.
--
-- restore_workspace_snapshot takes the `tables` object of a backup file
-- ({ <table>: [row, ...] }) and writes it back into ONE workspace:
--
--   _mode 'missing'  re-creates records that are in the backup but no longer
--                    in the workspace (deleted since). Nothing is overwritten.
--   _mode 'merge'    does the same and also sets records changed since the
--                    backup back to their backed-up values.
--
-- Records created after the backup are never deleted. With _dry_run (the
-- default) it only counts what would change. Everything runs in the caller's
-- transaction: if anything unexpected fails, nothing is written.
--
-- Only rows whose workspace_id is _workspace_id are read from the backup, and
-- only rows of that workspace are updated. Tables are written parents first
-- (foreign keys between the restored tables). Rows that can't be written
-- because a newer record holds the same unique value are skipped; rows a
-- constraint rejects are counted as failed, with the first error message.
--
-- Also: backup_workspace_snapshot now reports tables over _max_rows in
-- `truncated` instead of silently cutting them, so the backup can fail loudly.
-- Both functions are callable by service_role only.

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
  truncated text[] := '{}';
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

    execute format('select count(*) from public.%I where workspace_id = $1', t)
    into n
    using _workspace_id;

    if n > _max_rows then
      truncated := truncated || t;
      continue;
    end if;

    execute format(
      'select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb)
         from public.%I x where workspace_id = $1',
      t
    )
    into table_rows
    using _workspace_id;

    result_tables := result_tables || jsonb_build_object(t, table_rows);
    result_counts := result_counts || jsonb_build_object(t, n);
  end loop;

  return jsonb_build_object(
    'tables', result_tables,
    'counts', result_counts,
    'skipped', to_jsonb(skipped),
    'truncated', to_jsonb(truncated)
  );
end;
$$;

revoke all on function public.backup_workspace_snapshot(uuid, text[], integer) from public;
revoke all on function public.backup_workspace_snapshot(uuid, text[], integer) from anon, authenticated;
grant execute on function public.backup_workspace_snapshot(uuid, text[], integer) to service_role;


create or replace function public.restore_workspace_snapshot(
  _workspace_id uuid,
  _tables jsonb,
  _mode text default 'missing',
  _dry_run boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  _names text[] := '{}';
  _pending text[];
  _order text[] := '{}';
  _skipped jsonb := '{}'::jsonb;
  _result jsonb := '{}'::jsonb;
  _t text;
  _rel regclass;
  _rows jsonb;
  _cols text[];
  _pk text[];
  _upd_cols text[];
  _col_list text;
  _sel_list text;
  _join text;
  _diff text;
  _set text;
  _in_backup bigint;
  _missing bigint;
  _changed bigint;
  _inserted bigint;
  _updated bigint;
  _ins_failed bigint;
  _upd_failed bigint;
  _n bigint;
  _err text;
  _r record;
  _progress boolean;
begin
  if _workspace_id is null then
    raise exception 'workspace id is required';
  end if;
  if _mode is null or _mode not in ('missing', 'merge') then
    raise exception 'unknown restore mode: %', _mode;
  end if;
  if _tables is null or jsonb_typeof(_tables) <> 'object' then
    raise exception 'backup tables must be a JSON object';
  end if;

  -- Tables that exist, belong to a workspace and have a primary key.
  for _t in select k from jsonb_object_keys(_tables) k order by k loop
    _rel := to_regclass(format('public.%I', _t));
    if _rel is null then
      _skipped := _skipped || jsonb_build_object(_t, 'table not found');
    elsif not exists (
      select 1 from pg_attribute
      where attrelid = _rel and attname = 'workspace_id' and not attisdropped
    ) then
      _skipped := _skipped || jsonb_build_object(_t, 'no workspace_id column');
    elsif not exists (select 1 from pg_index where indrelid = _rel and indisprimary) then
      _skipped := _skipped || jsonb_build_object(_t, 'no primary key');
    else
      _names := _names || _t;
    end if;
  end loop;

  -- Parents before children, following foreign keys between these tables.
  _pending := _names;
  while coalesce(array_length(_pending, 1), 0) > 0 loop
    _progress := false;
    foreach _t in array _pending loop
      if not exists (
        select 1
        from pg_constraint c
        where c.contype = 'f'
          and c.conrelid = to_regclass(format('public.%I', _t))
          and c.confrelid <> c.conrelid
          and c.confrelid in (
            select to_regclass(format('public.%I', p)) from unnest(_pending) p
          )
      ) then
        _order := _order || _t;
        _pending := array_remove(_pending, _t);
        _progress := true;
      end if;
    end loop;
    if not _progress then
      -- A cycle: write one of them first and carry on.
      _order := _order || _pending[1];
      _pending := _pending[2:array_length(_pending, 1)];
    end if;
  end loop;

  foreach _t in array _order loop
    _rel := to_regclass(format('public.%I', _t));
    _rows := _tables -> _t;
    _in_backup := 0; _missing := 0; _changed := 0;
    _inserted := 0; _updated := 0; _ins_failed := 0; _upd_failed := 0; _err := null;

    if jsonb_typeof(_rows) = 'array' and jsonb_array_length(_rows) > 0 then
      -- Writable columns that the backup has (generated columns are left out).
      select array_agg(a.attname::text order by a.attnum)
      into _cols
      from pg_attribute a
      where a.attrelid = _rel
        and a.attnum > 0
        and not a.attisdropped
        and a.attgenerated = ''
        and (_rows -> 0) ? a.attname::text;

      select array_agg(a.attname::text order by k.ord)
      into _pk
      from pg_index i
      cross join lateral unnest(i.indkey::int2[]) with ordinality as k(attnum, ord)
      join pg_attribute a on a.attrelid = i.indrelid and a.attnum = k.attnum
      where i.indrelid = _rel and i.indisprimary;

      if _cols is null or _pk is null or not (_pk <@ _cols) then
        _skipped := _skipped || jsonb_build_object(_t, 'primary key missing from backup');
        continue;
      end if;

      select coalesce(array_agg(c), '{}')
      into _upd_cols
      from unnest(_cols) c
      where c <> all (_pk)
        and not exists (
          select 1 from pg_attribute a
          where a.attrelid = _rel and a.attname = c and a.attidentity = 'a'
        );

      select string_agg(format('%I', c), ', '), string_agg(format('s.%I', c), ', ')
      into _col_list, _sel_list
      from unnest(_cols) c;
      select string_agg(format('t.%I = s.%I', c, c), ' and ') into _join from unnest(_pk) c;
      -- A row counts as changed when any column other than updated_at differs
      -- (updated_at is re-stamped by triggers on every write).
      select coalesce(
               string_agg(format('to_jsonb(t.%I) is distinct from to_jsonb(s.%I)', c, c), ' or ')
                 filter (where c <> 'updated_at'),
               'false'
             ),
             string_agg(format('%I = s.%I', c, c), ', ')
      into _diff, _set
      from unnest(_upd_cols) c;

      -- The backup's rows for this workspace, typed like the table.
      drop table if exists pg_temp.restore_src;
      execute format(
        'create temp table restore_src on commit drop as
           select * from jsonb_populate_recordset(null::public.%I, ''[]''::jsonb) with no data',
        _t
      );
      execute format(
        'insert into restore_src
           select * from jsonb_populate_recordset(null::public.%I, $1) where workspace_id = $2',
        _t
      ) using _rows, _workspace_id;

      execute 'select count(*) from restore_src' into _in_backup;
      execute format(
        'select count(*) from restore_src s where not exists (select 1 from public.%I t where %s)',
        _t, _join
      ) into _missing;
      execute format(
        'select count(*) from restore_src s join public.%I t on %s
          where t.workspace_id = $1 and (%s)',
        _t, _join, _diff
      ) into _changed using _workspace_id;

      if not _dry_run and _missing > 0 then
        begin
          execute format(
            'insert into public.%I (%s) overriding system value
               select %s from restore_src s
                where not exists (select 1 from public.%I t where %s)
             on conflict do nothing',
            _t, _col_list, _sel_list, _t, _join
          );
          get diagnostics _inserted = row_count;
        exception when foreign_key_violation or not_null_violation or check_violation then
          -- One row at a time, so a single bad row doesn't block the rest.
          _inserted := 0;
          for _r in execute format(
            'select to_jsonb(s) as j from restore_src s
              where not exists (select 1 from public.%I t where %s)',
            _t, _join
          ) loop
            begin
              execute format(
                'insert into public.%I (%s) overriding system value
                   select %s from jsonb_populate_record(null::pg_temp.restore_src, $1) s
                 on conflict do nothing',
                _t, _col_list, _sel_list
              ) using _r.j;
              get diagnostics _n = row_count;
              _inserted := _inserted + _n;
            exception when others then
              _ins_failed := _ins_failed + 1;
              _err := coalesce(_err, sqlerrm);
            end;
          end loop;
        end;
      end if;

      if not _dry_run and _mode = 'merge' and _changed > 0 and _set is not null then
        begin
          execute format(
            'update public.%I t set %s from restore_src s
              where %s and t.workspace_id = $1 and (%s)',
            _t, _set, _join, _diff
          ) using _workspace_id;
          get diagnostics _updated = row_count;
        exception when unique_violation or foreign_key_violation
                    or not_null_violation or check_violation then
          _updated := 0;
          for _r in execute format(
            'select to_jsonb(s) as j from restore_src s join public.%I t on %s
              where t.workspace_id = $1 and (%s)',
            _t, _join, _diff
          ) using _workspace_id loop
            begin
              execute format(
                'update public.%I t set %s
                   from (select * from jsonb_populate_record(null::pg_temp.restore_src, $2)) s
                  where %s and t.workspace_id = $1',
                _t, _set, _join
              ) using _workspace_id, _r.j;
              get diagnostics _n = row_count;
              _updated := _updated + _n;
            exception when others then
              _upd_failed := _upd_failed + 1;
              _err := coalesce(_err, sqlerrm);
            end;
          end loop;
        end;
      end if;
    end if;

    _result := _result || jsonb_build_object(_t, jsonb_build_object(
      'in_backup', _in_backup,
      'missing', _missing,
      'changed', _changed,
      'inserted', _inserted,
      'updated', _updated,
      'failed', _ins_failed + _upd_failed,
      'skipped', case when _dry_run then 0
                      else greatest(0, _missing - _inserted - _ins_failed) end,
      'error', _err
    ));
  end loop;

  return jsonb_build_object(
    'mode', _mode,
    'dry_run', _dry_run,
    'order', to_jsonb(_order),
    'tables', _result,
    'skipped_tables', _skipped
  );
end;
$$;

revoke all on function public.restore_workspace_snapshot(uuid, jsonb, text, boolean) from public;
revoke all on function public.restore_workspace_snapshot(uuid, jsonb, text, boolean) from anon, authenticated;
grant execute on function public.restore_workspace_snapshot(uuid, jsonb, text, boolean) to service_role;
