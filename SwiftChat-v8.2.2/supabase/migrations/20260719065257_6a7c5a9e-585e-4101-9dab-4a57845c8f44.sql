
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Remove any prior schedule with the same name (idempotent)
DO $$
BEGIN
  PERFORM cron.unschedule('sla-breach-scanner');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

SELECT cron.schedule(
  'sla-breach-scanner',
  '*/5 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://your-domain.com/api/public/hooks/sla-scan',
    headers := '{"Content-Type":"application/json","apikey":"YOUR_SUPABASE_PUBLISHABLE_KEY"}'::jsonb,
    body := '{}'::jsonb
  );
  $$
);
