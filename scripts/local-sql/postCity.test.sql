-- LOCAL ONLY: tests migration 0030 on an EMPTY Postgres (creates its own stand-in tables). Never run on Supabase.
-- Usage: createdb t30 && psql -d t30 -f scripts/local-sql/postCity.test.sql
\set ON_ERROR_STOP 1
DO $$ BEGIN IF to_regclass('public.profiles') IS NOT NULL THEN RAISE EXCEPTION 'local-only test: refusing to run on a real database'; END IF; END $$;
CREATE SCHEMA IF NOT EXISTS auth;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF; IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF; END $$;
CREATE TABLE cities (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text, latitude float8, longitude float8, is_active bool DEFAULT true);
INSERT INTO cities (name, latitude, longitude) VALUES ('Stuttgart',48.7758,9.1829),('Aalen',48.8378,10.0933),('Frankfurt',50.1109,8.6821),('Düsseldorf',51.2277,6.7735);
CREATE TABLE profiles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), city text);
CREATE TABLE venues (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), city text, address_city text);
CREATE TABLE events (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), city text, venue_id uuid);
CREATE TABLE posts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), author_id uuid, venue_id uuid, posted_as_venue_id uuid, event_id uuid, latitude float8, longitude float8, city text, created_at timestamptz DEFAULT now());
INSERT INTO profiles (id, city) VALUES ('00000000-0000-0000-0000-000000000001','Stuttgart'),('00000000-0000-0000-0000-000000000002','Andere');
INSERT INTO venues (id, city, address_city) VALUES ('00000000-0000-0000-0000-0000000000a1','aalen ',NULL),('00000000-0000-0000-0000-0000000000a2','',  'Düsseldorf');
INSERT INTO events (id, city, venue_id) VALUES ('00000000-0000-0000-0000-0000000000e1',NULL,'00000000-0000-0000-0000-0000000000a2');
-- existing posts before the migration (city NULL)
INSERT INTO posts (id, author_id, venue_id) VALUES ('00000000-0000-0000-0000-00000000b001','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000a1');
INSERT INTO posts (id, author_id) VALUES ('00000000-0000-0000-0000-00000000b002','00000000-0000-0000-0000-000000000001');
INSERT INTO posts (id, author_id) VALUES ('00000000-0000-0000-0000-00000000b003','00000000-0000-0000-0000-000000000002');
\ir ../../drizzle/migrations/0030_post_city.sql
DO $$ DECLARE a text; b text; c text; BEGIN
  SELECT city INTO a FROM posts WHERE id='00000000-0000-0000-0000-00000000b001';
  SELECT city INTO b FROM posts WHERE id='00000000-0000-0000-0000-00000000b002';
  SELECT city INTO c FROM posts WHERE id='00000000-0000-0000-0000-00000000b003';
  IF a<>'Aalen' OR b<>'Stuttgart' OR c IS NOT NULL THEN RAISE EXCEPTION 'FAIL backfill % % %', a,b,c; END IF; RAISE NOTICE 'ok: backfill venue->Aalen (canonical), author->Stuttgart, "Andere"->NULL'; END $$;
-- new posts
INSERT INTO posts (id, author_id, event_id) VALUES ('00000000-0000-0000-0000-00000000b004','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000e1');
INSERT INTO posts (id, author_id, latitude, longitude) VALUES ('00000000-0000-0000-0000-00000000b005','00000000-0000-0000-0000-000000000001',50.11,8.69);
INSERT INTO posts (id, author_id, latitude, longitude) VALUES ('00000000-0000-0000-0000-00000000b006','00000000-0000-0000-0000-000000000001',52.52,13.40);
INSERT INTO posts (id, author_id, venue_id, latitude, longitude, city) VALUES ('00000000-0000-0000-0000-00000000b007','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000a1',50.11,8.69,NULL);
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT id, city FROM posts WHERE id::text > '00000000-0000-0000-0000-00000000b003' ORDER BY id LOOP RAISE NOTICE '% -> %', right(r.id::text,4), r.city; END LOOP;
  IF (SELECT city FROM posts WHERE id='00000000-0000-0000-0000-00000000b004') <> 'Düsseldorf' THEN RAISE EXCEPTION 'FAIL event venue city'; END IF;
  IF (SELECT city FROM posts WHERE id='00000000-0000-0000-0000-00000000b005') <> 'Frankfurt' THEN RAISE EXCEPTION 'FAIL coords'; END IF;
  IF (SELECT city FROM posts WHERE id='00000000-0000-0000-0000-00000000b006') <> 'Stuttgart' THEN RAISE EXCEPTION 'FAIL fallback author'; END IF;
  IF (SELECT city FROM posts WHERE id='00000000-0000-0000-0000-00000000b007') <> 'Aalen' THEN RAISE EXCEPTION 'FAIL venue beats coords'; END IF;
  IF nearest_city(48.84, 10.10) <> 'Aalen' OR nearest_city(52.52, 13.40) IS NOT NULL THEN RAISE EXCEPTION 'FAIL nearest_city'; END IF;
  RAISE NOTICE 'ok: insert trigger (event venue, coords, author fallback, venue first) + nearest_city';
END $$;
\echo CITY_TESTS_PASSED
