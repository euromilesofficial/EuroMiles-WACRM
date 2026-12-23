-- The built-in "Default" theme follows the new default palette: hunter green
-- #386641 as the brand (accent + primary). Workspaces only get these tokens when
-- they activate "Default" (reset to baseline); everyone else already uses the
-- same colours from styles.css / DEFAULT_ACCENT.
UPDATE public.themes
SET tokens = tokens || '{"--accent": "#386641", "--primary": "#386641"}'::jsonb,
    updated_at = now()
WHERE is_default;
