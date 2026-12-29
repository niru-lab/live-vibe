-- LOCAL ONLY: tests for migration 0038 (stamp card + deals v2). Runs on the stub database only.
-- Run order: stampCards.stub → 0028 → dealAutoNearby.stub → 0029 → stampDealV2.stub → 0032 → 0038 → this file.
\set ON_ERROR_STOP 1
DO $$ BEGIN IF to_regclass('public.__local_stamp_stub') IS NULL THEN RAISE EXCEPTION 'local-only test: run it on the stub database only'; END IF; END $$;
INSERT INTO profiles (id,user_id,username,display_name,birthdate) VALUES
 ('00000000-0000-0000-0000-0000000000a1','10000000-0000-0000-0000-0000000000a1','owner','Owner','1990-01-01'),
 ('00000000-0000-0000-0000-0000000000c1','10000000-0000-0000-0000-0000000000c1','gast','Gast','2000-01-01'),
 ('00000000-0000-0000-0000-0000000000c2','10000000-0000-0000-0000-0000000000c2','gast2','Gast2','2000-01-01'),
 ('00000000-0000-0000-0000-0000000000c3','10000000-0000-0000-0000-0000000000c3','gast3','Gast3','2000-01-01');
INSERT INTO venues (id,name,owner_profile_id,latitude,longitude) VALUES
 ('00000000-0000-0000-0000-0000000000f1','Café Mond','00000000-0000-0000-0000-0000000000a1',48.8370,10.0930);
INSERT INTO privacy_settings VALUES ('00000000-0000-0000-0000-0000000000c1',true),('00000000-0000-0000-0000-0000000000c2',true),('00000000-0000-0000-0000-0000000000c3',false);

