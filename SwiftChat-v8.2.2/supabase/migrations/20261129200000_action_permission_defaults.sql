-- Create/update defaults before those keys are enforced (20261129200100).
--
-- Support agents create contacts from the inbox, and marketing builds and
-- imports contact lists, but the original seed gave support_agent no
-- contacts.create and marketing only contacts.read. Approved defaults:
--   support_agent: contacts create + update
--   marketing:     contacts create + update
--   sales_agent:   unchanged (create + update on contacts, companies, deals)
--   viewer:        unchanged (read only)

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from (values
  ('support_agent', 'contacts.create'),
  ('support_agent', 'contacts.update'),
  ('marketing',     'contacts.create'),
  ('marketing',     'contacts.update')
) as m(role_key, perm)
join public.roles r on r.organization_id is null and r.key = m.role_key
join public.permissions p on p.key = m.perm
on conflict do nothing;
