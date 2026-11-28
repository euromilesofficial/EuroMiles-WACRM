
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Superseded by 20260924121023_wa_cron_post_from_vault.sql & 20260924170000_wa_cron_post_from_vault.sql.
-- Reads deployment origin & cron token from Supabase Vault (`wacrm_cron_base_url`, `wacrm_cron_token`).
CREATE OR REPLACE FUNCTION public._wa_cron_post(_path text, _body jsonb DEFAULT '{}'::jsonb)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _base  text;
  _token text;
  _req   bigint;
BEGIN
  IF to_regclass('vault.decrypted_secrets') IS NULL THEN
    RETURN NULL;
  END IF;

  EXECUTE $q$
    SELECT max(decrypted_secret) FILTER (WHERE name = 'wacrm_cron_base_url'),
           max(decrypted_secret) FILTER (WHERE name = 'wacrm_cron_token')
      FROM vault.decrypted_secrets
     WHERE name IN ('wacrm_cron_base_url', 'wacrm_cron_token')
  $q$ INTO _base, _token;

  _base  := rtrim(btrim(COALESCE(_base, '')), '/');
  _token := btrim(COALESCE(_token, ''));

  IF _base !~ '^https?://[^/[:space:]]+' OR _token = '' THEN
    RETURN NULL;
  END IF;

  SELECT net.http_post(
    url := _base || _path,
    headers := jsonb_build_object('Content-Type','application/json','x-cron-token',_token),
    body := _body,
    timeout_milliseconds := 55000
  ) INTO _req;
  RETURN _req;
END;
$$;

DO $$
DECLARE _j text;
BEGIN
  FOR _j IN SELECT jobname FROM cron.job WHERE jobname IN (
    'wa-process-outbox','wa-process-webhooks','wa-process-scheduled',
    'wa-flush-scheduled-messages','wa-run-scheduled-syncs','wa-cleanup-media'
  ) LOOP
    PERFORM cron.unschedule(_j);
  END LOOP;
END $$;

SELECT cron.schedule('wa-process-outbox','* * * * *',
  $q$ SELECT public._wa_cron_post('/api/public/hooks/process-outbox'); $q$);
SELECT cron.schedule('wa-process-webhooks','* * * * *',
  $q$ SELECT public._wa_cron_post('/api/public/hooks/process-webhooks'); $q$);
SELECT cron.schedule('wa-process-scheduled','* * * * *',
  $q$ SELECT public._wa_cron_post('/api/public/hooks/process-scheduled'); $q$);
SELECT cron.schedule('wa-flush-scheduled-messages','* * * * *',
  $q$ SELECT public._wa_cron_post('/api/public/hooks/flush-scheduled-messages'); $q$);
SELECT cron.schedule('wa-run-scheduled-syncs','*/5 * * * *',
  $q$ SELECT public._wa_cron_post('/api/public/hooks/run-scheduled-syncs'); $q$);
SELECT cron.schedule('wa-cleanup-media','17 * * * *',
  $q$ SELECT public._wa_cron_post('/api/public/hooks/cleanup-media'); $q$);