SET ROLE authenticated;
CREATE TEMP TABLE _v (k text primary key, v text);
GRANT ALL ON _v TO authenticated;
CREATE OR REPLACE FUNCTION pg_temp.expect(_cond boolean, _msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF NOT _cond THEN RAISE EXCEPTION 'FAIL %', _msg; END IF; RAISE NOTICE 'ok: %', _msg; END $$;

-- Owner: card + options + messages + counter token
SET test.uid = '10000000-0000-0000-0000-0000000000a1';
INSERT INTO _v SELECT 'card', save_stamp_card('00000000-0000-0000-0000-0000000000f1','Heißgetränk gratis',3,'drinks')::text;
SELECT pg_temp.expect((SELECT counter_token LIKE 't%' FROM owner_stamp_card_settings('00000000-0000-0000-0000-0000000000f1')), 'counter token created with the card');
SELECT set_stamp_card_options((SELECT v FROM _v WHERE k='card')::uuid, now() + interval '30 days', 2);
DO $$ BEGIN PERFORM set_stamp_card_messages((SELECT v FROM _v WHERE k='card')::uuid,'weekly_2',ARRAY[2],'18:00',NULL); RAISE EXCEPTION 'FAIL weekly_2 with one day';
EXCEPTION WHEN others THEN IF SQLERRM LIKE 'FAIL%' THEN RAISE; END IF; RAISE NOTICE 'ok: weekly_2 needs two days'; END $$;
DO $$ BEGIN PERFORM set_stamp_card_messages((SELECT v FROM _v WHERE k='card')::uuid,'weekly_1',ARRAY[2],'23:30',NULL); RAISE EXCEPTION 'FAIL night time';
EXCEPTION WHEN others THEN IF SQLERRM LIKE 'FAIL%' THEN RAISE; END IF; RAISE NOTICE 'ok: no messages at night'; END $$;
SELECT set_stamp_card_messages((SELECT v FROM _v WHERE k='card')::uuid,'weekly_2',ARRAY[2,5],'18:00','Heute 2 Stempel? Komm vorbei!');
INSERT INTO _v SELECT 'tok', counter_token FROM owner_stamp_card_settings('00000000-0000-0000-0000-0000000000f1');

-- Guest without card scans counter → no_card, nothing stamped
SET test.uid = '10000000-0000-0000-0000-0000000000c1';
SELECT pg_temp.expect((SELECT result FROM stamp_by_counter((SELECT v FROM _v WHERE k='tok'),48.8371,10.0931)) = 'no_card', 'counter scan without card → no_card (card only via profile)');
INSERT INTO _v SELECT 'm1', activate_stamp_card((SELECT v FROM _v WHERE k='card')::uuid)::text;
-- full URL works too, far away → too_far
SELECT pg_temp.expect((SELECT result FROM stamp_by_counter('https://www.feyrn.de/s/' || (SELECT v FROM _v WHERE k='tok'),48.90,10.20)) = 'too_far', 'far away → too_far');
SELECT pg_temp.expect((SELECT result FROM stamp_by_counter((SELECT v FROM _v WHERE k='tok'),48.8371,10.0931)) = 'stamped', 'on site → stamped');
SELECT pg_temp.expect((SELECT result FROM stamp_by_counter((SELECT v FROM _v WHERE k='tok'),48.8371,10.0931)) = 'already_stamped', 'second scan same day → already_stamped');
SELECT pg_temp.expect((SELECT result FROM stamp_by_counter('tdeadbeef',48.8371,10.0931)) = 'not_found', 'unknown token → not_found');

-- two more stamps on other "days" → reward
RESET ROLE; UPDATE stamp_card_members SET last_stamp_night = current_date - 5 WHERE id = (SELECT v FROM _v WHERE k='m1')::uuid; SET ROLE authenticated;
SELECT stamp_by_counter((SELECT v FROM _v WHERE k='tok'),48.8371,10.0931);
RESET ROLE; UPDATE stamp_card_members SET last_stamp_night = current_date - 5 WHERE id = (SELECT v FROM _v WHERE k='m1')::uuid; SET ROLE authenticated;
SELECT pg_temp.expect((SELECT result FROM stamp_by_counter((SELECT v FROM _v WHERE k='tok'),48.8371,10.0931)) = 'reward_earned', 'third stamp → reward_earned');
INSERT INTO _v SELECT 'rw', reward_id::text FROM my_stamp_cards() WHERE reward_id IS NOT NULL;
SELECT pg_temp.expect((SELECT result FROM redeem_stamp_reward_by_hold((SELECT v FROM _v WHERE k='rw')::uuid,48.95,10.3)) = 'too_far', 'reward hold far away → too_far');
SELECT pg_temp.expect((SELECT result FROM redeem_stamp_reward_by_hold((SELECT v FROM _v WHERE k='rw')::uuid,48.8371,10.0931)) = 'reward_redeemed', 'reward hold on site → redeemed');
SELECT pg_temp.expect((SELECT result FROM redeem_stamp_reward_by_hold((SELECT v FROM _v WHERE k='rw')::uuid,48.8371,10.0931)) = 'reward_already_redeemed', 'second hold → already redeemed');

-- someone else's reward → not_found
SET test.uid = '10000000-0000-0000-0000-0000000000c2';
DO $$ BEGIN PERFORM redeem_stamp_reward_by_hold((SELECT v FROM _v WHERE k='rw')::uuid,48.8371,10.0931); RAISE EXCEPTION 'FAIL foreign reward';
EXCEPTION WHEN others THEN IF SQLERRM LIKE 'FAIL%' THEN RAISE; END IF; RAISE NOTICE 'ok: foreign reward rejected'; END $$;
-- max 2 cards: guest2 gets the 2nd, guest3 is too late
SELECT activate_stamp_card((SELECT v FROM _v WHERE k='card')::uuid);
SET test.uid = '10000000-0000-0000-0000-0000000000c3';
DO $$ BEGIN PERFORM activate_stamp_card((SELECT v FROM _v WHERE k='card')::uuid); RAISE EXCEPTION 'FAIL card_full';
EXCEPTION WHEN others THEN IF SQLERRM NOT LIKE '%card_full%' THEN RAISE; END IF; RAISE NOTICE 'ok: max cards reached → card_full'; END $$;
-- location consent off → location_off (guest3 has consent off; give him a card first via owner raising the limit)
SET test.uid = '10000000-0000-0000-0000-0000000000a1';
SELECT set_stamp_card_options((SELECT v FROM _v WHERE k='card')::uuid, now() + interval '30 days', 10);
SET test.uid = '10000000-0000-0000-0000-0000000000c3';
SELECT activate_stamp_card((SELECT v FROM _v WHERE k='card')::uuid);
SELECT pg_temp.expect((SELECT result FROM stamp_by_counter((SELECT v FROM _v WHERE k='tok'),48.8371,10.0931)) = 'location_off', 'consent off → location_off');
-- owner can't stamp at own venue
SET test.uid = '10000000-0000-0000-0000-0000000000a1';
SELECT pg_temp.expect((SELECT result FROM stamp_by_counter((SELECT v FROM _v WHERE k='tok'),48.8371,10.0931)) = 'own_card', 'owner → own_card');
-- rotate token: old one stops working
INSERT INTO _v SELECT 'tok2', rotate_stamp_counter_token((SELECT v FROM _v WHERE k='card')::uuid);
SET test.uid = '10000000-0000-0000-0000-0000000000c2';
SELECT pg_temp.expect((SELECT result FROM stamp_by_counter((SELECT v FROM _v WHERE k='tok'),48.8371,10.0931)) = 'not_found', 'old token after rotation → not_found');
SELECT pg_temp.expect((SELECT result FROM stamp_by_counter((SELECT v FROM _v WHERE k='tok2'),48.8371,10.0931)) = 'stamped', 'new token works');
-- mute
SELECT set_stamp_card_muted((SELECT member_id FROM my_stamp_cards() LIMIT 1), true);

-- Expiry: card ends → hidden from guest list, no stamps
RESET ROLE; UPDATE venue_stamp_cards SET ends_at = now() - interval '1 minute' WHERE id = (SELECT v FROM _v WHERE k='card')::uuid; SET ROLE authenticated;
SET test.uid = '10000000-0000-0000-0000-0000000000c2';
SELECT pg_temp.expect((SELECT count(*) FROM my_stamp_cards()) = 0, 'expired card disappears from the guest profile');
SELECT pg_temp.expect((SELECT result FROM stamp_by_counter((SELECT v FROM _v WHERE k='tok2'),48.8371,10.0931)) = 'card_expired', 'expired card → card_expired');
SELECT pg_temp.expect((SELECT count(*) FROM venue_stamp_cards WHERE id = (SELECT v FROM _v WHERE k='card')::uuid) = 0, 'expired card hidden from public venue profile');
-- owner can start a new card although the old one is still "active" but expired
SET test.uid = '10000000-0000-0000-0000-0000000000a1';
SELECT pg_temp.expect(save_stamp_card('00000000-0000-0000-0000-0000000000f1','Neue Karte',5,'drinks')::text <> (SELECT v FROM _v WHERE k='card'), 'new card after expiry');

-- ── Deals ────────────────────────────────────────────────────────────────────────
RESET ROLE;
INSERT INTO venue_offers (id, venue_id, title, display_text) VALUES ('00000000-0000-0000-0000-00000000d001','00000000-0000-0000-0000-0000000000f1','Cappuccino','2 für 1');
INSERT INTO offer_activations (id, offer_id, profile_id, status, activated_at) VALUES
 ('00000000-0000-0000-0000-00000000a001','00000000-0000-0000-0000-00000000d001','00000000-0000-0000-0000-0000000000c1','active', now() - interval '2 hours');
SET ROLE authenticated;
SET test.uid = '10000000-0000-0000-0000-0000000000c1';
SELECT pg_temp.expect((SELECT result FROM redeem_deal_by_hold('00000000-0000-0000-0000-00000000a001',48.99,10.5)) = 'too_far', 'deal hold far away → too_far');
SELECT pg_temp.expect((SELECT result FROM redeem_deal_by_hold('00000000-0000-0000-0000-00000000a001',48.8371,10.0931,40)) = 'ok', 'deal hold on site → ok');
SELECT pg_temp.expect((SELECT result FROM redeem_deal_by_hold('00000000-0000-0000-0000-00000000a001',48.8371,10.0931)) = 'already_redeemed', 'second hold → already_redeemed');
RESET ROLE;
SELECT pg_temp.expect((SELECT count(*) FROM deal_scans WHERE method='hold' AND result='ok') = 1, 'hold logged in deal_scans (dashboard keeps counting)');
SELECT pg_temp.expect((SELECT status FROM offer_activations WHERE id='00000000-0000-0000-0000-00000000a001') = 'redeemed', 'activation status redeemed (review trigger fires as before)');
SET ROLE authenticated;
SET test.uid = '10000000-0000-0000-0000-0000000000c2';
DO $$ BEGIN PERFORM redeem_deal_by_hold('00000000-0000-0000-0000-00000000a001',48.8371,10.0931); RAISE EXCEPTION 'FAIL foreign deal';
EXCEPTION WHEN others THEN IF SQLERRM LIKE 'FAIL%' THEN RAISE; END IF; RAISE NOTICE 'ok: foreign deal rejected'; END $$;

-- Expiry reminder + wallet
RESET ROLE;
INSERT INTO venue_offers (id, venue_id, title, ends_at) VALUES ('00000000-0000-0000-0000-00000000d002','00000000-0000-0000-0000-0000000000f1','Latte', now() + interval '2 hours');
INSERT INTO offer_activations (offer_id, profile_id, status, activated_at) VALUES ('00000000-0000-0000-0000-00000000d002','00000000-0000-0000-0000-0000000000c2','active', now() - interval '1 hour');
SELECT pg_temp.expect(queue_deal_expiry_reminders() = 1, 'expiry reminder queued once');
SELECT pg_temp.expect(queue_deal_expiry_reminders() = 0, 'no second reminder');
SELECT pg_temp.expect((SELECT count(*) FROM outbox_events WHERE event_type='personal_push') >= 1, 'reminder becomes a push');
-- expired deal disappears from wallet
UPDATE venue_offers SET ends_at = now() - interval '1 minute', starts_at = now() - interval '2 hours' WHERE id = '00000000-0000-0000-0000-00000000d002';
SET ROLE authenticated; SET test.uid = '10000000-0000-0000-0000-0000000000c2';
SELECT pg_temp.expect((SELECT count(*) FROM my_deal_wallet()) = 0, 'expired deal disappears from the wallet');
RESET ROLE;

-- Card holder messages (pretend it's the right weekday/time)
UPDATE venue_stamp_cards SET status='archived' WHERE venue_id='00000000-0000-0000-0000-0000000000f1' AND reward='Neue Karte';
UPDATE venue_stamp_cards SET status = 'active', ends_at = now() + interval '5 days' WHERE id = (SELECT v FROM _v WHERE k='card')::uuid;
UPDATE stamp_card_private SET message_days = ARRAY[extract(isodow FROM now() AT TIME ZONE 'Europe/Berlin')::smallint],
       message_time = '00:00', message_frequency='weekly_1' WHERE card_id = (SELECT v FROM _v WHERE k='card')::uuid;
DELETE FROM notifications;
SELECT queue_stamp_card_messages();
-- holders: c1, c3 unmuted (c2 muted) → 2 messages, only if local time <= 22:00
SELECT pg_temp.expect(
  (SELECT count(*) FROM notifications WHERE type='stamp_message') = CASE WHEN (now() AT TIME ZONE 'Europe/Berlin')::time <= '22:00' THEN 2 ELSE 0 END,
  'messages to unmuted card holders only (never after 22:00)');
SELECT queue_stamp_card_messages();
SELECT pg_temp.expect((SELECT count(*) FROM notifications WHERE type='stamp_message') <= 2, 'max one message per card and day');

-- Nearby v2: card holders count like followers; a claimed deal reminds "hier einlösbar" even without auto_nearby
DELETE FROM notifications; DELETE FROM deal_nearby_nudges;
UPDATE venue_offers SET status = 'archived';
INSERT INTO venue_offers (id, venue_id, title, display_text, auto_nearby) VALUES ('00000000-0000-0000-0000-00000000d003','00000000-0000-0000-0000-0000000000f1','Tee','gratis', true);
SET ROLE authenticated; SET test.uid = '10000000-0000-0000-0000-0000000000c2';
SELECT pg_temp.expect((SELECT title FROM check_nearby_deals(48.8371, 10.0931)) = 'Tee', 'card holder (no follow) gets the new nearby deal');
RESET ROLE;
DELETE FROM deal_nearby_nudges; UPDATE venue_offers SET status = 'archived' WHERE id = '00000000-0000-0000-0000-00000000d003';
INSERT INTO venue_offers (id, venue_id, title, auto_nearby) VALUES ('00000000-0000-0000-0000-00000000d004','00000000-0000-0000-0000-0000000000f1','Kuchen', false);
INSERT INTO offer_activations (offer_id, profile_id, status) VALUES ('00000000-0000-0000-0000-00000000d004','00000000-0000-0000-0000-0000000000c2','active');
SET ROLE authenticated; SET test.uid = '10000000-0000-0000-0000-0000000000c2';
SELECT pg_temp.expect((SELECT title FROM check_nearby_deals(48.8371, 10.0931)) = 'Kuchen', 'claimed deal reminds on site');
RESET ROLE;
SELECT pg_temp.expect((SELECT title FROM notifications WHERE type='deal_nearby' ORDER BY created_at DESC LIMIT 1) = '📍 Dein Deal ist hier einlösbar', 'text: Dein Deal ist hier einlösbar');
RESET test.uid;
DO $$ BEGIN RAISE NOTICE 'ALL 0038 TESTS PASSED'; END $$;
