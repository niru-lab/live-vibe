-- LOCAL ONLY: minimal stand-ins for the Supabase schema so migration 0028 can be tested on an EMPTY Postgres.
-- Never run this against Supabase / Lovable Cloud. It refuses to run where public.profiles already exists.
-- Usage: createdb t28 && psql -d t28 -f stampCards.stub.sql -f ../../drizzle/migrations/0028_stamp_cards.sql -f stampCards.test.sql
\set ON_ERROR_STOP 1
DO $$ BEGIN IF to_regclass('public.profiles') IS NOT NULL THEN RAISE EXCEPTION 'local-only stub: refusing to run on a real database'; END IF; END $$;
CREATE TABLE public.__local_stamp_stub (x int);
CREATE SCHEMA IF NOT EXISTS auth;
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role; END IF;
END $$;
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
CREATE TABLE public.profiles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid UNIQUE, username text, display_name text, avatar_url text, birthdate date, age int);
CREATE TABLE public.venues (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text, image_url text, owner_profile_id uuid REFERENCES public.profiles(id));
CREATE TABLE public.venue_members (venue_id uuid, user_id uuid);
CREATE TABLE public.venue_staff (venue_id uuid, user_id uuid);
CREATE TABLE public.blocks (a uuid, b uuid);
GRANT SELECT ON public.profiles, public.venues TO anon, authenticated;
CREATE FUNCTION public.current_profile_id() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT id FROM profiles WHERE user_id = auth.uid() $$;
CREATE FUNCTION public.is_venue_owner(_v uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM venues v JOIN profiles p ON p.id=v.owner_profile_id WHERE v.id=_v AND p.user_id=auth.uid()) $$;
CREATE FUNCTION public.is_venue_member(_v uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT public.is_venue_owner(_v) OR EXISTS(SELECT 1 FROM venue_members WHERE venue_id=_v AND user_id=auth.uid()) $$;
CREATE FUNCTION public.can_scan_venue(_v uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT public.is_venue_member(_v) OR EXISTS(SELECT 1 FROM venue_staff s WHERE s.venue_id=_v AND s.user_id=auth.uid()) $$;
CREATE FUNCTION public.viewer_age() RETURNS int LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT coalesce(date_part('year', age(birthdate))::int, age) FROM profiles WHERE user_id=auth.uid() $$;
CREATE FUNCTION public.can_view_event_age(_m int) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT _m IS NULL OR coalesce(public.viewer_age() >= _m, false) $$;
CREATE FUNCTION public.is_blocked(a uuid, b uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM blocks WHERE (blocks.a=$1 AND blocks.b=$2) OR (blocks.a=$2 AND blocks.b=$1)) $$;
CREATE FUNCTION public.random_code(_len integer) RETURNS text LANGUAGE sql VOLATILE AS $$ SELECT string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '') FROM generate_series(1, _len) $$;
CREATE FUNCTION public.nightlife_night(_ts timestamptz) RETURNS date LANGUAGE sql IMMUTABLE AS $$ SELECT ((_ts AT TIME ZONE 'Europe/Berlin') - interval '6 hours')::date $$;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated;
