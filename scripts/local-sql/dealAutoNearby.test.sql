-- LOCAL ONLY: tests for migration 0029 (order: stampCards.stub.sql, 0028, stampCards.test.sql, dealAutoNearby.stub.sql, 0029, this file).
\set ON_ERROR_STOP 1
DO $$ BEGIN IF to_regclass('public.__local_stamp_stub') IS NULL THEN RAISE EXCEPTION 'local-only test: run it on the stub database only'; END IF; END $$;
\set ON_ERROR_STOP 1
UPDATE venues SET latitude=48.8370, longitude=10.0930 WHERE name='Club Neon';
UPDATE venues SET latitude=48.8372, longitude=10.0935 WHERE name='Other Bar';
INSERT INTO venue_offers (id,venue_id,title,display_text) VALUES ('00000000-0000-0000-0000-00000000aa01','00000000-0000-0000-0000-0000000000f1','auf alle Longdrinks','2 für 1');
INSERT INTO venue_offers (id,venue_id,title,display_text,min_age) VALUES ('00000000-0000-0000-0000-00000000aa02','00000000-0000-0000-0000-0000000000f2','Shots','-50%',18);
INSERT INTO follows VALUES ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a1'),('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000e1'),('00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000e1');
INSERT INTO privacy_settings VALUES ('00000000-0000-0000-0000-0000000000c1', true),('00000000-0000-0000-0000-0000000000d1', true);
GRANT SELECT ON notifications TO authenticated;
SET ROLE authenticated;
SET test.uid = '10000000-0000-0000-0000-0000000000c1';
-- near (≈30 m) but auto_nearby off -> nothing
DO $$ BEGIN IF EXISTS (SELECT 1 FROM check_nearby_deals(48.8372, 10.0931)) THEN RAISE EXCEPTION 'FAIL sent without switch'; END IF; RAISE NOTICE 'ok: no switch -> nothing'; END $$;
RESET ROLE; UPDATE venue_offers SET auto_nearby = true; SET ROLE authenticated;
-- far (≈1.1 km) -> nothing
DO $$ BEGIN IF EXISTS (SELECT 1 FROM check_nearby_deals(48.8470, 10.0930)) THEN RAISE EXCEPTION 'FAIL far away'; END IF; RAISE NOTICE 'ok: 1.1 km -> nothing'; END $$;
-- near -> nearest venue (Club Neon)
DO $$ DECLARE r record; BEGIN SELECT * INTO r FROM check_nearby_deals(48.8371, 10.0930); IF r.venue_name IS DISTINCT FROM 'Club Neon' OR r.distance_m > 50 THEN RAISE EXCEPTION 'FAIL %', r; END IF; RAISE NOTICE 'ok: nearest deal %m %', r.distance_m, r.venue_name; END $$;
-- second call: Club Neon already done tonight -> next venue (Other Bar)
DO $$ DECLARE r record; BEGIN SELECT * INTO r FROM check_nearby_deals(48.8371, 10.0930); IF r.venue_name IS DISTINCT FROM 'Other Bar' THEN RAISE EXCEPTION 'FAIL %', r; END IF; RAISE NOTICE 'ok: 1 per venue/night, next venue %', r.venue_name; END $$;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM check_nearby_deals(48.8371, 10.0930)) THEN RAISE EXCEPTION 'FAIL repeat'; END IF; RAISE NOTICE 'ok: nothing more tonight'; END $$;
DO $$ DECLARE n int; BEGIN SELECT count(*) INTO n FROM notifications WHERE type='deal_nearby' AND recipient_id='00000000-0000-0000-0000-0000000000c1'; IF n<>2 THEN RAISE EXCEPTION 'FAIL notifications %', n; END IF; RAISE NOTICE 'ok: 2 bell notifications'; END $$;
-- minor follows Other Bar, 18+ deal -> nothing
SET test.uid = '10000000-0000-0000-0000-0000000000d1';
DO $$ BEGIN IF EXISTS (SELECT 1 FROM check_nearby_deals(48.8372, 10.0935)) THEN RAISE EXCEPTION 'FAIL minor'; END IF; RAISE NOTICE 'ok: minor gets no 18+ deal'; END $$;
-- not following / no consent: owner2 user b1 (staff, no follow, no consent)
SET test.uid = '10000000-0000-0000-0000-0000000000b1';
DO $$ BEGIN IF EXISTS (SELECT 1 FROM check_nearby_deals(48.8371, 10.0930)) THEN RAISE EXCEPTION 'FAIL no consent'; END IF; RAISE NOTICE 'ok: no location consent -> nothing'; END $$;
RESET ROLE;
-- new night, push off -> nothing; push on but already activated -> skip that deal; not approved venue -> skip
DELETE FROM deal_nearby_nudges;
INSERT INTO push_preferences (profile_id, enabled) VALUES ('00000000-0000-0000-0000-0000000000c1', false);
SET ROLE authenticated; SET test.uid = '10000000-0000-0000-0000-0000000000c1';
DO $$ BEGIN IF EXISTS (SELECT 1 FROM check_nearby_deals(48.8371, 10.0930)) THEN RAISE EXCEPTION 'FAIL push off'; END IF; RAISE NOTICE 'ok: notifications off -> nothing'; END $$;
RESET ROLE; UPDATE push_preferences SET enabled = true;
INSERT INTO offer_activations (offer_id, profile_id, status) VALUES ('00000000-0000-0000-0000-00000000aa01','00000000-0000-0000-0000-0000000000c1','active');
UPDATE venues SET verification_status='pending' WHERE name='Other Bar';
SET ROLE authenticated;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM check_nearby_deals(48.8371, 10.0930)) THEN RAISE EXCEPTION 'FAIL activated/unverified'; END IF; RAISE NOTICE 'ok: already activated + unverified venue -> nothing'; END $$;
-- cap 3/night
RESET ROLE; UPDATE venues SET verification_status='approved'; DELETE FROM offer_activations;
INSERT INTO deal_nearby_nudges (profile_id, venue_id, night) SELECT '00000000-0000-0000-0000-0000000000c1', v, nightlife_night(now()) FROM (VALUES ('00000000-0000-0000-0000-0000000000f9'::uuid)) x(v) WHERE false;
INSERT INTO venues (id,name,owner_profile_id) VALUES ('00000000-0000-0000-0000-0000000000f7','A',NULL),('00000000-0000-0000-0000-0000000000f8','B',NULL),('00000000-0000-0000-0000-0000000000f9','C',NULL);
INSERT INTO deal_nearby_nudges (profile_id, venue_id, night) SELECT '00000000-0000-0000-0000-0000000000c1', id, nightlife_night(now()) FROM venues WHERE name IN ('A','B','C');
SET ROLE authenticated;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM check_nearby_deals(48.8371, 10.0930)) THEN RAISE EXCEPTION 'FAIL cap'; END IF; RAISE NOTICE 'ok: max 3 per night'; END $$;
RESET ROLE; SET ROLE anon;
DO $$ BEGIN PERFORM check_nearby_deals(1,1); RAISE EXCEPTION 'FAIL anon'; EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok: anon blocked'; END $$;
RESET ROLE;
\echo NEARBY_TESTS_PASSED
