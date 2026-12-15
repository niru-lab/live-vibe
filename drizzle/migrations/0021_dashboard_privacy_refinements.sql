CREATE OR REPLACE FUNCTION public.business_profile_analytics_eligible(_profile_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((
    SELECT COALESCE(CASE WHEN p.birthdate IS NOT NULL THEN EXTRACT(YEAR FROM age(current_date, p.birthdate))::integer END, p.age) >= 18
      AND COALESCE((SELECT uc.granted FROM public.user_consents uc WHERE uc.user_id = p.user_id AND uc.consent_type = 'analytics'
        ORDER BY uc.created_at DESC, uc.granted ASC, uc.id DESC LIMIT 1), false)
    FROM public.profiles p WHERE p.id = _profile_id
  ), false);
$$;
REVOKE EXECUTE ON FUNCTION public.business_profile_analytics_eligible(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.business_profile_analytics_eligible(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.business_dashboard_counts(
  _venue_id uuid,
  _from timestamptz,
  _to timestamptz
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
WITH v AS (
  SELECT owner_profile_id FROM public.venues WHERE id = _venue_id
),
ev AS (
  SELECT e.id
  FROM public.events e, v
  WHERE e.deleted_at IS NULL
    AND (e.venue_id = _venue_id OR (e.venue_id IS NULL AND e.creator_id = v.owner_profile_id))
),
a AS (
  SELECT ae.*
  FROM public.analytics_events ae
  WHERE ae.created_at >= _from AND ae.created_at < _to
    AND (ae.venue_id = _venue_id OR ae.event_id IN (SELECT id FROM ev))
),
interest AS (
  SELECT f.created_at FROM public.follows f, v
  WHERE f.following_id = v.owner_profile_id AND f.created_at >= _from AND f.created_at < _to
  UNION ALL
  SELECT ps.created_at FROM public.profile_subscriptions ps, v
  WHERE ps.target_id = v.owner_profile_id AND ps.created_at >= _from AND ps.created_at < _to
  UNION ALL
  SELECT ea.created_at FROM public.event_attendees ea
  WHERE ea.event_id IN (SELECT id FROM ev) AND ea.status = 'interested'
    AND ea.created_at >= _from AND ea.created_at < _to
  UNION ALL
  SELECT ep.created_at FROM public.event_participants ep
  WHERE ep.event_id IN (SELECT id FROM ev) AND ep.status = 'interested'
    AND ep.created_at >= _from AND ep.created_at < _to
  UNION ALL
  SELECT a.created_at FROM a WHERE a.event_name IN ('share_clicked', 'offer_shared')
),
rsvp AS (
  SELECT ea.user_id AS profile_id, ea.created_at
  FROM public.event_attendees ea
  WHERE ea.event_id IN (SELECT id FROM ev) AND ea.status IN ('going', 'accepted')
    AND ea.created_at >= _from AND ea.created_at < _to
  UNION
  SELECT ep.user_id, ep.created_at
  FROM public.event_participants ep
  WHERE ep.event_id IN (SELECT id FROM ev) AND ep.status = 'accepted'
    AND ep.created_at >= _from AND ep.created_at < _to
),
onsite AS (
  SELECT ep.profile_id, ep.last_seen AS at
  FROM public.event_presence ep
  WHERE ep.event_id IN (SELECT id FROM ev) AND ep.last_seen >= _from AND ep.last_seen < _to
  UNION
  SELECT p.author_id, p.created_at
  FROM public.posts p
  WHERE (p.venue_id = _venue_id OR p.event_id IN (SELECT id FROM ev)) AND p.on_site_verified AND p.deleted_at IS NULL
    AND p.created_at >= _from AND p.created_at < _to
)
SELECT jsonb_build_object(
  'views', (SELECT count(*) FROM a WHERE a.event_name IN (
    'event_detail_viewed', 'event_marker_opened', 'venue_marker_opened',
    'venue_profile_viewed', 'venue_profile_opened_from_map',
    'event_detail_opened_from_map', 'offer_impression', 'offer_opened'
  )),
  'interest', (SELECT count(*) FROM interest),
  'going', (SELECT count(DISTINCT profile_id) FROM rsvp),
  'guests', (SELECT count(DISTINCT profile_id) FROM onsite),
  'redeemed', (
    SELECT count(*)
    FROM public.offer_activations oa
    JOIN public.venue_offers vo ON vo.id = oa.offer_id
    WHERE vo.venue_id = _venue_id AND oa.status = 'redeemed'
      AND oa.redeemed_at >= _from AND oa.redeemed_at < _to
  ),
  'reviews', (
    SELECT count(*) FROM public.venue_reviews vr
    WHERE vr.venue_id = _venue_id AND vr.status = 'visible'
      AND vr.created_at >= _from AND vr.created_at < _to
  )
);
$$;

REVOKE EXECUTE ON FUNCTION public.business_dashboard_counts(uuid, timestamptz, timestamptz) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.business_dashboard_counts(uuid, timestamptz, timestamptz) TO service_role;

CREATE OR REPLACE FUNCTION public.business_audience_dimension(
  _people uuid[],
  _city_people uuid[],
  _dimension text,
  _with_city boolean
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
WITH profile_ages AS (
  SELECT p.id, p.user_id, p.city, p.music_genres, p.favorite_drink, p.favorite_artist,
    COALESCE(
      CASE WHEN p.birthdate IS NOT NULL THEN EXTRACT(YEAR FROM age(current_date, p.birthdate))::integer END,
      p.age
    ) AS age_years
  FROM public.profiles p
),
venue_values AS (
  SELECT pa.id, NULLIF(btrim(x.value), '') AS value
  FROM profile_ages pa
  LEFT JOIN public.user_preferences up ON up.user_id = pa.user_id
  CROSS JOIN LATERAL unnest(
    CASE _dimension
      WHEN 'genres' THEN CASE WHEN cardinality(pa.music_genres) > 0 THEN pa.music_genres ELSE COALESCE(up.genres, '{}'::text[]) END
      WHEN 'days' THEN COALESCE(up.preferred_days, '{}'::text[])
      WHEN 'venue_types' THEN COALESCE(up.venue_types, '{}'::text[])
      ELSE '{}'::text[]
    END
  ) AS x(value)
  WHERE pa.id = ANY(_people) AND _dimension IN ('genres', 'days', 'venue_types')
  UNION ALL
  SELECT pa.id, NULLIF(btrim(
    CASE _dimension
      WHEN 'age' THEN CASE
        WHEN pa.age_years BETWEEN 18 AND 20 THEN '18–20'
        WHEN pa.age_years BETWEEN 21 AND 24 THEN '21–24'
        WHEN pa.age_years BETWEEN 25 AND 29 THEN '25–29'
        WHEN pa.age_years >= 30 THEN '30+'
      END
      WHEN 'drinks' THEN pa.favorite_drink
      WHEN 'artists' THEN pa.favorite_artist
      WHEN 'budget' THEN up.budget_range
      WHEN 'frequency' THEN up.frequency
      WHEN 'cities' THEN pa.city
    END
  ), '')
  FROM profile_ages pa
  LEFT JOIN public.user_preferences up ON up.user_id = pa.user_id
  WHERE pa.id = ANY(_people) AND _dimension IN ('age', 'drinks', 'artists', 'budget', 'frequency', 'cities')
),
city_values AS (
  SELECT pa.id, NULLIF(btrim(x.value), '') AS value
  FROM profile_ages pa
  LEFT JOIN public.user_preferences up ON up.user_id = pa.user_id
  CROSS JOIN LATERAL unnest(
    CASE _dimension
      WHEN 'genres' THEN CASE WHEN cardinality(pa.music_genres) > 0 THEN pa.music_genres ELSE COALESCE(up.genres, '{}'::text[]) END
      WHEN 'days' THEN COALESCE(up.preferred_days, '{}'::text[])
      WHEN 'venue_types' THEN COALESCE(up.venue_types, '{}'::text[])
      ELSE '{}'::text[]
    END
  ) AS x(value)
  WHERE _with_city AND pa.id = ANY(_city_people) AND _dimension IN ('genres', 'days', 'venue_types')
  UNION ALL
  SELECT pa.id, NULLIF(btrim(
    CASE _dimension
      WHEN 'age' THEN CASE
        WHEN pa.age_years BETWEEN 18 AND 20 THEN '18–20'
        WHEN pa.age_years BETWEEN 21 AND 24 THEN '21–24'
        WHEN pa.age_years BETWEEN 25 AND 29 THEN '25–29'
        WHEN pa.age_years >= 30 THEN '30+'
      END
      WHEN 'drinks' THEN pa.favorite_drink
      WHEN 'artists' THEN pa.favorite_artist
      WHEN 'budget' THEN up.budget_range
      WHEN 'frequency' THEN up.frequency
      WHEN 'cities' THEN pa.city
    END
  ), '')
  FROM profile_ages pa
  LEFT JOIN public.user_preferences up ON up.user_id = pa.user_id
  WHERE _with_city AND pa.id = ANY(_city_people) AND _dimension IN ('age', 'drinks', 'artists', 'budget', 'frequency', 'cities')
),
venue_counts AS (
  SELECT value, count(DISTINCT id)::integer AS people_count
  FROM venue_values WHERE value IS NOT NULL GROUP BY value
),
city_counts AS (
  SELECT value, count(DISTINCT id)::integer AS people_count
  FROM city_values WHERE value IS NOT NULL GROUP BY value
),
joined AS (
  SELECT v.value, v.people_count, COALESCE(c.people_count, 0)::integer AS city_count
  FROM venue_counts v
  LEFT JOIN city_counts c ON c.value = v.value
),
classified AS (
  SELECT value, CASE
    WHEN people_count < 10 OR (_with_city AND city_count < 10) THEN 'Sonstige'
    ELSE value
  END AS label
  FROM joined
),
venue_grouped AS (
  SELECT c.label, count(DISTINCT vv.id)::integer AS people_count
  FROM venue_values vv JOIN classified c ON c.value = vv.value
  GROUP BY c.label
),
city_grouped AS (
  SELECT c.label, count(DISTINCT cv.id)::integer AS city_count
  FROM city_values cv JOIN classified c ON c.value = cv.value
  GROUP BY c.label
),
grouped AS (
  SELECT vg.label, vg.people_count, COALESCE(cg.city_count, 0)::integer AS city_count
  FROM venue_grouped vg LEFT JOIN city_grouped cg ON cg.label = vg.label
),
bounded AS (
  SELECT *, count(*) OVER () AS bucket_count
  FROM grouped
  ORDER BY people_count DESC, label
  LIMIT CASE WHEN _dimension IN ('genres', 'drinks', 'venue_types') THEN 8 WHEN _dimension = 'artists' THEN 5 ELSE 20 END
)
SELECT CASE
  WHEN cardinality(_people) < 10 OR count(*) = 0 OR max(bucket_count) = 1 THEN '[]'::jsonb
  ELSE jsonb_agg(
    jsonb_build_object(
      'label', label,
      'count', CASE WHEN people_count >= 10 THEN people_count END,
      'display_count', CASE WHEN people_count >= 10 THEN people_count::text ELSE '<10' END,
      'percent', CASE WHEN people_count >= 10 AND cardinality(_people) > 0 THEN round(people_count * 100.0 / cardinality(_people))::integer END,
      'city_count', CASE WHEN _with_city AND city_count >= 10 THEN city_count END,
      'city_percent', CASE WHEN _with_city AND city_count >= 10 AND cardinality(_city_people) > 0 THEN round(city_count * 100.0 / cardinality(_city_people))::integer END
    ) ORDER BY people_count DESC, label
  )
END
FROM bounded;
$$;

REVOKE EXECUTE ON FUNCTION public.business_audience_dimension(uuid[], uuid[], text, boolean) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.business_audience_dimension(uuid[], uuid[], text, boolean) TO service_role;

CREATE OR REPLACE FUNCTION public.venue_business_dashboard(_venue_id uuid, _range text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan text;
  v_to timestamptz := now();
  v_from timestamptz;
  v_previous_from timestamptz;
  v_days integer;
  v_current jsonb;
  v_previous jsonb;
  v_timeline jsonb := '[]'::jsonb;
  v_heatmap jsonb := '[]'::jsonb;
  v_deals jsonb := '[]'::jsonb;
  v_redemption_hours jsonb := '[]'::jsonb;
  v_reviews jsonb;
  v_events jsonb := '[]'::jsonb;
  v_returning jsonb := jsonb_build_object('available', false, 'total', 0, 'returning', 0, 'percent', NULL);
  v_ads jsonb := jsonb_build_object('tracking_available', false, 'items', '[]'::jsonb);
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_venue_member(_venue_id) THEN
    RAISE EXCEPTION 'not allowed to view this venue dashboard' USING ERRCODE = '42501';
  END IF;

  v_plan := public.venue_business_plan(_venue_id);
  IF _range IS NULL OR _range NOT IN ('7d', '90d', '12m') THEN
    RAISE EXCEPTION 'invalid dashboard range' USING ERRCODE = '22023';
  END IF;
  IF (_range = '90d' AND v_plan = 'free') OR (_range = '12m' AND v_plan <> 'pro') THEN
    RAISE EXCEPTION 'dashboard range is not included in this plan' USING ERRCODE = '42501';
  END IF;

  v_days := CASE _range WHEN '7d' THEN 7 WHEN '90d' THEN 90 ELSE 365 END;
  v_from := CASE WHEN _range = '12m' THEN v_to - interval '12 months' ELSE v_to - make_interval(days => v_days) END;
  v_previous_from := v_from - (v_to - v_from);
  v_current := public.business_dashboard_counts(_venue_id, v_from, v_to);
  v_previous := public.business_dashboard_counts(_venue_id, v_previous_from, v_from);

  IF v_plan IN ('prime', 'pro') THEN
    WITH days AS (
      SELECT generate_series(
        (v_from AT TIME ZONE 'Europe/Berlin')::date,
        (v_to AT TIME ZONE 'Europe/Berlin')::date,
        interval '1 day'
      )::date AS day
    ),
    v AS (
      SELECT owner_profile_id FROM public.venues WHERE id = _venue_id
    ),
    ev AS (
      SELECT e.id FROM public.events e, v
      WHERE e.deleted_at IS NULL
        AND (e.venue_id = _venue_id OR (e.venue_id IS NULL AND e.creator_id = v.owner_profile_id))
    ),
    metrics AS (
      SELECT d.day,
        (SELECT count(*) FROM public.analytics_events ae
          WHERE (ae.venue_id = _venue_id OR ae.event_id IN (SELECT id FROM ev))
            AND ae.event_name IN ('event_detail_viewed', 'event_marker_opened', 'venue_marker_opened', 'venue_profile_viewed', 'venue_profile_opened_from_map', 'event_detail_opened_from_map', 'offer_impression', 'offer_opened')
            AND ae.created_at >= v_from AND ae.created_at < v_to
            AND (ae.created_at AT TIME ZONE 'Europe/Berlin')::date = d.day) AS views,
        (SELECT count(DISTINCT x.profile_id) FROM (
          SELECT ea.user_id AS profile_id, ea.created_at AS at FROM public.event_attendees ea
          WHERE ea.event_id IN (SELECT id FROM ev) AND ea.status IN ('going', 'accepted')
          UNION
          SELECT ep.user_id, ep.created_at FROM public.event_participants ep
          WHERE ep.event_id IN (SELECT id FROM ev) AND ep.status = 'accepted'
        ) x WHERE x.at >= v_from AND x.at < v_to AND (x.at AT TIME ZONE 'Europe/Berlin')::date = d.day) AS going,
        (SELECT count(DISTINCT x.profile_id) FROM (
          SELECT ep.profile_id, ep.last_seen AS at FROM public.event_presence ep WHERE ep.event_id IN (SELECT id FROM ev)
          UNION
          SELECT p.author_id, p.created_at FROM public.posts p
          WHERE (p.venue_id = _venue_id OR p.event_id IN (SELECT id FROM ev)) AND p.on_site_verified AND p.deleted_at IS NULL
        ) x WHERE x.at >= v_from AND x.at < v_to AND (x.at AT TIME ZONE 'Europe/Berlin')::date = d.day) AS guests
      FROM days d
    )
    SELECT jsonb_agg(jsonb_build_object('date', day, 'views', views, 'going', going, 'guests', guests) ORDER BY day)
    INTO v_timeline FROM metrics;

    WITH v AS (SELECT owner_profile_id FROM public.venues WHERE id = _venue_id),
    ev AS (
      SELECT e.id FROM public.events e, v
      WHERE e.deleted_at IS NULL AND (e.venue_id = _venue_id OR (e.venue_id IS NULL AND e.creator_id = v.owner_profile_id))
    ),
    raw AS (
      SELECT 'views'::text AS kind, ae.created_at AS at
      FROM public.analytics_events ae
      WHERE ae.created_at >= v_from AND ae.created_at < v_to
        AND (ae.venue_id = _venue_id OR ae.event_id IN (SELECT id FROM ev))
        AND ae.event_name IN ('event_detail_viewed', 'event_marker_opened', 'venue_marker_opened', 'venue_profile_viewed', 'venue_profile_opened_from_map', 'event_detail_opened_from_map', 'offer_impression', 'offer_opened')
      UNION ALL
      SELECT 'guests', ep.last_seen FROM public.event_presence ep
      WHERE ep.event_id IN (SELECT id FROM ev) AND ep.last_seen >= v_from AND ep.last_seen < v_to
      UNION ALL
      SELECT 'guests', p.created_at FROM public.posts p
      WHERE (p.venue_id = _venue_id OR p.event_id IN (SELECT id FROM ev)) AND p.on_site_verified AND p.deleted_at IS NULL
        AND p.created_at >= v_from AND p.created_at < v_to
    ),
    cells AS (
      SELECT kind,
        (EXTRACT(ISODOW FROM at AT TIME ZONE 'Europe/Berlin')::integer - 1) AS weekday,
        EXTRACT(HOUR FROM at AT TIME ZONE 'Europe/Berlin')::integer AS hour,
        count(*)::integer AS value
      FROM raw GROUP BY kind, weekday, hour
    )
    SELECT COALESCE(jsonb_agg(jsonb_build_object('kind', kind, 'weekday', weekday, 'hour', hour, 'value', value)), '[]'::jsonb)
    INTO v_heatmap FROM cells;

    WITH activation_counts AS (
      SELECT oa.offer_id, count(*)::integer AS value
      FROM public.offer_activations oa
      JOIN public.venue_offers vo ON vo.id = oa.offer_id
      WHERE vo.venue_id = _venue_id AND oa.activated_at >= v_from AND oa.activated_at < v_to
      GROUP BY oa.offer_id
    ),
    redemption_counts AS (
      SELECT ds.offer_id, count(*)::integer AS value
      FROM public.deal_scans ds
      WHERE ds.venue_id = _venue_id AND ds.result = 'ok' AND ds.created_at >= v_from AND ds.created_at < v_to
      GROUP BY ds.offer_id
    ),
    rows AS (
      SELECT vo.id, vo.title,
        COALESCE(ac.value, 0) AS activations,
        COALESCE(rc.value, 0) AS redemptions
      FROM public.venue_offers vo
      LEFT JOIN activation_counts ac ON ac.offer_id = vo.id
      LEFT JOIN redemption_counts rc ON rc.offer_id = vo.id
      WHERE vo.venue_id = _venue_id
      ORDER BY activations DESC, redemptions DESC, vo.created_at DESC
      LIMIT 20
    )
    SELECT COALESCE(jsonb_agg(jsonb_build_object('offer_id', id, 'title', title, 'activations', activations, 'redemptions', redemptions)), '[]'::jsonb)
    INTO v_deals FROM rows;

    SELECT COALESCE(jsonb_agg(jsonb_build_object('hour', hour, 'value', value) ORDER BY hour), '[]'::jsonb)
    INTO v_redemption_hours
    FROM (
      SELECT EXTRACT(HOUR FROM ds.created_at AT TIME ZONE 'Europe/Berlin')::integer AS hour, count(*)::integer AS value
      FROM public.deal_scans ds
      WHERE ds.venue_id = _venue_id AND ds.result = 'ok' AND ds.created_at >= v_from AND ds.created_at < v_to
      GROUP BY hour
    ) h;

    WITH event_rows AS (
      SELECT e.id, e.name, e.starts_at
      FROM public.events e
      JOIN public.venues v ON v.id = _venue_id
      WHERE e.deleted_at IS NULL
        AND (e.venue_id = _venue_id OR (e.venue_id IS NULL AND e.creator_id = v.owner_profile_id))
        AND e.starts_at < v_to AND COALESCE(e.ends_at, e.starts_at + interval '4 hours') >= v_from
      ORDER BY e.starts_at DESC
      LIMIT 20
    )
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'event_id', er.id, 'name', er.name, 'starts_at', er.starts_at,
      'views', (SELECT count(*) FROM public.analytics_events ae WHERE ae.event_id = er.id AND ae.created_at >= v_from AND ae.created_at < v_to AND ae.event_name IN ('event_detail_viewed', 'event_marker_opened', 'event_detail_opened_from_map')),
      'going', (SELECT count(DISTINCT x.profile_id) FROM (
        SELECT ea.user_id AS profile_id FROM public.event_attendees ea WHERE ea.event_id = er.id AND ea.status IN ('going', 'accepted') AND ea.created_at >= v_from AND ea.created_at < v_to
        UNION
        SELECT ep.user_id FROM public.event_participants ep WHERE ep.event_id = er.id AND ep.status = 'accepted' AND ep.created_at >= v_from AND ep.created_at < v_to
      ) x),
      'guests', (SELECT count(DISTINCT x.profile_id) FROM (
        SELECT ep.profile_id FROM public.event_presence ep WHERE ep.event_id = er.id AND ep.last_seen >= v_from AND ep.last_seen < v_to
        UNION
        SELECT p.author_id FROM public.posts p WHERE p.event_id = er.id AND p.on_site_verified AND p.deleted_at IS NULL AND p.created_at >= v_from AND p.created_at < v_to
      ) x)
    ) ORDER BY er.starts_at DESC), '[]'::jsonb)
    INTO v_events FROM event_rows er;
  END IF;

  WITH review_rows AS (
    SELECT vr.* FROM public.venue_reviews vr
    WHERE vr.venue_id = _venue_id AND vr.status = 'visible' AND vr.created_at >= v_from AND vr.created_at < v_to
  ),
  trend AS (
    SELECT (created_at AT TIME ZONE 'Europe/Berlin')::date AS day, round(avg(rating_overall), 2) AS rating
    FROM review_rows GROUP BY day
  )
  SELECT jsonb_build_object(
    'available', count(*) >= 5,
    'count', count(*),
    'overall', CASE WHEN count(*) >= 5 THEN round(avg(rating_overall), 2) END,
    'music', CASE WHEN v_plan IN ('prime', 'pro') AND count(*) >= 5 THEN round(avg(rating_music), 2) END,
    'service', CASE WHEN v_plan IN ('prime', 'pro') AND count(*) >= 5 THEN round(avg(rating_service), 2) END,
    'drinks', CASE WHEN v_plan IN ('prime', 'pro') AND count(*) >= 5 THEN round(avg(rating_drinks), 2) END,
    'wait', CASE WHEN v_plan IN ('prime', 'pro') AND count(*) >= 5 THEN round(avg(rating_wait), 2) END,
    'trend', CASE WHEN v_plan IN ('prime', 'pro') AND count(*) >= 5 THEN COALESCE((SELECT jsonb_agg(jsonb_build_object('date', day, 'rating', rating) ORDER BY day) FROM trend), '[]'::jsonb) ELSE '[]'::jsonb END
  ) INTO v_reviews FROM review_rows;

  IF v_plan = 'pro' THEN
    WITH nights AS (
      SELECT ri.profile_id, ri.night
      FROM public.review_invitations ri
      JOIN public.profiles p ON p.id = ri.profile_id
      WHERE public.business_profile_analytics_eligible(p.id) AND ri.venue_id = _venue_id
        AND ri.night BETWEEN (v_from AT TIME ZONE 'Europe/Berlin')::date AND (v_to AT TIME ZONE 'Europe/Berlin')::date
      UNION
      SELECT oa.profile_id, public.nightlife_night(ds.created_at)
      FROM public.deal_scans ds
      JOIN public.offer_activations oa ON oa.id = ds.activation_id
      WHERE public.business_profile_analytics_eligible(oa.profile_id)
        AND ds.venue_id = _venue_id AND ds.result = 'ok' AND ds.created_at >= v_from AND ds.created_at < v_to
    ),
    per_guest AS (
      SELECT profile_id, count(DISTINCT night) AS night_count FROM nights GROUP BY profile_id
    )
    SELECT jsonb_build_object(
      'available', count(*) >= 10,
      'total', CASE WHEN count(*) >= 10 THEN count(*) END,
      'returning', CASE WHEN count(*) >= 10 AND count(*) FILTER (WHERE night_count >= 2) >= 10 THEN count(*) FILTER (WHERE night_count >= 2) END,
      'percent', CASE WHEN count(*) >= 10 AND count(*) FILTER (WHERE night_count >= 2) >= 10 THEN round(count(*) FILTER (WHERE night_count >= 2) * 100.0 / count(*))::integer END
    ) INTO v_returning FROM per_guest;

    SELECT jsonb_build_object(
      'tracking_available', false,
      'items', COALESCE(jsonb_agg(jsonb_build_object(
        'ad_id', va.id, 'title', va.title, 'status', va.status,
        'impressions', NULL, 'clicks', NULL, 'click_rate', NULL, 'redemptions', NULL
      ) ORDER BY va.created_at DESC), '[]'::jsonb)
    ) INTO v_ads
    FROM public.venue_ads va
    WHERE va.venue_id = _venue_id;
  END IF;

  RETURN jsonb_build_object(
    'plan', v_plan,
    'range', _range,
    'from', v_from,
    'to', v_to,
    'generated_at', v_to,
    'current', v_current,
    'previous', v_previous,
    'timeline', v_timeline,
    'heatmap', v_heatmap,
    'deals', v_deals,
    'redemption_hours', v_redemption_hours,
    'reviews', v_reviews,
    'events', v_events,
    'returning', v_returning,
    'ads', v_ads
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.venue_business_dashboard(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.venue_business_dashboard(uuid, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.venue_business_audience(_venue_id uuid, _segment text, _range text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan text;
  v_to timestamptz := now();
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

