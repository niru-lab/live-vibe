-- Party Persona (Pro only): market view over all eligible Feyrn users of the venue's city.
-- Combines age with genre/drink preferences, so results are coarsened: no counts, percentages in
-- 5 % steps, group size only as a floor of ten, every selection needs at least 10 people.
CREATE OR REPLACE FUNCTION public.business_persona_city_people(_city text)
RETURNS TABLE (id uuid, age_years integer, genres text[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id,
    COALESCE(CASE WHEN p.birthdate IS NOT NULL THEN EXTRACT(YEAR FROM age(current_date, p.birthdate))::integer END, p.age),
    CASE WHEN cardinality(p.music_genres) > 0 THEN p.music_genres ELSE COALESCE(up.genres, '{}'::text[]) END
  FROM public.profiles p
  LEFT JOIN public.user_preferences up ON up.user_id = p.user_id
  JOIN LATERAL (
    SELECT uc.granted FROM public.user_consents uc
    WHERE uc.user_id = p.user_id AND uc.consent_type = 'analytics'
    ORDER BY uc.created_at DESC, uc.granted ASC, uc.id DESC LIMIT 1
  ) consent ON consent.granted
  WHERE p.city = _city
    AND COALESCE(CASE WHEN p.birthdate IS NOT NULL THEN EXTRACT(YEAR FROM age(current_date, p.birthdate))::integer END, p.age) >= 18;
$$;
REVOKE EXECUTE ON FUNCTION public.business_persona_city_people(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.business_persona_city_people(text) TO service_role;

CREATE OR REPLACE FUNCTION public.business_persona_dimension(_people uuid[], _dimension text)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'label', r.value->>'label',
    'percent', (round((r.value->>'count')::numeric * 20 / cardinality(_people)) * 5)::integer
  ) ORDER BY r.ord), '[]'::jsonb)
  FROM jsonb_array_elements(public.business_audience_dimension(_people, '{}'::uuid[], _dimension, false)) WITH ORDINALITY AS r(value, ord)
  WHERE r.value->>'count' IS NOT NULL;
