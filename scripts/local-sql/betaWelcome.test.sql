-- LOCAL ONLY: tests migrations 0034 + 0036 on an EMPTY Postgres. Never run on Supabase.
\set ON_ERROR_STOP 1
DO $$ BEGIN IF to_regclass('public.profiles') IS NOT NULL THEN RAISE EXCEPTION 'local-only test: refusing to run on a real database'; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF; IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF; END $$;
GRANT USAGE ON SCHEMA public TO anon, authenticated;
CREATE TABLE public.outbox_events (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_type text, payload jsonb);
\ir ../../drizzle/migrations/0034_beta_signups.sql
\ir ../../drizzle/migrations/0036_beta_welcome_mail.sql
SET ROLE anon;
SELECT public.join_beta('Lena', 'Kaya', 'lena@example.de', 'ios', true);
SELECT public.join_beta('Lena', 'Kaya', 'LENA@example.de', 'ios', true);   -- duplicate → no second mail
SELECT public.join_beta('Yahulan', 'G', 'y@example.de', 'android', true);
SELECT public.join_beta('No', 'Consent', 'n@example.de', 'ios', false);   -- not stored → no mail
RESET ROLE;
DO $$ DECLARE n int; BEGIN
  SELECT count(*) INTO n FROM outbox_events WHERE event_type = 'beta_welcome';
  IF n <> 2 THEN RAISE EXCEPTION 'FAIL expected 2 welcome mails queued, got %', n; END IF;
  RAISE NOTICE 'ok: one welcome mail per new sign-up, none for duplicates or missing consent';
END $$;
