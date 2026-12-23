-- Theme editor "General" section: a semver version per theme and a
-- newest-first changelog of released versions ({version, date, notes}).
alter table public.themes add column if not exists version text not null default '1.0.0';
alter table public.themes add column if not exists changelog jsonb not null default '[]'::jsonb;

comment on column public.themes.version is
  'Semver of the theme, bumped when it is saved with release notes in the theme editor.';
comment on column public.themes.changelog is
  'Newest-first array of {version, date, notes}; capped at 50 entries by the app.';

notify pgrst, 'reload schema';
