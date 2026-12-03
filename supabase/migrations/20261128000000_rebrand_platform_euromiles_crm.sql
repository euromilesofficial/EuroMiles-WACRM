-- Rebrand platform default branding, marketplace metadata, and template copy
-- to EuroMilesCRM while preserving internal Vault secret names (`wacrm_cron_*`,
-- `wacrm_ai_byok_*`), pg_cron job names (`wacrm-*`), and license keys (`wacrm.license`).

DO $$
DECLARE c record;
BEGIN
  -- 1. Ensure `settings` (scope='platform', key='general') defaults `platform_name` to EuroMilesCRM
  IF to_regclass('public.settings') IS NOT NULL THEN
    INSERT INTO public.settings (scope, key, value, organization_id, workspace_id, user_id)
    SELECT 'platform', 'general', '{"platform_name":"EuroMilesCRM"}'::jsonb, NULL, NULL, NULL
    WHERE NOT EXISTS (
      SELECT 1 FROM public.settings WHERE scope = 'platform' AND key = 'general'
    );

    UPDATE public.settings
       SET value = jsonb_set(coalesce(value, '{}'::jsonb), '{platform_name}', '"EuroMilesCRM"'::jsonb, true)
     WHERE scope = 'platform'
       AND key = 'general'
       AND coalesce(value->>'platform_name', '') IN ('', 'WACRM', 'wacrm', 'Swiffer');
  END IF;

  -- 2. Rewrite user-facing brand strings in settings / white-label / notification templates
  --    (excluding internal `wacrm.license` setting key).
  FOR c IN
    SELECT table_schema, table_name, column_name, data_type
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name IN ('platform_settings', 'app_settings', 'settings',
                         'white_label_configs', 'white_label_settings',
                         'notification_templates')
      AND column_name <> 'key'
      AND data_type IN ('text', 'character varying', 'jsonb', 'json')
  LOOP
    IF c.data_type IN ('jsonb', 'json') THEN
      EXECUTE format(
        'UPDATE %I.%I SET %I = replace(%I::text, %L, %L)::%s
          WHERE %I::text ILIKE %L',
        c.table_schema, c.table_name, c.column_name, c.column_name,
        'WACRM', 'EuroMilesCRM', c.data_type,
        c.column_name, '%wacrm%');
    ELSE
      EXECUTE format(
        'UPDATE %I.%I SET %I = replace(%I, %L, %L)
          WHERE %I ILIKE %L',
        c.table_schema, c.table_name, c.column_name, c.column_name,
        'WACRM', 'EuroMilesCRM',
        c.column_name, '%wacrm%');
    END IF;
  END LOOP;

  -- 3. Update plugin & theme publisher metadata
  IF to_regclass('public.plugins') IS NOT NULL THEN
    UPDATE public.plugins
       SET publisher_name = 'EuroMiles'
     WHERE lower(coalesce(publisher_name, '')) IN ('wacrm', 'swiffer');

    UPDATE public.plugins
       SET tagline = replace(tagline, 'WACRM', 'EuroMilesCRM')
     WHERE tagline ILIKE '%wacrm%';

    UPDATE public.plugins
       SET description = replace(description, 'WACRM', 'EuroMilesCRM')
     WHERE description ILIKE '%wacrm%';
  END IF;

  IF to_regclass('public.themes') IS NOT NULL THEN
    UPDATE public.themes
       SET publisher_name = 'EuroMilesCRM'
     WHERE lower(coalesce(publisher_name, '')) IN ('wacrm', 'swiffer');
  END IF;
  -- 4. Ensure any legacy `ai_providers` rows with `kind = 'lovable'` point directly
  --    at Google Gemini rather than any retired gateway URL.
  IF to_regclass('public.ai_providers') IS NOT NULL THEN
    UPDATE public.ai_providers
       SET base_url = 'https://generativelanguage.googleapis.com/v1beta',
           name = CASE WHEN lower(coalesce(name, '')) LIKE '%lovable%' THEN 'Google Gemini' ELSE name END
     WHERE kind = 'lovable'
        OR base_url ILIKE '%lovable.dev%';
  END IF;
END $$;
