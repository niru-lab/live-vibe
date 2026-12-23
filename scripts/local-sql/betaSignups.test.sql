-- LOCAL ONLY: tests migration 0034 on an EMPTY Postgres. Never run on Supabase.
\set ON_ERROR_STOP 1
DO $$ BEGIN IF to_regclass('public.profiles') IS NOT NULL THEN RAISE EXCEPTION 'local-only test: refusing to run on a real database'; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF; IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF; END $$;
GRANT USAGE ON SCHEMA public TO anon, authenticated;
\ir ../../drizzle/migrations/0034_beta_signups.sql
SET ROLE anon;
DO $$ BEGIN
  IF public.join_beta('Max', 'Muster', 'Max@Example.de ', 'ios', true, 'instagram') <> 'ok' THEN RAISE EXCEPTION 'FAIL valid'; END IF;
  IF public.join_beta('Max', 'Muster', 'max@example.de', 'android', true) <> 'ok' THEN RAISE EXCEPTION 'FAIL duplicate must look ok'; END IF;
  IF public.join_beta('Max', 'Muster', 'x@y.de', 'ios', false) <> 'consent_required' THEN RAISE EXCEPTION 'FAIL consent'; END IF;
  IF public.join_beta('Max', 'Muster', 'kein-at', 'ios', true) <> 'invalid_email' THEN RAISE EXCEPTION 'FAIL email'; END IF;
  IF public.join_beta('', 'Muster', 'a@b.de', 'ios', true) <> 'invalid_name' THEN RAISE EXCEPTION 'FAIL name'; END IF;
  IF public.join_beta('A', 'B', 'a@b.de', 'windows', true) <> 'invalid_platform' THEN RAISE EXCEPTION 'FAIL platform'; END IF;
END $$;
DO $$ BEGIN
  PERFORM 1 FROM public.beta_signups; RAISE EXCEPTION 'FAIL anon can read the list';
EXCEPTION WHEN insufficient_privilege THEN NULL; END $$;
DO $$ BEGIN
  INSERT INTO public.beta_signups (first_name, last_name, email, platform) VALUES ('a','b','c@d.de','ios'); RAISE EXCEPTION 'FAIL anon direct insert';
EXCEPTION WHEN insufficient_privilege THEN NULL; END $$;
RESET ROLE;
DO $$ DECLARE n int; p text; BEGIN
  SELECT count(*), max(platform) INTO n, p FROM public.beta_signups;
  IF n <> 1 OR p <> 'ios' THEN RAISE EXCEPTION 'FAIL expected 1 ios row, got % %', n, p; END IF;
  RAISE NOTICE 'ok: sign-up, duplicate hidden, consent/email/name/platform checks, list not readable or writable by visitors';
END $$;
