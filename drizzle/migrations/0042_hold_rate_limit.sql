-- Hold-to-redeem: rate limit like stamp_by_counter (max 10 'too_far' per user and 10 minutes),
-- so nobody can find a venue's exact position by trying coordinates.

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
  -- Against probing a venue's position with fake coordinates: max 10 "too far" per 10 min.
  IF (SELECT count(*) FROM public.stamp_scans s
      WHERE s.scanner_user_id = auth.uid() AND s.method = 'hold' AND s.result = 'too_far'
        AND s.created_at > now() - interval '10 minutes') >= 10 THEN
    RAISE EXCEPTION 'too_many_attempts';
  END IF;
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
  -- Against probing a venue's position with fake coordinates: max 10 "too far" per 10 min.
  IF (SELECT count(*) FROM public.deal_scans s
      WHERE s.scanner_user_id = auth.uid() AND s.method = 'hold' AND s.result = 'too_far'
        AND s.created_at > now() - interval '10 minutes') >= 10 THEN
    RAISE EXCEPTION 'too_many_attempts';
  END IF;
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

-- Grants unchanged (CREATE OR REPLACE keeps them); repeated for clarity.
REVOKE ALL ON FUNCTION public.redeem_stamp_reward_by_hold(uuid, double precision, double precision, double precision) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.redeem_stamp_reward_by_hold(uuid, double precision, double precision, double precision) TO authenticated;
REVOKE ALL ON FUNCTION public.redeem_deal_by_hold(uuid, double precision, double precision, double precision) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.redeem_deal_by_hold(uuid, double precision, double precision, double precision) TO authenticated;
