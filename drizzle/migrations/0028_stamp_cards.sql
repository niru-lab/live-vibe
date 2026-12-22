-- Stempelkarten (Basic, free for every venue).
-- A venue owner publishes one stamp card ("10 Stempel = 1 Drink gratis") in Feyrn for Business.
-- Guests activate it on the venue profile; it then lives in their profile. After a purchase the guest
-- flips the card, the QR code appears and the venue (owner, member or bar staff) scans it: +1 stamp,
-- at most one per card and nightlife night. A full card turns into a reward code that is scanned once.
-- Clients never write these tables; every change runs through the RPCs below.

-- ── 1. Cards (one active card per venue) ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.venue_stamp_cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id uuid NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
  reward text NOT NULL CHECK (char_length(btrim(reward)) BETWEEN 2 AND 60),
  stamps_required integer NOT NULL CHECK (stamps_required BETWEEN 3 AND 20),
  category text NOT NULL DEFAULT 'drinks' CHECK (category IN ('food', 'drinks', 'alcohol', 'entry', 'other')),
  min_age integer CHECK (min_age IS NULL OR min_age BETWEEN 16 AND 21),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'archived')),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS venue_stamp_cards_one_live ON public.venue_stamp_cards (venue_id)
  WHERE status IN ('active', 'paused');

-- Alcohol rewards are always 18+ (JuSchG), like alcohol deals — enforced here, not in the UI.
CREATE OR REPLACE FUNCTION public.enforce_stamp_card_age()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.category = 'alcohol' THEN NEW.min_age := greatest(coalesce(NEW.min_age, 18), 18); END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_enforce_stamp_card_age ON public.venue_stamp_cards;
CREATE TRIGGER trg_enforce_stamp_card_age BEFORE INSERT OR UPDATE ON public.venue_stamp_cards
  FOR EACH ROW EXECUTE FUNCTION public.enforce_stamp_card_age();

GRANT SELECT ON public.venue_stamp_cards TO anon, authenticated;
GRANT ALL ON public.venue_stamp_cards TO service_role;
ALTER TABLE public.venue_stamp_cards ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Active stamp cards are public" ON public.venue_stamp_cards;
CREATE POLICY "Active stamp cards are public" ON public.venue_stamp_cards FOR SELECT TO anon, authenticated
  USING (status = 'active' AND public.can_view_event_age(min_age));
DROP POLICY IF EXISTS "Owners see their stamp cards" ON public.venue_stamp_cards;
CREATE POLICY "Owners see their stamp cards" ON public.venue_stamp_cards FOR SELECT TO authenticated
  USING (public.is_venue_owner(venue_id));

-- ── 2. A guest's card (progress + QR code) ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.stamp_card_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  card_id uuid NOT NULL REFERENCES public.venue_stamp_cards(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  stamps integer NOT NULL DEFAULT 0 CHECK (stamps >= 0),
  -- QR = 'S' + 64 hex, backup code = 'S' + 6 characters (deal codes are 64 hex / 6 characters, so they never collide).
  qr_token text NOT NULL UNIQUE,
  short_code text NOT NULL UNIQUE,
  last_stamp_night date,
  last_stamp_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (card_id, profile_id)
);
CREATE INDEX IF NOT EXISTS stamp_card_members_profile_idx ON public.stamp_card_members (profile_id);
GRANT ALL ON public.stamp_card_members TO service_role;
ALTER TABLE public.stamp_card_members ENABLE ROW LEVEL SECURITY; -- RPC access only

-- ── 3. Rewards earned with a full card (one-time code) ────────────────────────────
CREATE TABLE IF NOT EXISTS public.stamp_card_rewards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES public.stamp_card_members(id) ON DELETE CASCADE,
  reward text NOT NULL,
  -- QR = 'R' + 64 hex, backup code = 'R' + 6 characters.
  qr_token text NOT NULL UNIQUE,
  short_code text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'redeemed')),
  earned_at timestamptz NOT NULL DEFAULT now(),
  redeemed_at timestamptz,
  redeemed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS stamp_card_rewards_member_idx ON public.stamp_card_rewards (member_id, status);
