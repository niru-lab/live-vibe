-- Deals automatisieren (Stufe A, free for every venue): a deal can be marked "Automatisch an Follower in der Nähe senden".
-- When a guest who follows the venue opens the app within 500 m while the deal is running, they get one
-- in-app notification (bell list + banner). Foreground only: the position comes from the same opt-in,
-- foreground location ping as event presence and is never stored. No new location permission ("Immer") needed.
--
-- A notification is sent only if ALL apply:
--   guest follows the venue account · location consent on · notifications on (push master + event switch)
--   deal is live right now · venue is verified · guest old enough (18+ alcohol) · not blocked · not the venue's own team
--   guest hasn't activated this deal yet · max 1 per venue and nightlife night · max 3 per guest and night.

-- ── 1. Switch on the deal ─────────────────────────────────────────────────────────
ALTER TABLE public.venue_offers ADD COLUMN IF NOT EXISTS auto_nearby boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS venue_offers_auto_nearby_idx ON public.venue_offers (ends_at) WHERE auto_nearby;

-- ── 2. What was sent (dedupe per venue and night) ────────────────────────────────
CREATE TABLE IF NOT EXISTS public.deal_nearby_nudges (
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  venue_id uuid NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
  night date NOT NULL,
  offer_id uuid REFERENCES public.venue_offers(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, venue_id, night)
);
CREATE INDEX IF NOT EXISTS deal_nearby_nudges_night_idx ON public.deal_nearby_nudges (profile_id, night);
GRANT ALL ON public.deal_nearby_nudges TO service_role;
ALTER TABLE public.deal_nearby_nudges ENABLE ROW LEVEL SECURITY; -- RPC access only

ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'deal_nearby';

-- ── 3. Called by the app with the foreground position (same cadence as the presence ping) ──
-- Returns the deal that was announced (at most one per call, the nearest), so the app can show a banner.
CREATE OR REPLACE FUNCTION public.check_nearby_deals(_lat double precision, _lng double precision)
RETURNS TABLE(offer_id uuid, venue_id uuid, venue_name text, title text, display_text text, distance_m integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _pid uuid := public.current_profile_id();
  _night date := public.nightlife_night(now());
  _hit record;
BEGIN
  IF _pid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  IF _lat IS NULL OR _lng IS NULL OR _lat < -90 OR _lat > 90 OR _lng < -180 OR _lng > 180 THEN
    RAISE EXCEPTION 'invalid coordinates';
  END IF;

  -- Location consent (same gate as ping_event_presence).
  IF NOT EXISTS (SELECT 1 FROM public.privacy_settings ps WHERE ps.profile_id = _pid AND ps.location_enabled) THEN RETURN; END IF;
  -- Notifications switched off (no row = defaults = on).
  IF EXISTS (SELECT 1 FROM public.push_preferences pp WHERE pp.profile_id = _pid AND (NOT pp.enabled OR NOT pp.event_enabled)) THEN RETURN; END IF;
  -- At most 3 nearby notifications per guest and night.
  IF (SELECT count(*) FROM public.deal_nearby_nudges n WHERE n.profile_id = _pid AND n.night = _night) >= 3 THEN RETURN; END IF;

  SELECT o.id AS offer_id, v.id AS venue_id, v.name AS venue_name, o.title, o.display_text, d.dist
  INTO _hit
  FROM public.venue_offers o
  JOIN public.venues v ON v.id = o.venue_id
  CROSS JOIN LATERAL (
    SELECT (2 * 6371000 * asin(sqrt(
              power(sin(radians(v.latitude - _lat) / 2), 2)
            + cos(radians(_lat)) * cos(radians(v.latitude)) * power(sin(radians(v.longitude - _lng) / 2), 2))))::int AS dist
  ) d
  WHERE o.auto_nearby
    AND o.status IN ('scheduled', 'active')
    AND o.starts_at <= now() AND o.ends_at > now()
    AND v.latitude IS NOT NULL AND v.longitude IS NOT NULL
    AND v.owner_profile_id IS NOT NULL
    AND v.verification_status = 'approved'
    AND d.dist <= 500
    AND EXISTS (SELECT 1 FROM public.follows f WHERE f.follower_id = _pid AND f.following_id = v.owner_profile_id)
    AND public.can_view_event_age(o.min_age)
    AND NOT public.is_blocked(_pid, v.owner_profile_id)
    AND NOT public.can_scan_venue(v.id)
    AND NOT EXISTS (SELECT 1 FROM public.offer_activations a WHERE a.offer_id = o.id AND a.profile_id = _pid AND a.status IN ('active', 'redeemed'))
    AND NOT EXISTS (SELECT 1 FROM public.deal_nearby_nudges n WHERE n.profile_id = _pid AND n.venue_id = v.id AND n.night = _night)
    AND (o.max_activations IS NULL OR (SELECT count(*) FROM public.offer_activations a
                                       WHERE a.offer_id = o.id AND a.status IN ('active', 'redeemed')) < o.max_activations)
  ORDER BY d.dist ASC, o.ends_at ASC
  LIMIT 1;

  IF _hit.offer_id IS NULL THEN RETURN; END IF;

  INSERT INTO public.deal_nearby_nudges (profile_id, venue_id, night, offer_id)
  VALUES (_pid, _hit.venue_id, _night, _hit.offer_id)
  ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN; END IF; -- a parallel call already announced it

  INSERT INTO public.notifications (recipient_id, actor_id, type, ref_type, ref_id, title, body)
  VALUES (_pid, NULL, 'deal_nearby', 'venue', _hit.venue_id,
          '📍 Deal in deiner Nähe',
          _hit.venue_name || ': ' || coalesce(_hit.display_text || ' · ', '') || _hit.title);

  RETURN QUERY SELECT _hit.offer_id, _hit.venue_id, _hit.venue_name, _hit.title, _hit.display_text, _hit.dist;
END $$;

REVOKE ALL ON FUNCTION public.check_nearby_deals(double precision, double precision) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_nearby_deals(double precision, double precision) TO authenticated;
