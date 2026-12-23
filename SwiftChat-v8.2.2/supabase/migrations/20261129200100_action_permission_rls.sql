-- Enforce create / update / delete permissions in the database.
--
-- Until now every workspace member could write contacts, companies, deals,
-- campaigns and automations; the role switches on the Roles page only hid a
-- few buttons. These RESTRICTIVE policies are ANDed with each table's existing
-- "workspace member" policy, so a write now also needs the matching key
-- (contacts.create, deals.update, campaigns.delete, automations.update, ...).
--
-- Not affected: reads (SELECT), the service role (cron, webhooks, server
-- functions using supabaseAdmin) and SECURITY DEFINER functions, which bypass
-- RLS.
--
-- Workspace owners and admins always pass, so a workspace without an
-- organization (no org owner/admin fallback in has_permission) still works.
--
-- Rollback: drop the 15 policies below ("<table> <action> needs permission").

create or replace function public.workspace_can(_workspace_id uuid, _permission text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and exists (
    select 1
    from public.workspaces w
    where w.id = _workspace_id
      and (
        public.has_permission(auth.uid(), _permission, w.organization_id, w.id)
        or exists (
          select 1
          from public.workspace_members wm
          where wm.workspace_id = w.id
            and wm.user_id = auth.uid()
            and wm.role::text in ('owner', 'admin')
        )
      )
  );
$$;

revoke execute on function public.workspace_can(uuid, text) from anon, public;
grant execute on function public.workspace_can(uuid, text) to authenticated, service_role;

do $$
declare
  t record;
begin
  for t in
    select * from (values
      ('contacts',    'contacts'),
      ('companies',   'companies'),
      ('deals',       'deals'),
      ('campaigns',   'campaigns'),
      ('automations', 'automations')
    ) as v(tbl, resource)
  loop
    execute format('drop policy if exists %I on public.%I', t.tbl || ' insert needs permission', t.tbl);
    execute format(
      'create policy %I on public.%I as restrictive for insert to authenticated
         with check (public.workspace_can(workspace_id, %L))',
      t.tbl || ' insert needs permission', t.tbl, t.resource || '.create');

    execute format('drop policy if exists %I on public.%I', t.tbl || ' update needs permission', t.tbl);
    execute format(
      'create policy %I on public.%I as restrictive for update to authenticated
         using (public.workspace_can(workspace_id, %L))
         with check (public.workspace_can(workspace_id, %L))',
      t.tbl || ' update needs permission', t.tbl, t.resource || '.update', t.resource || '.update');

    execute format('drop policy if exists %I on public.%I', t.tbl || ' delete needs permission', t.tbl);
    execute format(
      'create policy %I on public.%I as restrictive for delete to authenticated
         using (public.workspace_can(workspace_id, %L))',
      t.tbl || ' delete needs permission', t.tbl, t.resource || '.delete');
  end loop;
end $$;
