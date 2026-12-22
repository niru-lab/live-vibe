-- LOCAL ONLY: tests for migration 0028 on the stub database (see stampCards.stub.sql). Inserts test users and venues,
-- so it refuses to run anywhere the stub marker table does not exist.
\set ON_ERROR_STOP 1
DO $$ BEGIN IF to_regclass('public.__local_stamp_stub') IS NULL THEN RAISE EXCEPTION 'local-only test: run it on the stub database only'; END IF; END $$;
\set ON_ERROR_STOP 1
INSERT INTO profiles (id,user_id,username,display_name,birthdate) VALUES
 ('00000000-0000-0000-0000-0000000000a1','10000000-0000-0000-0000-0000000000a1','owner','Owner','1990-01-01'),
 ('00000000-0000-0000-0000-0000000000b1','10000000-0000-0000-0000-0000000000b1','barkeeper','Bar','1995-01-01'),
 ('00000000-0000-0000-0000-0000000000c1','10000000-0000-0000-0000-0000000000c1','gast','Gast','2000-01-01'),
 ('00000000-0000-0000-0000-0000000000d1','10000000-0000-0000-0000-0000000000d1','minor','Minor', (current_date - interval '16 years')::date),
 ('00000000-0000-0000-0000-0000000000e1','10000000-0000-0000-0000-0000000000e1','owner2','Owner2','1990-01-01');
INSERT INTO venues (id,name,owner_profile_id) VALUES
 ('00000000-0000-0000-0000-0000000000f1','Club Neon','00000000-0000-0000-0000-0000000000a1'),
 ('00000000-0000-0000-0000-0000000000f2','Other Bar','00000000-0000-0000-0000-0000000000e1');
INSERT INTO venue_staff VALUES ('00000000-0000-0000-0000-0000000000f1','10000000-0000-0000-0000-0000000000b1');

SET ROLE authenticated;
CREATE TEMP TABLE IF NOT EXISTS _v (k text primary key, v text);
GRANT ALL ON _v TO authenticated;

-- non-owner cannot create
SET test.uid = '10000000-0000-0000-0000-0000000000c1';
DO $$ BEGIN PERFORM save_stamp_card('00000000-0000-0000-0000-0000000000f1','1 Drink gratis',10,'drinks'); RAISE EXCEPTION 'FAIL guest created card';
EXCEPTION WHEN others THEN IF SQLERRM LIKE 'FAIL%' THEN RAISE; END IF; RAISE NOTICE 'ok: guest cannot create (%)', SQLERRM; END $$;
-- staff cannot create
SET test.uid = '10000000-0000-0000-0000-0000000000b1';
DO $$ BEGIN PERFORM save_stamp_card('00000000-0000-0000-0000-0000000000f1','x',10,'drinks'); RAISE EXCEPTION 'FAIL staff created';
EXCEPTION WHEN others THEN IF SQLERRM LIKE 'FAIL%' THEN RAISE; END IF; RAISE NOTICE 'ok: staff cannot create'; END $$;

-- owner creates with 3 stamps, alcohol -> 18+
SET test.uid = '10000000-0000-0000-0000-0000000000a1';
INSERT INTO _v SELECT 'card', save_stamp_card('00000000-0000-0000-0000-0000000000f1','1 Shot gratis',3,'alcohol');
DO $$ DECLARE m int; BEGIN SELECT min_age INTO m FROM venue_stamp_cards; IF m IS DISTINCT FROM 18 THEN RAISE EXCEPTION 'FAIL alcohol min_age %', m; END IF; RAISE NOTICE 'ok: alcohol card is 18+'; END $$;
-- saving again updates the same card, not a second
DO $$ DECLARE a uuid; n int; BEGIN a := save_stamp_card('00000000-0000-0000-0000-0000000000f1','1 Drink gratis',3,'drinks');
 SELECT count(*) INTO n FROM venue_stamp_cards; IF n<>1 OR a::text <> (SELECT v FROM _v WHERE k='card') THEN RAISE EXCEPTION 'FAIL second card'; END IF;
 IF (SELECT min_age FROM venue_stamp_cards) IS NOT NULL THEN RAISE EXCEPTION 'FAIL min_age kept after category change'; END IF; RAISE NOTICE 'ok: edit keeps one card, age gate recomputed'; END $$;
