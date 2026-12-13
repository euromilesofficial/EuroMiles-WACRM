-- Sketch only — rename timestamp to actual next-in-sequence after 001/002,
-- and confirm public.is_workspace_member(workspace_id, user_id) exists with
-- that exact signature before applying (same open item as 001/002).
-- See UNIFIED_BUILD_SPEC_V2.md §2 for provenance and rationale.

create table if not exists cms_email_template_categories (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id),
  name text not null,
  slug text not null,
  sort_order int not null default 0,
  is_active boolean not null default true
);

create table if not exists cms_email_templates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id),
  name text not null,
  category_id uuid references cms_email_template_categories(id),
  builder_data jsonb not null default '{"builder":"euromiles","version":1,"sections":[]}',
  html_content text,
  plain_text_content text,
  is_active boolean not null default true,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists cms_email_campaigns (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id),
  name text not null,
  subject text not null,
  from_name text,
  from_email text,
  reply_to text,
  builder_data jsonb not null default '{"builder":"euromiles","version":1,"sections":[]}',
  html_content text,
  plain_text_content text,
  preview_text text, -- real column from day 1; Mailpurse's own "preheader"
                      -- field was dead/unwired (no backing column) — see
                      -- MAILPURSE_EMAIL_BUILDER_CATALOG.md §2
  status text not null default 'draft', -- draft|scheduled|sent; sending
                                         -- itself is this CRM's own
                                         -- automation/workflow layer, not
                                         -- rebuilt here
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists cms_email_campaign_variants (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references cms_email_campaigns(id) on delete cascade,
  name text not null,
  subject text,
  builder_data jsonb,
  html_content text,
  split_percentage numeric,
  is_winner boolean not null default false
);

alter table cms_email_template_categories enable row level security;
alter table cms_email_templates enable row level security;
alter table cms_email_campaigns enable row level security;
alter table cms_email_campaign_variants enable row level security;

create policy cms_email_template_categories_workspace_members
  on cms_email_template_categories for all
  using (public.is_workspace_member(workspace_id, auth.uid()));

create policy cms_email_templates_workspace_members
  on cms_email_templates for all
  using (public.is_workspace_member(workspace_id, auth.uid()));

create policy cms_email_campaigns_workspace_members
  on cms_email_campaigns for all
  using (public.is_workspace_member(workspace_id, auth.uid()));

create policy cms_email_campaign_variants_workspace_members
  on cms_email_campaign_variants for all
  using (
    exists (
      select 1 from cms_email_campaigns c
      where c.id = campaign_id
        and public.is_workspace_member(c.workspace_id, auth.uid())
    )
  );
