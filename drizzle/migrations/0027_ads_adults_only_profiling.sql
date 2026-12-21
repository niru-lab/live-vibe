-- Interest-based ads only for adults.
-- DSA Art. 28(2) bans ads based on profiling when the recipient is a minor, consent or not.
-- ad_candidates now treats a guest under 18 (or of unknown age) like one without marketing
-- consent: no age, music, drink, venue-type, search, like or friend signals; only same-city ads.

-- ===== Weighting: which ads fit this guest, and how well (0-100) =====
CREATE OR REPLACE FUNCTION public.ad_candidates(_profile_id uuid)
RETURNS TABLE(ad_id uuid, venue_id uuid, score integer, personalized boolean, parts jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH me AS (
    SELECT p.id, p.user_id,
      COALESCE(CASE WHEN p.birthdate IS NOT NULL THEN EXTRACT(YEAR FROM age(current_date, p.birthdate))::integer END, p.age) AS age,
      -- Personalised ads only for adults (DSA Art. 28(2)): minors and unknown ages get place-only ads.
      (public.ad_marketing_consent(p.user_id)
       AND COALESCE(CASE WHEN p.birthdate IS NOT NULL THEN EXTRACT(YEAR FROM age(current_date, p.birthdate))::integer END, p.age, 0) >= 18) AS consent,
      ARRAY(SELECT DISTINCT lower(btrim(x)) FROM unnest(COALESCE(p.music_genres, '{}'::text[]) || COALESCE(up.genres, '{}'::text[])) x WHERE btrim(x) <> '') AS genres,
      lower(btrim(COALESCE(p.favorite_drink, ''))) AS drink,
      ARRAY(SELECT DISTINCT lower(btrim(x)) FROM unnest(COALESCE(p.cities, '{}'::text[]) || ARRAY[COALESCE(p.city, '')]) x WHERE btrim(x) <> '') AS cities,
      COALESCE(up.preferred_days, '{}'::text[]) AS days,
      ARRAY(SELECT DISTINCT lower(btrim(x)) FROM unnest(COALESCE(up.venue_types, '{}'::text[])) x WHERE btrim(x) <> '') AS vtypes,
      up.budget_range
    FROM public.profiles p
    LEFT JOIN public.user_preferences up ON up.user_id = p.user_id
    WHERE p.id = _profile_id AND COALESCE(p.role, '') <> 'venue_owner'
  ),
  ads AS (
    SELECT a.id, a.venue_id AS v_id, a.reach, a.is_alcohol, a.event_id,
      v.city AS v_city, lower(v.category) AS v_cat, lower(COALESCE(v.venue_type, '')) AS v_type, v.owner_profile_id,
      COALESCE(v.latitude, c.latitude) AS lat, COALESCE(v.longitude, c.longitude) AS lng,
      e.starts_at AS e_start, e.ends_at AS e_end, e.entry_price, e.is_free, e.min_age, e.deleted_at AS e_deleted,
      ARRAY(SELECT lower(btrim(x)) FROM unnest(a.genres) x WHERE btrim(x) <> '') AS g,
      ARRAY(SELECT lower(btrim(x)) FROM unnest(a.drinks) x WHERE btrim(x) <> '') AS d,
      a.age_groups,
      ARRAY(SELECT lower(btrim(x)) FROM unnest(a.target_cities) x WHERE btrim(x) <> '') AS tc,
      ARRAY(SELECT lower(btrim(x)) FROM unnest(a.venue_types) x WHERE btrim(x) <> '') AS vt
    FROM public.venue_ads a
    JOIN public.venues v ON v.id = a.venue_id
    LEFT JOIN public.cities c ON lower(c.name::text) = lower(v.city)
    LEFT JOIN public.events e ON e.id = a.event_id
    WHERE a.status = 'active' AND a.starts_at <= now() AND (a.ends_at IS NULL OR a.ends_at > now())
      AND v.verification_status = 'approved'
      AND public.venue_business_plan(a.venue_id) <> 'free'
  ),
  base AS (
    SELECT a.*, m.id AS me_id, m.consent, m.genres AS my_genres, m.drink, m.days, m.budget_range,
      m.age AS my_age, m.vtypes AS my_vtypes,
      COALESCE(a.reach = 'cities' AND m.cities && a.tc, false) AS in_target,
      COALESCE(lower(a.v_city) = ANY(m.cities), false) AS same_city,
      (SELECT min(6371 * 2 * asin(sqrt(
          power(sin(radians(uc.latitude - a.lat) / 2), 2)
          + cos(radians(a.lat)) * cos(radians(uc.latitude)) * power(sin(radians(uc.longitude - a.lng) / 2), 2))))
       FROM public.cities uc
       WHERE lower(uc.name::text) = ANY(m.cities) AND a.lat IS NOT NULL AND a.lng IS NOT NULL
         AND uc.latitude IS NOT NULL AND uc.longitude IS NOT NULL) AS km
    FROM me m CROSS JOIN ads a
    WHERE a.owner_profile_id IS DISTINCT FROM m.id
      AND NOT EXISTS (SELECT 1 FROM public.venue_members vm WHERE vm.venue_id = a.v_id AND vm.user_id = m.user_id)
      AND NOT EXISTS (SELECT 1 FROM public.venue_staff vs WHERE vs.venue_id = a.v_id AND vs.user_id = m.user_id)
      AND (a.owner_profile_id IS NULL OR NOT public.is_blocked(m.id, a.owner_profile_id))
      AND (NOT a.is_alcohol OR COALESCE(m.age, 0) >= 18)
      AND NOT EXISTS (SELECT 1 FROM public.ad_dismissals ds WHERE ds.profile_id = m.id AND ds.ad_id = a.id)
      AND (a.event_id IS NULL OR (
            a.e_deleted IS NULL
            AND COALESCE(a.e_end, a.e_start + interval '12 hours') > now()
            AND (a.min_age IS NULL OR COALESCE(m.age, 0) >= a.min_age)
            AND NOT EXISTS (SELECT 1 FROM public.event_attendees ea
                            WHERE ea.event_id = a.event_id AND ea.user_id = m.id AND ea.status IN ('going', 'accepted'))))
      AND COALESCE((SELECT i.shown FROM public.ad_impressions i
                    WHERE i.ad_id = a.id AND i.profile_id = m.id AND i.day = current_date), 0) < 2
  ),
  gated AS (
    SELECT * FROM base b
    -- Place and age are hard limits. Age and interests are read only with marketing consent.
    WHERE (b.reach = 'germany'
           OR (b.reach = 'cities' AND b.in_target)
           OR (b.reach IN ('city', 'region') AND b.same_city)
           OR (b.reach = 'region' AND b.km <= 100))
      AND (cardinality(b.age_groups) = 0
           OR (b.consent AND COALESCE(public.ad_age_group(b.my_age) = ANY(b.age_groups), false)))
      -- Music, drinks and where the audience goes out: at least one of the guest's answers must match.
      AND (cardinality(b.g) + cardinality(b.d) + cardinality(b.vt) = 0
           OR (b.consent AND (b.my_genres && b.g
                              OR (b.drink <> '' AND b.drink = ANY(b.d))
                              OR b.my_vtypes && b.vt)))
  ),
  pts AS (
    SELECT g.id, g.v_id, g.consent, (g.same_city OR g.in_target) AS same_city,
      CASE WHEN g.same_city OR g.in_target THEN 10 WHEN g.km <= 100 THEN 5 ELSE 0 END AS p_near,
      (SELECT round(CASE count(DISTINCT s.day) WHEN 0 THEN 0 WHEN 1 THEN 8 WHEN 2 THEN 15 ELSE 20 END
                    * public.ad_decay(max(s.day)))::integer
       FROM public.ad_interest_signals s
       WHERE s.profile_id = g.me_id AND s.venue_id = g.v_id AND s.kind IN ('venue_view', 'venue_search')
         AND s.day >= current_date - 30) AS p_interest,
      CASE
        WHEN EXISTS (SELECT 1 FROM public.offer_activations oa JOIN public.venue_offers vo ON vo.id = oa.offer_id
                     WHERE oa.profile_id = g.me_id AND vo.venue_id = g.v_id AND oa.redeemed_at IS NOT NULL)
          OR EXISTS (SELECT 1 FROM public.posts po WHERE po.author_id = g.me_id AND po.venue_id = g.v_id
                     AND po.on_site_verified AND po.deleted_at IS NULL)
          OR EXISTS (SELECT 1 FROM public.venue_reviews r WHERE r.profile_id = g.me_id AND r.venue_id = g.v_id) THEN 10
        WHEN EXISTS (SELECT 1 FROM public.follows f WHERE f.follower_id = g.me_id AND f.following_id = g.owner_profile_id) THEN 5
        ELSE 0 END AS p_relation,
      CASE WHEN g.my_genres && g.g THEN 15 ELSE 0 END AS p_music,
      CASE WHEN g.drink <> '' AND g.drink = ANY(g.d) THEN 10 ELSE 0 END AS p_drinks,
      COALESCE((SELECT max(round(CASE WHEN s.term = ANY(g.g || g.d) THEN 10
                                      WHEN s.term IN (g.v_cat, g.v_type) THEN 5 ELSE 0 END * public.ad_decay(s.day)))
                FROM public.ad_interest_signals s
                WHERE s.profile_id = g.me_id AND s.kind = 'term_search' AND s.day >= current_date - 30), 0)::integer AS p_search,
      COALESCE((SELECT max(round(CASE
                    WHEN po.venue_id = g.v_id OR po.posted_as_venue_id = g.v_id OR po.author_id = g.owner_profile_id THEN 10
                    WHEN EXISTS (SELECT 1 FROM public.events ev CROSS JOIN LATERAL unnest(ev.music_genres) x
                                 WHERE ev.id = po.event_id AND lower(btrim(x)) = ANY(g.g))
                      OR EXISTS (SELECT 1 FROM public.venues v2
                                 WHERE v2.id = COALESCE(po.posted_as_venue_id, po.venue_id) AND v2.id <> g.v_id
                                   AND lower(v2.category) = g.v_cat) THEN 5
                    ELSE 0 END * public.ad_decay(l.created_at::date)))
                FROM public.likes l JOIN public.posts po ON po.id = l.post_id
                WHERE l.user_id = g.me_id AND l.created_at >= now() - interval '30 days'), 0)::integer AS p_likes,
      (SELECT CASE WHEN count(*) >= 3 THEN 10 WHEN count(*) >= 1 THEN 5 ELSE 0 END
       FROM public.follows f1 JOIN public.follows f2 ON f2.follower_id = f1.following_id
       WHERE f1.follower_id = g.me_id AND f2.following_id = g.owner_profile_id
         AND f1.following_id <> g.owner_profile_id) AS p_friends,
      CASE WHEN g.e_start IS NULL THEN 0 ELSE
        (CASE WHEN (ARRAY['So','Mo','Di','Mi','Do','Fr','Sa'])[EXTRACT(dow FROM g.e_start AT TIME ZONE 'Europe/Berlin')::integer + 1] = ANY(g.days)
              THEN 3 ELSE 0 END)
        + (CASE WHEN g.budget_range IS NULL THEN 0
                WHEN COALESCE(g.is_free, false) THEN 2
                WHEN g.entry_price IS NULL THEN 0
                WHEN g.entry_price <= CASE WHEN g.budget_range LIKE 'bis 20%' THEN 20
                                           WHEN g.budget_range LIKE '100%' THEN 1000000
                                           WHEN g.budget_range LIKE '20%' THEN 50
                                           WHEN g.budget_range LIKE '50%' THEN 100
                                           ELSE 0 END THEN 2
                ELSE 0 END)
      END AS p_event,
      CASE WHEN EXISTS (SELECT 1 FROM public.ad_dismissals ds WHERE ds.profile_id = g.me_id AND ds.venue_id = g.v_id)
           THEN -20 ELSE 0 END AS p_dismissed,
      CASE WHEN (SELECT COALESCE(sum(i.shown), 0) >= 2 AND COALESCE(sum(i.clicks), 0) = 0
                 FROM public.ad_impressions i WHERE i.ad_id = g.id AND i.profile_id = g.me_id)
           THEN -10 ELSE 0 END AS p_ignored
    FROM gated g
  ),
  totals AS (
    SELECT p.*,
      CASE WHEN p.consent
        THEN GREATEST(0, p.p_near + p.p_interest + p.p_relation + p.p_music + p.p_drinks + p.p_search
                         + p.p_likes + p.p_friends + p.p_event + p.p_dismissed + p.p_ignored)
        ELSE p.p_near END AS total
    FROM pts p
  )
  SELECT t.id, t.v_id, t.total, t.consent,
    CASE WHEN t.consent THEN jsonb_build_object(
      'interest', t.p_interest, 'relation', t.p_relation, 'music', t.p_music, 'drinks', t.p_drinks,
      'search', t.p_search, 'likes', t.p_likes, 'friends', t.p_friends, 'near', t.p_near, 'event', t.p_event,
      'dismissed', t.p_dismissed, 'ignored', t.p_ignored)
    ELSE jsonb_build_object('near', t.p_near) END
  FROM totals t
  WHERE (t.consent AND t.total >= 40) OR (NOT t.consent AND t.same_city);
$$;
REVOKE EXECUTE ON FUNCTION public.ad_candidates(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ad_candidates(uuid) TO service_role;