-- owner cannot activate own card; staff neither
DO $$ BEGIN PERFORM activate_stamp_card((SELECT v FROM _v WHERE k='card')::uuid); RAISE EXCEPTION 'FAIL owner activated';
EXCEPTION WHEN others THEN IF SQLERRM LIKE 'FAIL%' THEN RAISE; END IF; RAISE NOTICE 'ok: owner cannot activate (%)', SQLERRM; END $$;
SET test.uid = '10000000-0000-0000-0000-0000000000b1';
DO $$ BEGIN PERFORM activate_stamp_card((SELECT v FROM _v WHERE k='card')::uuid); RAISE EXCEPTION 'FAIL staff activated';
EXCEPTION WHEN others THEN IF SQLERRM LIKE 'FAIL%' THEN RAISE; END IF; RAISE NOTICE 'ok: staff cannot activate'; END $$;

-- guest sees card, activates (idempotent), no direct table access
SET test.uid = '10000000-0000-0000-0000-0000000000c1';
DO $$ DECLARE n int; BEGIN SELECT count(*) INTO n FROM venue_stamp_cards; IF n<>1 THEN RAISE EXCEPTION 'FAIL guest sees % cards', n; END IF; RAISE NOTICE 'ok: guest sees active card'; END $$;
INSERT INTO _v SELECT 'member', activate_stamp_card((SELECT v FROM _v WHERE k='card')::uuid);
DO $$ BEGIN IF activate_stamp_card((SELECT v FROM _v WHERE k='card')::uuid)::text <> (SELECT v FROM _v WHERE k='member') THEN RAISE EXCEPTION 'FAIL not idempotent'; END IF; RAISE NOTICE 'ok: activate idempotent'; END $$;
DO $$ BEGIN PERFORM 1 FROM stamp_card_members; RAISE EXCEPTION 'FAIL direct read';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok: members table not readable'; END $$;
INSERT INTO _v SELECT 'qr', qr_token FROM my_stamp_cards();
INSERT INTO _v SELECT 'short', short_code FROM my_stamp_cards();
DO $$ DECLARE r record; BEGIN SELECT * INTO r FROM my_stamp_cards(); IF r.stamps<>0 OR r.stamps_required<>3 OR r.venue_name<>'Club Neon' OR length(r.qr_token)<>65 OR length(r.short_code)<>7 THEN RAISE EXCEPTION 'FAIL wallet row %', r; END IF; RAISE NOTICE 'ok: wallet row %/% %', r.stamps, r.stamps_required, r.short_code; END $$;
-- guest cannot scan
DO $$ BEGIN PERFORM scan_stamp_code('00000000-0000-0000-0000-0000000000f1',(SELECT v FROM _v WHERE k='qr')); RAISE EXCEPTION 'FAIL guest scanned';
EXCEPTION WHEN others THEN IF SQLERRM LIKE 'FAIL%' THEN RAISE; END IF; RAISE NOTICE 'ok: guest cannot scan'; END $$;

-- other venue scans -> wrong_venue, reveals nothing
SET test.uid = '10000000-0000-0000-0000-0000000000e1';
DO $$ DECLARE r record; BEGIN SELECT * INTO r FROM scan_stamp_code('00000000-0000-0000-0000-0000000000f2',(SELECT v FROM _v WHERE k='qr'));
 IF r.result<>'wrong_venue' OR r.guest_username IS NOT NULL THEN RAISE EXCEPTION 'FAIL %', r; END IF; RAISE NOTICE 'ok: foreign venue -> wrong_venue, no data'; END $$;

-- staff stamps by QR -> 1/3
SET test.uid = '10000000-0000-0000-0000-0000000000b1';
DO $$ DECLARE r record; BEGIN SELECT * INTO r FROM scan_stamp_code('00000000-0000-0000-0000-0000000000f1',(SELECT v FROM _v WHERE k='qr'));
 IF r.result<>'stamped' OR r.stamps<>1 OR r.guest_username<>'gast' THEN RAISE EXCEPTION 'FAIL %', r; END IF; RAISE NOTICE 'ok: stamped 1/3'; END $$;
-- same night again by short code (with dash) -> already_stamped
DO $$ DECLARE r record; c text := (SELECT v FROM _v WHERE k='short'); BEGIN
 SELECT * INTO r FROM scan_stamp_code('00000000-0000-0000-0000-0000000000f1', left(c,4)||'-'||substr(c,5));
 IF r.result<>'already_stamped' OR r.stamps<>1 THEN RAISE EXCEPTION 'FAIL %', r; END IF; RAISE NOTICE 'ok: 2nd scan same night blocked'; END $$;
