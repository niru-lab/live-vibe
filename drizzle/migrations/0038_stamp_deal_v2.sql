-- Stempelkarte & Deals v2 (Konzept 29.12.2026, docs: claude/konzept-stempelkarte-deals-v2.md).
-- Goal: no staff scanner. Guests stamp themselves at a counter QR and redeem deals/rewards by press-and-hold
-- in front of the staff. The server enforces everything: location (≤ 150 m, consent on), 1 stamp per card
-- and day (06:00 switch), validity windows, contingents, age gates.
-- Backwards compatible: the old scanner RPCs (scan_stamp_code, redeem_deal) keep working until every guest
-- runs the new app build; nothing here changes their behaviour.

-- ── 1. Card options (public): validity + how many cards exist ──────────────────────
ALTER TABLE public.venue_stamp_cards
  ADD COLUMN IF NOT EXISTS ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS max_members integer CHECK (max_members IS NULL OR max_members BETWEEN 1 AND 100000);

-- Expired cards disappear from the public venue profile automatically.
DROP POLICY IF EXISTS "Active stamp cards are public" ON public.venue_stamp_cards;
CREATE POLICY "Active stamp cards are public" ON public.venue_stamp_cards FOR SELECT TO anon, authenticated
  USING (status = 'active' AND (ends_at IS NULL OR ends_at > now()) AND public.can_view_event_age(min_age));