GRANT ALL ON public.stamp_card_rewards TO service_role;
ALTER TABLE public.stamp_card_rewards ENABLE ROW LEVEL SECURITY; -- RPC access only

-- ── 4. Scan log: every attempt, so owners can see who stamped when ────────────────
CREATE TABLE IF NOT EXISTS public.stamp_scans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id uuid NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
  card_id uuid REFERENCES public.venue_stamp_cards(id) ON DELETE SET NULL,
  member_id uuid REFERENCES public.stamp_card_members(id) ON DELETE SET NULL,
  scanned_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  scanner_user_id uuid,
  result text NOT NULL CHECK (result IN (
    'stamped', 'reward_earned', 'already_stamped', 'reward_redeemed', 'reward_already_redeemed',
    'card_paused', 'own_card', 'wrong_venue', 'not_found')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS stamp_scans_venue_idx ON public.stamp_scans (venue_id, created_at DESC);
CREATE INDEX IF NOT EXISTS stamp_scans_scanner_idx ON public.stamp_scans (scanner_user_id, created_at DESC);
GRANT ALL ON public.stamp_scans TO service_role;
ALTER TABLE public.stamp_scans ENABLE ROW LEVEL SECURITY; -- read only as totals via venue_stamp_card_stats

-- ── 5. Owner: publish / edit (the 3-click flow in Feyrn for Business) ────────────
-- Editing keeps every guest's stamps; a lower stamp count pays out at the guest's next stamp.
CREATE OR REPLACE FUNCTION public.save_stamp_card(_venue_id uuid, _reward text, _stamps_required integer, _category text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  IF NOT public.is_venue_owner(_venue_id) THEN RAISE EXCEPTION 'not allowed'; END IF;
  SELECT id INTO _id FROM public.venue_stamp_cards
  WHERE venue_id = _venue_id AND status IN ('active', 'paused') FOR UPDATE;
  IF _id IS NULL THEN
    INSERT INTO public.venue_stamp_cards (venue_id, reward, stamps_required, category, created_by)
    VALUES (_venue_id, btrim(_reward), _stamps_required, coalesce(_category, 'drinks'), public.current_profile_id())
    RETURNING id INTO _id;
  ELSE
    UPDATE public.venue_stamp_cards
    SET reward = btrim(_reward), stamps_required = _stamps_required, category = coalesce(_category, 'drinks'),
        -- category may change from alcohol to something else: recompute the age gate from scratch
        min_age = NULL
    WHERE id = _id;
  END IF;
  RETURN _id;
END $$;

-- paused = hidden from guests and no stamps; archived = ended (guests keep open rewards).
CREATE OR REPLACE FUNCTION public.set_stamp_card_status(_card_id uuid, _status text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _venue uuid;
BEGIN
  IF _status NOT IN ('active', 'paused', 'archived') THEN RAISE EXCEPTION 'invalid status'; END IF;
  SELECT venue_id INTO _venue FROM public.venue_stamp_cards WHERE id = _card_id AND status <> 'archived';
  IF _venue IS NULL OR NOT public.is_venue_owner(_venue) THEN RAISE EXCEPTION 'not allowed'; END IF;
  UPDATE public.venue_stamp_cards SET status = _status WHERE id = _card_id;
END $$;

-- ── 6. Guest: activate on the venue profile ───────────────────────────────────────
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
  SELECT * INTO _c FROM public.venue_stamp_cards WHERE id = _card_id;
  IF _c.id IS NULL OR _c.status <> 'active' THEN RAISE EXCEPTION 'card_unavailable'; END IF;
  IF NOT public.can_view_event_age(_c.min_age) THEN RAISE EXCEPTION 'card_age_restricted'; END IF;
  -- Owners, members and bar staff could stamp themselves — they never collect at their own venue.
  IF public.can_scan_venue(_c.venue_id) THEN RAISE EXCEPTION 'card_own_venue'; END IF;
  SELECT owner_profile_id INTO _owner FROM public.venues WHERE id = _c.venue_id;
  IF _owner IS NOT NULL AND public.is_blocked(_pid, _owner) THEN RAISE EXCEPTION 'card_unavailable'; END IF;

  SELECT id INTO _id FROM public.stamp_card_members WHERE card_id = _card_id AND profile_id = _pid;
  IF _id IS NOT NULL THEN RETURN _id; END IF;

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

-- ── 7. Guest: my cards (profile + wallet; cached on the device for offline QR) ────
CREATE OR REPLACE FUNCTION public.my_stamp_cards()
RETURNS TABLE(
  member_id uuid, card_id uuid, venue_id uuid, venue_name text, venue_image_url text,
  reward text, category text, stamps integer, stamps_required integer, card_status text,
  qr_token text, short_code text, stamped_tonight boolean, last_stamp_at timestamptz,
  reward_id uuid, reward_text text, reward_qr_token text, reward_short_code text, reward_earned_at timestamptz,
  rewards_redeemed integer
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT m.id, c.id, v.id, v.name, v.image_url,
         c.reward, c.category, m.stamps, c.stamps_required, c.status,
         m.qr_token, m.short_code,
         m.last_stamp_night IS NOT DISTINCT FROM public.nightlife_night(now()), m.last_stamp_at,
         r.id, r.reward, r.qr_token, r.short_code, r.earned_at,
         (SELECT count(*)::int FROM public.stamp_card_rewards x WHERE x.member_id = m.id AND x.status = 'redeemed')
  FROM public.stamp_card_members m
  JOIN public.venue_stamp_cards c ON c.id = m.card_id
  JOIN public.venues v ON v.id = c.venue_id
  LEFT JOIN LATERAL (
    SELECT * FROM public.stamp_card_rewards x WHERE x.member_id = m.id AND x.status = 'open'
    ORDER BY x.earned_at LIMIT 1
  ) r ON true
  WHERE m.profile_id = public.current_profile_id()
    -- archived cards stay visible only while a reward is still open
    AND (c.status IN ('active', 'paused') OR r.id IS NOT NULL)
  ORDER BY (r.id IS NOT NULL) DESC, coalesce(m.last_stamp_at, m.created_at) DESC;
$$;

-- ── 8. Scan at the bar: stamp ('S…') or redeem a reward ('R…') ────────────────────
CREATE OR REPLACE FUNCTION public.scan_stamp_code(_venue_id uuid, _code text)
RETURNS TABLE(
  result text, reward text, stamps integer, stamps_required integer, open_rewards integer,
  guest_username text, guest_display_name text, guest_avatar_url text, at timestamptz
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _scanner uuid := public.current_profile_id();
  _norm text := regexp_replace(coalesce(_code, ''), '[\s-]', '', 'g');
  _m public.stamp_card_members;
  _c public.venue_stamp_cards;
  _r public.stamp_card_rewards;
  _res text;
  _misses integer;
  _night date := public.nightlife_night(now());
  _code_r text;
  _open integer := 0;
  _at timestamptz;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  IF NOT public.can_scan_venue(_venue_id) THEN RAISE EXCEPTION 'not allowed to scan for this venue'; END IF;

  -- Brute-force guard on the short backup codes (foreign codes count too).
  SELECT count(*) INTO _misses FROM public.stamp_scans s
  WHERE s.scanner_user_id = auth.uid() AND s.result IN ('not_found', 'wrong_venue')
    AND s.created_at > now() - interval '10 minutes';
  IF _misses >= 20 THEN RAISE EXCEPTION 'too_many_attempts'; END IF;

  IF upper(left(_norm, 1)) = 'R' THEN
    -- Reward code
    SELECT * INTO _r FROM public.stamp_card_rewards x
    WHERE x.qr_token = lower(_norm) OR x.short_code = upper(_norm) FOR UPDATE;
    IF _r.id IS NOT NULL THEN
      SELECT * INTO _m FROM public.stamp_card_members WHERE id = _r.member_id;
      SELECT * INTO _c FROM public.venue_stamp_cards WHERE id = _m.card_id;
    END IF;
    IF _r.id IS NULL THEN _res := 'not_found';
    ELSIF _c.venue_id <> _venue_id THEN _res := 'wrong_venue';
    ELSIF _m.profile_id = _scanner THEN _res := 'own_card';
    ELSIF _r.status = 'redeemed' THEN _res := 'reward_already_redeemed'; _at := _r.redeemed_at;
    ELSE
      UPDATE public.stamp_card_rewards SET status = 'redeemed', redeemed_at = now(), redeemed_by = _scanner
      WHERE id = _r.id AND status = 'open';
      _res := 'reward_redeemed'; _at := now();
    END IF;
  ELSE
    -- Stamp code
    SELECT * INTO _m FROM public.stamp_card_members x
    WHERE x.qr_token = lower(_norm) OR x.short_code = upper(_norm) FOR UPDATE;
    IF _m.id IS NOT NULL THEN SELECT * INTO _c FROM public.venue_stamp_cards WHERE id = _m.card_id; END IF;
    IF _m.id IS NULL OR left(upper(_norm), 1) <> 'S' THEN _res := 'not_found';
    ELSIF _c.venue_id <> _venue_id THEN _res := 'wrong_venue';
    ELSIF _m.profile_id = _scanner OR public.can_scan_venue_as(_m.profile_id, _venue_id) THEN _res := 'own_card';
    ELSIF _c.status <> 'active' THEN _res := 'card_paused';
    ELSIF _m.last_stamp_night IS NOT DISTINCT FROM _night THEN _res := 'already_stamped'; _at := _m.last_stamp_at;
    ELSE
      _m.stamps := _m.stamps + 1;
      _res := 'stamped';
      -- Full card: pay out a reward code and carry the rest over to the next round.
      WHILE _m.stamps >= _c.stamps_required LOOP
        _m.stamps := _m.stamps - _c.stamps_required;
        LOOP
          _code_r := 'R' || public.random_code(6);
          EXIT WHEN NOT EXISTS (SELECT 1 FROM public.stamp_card_rewards x WHERE x.short_code = _code_r);
        END LOOP;
        INSERT INTO public.stamp_card_rewards (member_id, reward, qr_token, short_code)
        VALUES (_m.id, _c.reward, 'r' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), _code_r);
        _res := 'reward_earned';
      END LOOP;
      UPDATE public.stamp_card_members
      SET stamps = _m.stamps, last_stamp_night = _night, last_stamp_at = now()
      WHERE id = _m.id;
      _at := now();
    END IF;
  END IF;

  INSERT INTO public.stamp_scans (venue_id, card_id, member_id, scanned_by, scanner_user_id, result)
  VALUES (_venue_id,
          CASE WHEN _res IN ('not_found', 'wrong_venue') THEN NULL ELSE _c.id END,
          CASE WHEN _res IN ('not_found', 'wrong_venue') THEN NULL ELSE _m.id END,
          _scanner, auth.uid(), _res);

  -- A foreign or unknown code reveals nothing.
  IF _res IN ('not_found', 'wrong_venue') THEN
    RETURN QUERY SELECT _res, NULL::text, NULL::int, NULL::int, NULL::int, NULL::text, NULL::text, NULL::text, NULL::timestamptz;
    RETURN;
  END IF;

  SELECT count(*)::int INTO _open FROM public.stamp_card_rewards x WHERE x.member_id = _m.id AND x.status = 'open';
  RETURN QUERY
  SELECT _res, coalesce(_r.reward, _c.reward), _m.stamps, _c.stamps_required, _open,
         p.username, p.display_name, p.avatar_url, _at
  FROM public.profiles p WHERE p.id = _m.profile_id;
END $$;

-- Owner/member/bar staff check for another profile (used so staff can't collect at their own venue).
CREATE OR REPLACE FUNCTION public.can_scan_venue_as(_profile_id uuid, _venue_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.venues v WHERE v.id = _venue_id AND v.owner_profile_id = _profile_id)
      OR EXISTS (SELECT 1 FROM public.venue_members vm JOIN public.profiles p ON p.user_id = vm.user_id
                 WHERE vm.venue_id = _venue_id AND p.id = _profile_id)
      OR EXISTS (SELECT 1 FROM public.venue_staff s JOIN public.profiles p ON p.user_id = s.user_id
                 WHERE s.venue_id = _venue_id AND p.id = _profile_id);
$$;

-- ── 9. Owner: totals + who scanned when (abuse check) ─────────────────────────────
CREATE OR REPLACE FUNCTION public.venue_stamp_card_stats(_venue_id uuid)
RETURNS TABLE(
  members integer, stamps_7d integer, stamps_total integer, rewards_earned integer, rewards_redeemed integer,
  recent jsonb
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH c AS (SELECT id FROM public.venue_stamp_cards WHERE venue_id = _venue_id AND public.is_venue_owner(_venue_id))
  SELECT
    (SELECT count(*)::int FROM public.stamp_card_members m WHERE m.card_id IN (SELECT id FROM c)),
    (SELECT count(*)::int FROM public.stamp_scans s WHERE s.venue_id = _venue_id AND s.card_id IN (SELECT id FROM c)
       AND s.result IN ('stamped', 'reward_earned') AND s.created_at > now() - interval '7 days'),
    (SELECT count(*)::int FROM public.stamp_scans s WHERE s.venue_id = _venue_id AND s.card_id IN (SELECT id FROM c)
       AND s.result IN ('stamped', 'reward_earned')),
    (SELECT count(*)::int FROM public.stamp_card_rewards r JOIN public.stamp_card_members m ON m.id = r.member_id
       WHERE m.card_id IN (SELECT id FROM c)),
    (SELECT count(*)::int FROM public.stamp_card_rewards r JOIN public.stamp_card_members m ON m.id = r.member_id
       WHERE m.card_id IN (SELECT id FROM c) AND r.status = 'redeemed'),
    coalesce((
      SELECT jsonb_agg(jsonb_build_object('at', x.created_at, 'result', x.result, 'scanner', x.scanner) ORDER BY x.created_at DESC)
      FROM (
        SELECT s.created_at, s.result, coalesce(p.display_name, p.username, 'Unbekannt') AS scanner
        FROM public.stamp_scans s LEFT JOIN public.profiles p ON p.id = s.scanned_by
        WHERE s.venue_id = _venue_id AND s.card_id IN (SELECT id FROM c)
          AND s.result IN ('stamped', 'reward_earned', 'reward_redeemed')
        ORDER BY s.created_at DESC LIMIT 20
      ) x
    ), '[]'::jsonb)
  WHERE EXISTS (SELECT 1 FROM c) OR public.is_venue_owner(_venue_id);
$$;

-- ── Grants ────────────────────────────────────────────────────────────────────────
DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'public.save_stamp_card(uuid, text, integer, text)', 'public.set_stamp_card_status(uuid, text)',
    'public.activate_stamp_card(uuid)', 'public.my_stamp_cards()', 'public.scan_stamp_code(uuid, text)',
    'public.venue_stamp_card_stats(uuid)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.can_scan_venue_as(uuid, uuid) FROM PUBLIC, anon, authenticated;