RESET ROLE;
-- simulate earlier nights
UPDATE stamp_card_members SET last_stamp_night = current_date - 3;
SET ROLE authenticated; SET test.uid = '10000000-0000-0000-0000-0000000000b1';
DO $$ DECLARE r record; BEGIN SELECT * INTO r FROM scan_stamp_code('00000000-0000-0000-0000-0000000000f1',(SELECT v FROM _v WHERE k='short'));
 IF r.result<>'stamped' OR r.stamps<>2 THEN RAISE EXCEPTION 'FAIL %', r; END IF; RAISE NOTICE 'ok: next night 2/3'; END $$;
RESET ROLE; UPDATE stamp_card_members SET last_stamp_night = current_date - 2; SET ROLE authenticated; SET test.uid = '10000000-0000-0000-0000-0000000000a1';
DO $$ DECLARE r record; BEGIN SELECT * INTO r FROM scan_stamp_code('00000000-0000-0000-0000-0000000000f1',(SELECT v FROM _v WHERE k='qr'));
 IF r.result<>'reward_earned' OR r.stamps<>0 OR r.open_rewards<>1 OR r.reward<>'1 Drink gratis' THEN RAISE EXCEPTION 'FAIL %', r; END IF; RAISE NOTICE 'ok: 3/3 -> reward earned, card back to 0'; END $$;

-- guest sees reward code
SET test.uid = '10000000-0000-0000-0000-0000000000c1';
INSERT INTO _v SELECT 'rqr', reward_qr_token FROM my_stamp_cards();
INSERT INTO _v SELECT 'rshort', reward_short_code FROM my_stamp_cards();
DO $$ DECLARE r record; BEGIN SELECT * INTO r FROM my_stamp_cards(); IF r.reward_id IS NULL OR left(r.reward_short_code,1)<>'R' OR r.stamps<>0 OR NOT r.stamped_tonight THEN RAISE EXCEPTION 'FAIL %', r; END IF; RAISE NOTICE 'ok: reward in wallet %', r.reward_short_code; END $$;
-- redeem reward: other venue -> wrong_venue; own venue -> redeemed; again -> already
SET test.uid = '10000000-0000-0000-0000-0000000000e1';
DO $$ DECLARE r record; BEGIN SELECT * INTO r FROM scan_stamp_code('00000000-0000-0000-0000-0000000000f2',(SELECT v FROM _v WHERE k='rqr'));
 IF r.result<>'wrong_venue' THEN RAISE EXCEPTION 'FAIL %', r; END IF; RAISE NOTICE 'ok: reward at foreign venue -> wrong_venue'; END $$;
SET test.uid = '10000000-0000-0000-0000-0000000000b1';
DO $$ DECLARE r record; BEGIN SELECT * INTO r FROM scan_stamp_code('00000000-0000-0000-0000-0000000000f1',(SELECT v FROM _v WHERE k='rshort'));
 IF r.result<>'reward_redeemed' OR r.open_rewards<>0 THEN RAISE EXCEPTION 'FAIL %', r; END IF; RAISE NOTICE 'ok: reward redeemed'; END $$;
DO $$ DECLARE r record; BEGIN SELECT * INTO r FROM scan_stamp_code('00000000-0000-0000-0000-0000000000f1',(SELECT v FROM _v WHERE k='rqr'));
 IF r.result<>'reward_already_redeemed' THEN RAISE EXCEPTION 'FAIL %', r; END IF; RAISE NOTICE 'ok: reward cannot be redeemed twice'; END $$;
-- deal-style code is not a stamp code
DO $$ DECLARE r record; BEGIN SELECT * INTO r FROM scan_stamp_code('00000000-0000-0000-0000-0000000000f1','ABC123'); IF r.result<>'not_found' THEN RAISE EXCEPTION 'FAIL %', r; END IF; RAISE NOTICE 'ok: unknown code not_found'; END $$;

