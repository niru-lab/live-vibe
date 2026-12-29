-- LOCAL ONLY (after stampCards.stub.sql + 0028 + dealAutoNearby.stub.sql + 0029 on the same empty Postgres; never on Supabase):
-- extra stand-ins for migration 0038.
\set ON_ERROR_STOP 1
DO $$ BEGIN IF to_regclass('public.__local_stamp_stub') IS NULL THEN RAISE EXCEPTION 'local-only stub: run it on the stub database only'; END IF; END $$;
ALTER TABLE public.offer_activations
  ADD COLUMN claim_token text, ADD COLUMN short_code text, ADD COLUMN activated_at timestamptz DEFAULT now(),
  ADD COLUMN redeemed_at timestamptz, ADD COLUMN redeemed_by uuid;
ALTER TABLE public.venue_offers ADD COLUMN offer_type text, ADD COLUMN category text, ADD COLUMN image_url text, ADD COLUMN conditions text, ADD COLUMN redemption_instruction text;
CREATE TABLE public.deal_scans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), venue_id uuid NOT NULL, offer_id uuid, activation_id uuid,
  scanned_by uuid, scanner_user_id uuid,
  result text NOT NULL CONSTRAINT deal_scans_result_check CHECK (result IN ('ok','already_redeemed','wrong_venue','expired','not_started','cancelled','not_found')),
  created_at timestamptz DEFAULT now());
CREATE TABLE public.event_attendees (event_id uuid, user_id uuid, status text);
CREATE TABLE public.outbox_events (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_type text, payload jsonb);
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated;
