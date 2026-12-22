-- LOCAL ONLY: tests migration 0032 on an EMPTY Postgres (own stand-in tables). Never run on Supabase.
\set ON_ERROR_STOP 1
DO $$ BEGIN IF to_regclass('public.profiles') IS NOT NULL OR to_regclass('public.notifications') IS NOT NULL THEN RAISE EXCEPTION 'local-only test: refusing to run on a real database'; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF; IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF; END $$;
CREATE TYPE public.notification_type AS ENUM ('event_invite','event_accepted','event_declined','deal_nearby','new_follower');
CREATE TABLE public.event_attendees (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_id uuid, user_id uuid, status text);
CREATE TABLE public.notifications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), recipient_id uuid, actor_id uuid, type public.notification_type, title text, body text, ref_type text, ref_id uuid);
CREATE TABLE public.outbox_events (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_type text, payload jsonb);
\ir ../../drizzle/migrations/0032_personal_push.sql
INSERT INTO event_attendees (event_id, user_id, status) VALUES ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000b1', 'invited');
INSERT INTO notifications (recipient_id, type, title, ref_type, ref_id) VALUES
 ('00000000-0000-0000-0000-0000000000b1', 'event_invite', 'Host hat dich zu einem Event eingeladen', 'event', '00000000-0000-0000-0000-0000000000e1'), -- real invite → push
 ('00000000-0000-0000-0000-0000000000a1', 'event_invite', 'RSVP Update', 'event', '00000000-0000-0000-0000-0000000000e1'),                     -- RSVP update misuse → no push
 ('00000000-0000-0000-0000-0000000000b1', 'event_accepted', 'Du bist dabei! 🎉', 'event', '00000000-0000-0000-0000-0000000000e1'),              -- → push
 ('00000000-0000-0000-0000-0000000000b1', 'event_declined', 'Anfrage abgelehnt', 'event', '00000000-0000-0000-0000-0000000000e1'),             -- → push
 ('00000000-0000-0000-0000-0000000000b1', 'deal_nearby', '📍 Deal in deiner Nähe', 'venue', '00000000-0000-0000-0000-0000000000f1'),          -- → push
 ('00000000-0000-0000-0000-0000000000b1', 'new_follower', 'x', NULL, NULL);                                                                    -- other types → no push
DO $$ DECLARE n int; BEGIN
  SELECT count(*) INTO n FROM outbox_events WHERE event_type = 'personal_push';
  IF n <> 4 THEN RAISE EXCEPTION 'FAIL expected 4 personal pushes, got %', n; END IF;
  IF EXISTS (SELECT 1 FROM outbox_events o JOIN notifications x ON x.id = (o.payload->>'notification_id')::uuid WHERE x.title = 'RSVP Update' OR x.type = 'new_follower') THEN
    RAISE EXCEPTION 'FAIL pushed a non-personal notification'; END IF;
  RAISE NOTICE 'ok: invite, accepted, declined, deal_nearby queue a push; RSVP update + other types do not';
END $$;
