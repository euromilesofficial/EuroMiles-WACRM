-- Marketplace live data: refresh product prices, sales and ratings from the
-- public CodeCanyon / ThemeForest / WrapMarket pages every 6 hours, and
-- rewrite the auto KB article "marketplace-live-data" used by AI replies.
-- Uses the existing token helper public._wa_cron_post (Vault-backed cron token).
DO $$
BEGIN
  PERFORM cron.unschedule('marketplace-live-sync')
  WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'marketplace-live-sync');
END $$;

SELECT cron.schedule(
  'marketplace-live-sync',
  '17 */6 * * *',
  $$SELECT public._wa_cron_post('/api/public/hooks/marketplace-live-sync');$$
);
