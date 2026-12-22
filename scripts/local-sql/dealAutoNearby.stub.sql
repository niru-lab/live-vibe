-- LOCAL ONLY (run after stampCards.stub.sql on the same empty Postgres; never on Supabase): extra stand-ins for migration 0029.
\set ON_ERROR_STOP 1
DO $$ BEGIN IF to_regclass('public.__local_stamp_stub') IS NULL THEN RAISE EXCEPTION 'local-only stub: run it on the stub database only'; END IF; END $$;
\set ON_ERROR_STOP 1
ALTER TABLE public.venues ADD COLUMN latitude float8, ADD COLUMN longitude float8, ADD COLUMN verification_status text DEFAULT 'approved';
CREATE TABLE public.venue_offers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), venue_id uuid REFERENCES public.venues(id), title text, display_text text, status text DEFAULT 'active', starts_at timestamptz DEFAULT now()-interval '1 hour', ends_at timestamptz DEFAULT now()+interval '3 hours', min_age int, max_activations int);
CREATE TABLE public.offer_activations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), offer_id uuid, profile_id uuid, status text);
CREATE TABLE public.follows (follower_id uuid, following_id uuid);
CREATE TABLE public.privacy_settings (profile_id uuid PRIMARY KEY, location_enabled boolean);
CREATE TABLE public.push_preferences (profile_id uuid PRIMARY KEY, enabled boolean DEFAULT true, event_enabled boolean DEFAULT true);
CREATE TYPE public.notification_type AS ENUM ('follow');
CREATE TABLE public.notifications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), recipient_id uuid, actor_id uuid, type public.notification_type, ref_type text, ref_id uuid, title text, body text, created_at timestamptz DEFAULT now());