-- ── 2. Private per-card settings (RPC-only): counter QR + member messages ─────────
CREATE TABLE IF NOT EXISTS public.stamp_card_private (
  card_id uuid PRIMARY KEY REFERENCES public.venue_stamp_cards(id) ON DELETE CASCADE,
  -- Counter QR = https://www.feyrn.de/s/<counter_token>, 't' + 32 hex (never collides with deal/stamp/reward codes).
  counter_token text NOT NULL UNIQUE,
  message_frequency text NOT NULL DEFAULT 'off' CHECK (message_frequency IN ('off', 'weekly_1', 'weekly_2')),
  message_days smallint[] NOT NULL DEFAULT '{}',          -- ISO weekdays 1 = Mo … 7 = So (Europe/Berlin)
  message_time time NOT NULL DEFAULT '18:00',
  message_text text CHECK (message_text IS NULL OR char_length(btrim(message_text)) BETWEEN 5 AND 140),
  last_message_on date,                                    -- Berlin date of the last send (max one per day)
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.stamp_card_private TO service_role;
ALTER TABLE public.stamp_card_private ENABLE ROW LEVEL SECURITY; -- RPC access only

CREATE OR REPLACE FUNCTION public.new_counter_token()
RETURNS text LANGUAGE sql VOLATILE AS $$ SELECT 't' || replace(gen_random_uuid()::text, '-', '') $$;

INSERT INTO public.stamp_card_private (card_id, counter_token)
SELECT c.id, public.new_counter_token() FROM public.venue_stamp_cards c
ON CONFLICT (card_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.ensure_stamp_card_private()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.stamp_card_private (card_id, counter_token) VALUES (NEW.id, public.new_counter_token())
  ON CONFLICT (card_id) DO NOTHING;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_ensure_stamp_card_private ON public.venue_stamp_cards;
CREATE TRIGGER trg_ensure_stamp_card_private AFTER INSERT ON public.venue_stamp_cards
  FOR EACH ROW EXECUTE FUNCTION public.ensure_stamp_card_private();

-- Guests can mute one venue's messages on their card.
ALTER TABLE public.stamp_card_members ADD COLUMN IF NOT EXISTS muted boolean NOT NULL DEFAULT false;

-- ── 3. Logs: how a stamp/redemption happened; new outcomes ────────────────────────
ALTER TABLE public.stamp_scans ALTER COLUMN venue_id DROP NOT NULL; -- unknown counter codes have no venue
ALTER TABLE public.stamp_scans ADD COLUMN IF NOT EXISTS method text NOT NULL DEFAULT 'staff'
  CHECK (method IN ('staff', 'counter', 'hold'));
ALTER TABLE public.stamp_scans DROP CONSTRAINT IF EXISTS stamp_scans_result_check;
ALTER TABLE public.stamp_scans ADD CONSTRAINT stamp_scans_result_check CHECK (result IN (
  'stamped', 'reward_earned', 'already_stamped', 'reward_redeemed', 'reward_already_redeemed',
  'card_paused', 'own_card', 'wrong_venue', 'not_found',
  'no_card', 'card_expired', 'too_far', 'location_off', 'venue_location_missing', 'reward_expired'));

ALTER TABLE public.deal_scans ADD COLUMN IF NOT EXISTS method text NOT NULL DEFAULT 'staff'
  CHECK (method IN ('staff', 'hold'));
ALTER TABLE public.deal_scans DROP CONSTRAINT IF EXISTS deal_scans_result_check;
ALTER TABLE public.deal_scans ADD CONSTRAINT deal_scans_result_check CHECK (result IN (
  'ok', 'already_redeemed', 'wrong_venue', 'expired', 'not_started', 'cancelled', 'not_found',
  'too_far', 'location_off', 'venue_location_missing'));

ALTER TABLE public.offer_activations ADD COLUMN IF NOT EXISTS expiry_reminded_at timestamptz;

-- ── 4. Helpers ────────────────────────────────────────────────────────────────────
-- Great-circle distance in metres.
CREATE OR REPLACE FUNCTION public.geo_distance_m(_lat1 double precision, _lng1 double precision,
                                                 _lat2 double precision, _lng2 double precision)
RETURNS integer LANGUAGE sql IMMUTABLE AS $$
  SELECT (2 * 6371000 * asin(sqrt(
            power(sin(radians(_lat2 - _lat1) / 2), 2)
          + cos(radians(_lat1)) * cos(radians(_lat2)) * power(sin(radians(_lng2 - _lng1) / 2), 2))))::int
$$;

-- On-site check shared by counter stamps and press-and-hold: consent on, coordinates valid, ≤ 150 m
-- (+ the phone's reported accuracy, capped at 100 m, because GPS indoors is imprecise).
-- Returns NULL when on site, otherwise the reason.
CREATE OR REPLACE FUNCTION public.on_site_problem(_pid uuid, _venue_id uuid, _lat double precision,
                                                  _lng double precision, _accuracy double precision)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _v record;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.privacy_settings ps WHERE ps.profile_id = _pid AND ps.location_enabled) THEN
    RETURN 'location_off';
  END IF;
  IF _lat IS NULL OR _lng IS NULL OR _lat < -90 OR _lat > 90 OR _lng < -180 OR _lng > 180 THEN RETURN 'location_off'; END IF;
  SELECT latitude, longitude INTO _v FROM public.venues WHERE id = _venue_id;
  IF _v.latitude IS NULL OR _v.longitude IS NULL THEN RETURN 'venue_location_missing'; END IF;
  IF public.geo_distance_m(_lat, _lng, _v.latitude, _v.longitude)
       > 150 + least(greatest(coalesce(_accuracy, 0), 0), 100) THEN
    RETURN 'too_far';
  END IF;
  RETURN NULL;
END $$;

-- Adds one stamp (caller has checked everything) and mints rewards for full cards. Returns the result.
CREATE OR REPLACE FUNCTION public.apply_stamp(_member_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _m public.stamp_card_members;
  _c public.venue_stamp_cards;
  _res text := 'stamped';
  _code text;
BEGIN
  SELECT * INTO _m FROM public.stamp_card_members WHERE id = _member_id FOR UPDATE;
  SELECT * INTO _c FROM public.venue_stamp_cards WHERE id = _m.card_id;
  _m.stamps := _m.stamps + 1;
  WHILE _m.stamps >= _c.stamps_required LOOP
    _m.stamps := _m.stamps - _c.stamps_required;
    LOOP
      _code := 'R' || public.random_code(6);
      EXIT WHEN NOT EXISTS (SELECT 1 FROM public.stamp_card_rewards x WHERE x.short_code = _code);
    END LOOP;
    INSERT INTO public.stamp_card_rewards (member_id, reward, qr_token, short_code)
    VALUES (_m.id, _c.reward, 'r' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), _code);
    _res := 'reward_earned';
  END LOOP;
  UPDATE public.stamp_card_members
  SET stamps = _m.stamps, last_stamp_night = public.nightlife_night(now()), last_stamp_at = now()
  WHERE id = _m.id;
  RETURN _res;
END $$;

-- An open reward stays redeemable 14 days after its card ended.
CREATE OR REPLACE FUNCTION public.stamp_reward_valid_until(_card_ends_at timestamptz)
RETURNS timestamptz LANGUAGE sql IMMUTABLE AS $$ SELECT _card_ends_at + interval '14 days' $$;

-- ── 5. Owner: options, messages, counter QR ──────────────────────────────────────
-- A live card that has expired no longer blocks a new one.
CREATE OR REPLACE FUNCTION public.save_stamp_card(_venue_id uuid, _reward text, _stamps_required integer, _category text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _id uuid; _ends timestamptz;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  IF NOT public.is_venue_owner(_venue_id) THEN RAISE EXCEPTION 'not allowed'; END IF;
  SELECT id, ends_at INTO _id, _ends FROM public.venue_stamp_cards
  WHERE venue_id = _venue_id AND status IN ('active', 'paused') FOR UPDATE;
  IF _id IS NOT NULL AND _ends IS NOT NULL AND _ends <= now() THEN
    UPDATE public.venue_stamp_cards SET status = 'archived' WHERE id = _id;
    _id := NULL;
  END IF;
  IF _id IS NULL THEN
    INSERT INTO public.venue_stamp_cards (venue_id, reward, stamps_required, category, created_by)
    VALUES (_venue_id, btrim(_reward), _stamps_required, coalesce(_category, 'drinks'), public.current_profile_id())
    RETURNING id INTO _id;
  ELSE
    UPDATE public.venue_stamp_cards
    SET reward = btrim(_reward), stamps_required = _stamps_required, category = coalesce(_category, 'drinks'),
        min_age = NULL
    WHERE id = _id;
  END IF;
  RETURN _id;
END $$;

CREATE OR REPLACE FUNCTION public.set_stamp_card_options(_card_id uuid, _ends_at timestamptz, _max_members integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _venue uuid;
BEGIN
  SELECT venue_id INTO _venue FROM public.venue_stamp_cards WHERE id = _card_id AND status <> 'archived';
  IF _venue IS NULL OR NOT public.is_venue_owner(_venue) THEN RAISE EXCEPTION 'not allowed'; END IF;
  IF _ends_at IS NOT NULL AND _ends_at <= now() THEN RAISE EXCEPTION 'ends_in_past'; END IF;
  IF _max_members IS NOT NULL AND (_max_members < 1 OR _max_members > 100000) THEN RAISE EXCEPTION 'invalid_max_members'; END IF;
  UPDATE public.venue_stamp_cards SET ends_at = _ends_at, max_members = _max_members WHERE id = _card_id;
END $$;

-- weekly_1 = exactly one weekday, weekly_2 = exactly two; send time 09:00–21:00 (never at night).
CREATE OR REPLACE FUNCTION public.set_stamp_card_messages(_card_id uuid, _frequency text, _days integer[],
                                                          _time time, _text text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _venue uuid;
  _clean smallint[];
BEGIN
  SELECT venue_id INTO _venue FROM public.venue_stamp_cards WHERE id = _card_id AND status <> 'archived';
  IF _venue IS NULL OR NOT public.is_venue_owner(_venue) THEN RAISE EXCEPTION 'not allowed'; END IF;
  IF _frequency NOT IN ('off', 'weekly_1', 'weekly_2') THEN RAISE EXCEPTION 'invalid_frequency'; END IF;
  SELECT coalesce(array_agg(DISTINCT d::smallint ORDER BY d::smallint), '{}') INTO _clean
  FROM unnest(coalesce(_days, '{}')) d WHERE d BETWEEN 1 AND 7;
  IF _frequency = 'weekly_1' AND cardinality(_clean) <> 1 THEN RAISE EXCEPTION 'pick_one_day'; END IF;
  IF _frequency = 'weekly_2' AND cardinality(_clean) <> 2 THEN RAISE EXCEPTION 'pick_two_days'; END IF;
  IF _frequency <> 'off' AND (_time IS NULL OR _time < '09:00' OR _time > '21:00') THEN RAISE EXCEPTION 'invalid_time'; END IF;
  IF _text IS NOT NULL AND btrim(_text) <> '' AND char_length(btrim(_text)) NOT BETWEEN 5 AND 140 THEN
    RAISE EXCEPTION 'invalid_text';
  END IF;
  UPDATE public.stamp_card_private
  SET message_frequency = _frequency,
      message_days = CASE WHEN _frequency = 'off' THEN '{}' ELSE _clean END,
      message_time = coalesce(_time, message_time),
      message_text = nullif(btrim(coalesce(_text, '')), ''),
      updated_at = now()
  WHERE card_id = _card_id;
END $$;

CREATE OR REPLACE FUNCTION public.rotate_stamp_counter_token(_card_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _venue uuid; _t text := public.new_counter_token();
BEGIN
  SELECT venue_id INTO _venue FROM public.venue_stamp_cards WHERE id = _card_id AND status <> 'archived';
  IF _venue IS NULL OR NOT public.is_venue_owner(_venue) THEN RAISE EXCEPTION 'not allowed'; END IF;
  UPDATE public.stamp_card_private SET counter_token = _t, updated_at = now() WHERE card_id = _card_id;
  RETURN _t;
END $$;

CREATE OR REPLACE FUNCTION public.owner_stamp_card_settings(_venue_id uuid)
RETURNS TABLE(
  card_id uuid, ends_at timestamptz, max_members integer, members integer, counter_token text,
  message_frequency text, message_days smallint[], message_time time, message_text text,
  venue_has_location boolean
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c.id, c.ends_at, c.max_members,
         (SELECT count(*)::int FROM public.stamp_card_members m WHERE m.card_id = c.id),
         p.counter_token, p.message_frequency, p.message_days, p.message_time, p.message_text,
         (v.latitude IS NOT NULL AND v.longitude IS NOT NULL)
  FROM public.venue_stamp_cards c
  JOIN public.stamp_card_private p ON p.card_id = c.id
  JOIN public.venues v ON v.id = c.venue_id
  WHERE c.venue_id = _venue_id AND c.status IN ('active', 'paused') AND public.is_venue_owner(_venue_id)
  LIMIT 1;
$$;

-- ── 6. Guest: activate (now also checks end date + max cards) ─────────────────────
CREATE OR REPLACE FUNCTION public.activate_stamp_card(_card_id uuid)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _pid uuid := public.current_profile_id();
  _c public.venue_stamp_cards;
  _owner uuid;
  _id uuid;
  _code text;
BEGIN
  IF _pid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  SELECT * INTO _c FROM public.venue_stamp_cards WHERE id = _card_id FOR UPDATE;
  IF _c.id IS NULL OR _c.status <> 'active' THEN RAISE EXCEPTION 'card_unavailable'; END IF;
  IF _c.ends_at IS NOT NULL AND _c.ends_at <= now() THEN RAISE EXCEPTION 'card_expired'; END IF;
  IF NOT public.can_view_event_age(_c.min_age) THEN RAISE EXCEPTION 'card_age_restricted'; END IF;
  IF public.can_scan_venue(_c.venue_id) THEN RAISE EXCEPTION 'card_own_venue'; END IF;
  SELECT owner_profile_id INTO _owner FROM public.venues WHERE id = _c.venue_id;
  IF _owner IS NOT NULL AND public.is_blocked(_pid, _owner) THEN RAISE EXCEPTION 'card_unavailable'; END IF;

  SELECT id INTO _id FROM public.stamp_card_members WHERE card_id = _card_id AND profile_id = _pid;
  IF _id IS NOT NULL THEN RETURN _id; END IF;

  IF _c.max_members IS NOT NULL
     AND (SELECT count(*) FROM public.stamp_card_members m WHERE m.card_id = _card_id) >= _c.max_members THEN
    RAISE EXCEPTION 'card_full';
  END IF;

  LOOP
    _code := 'S' || public.random_code(6);
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.stamp_card_members m WHERE m.short_code = _code);
  END LOOP;
  INSERT INTO public.stamp_card_members (card_id, profile_id, qr_token, short_code)
  VALUES (_card_id, _pid, 's' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), _code)
  ON CONFLICT (card_id, profile_id) DO NOTHING
  RETURNING id INTO _id;
  IF _id IS NULL THEN SELECT id INTO _id FROM public.stamp_card_members WHERE card_id = _card_id AND profile_id = _pid; END IF;
  RETURN _id;
END $$;

-- ── 7. Guest: my cards (expired cards vanish unless a reward is still redeemable) ─
DROP FUNCTION IF EXISTS public.my_stamp_cards();
CREATE FUNCTION public.my_stamp_cards()
RETURNS TABLE(
  member_id uuid, card_id uuid, venue_id uuid, venue_name text, venue_image_url text,
  reward text, category text, stamps integer, stamps_required integer, card_status text,
  qr_token text, short_code text, stamped_tonight boolean, last_stamp_at timestamptz,
  reward_id uuid, reward_text text, reward_qr_token text, reward_short_code text, reward_earned_at timestamptz,
  rewards_redeemed integer,
  ends_at timestamptz, muted boolean, reward_valid_until timestamptz, card_ended boolean
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT m.id, c.id, v.id, v.name, v.image_url,
         c.reward, c.category, m.stamps, c.stamps_required, c.status,
         m.qr_token, m.short_code,
         m.last_stamp_night IS NOT DISTINCT FROM public.nightlife_night(now()), m.last_stamp_at,
         r.id, r.reward, r.qr_token, r.short_code, r.earned_at,
         (SELECT count(*)::int FROM public.stamp_card_rewards x WHERE x.member_id = m.id AND x.status = 'redeemed'),
         c.ends_at, m.muted,
         CASE WHEN c.ends_at IS NULL THEN NULL ELSE public.stamp_reward_valid_until(c.ends_at) END,
         (c.status = 'archived' OR (c.ends_at IS NOT NULL AND c.ends_at <= now()))
  FROM public.stamp_card_members m
  JOIN public.venue_stamp_cards c ON c.id = m.card_id
  JOIN public.venues v ON v.id = c.venue_id
  LEFT JOIN LATERAL (
    SELECT * FROM public.stamp_card_rewards x WHERE x.member_id = m.id AND x.status = 'open'
      AND (c.ends_at IS NULL OR now() < public.stamp_reward_valid_until(c.ends_at))
    ORDER BY x.earned_at LIMIT 1
  ) r ON true
  WHERE m.profile_id = public.current_profile_id()
    AND (
      (c.status IN ('active', 'paused') AND (c.ends_at IS NULL OR c.ends_at > now()))
      OR r.id IS NOT NULL
    )
  ORDER BY (r.id IS NOT NULL) DESC, coalesce(m.last_stamp_at, m.created_at) DESC;
$$;

CREATE OR REPLACE FUNCTION public.set_stamp_card_muted(_member_id uuid, _muted boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.stamp_card_members SET muted = coalesce(_muted, false)
  WHERE id = _member_id AND profile_id = public.current_profile_id();
  IF NOT FOUND THEN RAISE EXCEPTION 'not allowed'; END IF;
END $$;

-- ── 8. Guest: stamp at the counter QR ─────────────────────────────────────────────
-- Card only via the venue profile: scanning without a card returns 'no_card' (+ venue) and stamps nothing.
CREATE OR REPLACE FUNCTION public.stamp_by_counter(_token text, _lat double precision, _lng double precision,
                                                   _accuracy double precision DEFAULT NULL)
RETURNS TABLE(
  result text, card_id uuid, venue_id uuid, venue_name text, reward text,
  stamps integer, stamps_required integer, open_rewards integer
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _pid uuid := public.current_profile_id();
  _norm text := lower(regexp_replace(coalesce(_token, ''), '^.*/s/', ''));
  _c public.venue_stamp_cards;
  _m public.stamp_card_members;
  _res text;
  _misses integer;
  _vname text;
BEGIN
  IF _pid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;

  SELECT count(*) INTO _misses FROM public.stamp_scans s
  WHERE s.scanner_user_id = auth.uid() AND s.method = 'counter'
    AND s.result IN ('not_found', 'too_far') AND s.created_at > now() - interval '10 minutes';
  IF _misses >= 10 THEN RAISE EXCEPTION 'too_many_attempts'; END IF;

  SELECT c.* INTO _c FROM public.stamp_card_private p
  JOIN public.venue_stamp_cards c ON c.id = p.card_id
  WHERE p.counter_token = _norm;

  IF _c.id IS NULL THEN
    _res := 'not_found';
  ELSE
    SELECT name INTO _vname FROM public.venues WHERE id = _c.venue_id;
    SELECT * INTO _m FROM public.stamp_card_members x WHERE x.card_id = _c.id AND x.profile_id = _pid;
    IF public.can_scan_venue(_c.venue_id) THEN _res := 'own_card';
    ELSIF _c.status = 'archived' OR (_c.ends_at IS NOT NULL AND _c.ends_at <= now()) THEN _res := 'card_expired';
    ELSIF _c.status <> 'active' THEN _res := 'card_paused';
    ELSIF _m.id IS NULL THEN _res := 'no_card';
    ELSE
      _res := public.on_site_problem(_pid, _c.venue_id, _lat, _lng, _accuracy);
      IF _res IS NULL THEN
        IF _m.last_stamp_night IS NOT DISTINCT FROM public.nightlife_night(now()) THEN
          _res := 'already_stamped';
        ELSE
          _res := public.apply_stamp(_m.id);
        END IF;
      END IF;
    END IF;
  END IF;

  INSERT INTO public.stamp_scans (venue_id, card_id, member_id, scanned_by, scanner_user_id, result, method)
  VALUES (_c.venue_id, _c.id, _m.id, _pid, auth.uid(), _res, 'counter');

  IF _res = 'not_found' THEN
    RETURN QUERY SELECT _res, NULL::uuid, NULL::uuid, NULL::text, NULL::text, NULL::int, NULL::int, NULL::int;
    RETURN;
  END IF;
  IF _m.id IS NOT NULL THEN SELECT * INTO _m FROM public.stamp_card_members WHERE id = _m.id; END IF;
  RETURN QUERY SELECT _res, _c.id, _c.venue_id, _vname, _c.reward, _m.stamps, _c.stamps_required,
    (SELECT count(*)::int FROM public.stamp_card_rewards x WHERE x.member_id = _m.id AND x.status = 'open');
END $$;

-- ── 9. Guest: redeem a stamp reward by press-and-hold in front of the staff ───────
CREATE OR REPLACE FUNCTION public.redeem_stamp_reward_by_hold(_reward_id uuid, _lat double precision,
                                                              _lng double precision, _accuracy double precision DEFAULT NULL)
RETURNS TABLE(result text, reward text, venue_name text, redeemed_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _pid uuid := public.current_profile_id();
  _r public.stamp_card_rewards;
  _m public.stamp_card_members;
  _c public.venue_stamp_cards;
  _res text;
  _vname text;
BEGIN
  IF _pid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  SELECT * INTO _r FROM public.stamp_card_rewards WHERE id = _reward_id FOR UPDATE;
  IF _r.id IS NOT NULL THEN
    SELECT * INTO _m FROM public.stamp_card_members WHERE id = _r.member_id;
  END IF;
  IF _r.id IS NULL OR _m.profile_id IS DISTINCT FROM _pid THEN RAISE EXCEPTION 'not_found'; END IF;
  SELECT * INTO _c FROM public.venue_stamp_cards WHERE id = _m.card_id;
  SELECT name INTO _vname FROM public.venues WHERE id = _c.venue_id;

  IF _r.status = 'redeemed' THEN _res := 'reward_already_redeemed';
  ELSIF _c.ends_at IS NOT NULL AND now() >= public.stamp_reward_valid_until(_c.ends_at) THEN _res := 'reward_expired';
  ELSE
    _res := public.on_site_problem(_pid, _c.venue_id, _lat, _lng, _accuracy);
    IF _res IS NULL THEN
      UPDATE public.stamp_card_rewards SET status = 'redeemed', redeemed_at = now(), redeemed_by = _pid
      WHERE id = _r.id AND status = 'open';
      _res := 'reward_redeemed';
      SELECT * INTO _r FROM public.stamp_card_rewards WHERE id = _r.id;
    END IF;
  END IF;

  INSERT INTO public.stamp_scans (venue_id, card_id, member_id, scanned_by, scanner_user_id, result, method)
  VALUES (_c.venue_id, _c.id, _m.id, _pid, auth.uid(), _res, 'hold');

  RETURN QUERY SELECT _res, _r.reward, _vname, _r.redeemed_at;
END $$;

-- ── 10. Guest: redeem a deal by press-and-hold ────────────────────────────────────
-- Sets the same status as the scanner (review invitation trigger keeps firing) and logs into deal_scans
-- (method 'hold') so the venue dashboard keeps counting redemptions.
CREATE OR REPLACE FUNCTION public.redeem_deal_by_hold(_activation_id uuid, _lat double precision,
                                                      _lng double precision, _accuracy double precision DEFAULT NULL)
RETURNS TABLE(result text, offer_title text, display_text text, venue_name text, redeemed_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _pid uuid := public.current_profile_id();
  _a public.offer_activations;
  _o public.venue_offers;
  _res text;
  _vname text;
BEGIN
  IF _pid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  SELECT * INTO _a FROM public.offer_activations WHERE id = _activation_id FOR UPDATE;
  IF _a.id IS NULL OR _a.profile_id IS DISTINCT FROM _pid THEN RAISE EXCEPTION 'not_found'; END IF;
  SELECT * INTO _o FROM public.venue_offers WHERE id = _a.offer_id;
  SELECT name INTO _vname FROM public.venues WHERE id = _o.venue_id;

  IF _a.status = 'redeemed' THEN _res := 'already_redeemed';
  ELSIF _a.status = 'cancelled' THEN _res := 'cancelled';
  ELSIF now() < _o.starts_at THEN _res := 'not_started';
  ELSIF now() >= _o.ends_at OR _o.status NOT IN ('scheduled', 'active') THEN _res := 'expired';
  ELSIF NOT public.can_view_event_age(_o.min_age) THEN _res := 'expired';
  ELSE
    _res := public.on_site_problem(_pid, _o.venue_id, _lat, _lng, _accuracy);
    IF _res IS NULL THEN
      UPDATE public.offer_activations SET status = 'redeemed', redeemed_at = now(), redeemed_by = _pid
      WHERE id = _a.id AND status = 'active';
      _res := 'ok';
      SELECT * INTO _a FROM public.offer_activations WHERE id = _a.id;
    END IF;
  END IF;

  INSERT INTO public.deal_scans (venue_id, offer_id, activation_id, scanned_by, scanner_user_id, result, method)
  VALUES (_o.venue_id, _o.id, _a.id, _pid, auth.uid(), _res, 'hold');

  RETURN QUERY SELECT _res, _o.title, _o.display_text, _vname, _a.redeemed_at;
END $$;

-- ── 11. Wallet: expired deals disappear automatically (redeemed ones stay 24 h) ───
CREATE OR REPLACE FUNCTION public.my_deal_wallet()
RETURNS TABLE(
  activation_id uuid, status text, claim_token text, short_code text, activated_at timestamptz, redeemed_at timestamptz,
  offer_id uuid, title text, display_text text, offer_type text, category text, image_url text, conditions text,
  redemption_instruction text, starts_at timestamptz, ends_at timestamptz,
  venue_id uuid, venue_name text, venue_image_url text
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT a.id, a.status, a.claim_token, a.short_code, a.activated_at, a.redeemed_at,
         o.id, o.title, o.display_text, o.offer_type, o.category, o.image_url, o.conditions,
         o.redemption_instruction, o.starts_at, o.ends_at,
         v.id, v.name, v.image_url
  FROM public.offer_activations a
  JOIN public.venue_offers o ON o.id = a.offer_id
  JOIN public.venues v ON v.id = o.venue_id
  WHERE a.profile_id = public.current_profile_id()
    AND (
      (a.status = 'active' AND o.ends_at > now() AND o.status IN ('scheduled', 'active'))
      OR (a.status = 'redeemed' AND a.redeemed_at > now() - interval '24 hours')
    )
  ORDER BY (a.status = 'active') DESC, o.ends_at ASC;
$$;

-- ── 12. Reminders: deal ends soon (no location needed) + card holder messages ─────
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'deal_expiring';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'stamp_message';

-- Every 15 min: claimed, unredeemed deals ending within 3 h get one reminder.
CREATE OR REPLACE FUNCTION public.queue_deal_expiry_reminders()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _n integer := 0; r record;
BEGIN
  FOR r IN
    SELECT a.id, a.profile_id, o.title, o.display_text, o.ends_at, v.id AS venue_id, v.name AS venue_name
    FROM public.offer_activations a
    JOIN public.venue_offers o ON o.id = a.offer_id
    JOIN public.venues v ON v.id = o.venue_id
    WHERE a.status = 'active' AND a.expiry_reminded_at IS NULL
      AND o.status IN ('scheduled', 'active')
      AND o.ends_at > now() AND o.ends_at <= now() + interval '3 hours'
      AND a.activated_at < now() - interval '30 minutes'
      AND (v.owner_profile_id IS NULL OR NOT public.is_blocked(a.profile_id, v.owner_profile_id))
    FOR UPDATE OF a SKIP LOCKED
  LOOP
    UPDATE public.offer_activations SET expiry_reminded_at = now() WHERE id = r.id;
    INSERT INTO public.notifications (recipient_id, actor_id, type, ref_type, ref_id, title, body)
    VALUES (r.profile_id, NULL, 'deal_expiring', 'venue', r.venue_id,
            '⏳ Dein Deal läuft bald ab',
            r.venue_name || ': ' || coalesce(r.display_text || ' · ', '') || r.title
              || ' – gültig bis ' || to_char(r.ends_at AT TIME ZONE 'Europe/Berlin', 'HH24:MI') || ' Uhr');
    _n := _n + 1;
  END LOOP;
  RETURN _n;
END $$;

-- Every 15 min: cards whose weekday + time has come send one message to every (unmuted) holder.
CREATE OR REPLACE FUNCTION public.queue_stamp_card_messages()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _local timestamp := now() AT TIME ZONE 'Europe/Berlin';
  _today date := (now() AT TIME ZONE 'Europe/Berlin')::date;
  _dow smallint := extract(isodow FROM (now() AT TIME ZONE 'Europe/Berlin'))::smallint;
  _n integer := 0;
  c record;
BEGIN
  FOR c IN
    SELECT p.card_id, p.message_text, v.id AS venue_id, v.name AS venue_name, v.owner_profile_id, k.reward, k.stamps_required
    FROM public.stamp_card_private p
    JOIN public.venue_stamp_cards k ON k.id = p.card_id
    JOIN public.venues v ON v.id = k.venue_id
    WHERE p.message_frequency <> 'off'
      AND _dow = ANY (p.message_days)
      AND _local::time >= p.message_time
      AND _local::time <= '22:00'
      AND p.last_message_on IS DISTINCT FROM _today
      AND k.status = 'active' AND (k.ends_at IS NULL OR k.ends_at > now())
    FOR UPDATE OF p SKIP LOCKED
  LOOP
    UPDATE public.stamp_card_private SET last_message_on = _today WHERE card_id = c.card_id;
    INSERT INTO public.notifications (recipient_id, actor_id, type, ref_type, ref_id, title, body)
    SELECT m.profile_id, c.owner_profile_id, 'stamp_message', 'venue', c.venue_id,
           '☕ ' || c.venue_name,
           coalesce(c.message_text,
                    'Komm vorbei – dein nächster Stempel wartet (' || m.stamps || '/' || c.stamps_required || ').')
    FROM public.stamp_card_members m
    WHERE m.card_id = c.card_id AND NOT m.muted
      AND (c.owner_profile_id IS NULL OR NOT public.is_blocked(m.profile_id, c.owner_profile_id));
    _n := _n + 1;
  END LOOP;
  RETURN _n;
END $$;

-- Personal pushes (0032) now also cover deal reminders and card holder messages.
CREATE OR REPLACE FUNCTION public.queue_personal_push()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.type::text NOT IN ('event_invite', 'event_accepted', 'event_declined', 'deal_nearby',
                            'deal_expiring', 'stamp_message') THEN
    RETURN NEW;
  END IF;
  IF NEW.type::text = 'event_invite' AND NOT EXISTS (
    SELECT 1 FROM public.event_attendees a
    WHERE a.event_id = NEW.ref_id AND a.user_id = NEW.recipient_id AND a.status = 'invited'
  ) THEN
    RETURN NEW;
  END IF;
  INSERT INTO public.outbox_events (event_type, payload)
  VALUES ('personal_push', jsonb_build_object('notification_id', NEW.id));
  RETURN NEW;
END $$;

DO $$
BEGIN
  BEGIN PERFORM cron.unschedule('deal-expiry-reminders'); EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN PERFORM cron.unschedule('stamp-card-messages'); EXCEPTION WHEN OTHERS THEN NULL; END;
  PERFORM cron.schedule('deal-expiry-reminders', '*/15 * * * *', 'SELECT public.queue_deal_expiry_reminders();');
  PERFORM cron.schedule('stamp-card-messages', '*/15 * * * *', 'SELECT public.queue_stamp_card_messages();');
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_cron not available, reminders not scheduled: %', SQLERRM;
END $$;

-- ── 13. Nearby: holders of a deal/card count like followers; claimed deals get "hier einlösbar" ─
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
  IF NOT EXISTS (SELECT 1 FROM public.privacy_settings ps WHERE ps.profile_id = _pid AND ps.location_enabled) THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM public.push_preferences pp WHERE pp.profile_id = _pid AND (NOT pp.enabled OR NOT pp.event_enabled)) THEN RETURN; END IF;
  IF (SELECT count(*) FROM public.deal_nearby_nudges n WHERE n.profile_id = _pid AND n.night = _night) >= 3 THEN RETURN; END IF;

  SELECT o.id AS offer_id, v.id AS venue_id, v.name AS venue_name, o.title, o.display_text,
         public.geo_distance_m(_lat, _lng, v.latitude, v.longitude) AS dist,
         EXISTS (SELECT 1 FROM public.offer_activations a
                 WHERE a.offer_id = o.id AND a.profile_id = _pid AND a.status = 'active') AS claimed
  INTO _hit
  FROM public.venue_offers o
  JOIN public.venues v ON v.id = o.venue_id
  WHERE o.status IN ('scheduled', 'active')
    AND o.starts_at <= now() AND o.ends_at > now()
    AND v.latitude IS NOT NULL AND v.longitude IS NOT NULL
    AND v.owner_profile_id IS NOT NULL
    AND v.verification_status = 'approved'
    AND public.geo_distance_m(_lat, _lng, v.latitude, v.longitude) <= 500
    AND public.can_view_event_age(o.min_age)
    AND NOT public.is_blocked(_pid, v.owner_profile_id)
    AND NOT public.can_scan_venue(v.id)
    AND NOT EXISTS (SELECT 1 FROM public.deal_nearby_nudges n WHERE n.profile_id = _pid AND n.venue_id = v.id AND n.night = _night)
    AND NOT EXISTS (SELECT 1 FROM public.offer_activations a WHERE a.offer_id = o.id AND a.profile_id = _pid AND a.status = 'redeemed')
    AND (
      -- a deal the guest already holds: always remind on site
      EXISTS (SELECT 1 FROM public.offer_activations a WHERE a.offer_id = o.id AND a.profile_id = _pid AND a.status = 'active')
      OR (
        -- a new deal: only auto_nearby deals, for followers or holders of a deal/card of this venue
        o.auto_nearby
        AND (o.max_activations IS NULL OR (SELECT count(*) FROM public.offer_activations a
                                           WHERE a.offer_id = o.id AND a.status IN ('active', 'redeemed')) < o.max_activations)
        AND (
          EXISTS (SELECT 1 FROM public.follows f WHERE f.follower_id = _pid AND f.following_id = v.owner_profile_id)
          OR EXISTS (SELECT 1 FROM public.offer_activations a JOIN public.venue_offers o2 ON o2.id = a.offer_id
                     WHERE o2.venue_id = v.id AND a.profile_id = _pid)
          OR EXISTS (SELECT 1 FROM public.stamp_card_members m JOIN public.venue_stamp_cards k ON k.id = m.card_id
                     WHERE k.venue_id = v.id AND m.profile_id = _pid)
        )
      )
    )
  ORDER BY claimed DESC, public.geo_distance_m(_lat, _lng, v.latitude, v.longitude) ASC, o.ends_at ASC
  LIMIT 1;

  IF _hit.offer_id IS NULL THEN RETURN; END IF;

  INSERT INTO public.deal_nearby_nudges (profile_id, venue_id, night, offer_id)
  VALUES (_pid, _hit.venue_id, _night, _hit.offer_id)
  ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN; END IF;

  INSERT INTO public.notifications (recipient_id, actor_id, type, ref_type, ref_id, title, body)
  VALUES (_pid, NULL, 'deal_nearby', 'venue', _hit.venue_id,
          CASE WHEN _hit.claimed THEN '📍 Dein Deal ist hier einlösbar' ELSE '📍 Deal in deiner Nähe' END,
          _hit.venue_name || ': ' || coalesce(_hit.display_text || ' · ', '') || _hit.title);

  RETURN QUERY SELECT _hit.offer_id, _hit.venue_id, _hit.venue_name, _hit.title, _hit.display_text, _hit.dist;
END $$;

-- ── Grants ────────────────────────────────────────────────────────────────────────
DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'public.save_stamp_card(uuid, text, integer, text)',
    'public.set_stamp_card_options(uuid, timestamptz, integer)',
    'public.set_stamp_card_messages(uuid, text, integer[], time, text)',
    'public.rotate_stamp_counter_token(uuid)',
    'public.owner_stamp_card_settings(uuid)',
    'public.activate_stamp_card(uuid)',
    'public.my_stamp_cards()',
    'public.set_stamp_card_muted(uuid, boolean)',
    'public.stamp_by_counter(text, double precision, double precision, double precision)',
    'public.redeem_stamp_reward_by_hold(uuid, double precision, double precision, double precision)',
    'public.redeem_deal_by_hold(uuid, double precision, double precision, double precision)',
    'public.my_deal_wallet()',
    'public.check_nearby_deals(double precision, double precision)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
  FOREACH f IN ARRAY ARRAY[
    'public.on_site_problem(uuid, uuid, double precision, double precision, double precision)',
    'public.apply_stamp(uuid)', 'public.queue_deal_expiry_reminders()', 'public.queue_stamp_card_messages()',
    'public.ensure_stamp_card_private()', 'public.queue_personal_push()', 'public.new_counter_token()'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
END $$;
