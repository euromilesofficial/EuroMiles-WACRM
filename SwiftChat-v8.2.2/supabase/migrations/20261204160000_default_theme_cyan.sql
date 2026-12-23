-- Default palette: dark cyan #0e9594 brand (espresso / fiery terracotta / wheat / dark cyan / stormy teal).
UPDATE public.themes
SET tokens = tokens || '{"--accent": "#0e9594", "--primary": "#0e9594"}'::jsonb,
    updated_at = now()
WHERE is_default;
