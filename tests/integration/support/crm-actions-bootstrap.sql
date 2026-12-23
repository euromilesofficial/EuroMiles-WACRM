-- ============================================================================
-- Applied BEFORE the real migrations: the bits of Supabase scaffolding those
-- migrations assume exists (the `auth.users` table they point keys at, and the
-- `supabase_realtime` publication they append to).
-- ============================================================================
CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE IF NOT EXISTS auth.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    CREATE PUBLICATION supabase_realtime;
  END IF;
END $$;

-- Several migrations attach `BEFORE UPDATE … EXECUTE FUNCTION
-- public.update_updated_at_column()`. Supabase projects get it from the base
-- migration history; a bare Postgres needs it spelled out.
CREATE OR REPLACE FUNCTION public.update_updated_at_column() RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql SET search_path = public;
