-- Grant column-level SELECT on non-secret social_channels columns added in
-- 20260831055952_33a668c6-32f3-45d3-b13f-2f17f1380d46.sql so authenticated
-- workspace queries in use-external-accounts do not fail with 42501.
GRANT SELECT (token_refresh_error, last_health_check_at, platform_options)
  ON public.social_channels
  TO authenticated;
