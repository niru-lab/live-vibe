-- LOCAL ONLY: tests for migration 0042 (hold rate limit). Runs on the stub database only.
-- Run order: stampCards.stub → 0028 → dealAutoNearby.stub → 0029 → stampDealV2.stub → 0032 → 0038 → stampDealV2.test → 0042 → this file.
\set ON_ERROR_STOP 1
DO $$ BEGIN IF to_regclass('public.__local_stamp_stub') IS NULL THEN RAISE EXCEPTION 'local-only test: run it on the stub database only'; END IF; END $$;
CREATE OR REPLACE FUNCTION pg_temp.expect(_cond boolean, _msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF NOT _cond THEN RAISE EXCEPTION 'FAIL %', _msg; END IF; RAISE NOTICE 'ok: %', _msg; END $$;

-- Fresh guest c3 with location on, one active deal
INSERT INTO privacy_settings VALUES ('00000000-0000-0000-0000-0000000000c3', true) ON CONFLICT (profile_id) DO UPDATE SET location_enabled = true;
INSERT INTO venue_offers (id, venue_id, title, display_text) VALUES ('00000000-0000-0000-0000-00000000d0a1','00000000-0000-0000-0000-0000000000f1','Espresso','1+1');
INSERT INTO offer_activations (id, offer_id, profile_id, status, activated_at) VALUES
 ('00000000-0000-0000-0000-00000000a0a1','00000000-0000-0000-0000-00000000d0a1','00000000-0000-0000-0000-0000000000c3','active', now() - interval '1 hour');

SET ROLE authenticated;
SET test.uid = '10000000-0000-0000-0000-0000000000c3';
DO $$ DECLARE i int; BEGIN
  FOR i IN 1..10 LOOP
    PERFORM pg_temp.expect((SELECT result FROM redeem_deal_by_hold('00000000-0000-0000-0000-00000000a0a1', 48.9 + i * 0.01, 10.3)) = 'too_far', 'probe ' || i || ' → too_far');
  END LOOP;
END $$;
DO $$ BEGIN PERFORM redeem_deal_by_hold('00000000-0000-0000-0000-00000000a0a1', 48.8371, 10.0931); RAISE EXCEPTION 'FAIL 11th deal hold not blocked';
EXCEPTION WHEN others THEN IF SQLERRM <> 'too_many_attempts' THEN RAISE; END IF; RAISE NOTICE 'ok: 11th deal hold → too_many_attempts'; END $$;
-- The reward RPC counts its own log (stamp_scans): still open for this guest, but limited the same way.
RESET ROLE;
INSERT INTO stamp_scans (venue_id, scanned_by, scanner_user_id, result, method)
SELECT '00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000c3','10000000-0000-0000-0000-0000000000c3','too_far','hold' FROM generate_series(1,10);
SET ROLE authenticated;
DO $$ BEGIN PERFORM redeem_stamp_reward_by_hold(gen_random_uuid(), 48.8371, 10.0931); RAISE EXCEPTION 'FAIL reward hold not blocked';
EXCEPTION WHEN others THEN IF SQLERRM <> 'too_many_attempts' THEN RAISE; END IF; RAISE NOTICE 'ok: reward hold after 10 too_far → too_many_attempts'; END $$;
-- Other guests are not affected; after 10 minutes it opens again.
RESET ROLE;
UPDATE deal_scans SET created_at = now() - interval '11 minutes' WHERE scanner_user_id = '10000000-0000-0000-0000-0000000000c3';
SET ROLE authenticated;
SET test.uid = '10000000-0000-0000-0000-0000000000c3';
SELECT pg_temp.expect((SELECT result FROM redeem_deal_by_hold('00000000-0000-0000-0000-00000000a0a1', 48.8371, 10.0931)) = 'ok', 'after 10 minutes → hold works again');
RESET ROLE;