$$;
REVOKE EXECUTE ON FUNCTION public.business_persona_dimension(uuid[], text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.business_persona_dimension(uuid[], text) TO service_role;

CREATE OR REPLACE FUNCTION public.venue_business_persona(
  _venue_id uuid, _mode text, _age_min integer, _age_max integer, _genre text
)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_city text;
  v_genre text := NULLIF(btrim(COALESCE(_genre, '')), '');
  v_people uuid[] := '{}'::uuid[];
  v_total integer;
  v_genres jsonb := '[]'::jsonb;
  v_suggested jsonb;
  v_lo integer;
  v_hi integer;
  v_count integer;
  v_dimensions jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_venue_member(_venue_id) THEN
    RAISE EXCEPTION 'not allowed to view this venue persona' USING ERRCODE = '42501';
  END IF;
  IF public.venue_business_plan(_venue_id) <> 'pro' THEN
    RAISE EXCEPTION 'party persona requires Pro' USING ERRCODE = '42501';
  END IF;
  IF _mode IS NULL OR _mode NOT IN ('age', 'genre') THEN
    RAISE EXCEPTION 'invalid persona mode' USING ERRCODE = '22023';
  END IF;
  IF _mode = 'age' AND (_age_min IS NULL OR _age_max IS NULL OR _age_min < 18 OR _age_max > 99 OR _age_min > _age_max) THEN
    RAISE EXCEPTION 'invalid persona age range' USING ERRCODE = '22023';
  END IF;

  SELECT v.city INTO v_city FROM public.venues v WHERE v.id = _venue_id;

  IF v_city IS NOT NULL THEN
    SELECT COALESCE(jsonb_agg(s.genre ORDER BY s.people DESC, s.genre), '[]'::jsonb) INTO v_genres
    FROM (
      SELECT btrim(x.value) AS genre, count(DISTINCT cp.id) AS people
      FROM public.business_persona_city_people(v_city) cp
      CROSS JOIN LATERAL unnest(cp.genres) AS x(value)
      WHERE NULLIF(btrim(x.value), '') IS NOT NULL
      GROUP BY btrim(x.value)
      HAVING count(DISTINCT cp.id) >= 10
    ) s;

    SELECT COALESCE(array_agg(cp.id), '{}'::uuid[]) INTO v_people
    FROM public.business_persona_city_people(v_city) cp
    WHERE (_mode = 'age' AND cp.age_years BETWEEN _age_min AND _age_max)
       OR (_mode = 'genre' AND v_genre IS NOT NULL AND EXISTS (
            SELECT 1 FROM unnest(cp.genres) AS x(value) WHERE lower(btrim(x.value)) = lower(v_genre)
          ));
  END IF;

  v_total := cardinality(v_people);
  IF v_total < 10 THEN
    IF _mode = 'age' AND v_city IS NOT NULL THEN
      FOR v_step IN 1..25 LOOP
        v_lo := GREATEST(18, _age_min - v_step);
        v_hi := LEAST(99, _age_max + v_step);
        SELECT count(*) INTO v_count FROM public.business_persona_city_people(v_city) cp
        WHERE cp.age_years BETWEEN v_lo AND v_hi;
        IF v_count >= 10 THEN
          v_suggested := jsonb_build_object('min', v_lo, 'max', v_hi);
          EXIT;
        END IF;
      END LOOP;
    END IF;
    RETURN jsonb_build_object(
      'mode', _mode, 'city', v_city, 'available', false,
      'message', CASE
        WHEN _mode = 'genre' AND v_genre IS NULL THEN 'Wähle ein Genre'
        ELSE 'Noch zu wenige Personen für eine anonyme Party Persona'
      END,
      'total_floor', NULL,
      'age_min', CASE WHEN _mode = 'age' THEN _age_min END,
      'age_max', CASE WHEN _mode = 'age' THEN _age_max END,
      'genre', CASE WHEN _mode = 'genre' THEN v_genre END,
      'genres', v_genres, 'suggested', v_suggested, 'dimensions', '{}'::jsonb
    );
  END IF;

  v_dimensions := jsonb_build_object(
    'drinks', public.business_persona_dimension(v_people, 'drinks'),
    'days', public.business_persona_dimension(v_people, 'days'),
    'budget', public.business_persona_dimension(v_people, 'budget'),
    'venue_types', public.business_persona_dimension(v_people, 'venue_types')
  ) || CASE WHEN _mode = 'age'
    THEN jsonb_build_object('genres', public.business_persona_dimension(v_people, 'genres'))
    ELSE jsonb_build_object('age', public.business_persona_dimension(v_people, 'age'))
  END;

  RETURN jsonb_build_object(
    'mode', _mode, 'city', v_city, 'available', true,
    'total_floor', (v_total / 10) * 10,
    'age_min', CASE WHEN _mode = 'age' THEN _age_min END,
    'age_max', CASE WHEN _mode = 'age' THEN _age_max END,
    'genre', CASE WHEN _mode = 'genre' THEN v_genre END,
    'genres', v_genres, 'suggested', NULL, 'dimensions', v_dimensions
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.venue_business_persona(uuid, text, integer, integer, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.venue_business_persona(uuid, text, integer, integer, text) TO authenticated, service_role;

-- "Heute Abend live": tonight's counters for one venue, read on demand (no background job).
-- On-site presence follows the Discover rule: only from 3 people, last 30 minutes.
CREATE OR REPLACE FUNCTION public.venue_business_live(_venue_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_now timestamptz := now();
  v_night date := public.nightlife_night(v_now);
  v_start timestamptz := (v_night::timestamp + interval '6 hours') AT TIME ZONE 'Europe/Berlin';
  v_end timestamptz := v_start + interval '24 hours';
  v_owner uuid;
  v_events integer;
  v_going integer;
  v_redeemed integer;
  v_present integer;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_venue_member(_venue_id) THEN
    RAISE EXCEPTION 'not allowed to view this venue dashboard' USING ERRCODE = '42501';
  END IF;
  SELECT v.owner_profile_id INTO v_owner FROM public.venues v WHERE v.id = _venue_id;

  WITH ev AS (
    SELECT e.id FROM public.events e
    WHERE e.deleted_at IS NULL
      AND (e.venue_id = _venue_id OR (e.venue_id IS NULL AND e.creator_id = v_owner))
      AND e.starts_at < v_end AND COALESCE(e.ends_at, e.starts_at + interval '4 hours') >= v_start
  )
  SELECT
    (SELECT count(*) FROM ev),
    (SELECT count(DISTINCT x.profile_id) FROM (
      SELECT ea.user_id AS profile_id FROM public.event_attendees ea WHERE ea.event_id IN (SELECT id FROM ev) AND ea.status IN ('going', 'accepted')
      UNION
      SELECT ep.user_id FROM public.event_participants ep WHERE ep.event_id IN (SELECT id FROM ev) AND ep.status = 'accepted'
    ) x),
    (SELECT count(DISTINCT pr.profile_id) FROM public.event_presence pr
      WHERE pr.event_id IN (SELECT id FROM ev) AND pr.last_seen >= v_now - interval '30 minutes')
  INTO v_events, v_going, v_present;

  SELECT count(*) INTO v_redeemed FROM public.deal_scans ds
  WHERE ds.venue_id = _venue_id AND ds.result = 'ok' AND ds.created_at >= v_start AND ds.created_at < v_end;

  RETURN jsonb_build_object(
    'night', v_night, 'generated_at', v_now,
    'events_tonight', v_events, 'going', v_going, 'redeemed', v_redeemed,
    'on_site', CASE WHEN v_present >= 3 THEN v_present END
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.venue_business_live(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.venue_business_live(uuid) TO authenticated, service_role;

-- Audience membership is frozen at the start of the current nightlife day (06:00 Europe/Berlin),
-- so a number that jumps during the night cannot point to the guest who just arrived.
CREATE OR REPLACE FUNCTION public.venue_business_audience(_venue_id uuid, _segment text, _range text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan text;
  v_to timestamptz := (public.nightlife_night(now())::timestamp + interval '6 hours') AT TIME ZONE 'Europe/Berlin';
  v_from timestamptz;
  v_people uuid[] := '{}'::uuid[];
  v_city_people uuid[] := '{}'::uuid[];
  v_city text;
  v_total integer;
  v_city_total integer;
  v_dimensions jsonb := '{}'::jsonb;
  v_with_city boolean := false;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_venue_member(_venue_id) THEN
    RAISE EXCEPTION 'not allowed to view this venue audience' USING ERRCODE = '42501';
  END IF;
  v_plan := public.venue_business_plan(_venue_id);
  IF v_plan = 'free' THEN
    RAISE EXCEPTION 'audience analytics requires Prime or Pro' USING ERRCODE = '42501';
  END IF;
  IF _segment IS NULL OR _range IS NULL OR _segment NOT IN ('interested', 'guests') OR _range NOT IN ('7d', '90d', '12m') THEN
    RAISE EXCEPTION 'invalid audience selection' USING ERRCODE = '22023';
  END IF;
  IF (_range = '90d' AND v_plan = 'free') OR (_range = '12m' AND v_plan <> 'pro') THEN
    RAISE EXCEPTION 'audience range is not included in this plan' USING ERRCODE = '42501';
  END IF;
  v_from := CASE WHEN _range = '12m' THEN v_to - interval '12 months' WHEN _range = '90d' THEN v_to - interval '90 days' ELSE v_to - interval '7 days' END;

  SELECT v.city INTO v_city FROM public.venues v WHERE v.id = _venue_id;

  WITH v AS (
    SELECT owner_profile_id FROM public.venues WHERE id = _venue_id
  ),
  eligible AS (
    SELECT p.id, p.city
    FROM public.profiles p
    JOIN LATERAL (
      SELECT uc.granted
      FROM public.user_consents uc
      WHERE uc.user_id = p.user_id AND uc.consent_type = 'analytics'
      ORDER BY uc.created_at DESC, uc.granted ASC, uc.id DESC
      LIMIT 1
    ) consent ON consent.granted
    WHERE COALESCE(
      CASE WHEN p.birthdate IS NOT NULL THEN EXTRACT(YEAR FROM age(current_date, p.birthdate))::integer END,
      p.age
    ) >= 18
  ),
  ev AS (
    SELECT e.id FROM public.events e, v
    WHERE e.deleted_at IS NULL
      AND (e.venue_id = _venue_id OR (e.venue_id IS NULL AND e.creator_id = v.owner_profile_id))
  ),
  interested_people AS (
    SELECT f.follower_id AS profile_id, f.created_at AS at FROM public.follows f, v WHERE f.following_id = v.owner_profile_id
    UNION
    SELECT ps.subscriber_id, ps.created_at FROM public.profile_subscriptions ps, v WHERE ps.target_id = v.owner_profile_id
    UNION
    SELECT ea.user_id, ea.created_at FROM public.event_attendees ea WHERE ea.event_id IN (SELECT id FROM ev) AND ea.status IN ('going', 'accepted')
    UNION
    SELECT ep.user_id, ep.created_at FROM public.event_participants ep WHERE ep.event_id IN (SELECT id FROM ev) AND ep.status = 'accepted'
    UNION
    SELECT oa.profile_id, oa.activated_at FROM public.offer_activations oa JOIN public.venue_offers vo ON vo.id = oa.offer_id WHERE vo.venue_id = _venue_id
  ),
  guest_people AS (
    SELECT oa.profile_id, oa.redeemed_at AS at
    FROM public.offer_activations oa JOIN public.venue_offers vo ON vo.id = oa.offer_id
    WHERE vo.venue_id = _venue_id AND oa.status = 'redeemed' AND oa.redeemed_at IS NOT NULL
    UNION
    SELECT p.author_id, p.created_at FROM public.posts p
    WHERE (p.venue_id = _venue_id OR p.event_id IN (SELECT id FROM ev)) AND p.on_site_verified AND p.deleted_at IS NULL
    UNION
    SELECT ep.profile_id, ep.last_seen FROM public.event_presence ep WHERE ep.event_id IN (SELECT id FROM ev)
  ),
  selected AS (
    SELECT ip.profile_id FROM interested_people ip
    WHERE _segment = 'interested' AND ip.at >= v_from AND ip.at < v_to
    UNION
    SELECT gp.profile_id FROM guest_people gp
    WHERE _segment = 'guests' AND gp.at >= v_from AND gp.at < v_to
  )
  SELECT COALESCE(array_agg(DISTINCT e.id), '{}'::uuid[])
  INTO v_people
  FROM selected s JOIN eligible e ON e.id = s.profile_id;

  v_total := cardinality(v_people);
  IF v_total < 10 THEN
    RETURN jsonb_build_object(
      'segment', _segment, 'range', _range, 'total', NULL, 'display_total', '<10',
      'available', false, 'message', 'Noch zu wenige Gäste für eine anonyme Auswertung',
      'dimensions', '{}'::jsonb, 'city_total', NULL
    );
  END IF;

  IF v_plan = 'pro' AND v_city IS NOT NULL THEN
    WITH eligible AS (
      SELECT p.id
      FROM public.profiles p
      JOIN LATERAL (
        SELECT uc.granted FROM public.user_consents uc
        WHERE uc.user_id = p.user_id AND uc.consent_type = 'analytics'
        ORDER BY uc.created_at DESC, uc.granted ASC, uc.id DESC LIMIT 1
      ) consent ON consent.granted
      WHERE p.city = v_city
        AND COALESCE(CASE WHEN p.birthdate IS NOT NULL THEN EXTRACT(YEAR FROM age(current_date, p.birthdate))::integer END, p.age) >= 18
    )
    SELECT COALESCE(array_agg(id), '{}'::uuid[]) INTO v_city_people FROM eligible;
    v_city_total := cardinality(v_city_people);
    v_with_city := v_city_total >= 10;
  END IF;

  v_dimensions := jsonb_build_object(
    'age', public.business_audience_dimension(v_people, v_city_people, 'age', v_with_city),
    'genres', public.business_audience_dimension(v_people, v_city_people, 'genres', v_with_city),
    'cities', public.business_audience_dimension(v_people, v_city_people, 'cities', v_with_city)
  );

  IF v_plan = 'pro' THEN
    v_dimensions := v_dimensions || jsonb_build_object(
      'drinks', public.business_audience_dimension(v_people, v_city_people, 'drinks', v_with_city),
      'budget', public.business_audience_dimension(v_people, v_city_people, 'budget', v_with_city),
      'frequency', public.business_audience_dimension(v_people, v_city_people, 'frequency', v_with_city),
      'days', public.business_audience_dimension(v_people, v_city_people, 'days', v_with_city),
      'artists', public.business_audience_dimension(v_people, v_city_people, 'artists', v_with_city),
      'venue_types', public.business_audience_dimension(v_people, v_city_people, 'venue_types', v_with_city)
    );
  END IF;

  RETURN jsonb_build_object(
    'segment', _segment,
    'range', _range,
    'total', v_total,
    'available', true,
    'dimensions', v_dimensions,
    'city', v_city,
    'city_total', CASE WHEN v_with_city THEN v_city_total END,
    'city_comparison', v_with_city
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.venue_business_audience(uuid, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.venue_business_audience(uuid, text, text) TO authenticated, service_role;
