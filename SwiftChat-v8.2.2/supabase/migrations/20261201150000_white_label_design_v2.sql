-- Theme Visual Design v2: one versioned jsonb document for the whole look
-- (colors, typography, app areas, surfaces, utilities; light and dark).
-- Legacy look columns stay readable as a fallback for older themes.
alter table public.white_label_configs
  add column if not exists design jsonb;

comment on column public.white_label_configs.design is
  'Theme design v2: {version:2, light:{...}, dark:{...}}. Validated by src/lib/themes/design.ts.';

notify pgrst, 'reload schema';
