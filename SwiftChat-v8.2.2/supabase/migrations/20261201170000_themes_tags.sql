-- Theme editor "General" section: free-form tags on a theme (e.g. "dark",
-- "minimal", "client-x") so a workspace can label and find its themes.
alter table public.themes add column if not exists tags text[] not null default '{}';

comment on column public.themes.tags is
  'Free-form labels set in the theme editor General section (max 12, each up to 32 chars).';

notify pgrst, 'reload schema';
