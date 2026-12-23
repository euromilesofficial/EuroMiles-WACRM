-- Feature permissions inside modules.
--
-- 20261129170000 gave every module one `page.*` switch, so a role could open
-- all of Social Studio or none of it. Modules with distinct areas (publishing
-- vs approvals vs Meta accounts, ticket work vs SLA setup, orders vs payment
-- links) now also get a switch per area.
--
-- The app requires BOTH keys: the module's `page.*` key AND the area's feature
-- key (NavItem.feature in src/components/app/nav-config.ts). Turning a module
-- off still hides all of it.
--
-- Defaults, among the roles that can already open the module:
--   * insights (read-only reports): every role;
--   * everything else: owner, admin, manager and every custom role, so custom
--     roles keep what they could open before;
--   * marketing also publishes and manages social channels; sales agents also
--     manage the catalog and send payment links.

insert into public.permissions (key, resource, action, description) values
  ('social.publish',        'social',       'publish',    'Create, schedule and publish posts (Posts, Timeline, Scheduled Queue)'),
  ('social.approve',        'social',       'approve',    'Approve or reject posts waiting for approval (Approval Queue)'),
  ('social.insights',       'social',       'insights',   'View post history, post performance and the content library'),
  ('social.channels',       'social',       'channels',   'Manage social channels and Meta accounts, view the Instagram feed'),
  ('helpdesk.setup',        'helpdesk',     'setup',      'Configure SLAs, macros, categories, teams and assignees'),
  ('helpdesk.insights',     'helpdesk',     'insights',   'View ticket CSAT, readiness and helpdesk analytics'),
  ('livechat.setup',        'livechat',     'setup',      'Configure live chat bots, chat widgets and the widget SDK'),
  ('livechat.insights',     'livechat',     'insights',   'View live chat analytics'),
  ('satisfaction.setup',    'satisfaction', 'setup',      'Manage survey templates and survey automations'),
  ('satisfaction.insights', 'satisfaction', 'insights',   'View feedback analytics, agent ratings and department ratings'),
  ('commerce.catalog',      'commerce',     'catalog',    'Manage inventory, brands and the WhatsApp catalog'),
  ('commerce.promotions',   'commerce',     'promotions', 'Manage promotions and discounts'),
  ('commerce.payments',     'commerce',     'payments',   'Create and manage payment links'),
  ('commerce.setup',        'commerce',     'setup',      'Configure shipping and store integrations'),
  ('commerce.insights',     'commerce',     'insights',   'View commerce analytics'),
  ('chatbots.setup',        'chatbots',     'setup',      'Configure chatbot channel routing and chatbot webhooks')
on conflict (key) do nothing;

-- Owner and admin system roles: every feature.
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.key in (
  'social.publish', 'social.approve', 'social.insights', 'social.channels',
  'helpdesk.setup', 'helpdesk.insights', 'livechat.setup', 'livechat.insights',
  'satisfaction.setup', 'satisfaction.insights', 'commerce.catalog', 'commerce.promotions',
  'commerce.payments', 'commerce.setup', 'commerce.insights', 'chatbots.setup'
)
where r.organization_id is null and r.key in ('owner', 'admin')
on conflict do nothing;

-- Roles that can open the module get its features (see defaults above).
insert into public.role_permissions (role_id, permission_id)
select distinct rp.role_id, p_feat.id
from (values
  ('social.publish',        'page.social',       'managers'),
  ('social.approve',        'page.social',       'managers'),
  ('social.insights',       'page.social',       'everyone'),
  ('social.channels',       'page.social',       'managers'),
  ('helpdesk.setup',        'page.helpdesk',     'managers'),
  ('helpdesk.insights',     'page.helpdesk',     'everyone'),
  ('livechat.setup',        'page.livechat',     'managers'),
  ('livechat.insights',     'page.livechat',     'everyone'),
  ('satisfaction.setup',    'page.satisfaction', 'managers'),
  ('satisfaction.insights', 'page.satisfaction', 'everyone'),
  ('commerce.catalog',      'page.commerce',     'managers'),
  ('commerce.promotions',   'page.commerce',     'managers'),
  ('commerce.payments',     'page.commerce',     'managers'),
  ('commerce.setup',        'page.commerce',     'managers'),
  ('commerce.insights',     'page.commerce',     'everyone'),
  ('chatbots.setup',        'page.chatbots',     'managers')
) as m(feature, module, audience)
join public.permissions p_mod on p_mod.key = m.module
join public.role_permissions rp on rp.permission_id = p_mod.id
join public.roles r on r.id = rp.role_id
join public.permissions p_feat on p_feat.key = m.feature
where m.audience = 'everyone'
   or r.organization_id is not null
   or r.key in ('owner', 'admin', 'manager')
on conflict do nothing;

-- Role-specific extras, for system roles that can open the module.
insert into public.role_permissions (role_id, permission_id)
select distinct r.id, p_feat.id
from (values
  ('social.publish',    'page.social',   'marketing'),
  ('social.channels',   'page.social',   'marketing'),
  ('commerce.catalog',  'page.commerce', 'sales_agent'),
  ('commerce.payments', 'page.commerce', 'sales_agent')
) as m(feature, module, role_key)
join public.roles r on r.organization_id is null and r.key = m.role_key
join public.permissions p_mod on p_mod.key = m.module
join public.role_permissions rp on rp.role_id = r.id and rp.permission_id = p_mod.id
join public.permissions p_feat on p_feat.key = m.feature
on conflict do nothing;
