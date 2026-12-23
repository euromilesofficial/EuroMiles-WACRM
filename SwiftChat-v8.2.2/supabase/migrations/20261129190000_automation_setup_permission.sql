-- Automation setup permission.
--
-- Webhook Triggers and shared Variables configure how every workflow talks to
-- the outside world, so they get their own switch instead of riding on
-- page.automations. The app requires page.automations AND automations.setup
-- (NavItem.feature in src/components/app/nav-config.ts).
--
-- Campaign and report areas reuse keys that already exist in the catalog
-- (campaigns.send for Broadcasts and Scheduling, campaigns.create for Campaign
-- Presets, reports.export for the Export Center), so they need no migration.
--
-- Default: every role that can already edit automations (automations.update),
-- plus owner/admin and custom roles that can open Automations.

insert into public.permissions (key, resource, action, description) values
  ('automations.setup', 'automations', 'setup', 'Configure webhook triggers and shared workflow variables')
on conflict (key) do nothing;

insert into public.role_permissions (role_id, permission_id)
select distinct r.id, p_setup.id
from public.roles r
join public.permissions p_setup on p_setup.key = 'automations.setup'
where (r.organization_id is null and r.key in ('owner', 'admin'))
   or exists (
     select 1
     from public.role_permissions rp
     join public.permissions p on p.id = rp.permission_id
     where rp.role_id = r.id
       and (
         p.key = 'automations.update'
         or (r.organization_id is not null and p.key = 'page.automations')
       )
   )
on conflict do nothing;
