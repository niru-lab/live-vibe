-- LOCAL ONLY: tests migration 0031 on an EMPTY Postgres (own stand-in tables). Never run on Supabase.
\set ON_ERROR_STOP 1
DO $$ BEGIN IF to_regclass('public.profiles') IS NOT NULL THEN RAISE EXCEPTION 'local-only test: refusing to run on a real database'; END IF; END $$;
CREATE SCHEMA IF NOT EXISTS auth;
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF; IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF; IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role; END IF; END $$;
GRANT USAGE ON SCHEMA public, auth TO authenticated, anon; GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated, anon;
CREATE TYPE public.notification_type AS ENUM ('event_accepted','event_declined');
CREATE TABLE public.profiles (id uuid PRIMARY KEY, user_id uuid, username text, display_name text);
CREATE TABLE public.events (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), creator_id uuid, name text, category text, address text NOT NULL DEFAULT '', city text, venue_id uuid, latitude float8, longitude float8);
CREATE TABLE public.event_attendees (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_id uuid, user_id uuid, status text NOT NULL DEFAULT 'interested', host_accepted boolean, host_message text, host_responded_at timestamptz);
CREATE TABLE public.notifs (recipient uuid, type text, title text);
CREATE FUNCTION public.current_profile_id() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT id FROM profiles WHERE user_id = auth.uid() $$;
CREATE FUNCTION public.is_blocked(a uuid, b uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
CREATE FUNCTION public.create_notification(_r uuid, _a uuid, _t public.notification_type, _title text, _body text DEFAULT NULL, _rt text DEFAULT NULL, _rid uuid DEFAULT NULL) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$ INSERT INTO notifs VALUES (_r, _t::text, _title) $$;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_attendees TO authenticated; GRANT SELECT ON public.events TO authenticated;
ALTER TABLE public.event_attendees ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated users can join events" ON public.event_attendees FOR INSERT WITH CHECK (user_id = public.current_profile_id());
CREATE POLICY "Event creators can update attendees" ON public.event_attendees FOR UPDATE TO authenticated USING (event_id IN (SELECT e.id FROM events e WHERE e.creator_id = public.current_profile_id()));
CREATE POLICY sel ON public.event_attendees FOR SELECT USING (true);
CREATE POLICY "Event creators can invite attendees" ON public.event_attendees FOR INSERT WITH CHECK (status = 'invited' AND event_id IN (SELECT e.id FROM events e WHERE e.creator_id = public.current_profile_id()));
CREATE POLICY "Users can update own RSVP" ON public.event_attendees FOR UPDATE TO authenticated USING (user_id = public.current_profile_id());
INSERT INTO profiles VALUES ('00000000-0000-0000-0000-0000000000a1','10000000-0000-0000-0000-0000000000a1','host','Host'),('00000000-0000-0000-0000-0000000000b1','10000000-0000-0000-0000-0000000000b1','gast','Gast'),('00000000-0000-0000-0000-0000000000c1','10000000-0000-0000-0000-0000000000c1','fremd','Fremd');
-- an old house party with its exact address public + an old club event
INSERT INTO events (id, creator_id, name, category, address, city, latitude, longitude) VALUES
 ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000a1','HP','house_party','Königstraße 12','Stuttgart',48.77,9.18),
 ('00000000-0000-0000-0000-0000000000e2','00000000-0000-0000-0000-0000000000a1','Club','club','Hauptstr 1','Stuttgart',48.7,9.1);
\ir ../../drizzle/migrations/0031_house_party_privacy.sql
DO $$ BEGIN
  IF (SELECT address FROM events WHERE id='00000000-0000-0000-0000-0000000000e1') <> '' OR (SELECT latitude FROM events WHERE id='00000000-0000-0000-0000-0000000000e1') IS NOT NULL THEN RAISE EXCEPTION 'FAIL public address not cleared'; END IF;
  IF (SELECT address FROM event_private_locations WHERE event_id='00000000-0000-0000-0000-0000000000e1') <> 'Königstraße 12' THEN RAISE EXCEPTION 'FAIL not moved'; END IF;
  IF (SELECT address FROM events WHERE id='00000000-0000-0000-0000-0000000000e2') <> 'Hauptstr 1' THEN RAISE EXCEPTION 'FAIL club touched'; END IF;
  RAISE NOTICE 'ok: old house party address moved to private, club untouched';
END $$;
SET ROLE authenticated;
-- guest: self-accept attempts
SET test.uid='10000000-0000-0000-0000-0000000000b1';
DO $$ BEGIN INSERT INTO event_attendees (event_id,user_id,status,host_accepted) VALUES ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000b1','accepted',true); RAISE EXCEPTION 'FAIL self-accept insert';
EXCEPTION WHEN raise_exception THEN IF SQLERRM LIKE 'FAIL%' THEN RAISE; END IF; RAISE NOTICE 'ok: guest cannot insert accepted (%)', SQLERRM; END $$;
INSERT INTO event_attendees (event_id,user_id,status,host_accepted) VALUES ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000b1','going',true);
DO $$ DECLARE r record; BEGIN SELECT * INTO r FROM event_attendees WHERE user_id='00000000-0000-0000-0000-0000000000b1';
  IF r.status<>'requested' OR r.host_accepted IS NOT NULL THEN RAISE EXCEPTION 'FAIL %', r; END IF; RAISE NOTICE 'ok: house party "going" becomes request, host flag dropped'; END $$;
DO $$ BEGIN UPDATE event_attendees SET status='accepted', host_accepted=true WHERE user_id='00000000-0000-0000-0000-0000000000b1'; RAISE EXCEPTION 'FAIL self-accept update';
EXCEPTION WHEN raise_exception THEN IF SQLERRM LIKE 'FAIL%' THEN RAISE; END IF; RAISE NOTICE 'ok: guest cannot update to accepted (%)', SQLERRM; END $$;
UPDATE event_attendees SET host_accepted=true WHERE user_id='00000000-0000-0000-0000-0000000000b1';
DO $$ DECLARE r record; BEGIN SELECT * INTO r FROM event_attendees WHERE user_id='00000000-0000-0000-0000-0000000000b1';
  IF r.status<>'requested' OR r.host_accepted IS NOT NULL THEN RAISE EXCEPTION 'FAIL host flag %', r; END IF; RAISE NOTICE 'ok: guest cannot set the host flag'; END $$;
DO $$ BEGIN IF event_private_address('00000000-0000-0000-0000-0000000000e1') IS NOT NULL THEN RAISE EXCEPTION 'FAIL requested sees address'; END IF; RAISE NOTICE 'ok: requested guest sees no address'; END $$;
DO $$ BEGIN PERFORM 1 FROM event_private_locations; RAISE EXCEPTION 'FAIL direct read'; EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok: private table not readable'; END $$;
DO $$ BEGIN PERFORM set_event_private_address('00000000-0000-0000-0000-0000000000e1','hack'); RAISE EXCEPTION 'FAIL guest set'; EXCEPTION WHEN raise_exception THEN IF SQLERRM LIKE 'FAIL%' THEN RAISE; END IF; RAISE NOTICE 'ok: guest cannot set address'; END $$;
-- host accepts via status (Teilnehmer) -> host_accepted synced, notification
SET test.uid='10000000-0000-0000-0000-0000000000a1';
UPDATE event_attendees SET status='accepted' WHERE user_id='00000000-0000-0000-0000-0000000000b1';
DO $$ DECLARE r record; BEGIN SELECT * INTO r FROM event_attendees WHERE user_id='00000000-0000-0000-0000-0000000000b1';
  IF r.status<>'accepted' OR r.host_accepted IS NOT TRUE THEN RAISE EXCEPTION 'FAIL sync %', r; END IF; RAISE NOTICE 'ok: host accept syncs both markers'; END $$;
DO $$ BEGIN IF event_private_address('00000000-0000-0000-0000-0000000000e1') <> 'Königstraße 12' THEN RAISE EXCEPTION 'FAIL host sees'; END IF; RAISE NOTICE 'ok: host sees address'; END $$;
SELECT set_event_private_address('00000000-0000-0000-0000-0000000000e1','Königstraße 12, 3. OG');
SET test.uid='10000000-0000-0000-0000-0000000000b1';
DO $$ BEGIN IF event_private_address('00000000-0000-0000-0000-0000000000e1') <> 'Königstraße 12, 3. OG' THEN RAISE EXCEPTION 'FAIL accepted guest'; END IF; RAISE NOTICE 'ok: accepted guest sees the full address'; END $$;
SET test.uid='10000000-0000-0000-0000-0000000000c1';
DO $$ BEGIN IF event_private_address('00000000-0000-0000-0000-0000000000e1') IS NOT NULL THEN RAISE EXCEPTION 'FAIL stranger'; END IF; RAISE NOTICE 'ok: stranger sees nothing'; END $$;
-- guest cancels -> loses access
SET test.uid='10000000-0000-0000-0000-0000000000b1';
UPDATE event_attendees SET status='declined' WHERE user_id='00000000-0000-0000-0000-0000000000b1';
DO $$ BEGIN IF event_private_address('00000000-0000-0000-0000-0000000000e1') IS NOT NULL THEN RAISE EXCEPTION 'FAIL cancelled still sees'; END IF; RAISE NOTICE 'ok: cancelled guest loses access'; END $$;
-- host declines (Gäste: host_accepted=false) -> status declined; guest can't re-request
DELETE FROM event_attendees WHERE user_id='00000000-0000-0000-0000-0000000000b1';
INSERT INTO event_attendees (event_id,user_id,status) VALUES ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000b1','requested');
SET test.uid='10000000-0000-0000-0000-0000000000a1';
UPDATE event_attendees SET host_accepted=false WHERE user_id='00000000-0000-0000-0000-0000000000b1';
SET test.uid='10000000-0000-0000-0000-0000000000b1';
UPDATE event_attendees SET status='requested' WHERE user_id='00000000-0000-0000-0000-0000000000b1';
DO $$ DECLARE r record; BEGIN SELECT * INTO r FROM event_attendees WHERE user_id='00000000-0000-0000-0000-0000000000b1';
  IF r.status<>'declined' OR r.host_accepted IS NOT FALSE THEN RAISE EXCEPTION 'FAIL %', r; END IF; RAISE NOTICE 'ok: host decline syncs status, guest cannot re-request'; END $$;
-- invitation: host invites stranger, stranger says yes -> accepted
SET test.uid='10000000-0000-0000-0000-0000000000a1';
INSERT INTO event_attendees (event_id,user_id,status) VALUES ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000c1','invited');
SET test.uid='10000000-0000-0000-0000-0000000000c1';
UPDATE event_attendees SET status='going' WHERE user_id='00000000-0000-0000-0000-0000000000c1';
DO $$ BEGIN IF event_private_address('00000000-0000-0000-0000-0000000000e1') IS NULL THEN RAISE EXCEPTION 'FAIL invitee'; END IF; RAISE NOTICE 'ok: invited guest who says yes is accepted'; END $$;
-- new house party: coordinates stripped; club keeps 'going'
SET test.uid='10000000-0000-0000-0000-0000000000a1';
RESET ROLE;
INSERT INTO events (id, creator_id, name, category, address, city, latitude, longitude) VALUES ('00000000-0000-0000-0000-0000000000e3','00000000-0000-0000-0000-0000000000a1','HP2','house_party','Stuttgart-West','Stuttgart',48.77,9.16);
DO $$ BEGIN IF (SELECT latitude FROM events WHERE id='00000000-0000-0000-0000-0000000000e3') IS NOT NULL THEN RAISE EXCEPTION 'FAIL coords'; END IF; RAISE NOTICE 'ok: new house party has no public coordinates'; END $$;
SET ROLE authenticated; SET test.uid='10000000-0000-0000-0000-0000000000b1';
INSERT INTO event_attendees (event_id,user_id,status) VALUES ('00000000-0000-0000-0000-0000000000e2','00000000-0000-0000-0000-0000000000b1','going');
DO $$ BEGIN IF (SELECT status FROM event_attendees WHERE event_id='00000000-0000-0000-0000-0000000000e2') <> 'going' THEN RAISE EXCEPTION 'FAIL club'; END IF; RAISE NOTICE 'ok: public club events keep direct "Ich bin dabei"'; END $$;
RESET ROLE;
DO $$ DECLARE n int; BEGIN SELECT count(*) INTO n FROM notifs; IF n<2 THEN RAISE EXCEPTION 'FAIL notifs %', n; END IF; RAISE NOTICE 'ok: % decision notifications (accept + decline)', n; END $$;
\echo HOUSE_PARTY_TESTS_PASSED
