-- LOCAL ONLY: tests migration 0045 (feed "Für dich") on an EMPTY Postgres with stand-in tables. Never run on Supabase.
-- Usage: createdb t45 && psql -d t45 -f scripts/local-sql/feedForYou.test.sql
\set ON_ERROR_STOP 1
DO $$ BEGIN IF to_regclass('public.profiles') IS NOT NULL THEN RAISE EXCEPTION 'local-only test: refusing to run on a real database'; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF; IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF; END $$;
CREATE TABLE profiles (id uuid PRIMARY KEY, user_id uuid, role text, music_genres text[] DEFAULT '{}');
CREATE TABLE user_preferences (user_id uuid PRIMARY KEY, genres text[]);
CREATE TABLE follows (follower_id uuid, following_id uuid);
CREATE TABLE venues (id uuid PRIMARY KEY, owner_profile_id uuid);
CREATE TABLE events (id uuid PRIMARY KEY, music_genres text[]);
CREATE TABLE posts (id uuid PRIMARY KEY, author_id uuid, venue_id uuid, posted_as_venue_id uuid, event_id uuid, city text, deleted_at timestamptz, created_at timestamptz DEFAULT now());
CREATE TABLE _viewer (pid uuid);
CREATE FUNCTION current_profile_id() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT pid FROM _viewer LIMIT 1 $$;
-- me=…01 (likes Techno via profile, House via preferences), stranger=…02, i follow …03, …04 follows me, venue owner …05 (i follow), other owner …06
INSERT INTO profiles VALUES
 ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000f1',NULL,ARRAY['Techno']),
 ('00000000-0000-0000-0000-000000000002',NULL,NULL,'{}'),('00000000-0000-0000-0000-000000000003',NULL,NULL,'{}'),
 ('00000000-0000-0000-0000-000000000004',NULL,NULL,'{}'),('00000000-0000-0000-0000-000000000005',NULL,'venue_owner','{}'),
 ('00000000-0000-0000-0000-000000000006',NULL,'venue_owner','{}');
INSERT INTO user_preferences VALUES ('00000000-0000-0000-0000-0000000000f1',ARRAY[' house ']);
INSERT INTO follows VALUES ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003'),
 ('00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000005');
INSERT INTO venues VALUES ('00000000-0000-0000-0000-0000000000a5','00000000-0000-0000-0000-000000000005'),('00000000-0000-0000-0000-0000000000a6','00000000-0000-0000-0000-000000000006');
INSERT INTO events VALUES ('00000000-0000-0000-0000-0000000000e1',ARRAY['Techno','Minimal']),('00000000-0000-0000-0000-0000000000e2',ARRAY['Schlager']),('00000000-0000-0000-0000-0000000000e3',ARRAY['House']);
INSERT INTO posts (id, author_id, venue_id, posted_as_venue_id, event_id, city, deleted_at, created_at) VALUES
 ('00000000-0000-0000-0000-00000000b001','00000000-0000-0000-0000-000000000002',NULL,NULL,NULL,'Aalen',NULL, now()),                       -- stranger, no link  -> hidden (the beta bug)
 ('00000000-0000-0000-0000-00000000b002','00000000-0000-0000-0000-000000000001',NULL,NULL,NULL,'Aalen',NULL, now()-interval '1 min'),      -- mine
 ('00000000-0000-0000-0000-00000000b003','00000000-0000-0000-0000-000000000003',NULL,NULL,NULL,'Stuttgart',NULL, now()-interval '2 min'),  -- i follow author
 ('00000000-0000-0000-0000-00000000b004','00000000-0000-0000-0000-000000000004',NULL,NULL,NULL,'Aalen',NULL, now()-interval '3 min'),      -- author follows me
 ('00000000-0000-0000-0000-00000000b005','00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000a5',NULL,NULL,'Aalen',NULL, now()-interval '4 min'), -- stranger at a venue i follow
 ('00000000-0000-0000-0000-00000000b006','00000000-0000-0000-0000-000000000002',NULL,NULL,'00000000-0000-0000-0000-0000000000e1','Aalen',NULL, now()-interval '5 min'),  -- stranger, techno event
 ('00000000-0000-0000-0000-00000000b007','00000000-0000-0000-0000-000000000002',NULL,NULL,'00000000-0000-0000-0000-0000000000e2','Aalen',NULL, now()-interval '6 min'),  -- stranger, schlager event -> hidden
 ('00000000-0000-0000-0000-00000000b008','00000000-0000-0000-0000-000000000002',NULL,'00000000-0000-0000-0000-0000000000a6',NULL,'Aalen',NULL, now()-interval '7 min'), -- venue i don't follow -> hidden
 ('00000000-0000-0000-0000-00000000b009','00000000-0000-0000-0000-000000000003',NULL,NULL,NULL,'Aalen',now(), now()-interval '8 min'),     -- deleted -> hidden
 ('00000000-0000-0000-0000-00000000b010','00000000-0000-0000-0000-000000000002',NULL,NULL,'00000000-0000-0000-0000-0000000000e3','Aalen',NULL, now()-interval '9 min'); -- stranger, house event (from preferences)
\ir ../../drizzle/migrations/0045_feed_for_you.sql
INSERT INTO _viewer VALUES ('00000000-0000-0000-0000-000000000001');
DO $$ DECLARE got text; BEGIN
  SELECT string_agg(right(id::text,3), ',' ORDER BY created_at DESC) INTO got FROM feed_for_you();
  IF got <> '002,003,004,005,006,010' THEN RAISE EXCEPTION 'FAIL für dich: %', got; END IF;
  RAISE NOTICE 'ok: own, following, followers, followed venue, matching music (profile + preferences); stranger/Schlager/other venue/deleted hidden';
  SELECT string_agg(right(id::text,3), ',' ORDER BY created_at DESC) INTO got FROM feed_for_you(now()-interval '150 seconds', 2);
  IF got <> '004,005' THEN RAISE EXCEPTION 'FAIL paging: %', got; END IF;
  SELECT string_agg(right(id::text,3), ',' ORDER BY created_at DESC) INTO got FROM feed_for_you(NULL, 20, 'stutt');
  IF got <> '003' THEN RAISE EXCEPTION 'FAIL city: %', got; END IF;
  SELECT count(*) INTO got FROM feed_for_you(NULL, 500); IF got::int <> 6 THEN RAISE EXCEPTION 'FAIL limit'; END IF;
  RAISE NOTICE 'ok: paging cursor, limit, city filter';
  -- user without genres and without follows sees only own posts
  DELETE FROM _viewer; INSERT INTO _viewer VALUES ('00000000-0000-0000-0000-000000000006');
  SELECT count(*) INTO got FROM feed_for_you(); IF got::int <> 0 THEN RAISE EXCEPTION 'FAIL empty user sees % posts', got; END IF;
  DELETE FROM _viewer; SELECT count(*) INTO got FROM feed_for_you(); IF got::int <> 0 THEN RAISE EXCEPTION 'FAIL logged out'; END IF;
  RAISE NOTICE 'ok: no links -> empty (hint to "Meine Stadt"), logged out -> nothing';
END $$;
\echo FEED_FOR_YOU_TESTS_PASSED