-- minor cannot see/activate an alcohol card
SET test.uid = '10000000-0000-0000-0000-0000000000a1';
SELECT save_stamp_card('00000000-0000-0000-0000-0000000000f1','1 Bier gratis',3,'alcohol') \gset
SET test.uid = '10000000-0000-0000-0000-0000000000d1';
DO $$ DECLARE n int; BEGIN SELECT count(*) INTO n FROM venue_stamp_cards; IF n<>0 THEN RAISE EXCEPTION 'FAIL minor sees alcohol card'; END IF; RAISE NOTICE 'ok: minor does not see alcohol card'; END $$;
DO $$ BEGIN PERFORM activate_stamp_card((SELECT v FROM _v WHERE k='card')::uuid); RAISE EXCEPTION 'FAIL minor activated';
EXCEPTION WHEN others THEN IF SQLERRM LIKE 'FAIL%' THEN RAISE; END IF; RAISE NOTICE 'ok: minor cannot activate (%)', SQLERRM; END $$;

-- pause: hidden + no stamps
SET test.uid = '10000000-0000-0000-0000-0000000000a1';
SELECT set_stamp_card_status((SELECT v FROM _v WHERE k='card')::uuid,'paused');
RESET ROLE; UPDATE stamp_card_members SET last_stamp_night = current_date - 5; SET ROLE authenticated;
SET test.uid = '10000000-0000-0000-0000-0000000000b1';
DO $$ DECLARE r record; BEGIN SELECT * INTO r FROM scan_stamp_code('00000000-0000-0000-0000-0000000000f1',(SELECT v FROM _v WHERE k='qr'));
 IF r.result<>'card_paused' THEN RAISE EXCEPTION 'FAIL %', r; END IF; RAISE NOTICE 'ok: paused card gives no stamps'; END $$;
SET test.uid = '10000000-0000-0000-0000-0000000000c1';
DO $$ DECLARE n int; BEGIN SELECT count(*) INTO n FROM venue_stamp_cards; IF n<>0 THEN RAISE EXCEPTION 'FAIL paused visible'; END IF;
 SELECT count(*) INTO n FROM my_stamp_cards(); IF n<>1 THEN RAISE EXCEPTION 'FAIL guest lost paused card'; END IF; RAISE NOTICE 'ok: paused hidden publicly, kept in guest profile'; END $$;
-- staff cannot change status
SET test.uid = '10000000-0000-0000-0000-0000000000b1';
DO $$ BEGIN PERFORM set_stamp_card_status((SELECT v FROM _v WHERE k='card')::uuid,'active'); RAISE EXCEPTION 'FAIL staff changed status';
EXCEPTION WHEN others THEN IF SQLERRM LIKE 'FAIL%' THEN RAISE; END IF; RAISE NOTICE 'ok: staff cannot change status'; END $$;

-- stats only for owner
SET test.uid = '10000000-0000-0000-0000-0000000000a1';
DO $$ DECLARE r record; BEGIN SELECT * INTO r FROM venue_stamp_card_stats('00000000-0000-0000-0000-0000000000f1');
 IF r.members<>1 OR r.stamps_total<>3 OR r.rewards_earned<>1 OR r.rewards_redeemed<>1 OR jsonb_array_length(r.recent)<>4 THEN RAISE EXCEPTION 'FAIL stats %', r; END IF; RAISE NOTICE 'ok: owner stats %', r; END $$;
SET test.uid = '10000000-0000-0000-0000-0000000000b1';
DO $$ DECLARE n int; BEGIN SELECT count(*) INTO n FROM venue_stamp_card_stats('00000000-0000-0000-0000-0000000000f1'); IF n<>0 THEN RAISE EXCEPTION 'FAIL staff sees stats'; END IF; RAISE NOTICE 'ok: staff sees no stats'; END $$;

-- brute force guard
SET test.uid = '10000000-0000-0000-0000-0000000000b1';
DO $$ DECLARE i int; BEGIN
 FOR i IN 1..19 LOOP PERFORM scan_stamp_code('00000000-0000-0000-0000-0000000000f1','SZZZZZ'||i); END LOOP;
 BEGIN PERFORM scan_stamp_code('00000000-0000-0000-0000-0000000000f1','SZZZZZZ'); RAISE EXCEPTION 'FAIL no rate limit';
 EXCEPTION WHEN others THEN IF SQLERRM LIKE 'FAIL%' THEN RAISE; END IF; RAISE NOTICE 'ok: rate limit (%)', SQLERRM; END; END $$;

-- anon has no access
RESET ROLE; SET ROLE anon;
DO $$ BEGIN PERFORM my_stamp_cards(); RAISE EXCEPTION 'FAIL anon';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok: anon cannot call RPCs'; END $$;
RESET ROLE;
\echo ALL_TESTS_PASSED
