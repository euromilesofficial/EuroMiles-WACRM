-- Let platform super admins edit the permissions of system roles.
--
-- System roles (organization_id IS NULL) are templates shared by every
-- organization. "Admins manage role_permissions" only covers custom roles of
-- an org the user owns/administers, so nobody could change the defaults, not
-- even a super admin. Org admins still customise by duplicating a system role.

drop policy if exists "Super admins manage system role_permissions" on public.role_permissions;
create policy "Super admins manage system role_permissions"
  on public.role_permissions
  for all
  to authenticated
  using (
    public.is_super_admin(auth.uid())
    and exists (
      select 1 from public.roles r
      where r.id = role_permissions.role_id and r.organization_id is null
    )
  )
  with check (
    public.is_super_admin(auth.uid())
    and exists (
      select 1 from public.roles r
      where r.id = role_permissions.role_id and r.organization_id is null
    )
  );
