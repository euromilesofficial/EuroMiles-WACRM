-- Module access permissions for every module in the sidebar.
--
-- Until now only 16 modules had a `page.*` permission. Helpdesk, Live Chat,
-- Projects, Commerce, CSAT, Knowledge Base, Security, Data Protection,
-- Integrations and Developer had none, so every member could open them and
-- roles couldn't restrict them. Some permissions were also too broad:
-- page.deals opened Products, Quotes, Invoices, Bookings and Activities;
-- page.campaigns opened Templates, Audiences and Social Studio.
--
-- The app gates the sidebar AND direct URLs from NAV_ITEMS.permission
-- (src/components/app/nav-permissions.ts), so these keys take effect as soon
-- as nav-config.ts references them.
--
-- Nobody loses a module they could already open:
--   * split keys are granted to every role (system or custom) that holds the
--     broader key they came from;
--   * modules that had no gate are granted to the system roles that work in
--     them, and to custom roles for the everyday modules. Admin areas
--     (Security, Data Protection, Integrations, Developer) are owner/admin only.

insert into public.permissions (key, resource, action, description) values
  ('page.leads',          'pages', 'view', 'View leads page'),
  ('page.tasks',          'pages', 'view', 'View tasks and activities pages'),
  ('page.products',       'pages', 'view', 'View products page'),
  ('page.sales_docs',     'pages', 'view', 'View quotes and invoices pages'),
  ('page.bookings',       'pages', 'view', 'View bookings pages'),
  ('page.commerce',       'pages', 'view', 'View commerce pages (orders, inventory, catalog)'),
  ('page.projects',       'pages', 'view', 'View projects pages'),
  ('page.helpdesk',       'pages', 'view', 'View helpdesk pages (tickets, SLA, macros)'),
  ('page.livechat',       'pages', 'view', 'View live chat pages and chat widgets'),
  ('page.satisfaction',   'pages', 'view', 'View CSAT and feedback pages'),
  ('page.channels',       'pages', 'view', 'View channel session pages'),
  ('page.templates',      'pages', 'view', 'View message templates pages'),
  ('page.audiences',      'pages', 'view', 'View audiences, segments and lists pages'),
  ('page.social',         'pages', 'view', 'View social studio pages'),
  ('page.chatbots',       'pages', 'view', 'View chatbots pages'),
  ('page.knowledge_base', 'pages', 'view', 'View knowledge base page'),
  ('page.security',       'pages', 'view', 'View security center pages'),
  ('page.data_protection','pages', 'view', 'View backup, data & privacy and compliance pages'),
  ('page.integrations',   'pages', 'view', 'View integrations and plugins pages'),
  ('page.developer',      'pages', 'view', 'View developer center pages')
on conflict (key) do nothing;

-- Owner and admin system roles: every module.
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.key in (
  'page.leads', 'page.tasks', 'page.products', 'page.sales_docs', 'page.bookings',
  'page.commerce', 'page.projects', 'page.helpdesk', 'page.livechat', 'page.satisfaction',
  'page.channels', 'page.templates', 'page.audiences', 'page.social', 'page.chatbots',
  'page.knowledge_base', 'page.security', 'page.data_protection', 'page.integrations',
  'page.developer'
)
where r.organization_id is null and r.key in ('owner', 'admin')
on conflict do nothing;

-- Split keys: whoever could open the broader page keeps access.
insert into public.role_permissions (role_id, permission_id)
select distinct rp.role_id, p_new.id
from (values
  ('page.leads',     'page.contacts'),
  ('page.tasks',     'page.contacts'),
  ('page.tasks',     'page.deals'),
  ('page.products',  'page.deals'),
  ('page.sales_docs','page.deals'),
  ('page.bookings',  'page.deals'),
  ('page.templates', 'page.campaigns'),
  ('page.audiences', 'page.campaigns'),
  ('page.social',    'page.campaigns'),
  ('page.chatbots',  'page.ai_studio')
) as m(new_key, old_key)
join public.permissions p_old on p_old.key = m.old_key
join public.role_permissions rp on rp.permission_id = p_old.id
join public.permissions p_new on p_new.key = m.new_key
on conflict do nothing;

-- Modules that had no gate: the system roles that work in them.
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from (values
  ('page.helpdesk',       'manager'), ('page.helpdesk',       'support_agent'), ('page.helpdesk',       'viewer'),
  ('page.livechat',       'manager'), ('page.livechat',       'support_agent'), ('page.livechat',       'viewer'),
  ('page.satisfaction',   'manager'), ('page.satisfaction',   'support_agent'), ('page.satisfaction',   'marketing'), ('page.satisfaction', 'viewer'),
  ('page.knowledge_base', 'manager'), ('page.knowledge_base', 'support_agent'), ('page.knowledge_base', 'sales_agent'), ('page.knowledge_base', 'marketing'), ('page.knowledge_base', 'viewer'),
  ('page.projects',       'manager'), ('page.projects',       'sales_agent'),   ('page.projects',       'support_agent'), ('page.projects',     'marketing'), ('page.projects', 'viewer'),
  ('page.commerce',       'manager'), ('page.commerce',       'sales_agent'),   ('page.commerce',       'viewer'),
  ('page.channels',       'manager'), ('page.channels',       'support_agent')
) as m(perm, role_key)
join public.roles r on r.organization_id is null and r.key = m.role_key
join public.permissions p on p.key = m.perm
on conflict do nothing;

-- Custom roles keep the everyday modules they could open before.
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.key in (
  'page.helpdesk', 'page.livechat', 'page.satisfaction', 'page.knowledge_base',
  'page.projects', 'page.commerce', 'page.channels'
)
where r.organization_id is not null
on conflict do nothing;
