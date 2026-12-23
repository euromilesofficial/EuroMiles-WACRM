-- Final default brand: mint green #4add82. (Applied to prod with dark-ink
-- foregrounds; 20261204180000 switches them to white.)
UPDATE public.themes
SET tokens = tokens || '{"--accent": "#4add82", "--primary": "#4add82", "--accent-foreground": "#ffffff", "--primary-foreground": "#ffffff"}'::jsonb,
    updated_at = now()
WHERE is_default;
