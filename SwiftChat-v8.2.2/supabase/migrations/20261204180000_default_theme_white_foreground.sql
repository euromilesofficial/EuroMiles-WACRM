-- Owner decision: text on the mint brand (#4add82) stays white. The built-in
-- "Default" theme was applied with dark-ink foregrounds (#0b1f14) by
-- 20261204170000; switch them to white to match styles.css.
UPDATE public.themes
SET tokens = tokens || '{"--accent-foreground": "#ffffff", "--primary-foreground": "#ffffff"}'::jsonb,
    updated_at = now()
WHERE is_default;
