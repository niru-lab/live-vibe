-- ===== Ad targeting fields =====
ALTER TABLE public.venue_ads
  ADD COLUMN reach text NOT NULL DEFAULT 'city' CHECK (reach IN ('city', 'region', 'germany')),
  ADD COLUMN genres text[] NOT NULL DEFAULT '{}' CHECK (cardinality(genres) <= 5),
  ADD COLUMN drinks text[] NOT NULL DEFAULT '{}' CHECK (cardinality(drinks) <= 5),
  ADD COLUMN is_alcohol boolean NOT NULL DEFAULT false,
  ADD COLUMN event_id uuid REFERENCES public.events(id) ON DELETE SET NULL;
COMMENT ON COLUMN public.venue_ads.target_city IS 'DEPRECATED: replaced by reach; the city comes from the venue';
CREATE INDEX venue_ads_event_id_idx ON public.venue_ads (event_id) WHERE event_id IS NOT NULL;
CREATE INDEX venue_ads_active_idx ON public.venue_ads (venue_id) WHERE status = 'active';

-- Alcohol flag is forced for alcoholic drinks; a promoted event must belong to the venue.
CREATE OR REPLACE FUNCTION public.enforce_venue_ad_targeting()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM unnest(NEW.drinks) d
    WHERE lower(btrim(d)) NOT IN ('alkoholfrei', 'mate', 'kommt drauf an', '')
  ) THEN
    NEW.is_alcohol := true;
  END IF;
  IF NEW.event_id IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.event_id IS DISTINCT FROM OLD.event_id) THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.events e JOIN public.venues v ON v.id = NEW.venue_id
      WHERE e.id = NEW.event_id AND e.deleted_at IS NULL
        AND (e.venue_id = v.id OR e.creator_id = v.owner_profile_id)
    ) THEN
      RAISE EXCEPTION 'AD_EVENT_NOT_OWN';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.enforce_venue_ad_targeting() FROM public, anon, authenticated;
CREATE TRIGGER venue_ads_enforce_targeting
  BEFORE INSERT OR UPDATE ON public.venue_ads
  FOR EACH ROW EXECUTE FUNCTION public.enforce_venue_ad_targeting();

-- ===== Private interest signals (only with marketing consent, 30 days) =====
CREATE TABLE public.ad_interest_signals (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('venue_view', 'venue_search', 'term_search')),
  venue_id uuid REFERENCES public.venues(id) ON DELETE CASCADE,
  term text CHECK (term IS NULL OR char_length(term) BETWEEN 3 AND 40),
  day date NOT NULL DEFAULT current_date,
  CHECK ((kind = 'term_search' AND term IS NOT NULL AND venue_id IS NULL)
      OR (kind <> 'term_search' AND venue_id IS NOT NULL AND term IS NULL))
);
GRANT ALL ON public.ad_interest_signals TO service_role;
ALTER TABLE public.ad_interest_signals ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX ad_interest_signals_once_per_day ON public.ad_interest_signals
  (profile_id, kind, COALESCE(venue_id, '00000000-0000-0000-0000-000000000000'::uuid), COALESCE(term, ''), day);
CREATE INDEX ad_interest_signals_venue_idx ON public.ad_interest_signals (venue_id) WHERE venue_id IS NOT NULL;

-- ===== Impressions, clicks, dismissals =====
CREATE TABLE public.ad_impressions (
  ad_id uuid NOT NULL REFERENCES public.venue_ads(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  day date NOT NULL DEFAULT current_date,
  shown integer NOT NULL DEFAULT 0,
  clicks integer NOT NULL DEFAULT 0,
  PRIMARY KEY (ad_id, profile_id, day)
);
GRANT ALL ON public.ad_impressions TO service_role;
ALTER TABLE public.ad_impressions ENABLE ROW LEVEL SECURITY;
CREATE INDEX ad_impressions_profile_idx ON public.ad_impressions (profile_id, day);

CREATE TABLE public.ad_dismissals (
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  ad_id uuid NOT NULL REFERENCES public.venue_ads(id) ON DELETE CASCADE,
  venue_id uuid NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, ad_id)
);
GRANT ALL ON public.ad_dismissals TO service_role;
ALTER TABLE public.ad_dismissals ENABLE ROW LEVEL SECURITY;
CREATE INDEX ad_dismissals_ad_idx ON public.ad_dismissals (ad_id);
CREATE INDEX ad_dismissals_venue_idx ON public.ad_dismissals (venue_id, profile_id);

-- ===== Helpers (internal) =====
CREATE OR REPLACE FUNCTION public.ad_marketing_consent(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((
    SELECT uc.granted FROM public.user_consents uc
    WHERE uc.user_id = _user_id AND uc.consent_type = 'marketing'
    ORDER BY uc.created_at DESC, uc.granted ASC, uc.id DESC LIMIT 1
  ), false);
$$;
REVOKE EXECUTE ON FUNCTION public.ad_marketing_consent(uuid) FROM public, anon, authenticated;

-- Full weight up to 7 days, half up to 14, a quarter up to 30, then nothing.
CREATE OR REPLACE FUNCTION public.ad_decay(_day date)
RETURNS numeric LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT CASE
    WHEN _day IS NULL THEN 0
    WHEN current_date - _day <= 7 THEN 1
    WHEN current_date - _day <= 14 THEN 0.5
    WHEN current_date - _day <= 30 THEN 0.25
    ELSE 0 END::numeric;
$$;
REVOKE EXECUTE ON FUNCTION public.ad_decay(date) FROM public, anon, authenticated;

-- Guests with marketing consent may leave interest signals; without consent stored signals are wiped.
CREATE OR REPLACE FUNCTION public.ad_signal_allowed(_profile_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _user uuid; _role text;
BEGIN
  SELECT p.user_id, p.role INTO _user, _role FROM public.profiles p WHERE p.id = _profile_id;
  IF _user IS NULL OR COALESCE(_role, '') = 'venue_owner' THEN RETURN false; END IF;
  IF NOT public.ad_marketing_consent(_user) THEN
    DELETE FROM public.ad_interest_signals WHERE profile_id = _profile_id;
    RETURN false;
  END IF;
  DELETE FROM public.ad_interest_signals WHERE profile_id = _profile_id AND day < current_date - 30;
  RETURN true;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.ad_signal_allowed(uuid) FROM public, anon, authenticated;

-- ===== Weighting: which ads fit this guest, and how well (0-100) =====
CREATE OR REPLACE FUNCTION public.ad_candidates(_profile_id uuid)
RETURNS TABLE(ad_id uuid, venue_id uuid, score integer, personalized boolean, parts jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH me AS (
    SELECT p.id, p.user_id,
      COALESCE(CASE WHEN p.birthdate IS NOT NULL THEN EXTRACT(YEAR FROM age(current_date, p.birthdate))::integer END, p.age) AS age,
      public.ad_marketing_consent(p.user_id) AS consent,
      ARRAY(SELECT DISTINCT lower(btrim(x)) FROM unnest(COALESCE(p.music_genres, '{}'::text[]) || COALESCE(up.genres, '{}'::text[])) x WHERE btrim(x) <> '') AS genres,
      lower(btrim(COALESCE(p.favorite_drink, ''))) AS drink,
      ARRAY(SELECT DISTINCT lower(btrim(x)) FROM unnest(COALESCE(p.cities, '{}'::text[]) || ARRAY[COALESCE(p.city, '')]) x WHERE btrim(x) <> '') AS cities,
      COALESCE(up.preferred_days, '{}'::text[]) AS days,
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
      ARRAY(SELECT lower(btrim(x)) FROM unnest(a.drinks) x WHERE btrim(x) <> '') AS d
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
    WHERE b.reach = 'germany' OR b.same_city OR (b.reach = 'region' AND b.km <= 100)
  ),
  pts AS (
    SELECT g.id, g.v_id, g.consent, g.same_city,
      CASE WHEN g.same_city THEN 10 WHEN g.km <= 100 THEN 5 ELSE 0 END AS p_near,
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

-- ===== Guest endpoints =====
CREATE OR REPLACE FUNCTION public.feed_ads(_limit integer DEFAULT 3)
RETURNS TABLE(ad_id uuid, title text, body text, venue_id uuid, venue_name text, venue_logo text, venue_city text, event_id uuid)
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  WITH best AS (
    SELECT DISTINCT ON (c.venue_id) c.ad_id, c.venue_id, c.score
    FROM public.ad_candidates(public.current_profile_id()) c
    ORDER BY c.venue_id, c.score DESC, random()
  )
  SELECT a.id, a.title, a.body, v.id, v.name, COALESCE(v.logo_url, v.image_url), v.city, a.event_id
  FROM best b
  JOIN public.venue_ads a ON a.id = b.ad_id
  JOIN public.venues v ON v.id = a.venue_id
  ORDER BY b.score DESC, random()
  LIMIT LEAST(GREATEST(COALESCE(_limit, 3), 0), 5);
$$;
REVOKE EXECUTE ON FUNCTION public.feed_ads(integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.feed_ads(integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.record_ad_impression(_ad_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _pid uuid := public.current_profile_id();
BEGIN
  IF _pid IS NULL THEN RETURN; END IF;
  INSERT INTO public.ad_impressions (ad_id, profile_id, shown)
  SELECT a.id, _pid, 1 FROM public.venue_ads a WHERE a.id = _ad_id AND a.status = 'active'
  ON CONFLICT (ad_id, profile_id, day) DO UPDATE SET shown = LEAST(public.ad_impressions.shown + 1, 2);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.record_ad_impression(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.record_ad_impression(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.record_ad_click(_ad_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _pid uuid := public.current_profile_id();
BEGIN
  IF _pid IS NULL THEN RETURN; END IF;
  INSERT INTO public.ad_impressions (ad_id, profile_id, shown, clicks)
  SELECT a.id, _pid, 1, 1 FROM public.venue_ads a WHERE a.id = _ad_id AND a.status = 'active'
  ON CONFLICT (ad_id, profile_id, day) DO UPDATE SET clicks = LEAST(public.ad_impressions.clicks + 1, 3);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.record_ad_click(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.record_ad_click(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.dismiss_ad(_ad_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _pid uuid := public.current_profile_id();
BEGIN
  IF _pid IS NULL THEN RETURN; END IF;
  INSERT INTO public.ad_dismissals (profile_id, ad_id, venue_id)
  SELECT _pid, a.id, a.venue_id FROM public.venue_ads a WHERE a.id = _ad_id
  ON CONFLICT DO NOTHING;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.dismiss_ad(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.dismiss_ad(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.record_ad_interest(_venue_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _pid uuid := public.current_profile_id();
BEGIN
  IF _pid IS NULL OR _venue_id IS NULL OR NOT public.ad_signal_allowed(_pid) THEN RETURN; END IF;
  INSERT INTO public.ad_interest_signals (profile_id, kind, venue_id)
  SELECT _pid, 'venue_view', v.id FROM public.venues v
  WHERE v.id = _venue_id AND v.owner_profile_id IS DISTINCT FROM _pid
  ON CONFLICT DO NOTHING;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.record_ad_interest(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.record_ad_interest(uuid) TO authenticated;

-- A search is kept only when it names a known genre, drink or venue type, or clearly one to three venues.
CREATE OR REPLACE FUNCTION public.record_ad_search(_term text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _pid uuid := public.current_profile_id();
  _t text := replace(lower(btrim(COALESCE(_term, ''))), 'é', 'e');
  _n integer;
BEGIN
  IF _pid IS NULL OR char_length(_t) < 3 OR char_length(_t) > 40 THEN RETURN; END IF;
  IF NOT public.ad_signal_allowed(_pid) THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM public.venue_ads a CROSS JOIN LATERAL unnest(a.genres || a.drinks) x WHERE lower(btrim(x)) = _t)
     OR EXISTS (SELECT 1 FROM public.events e CROSS JOIN LATERAL unnest(e.music_genres) x WHERE lower(btrim(x)) = _t)
     OR EXISTS (SELECT 1 FROM public.venues v WHERE lower(v.category) = _t OR lower(v.venue_type) = _t) THEN
    INSERT INTO public.ad_interest_signals (profile_id, kind, term) VALUES (_pid, 'term_search', _t)
    ON CONFLICT DO NOTHING;
  END IF;
  SELECT count(*) INTO _n FROM public.venues v WHERE position(_t in lower(v.name)) > 0;
  IF _n BETWEEN 1 AND 3 THEN
    INSERT INTO public.ad_interest_signals (profile_id, kind, venue_id)
    SELECT _pid, 'venue_search', v.id FROM public.venues v
    WHERE position(_t in lower(v.name)) > 0 AND v.owner_profile_id IS DISTINCT FROM _pid
    ON CONFLICT DO NOTHING;
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.record_ad_search(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.record_ad_search(text) TO authenticated;

-- ===== Venue reporting: totals per ad only, Pro =====
CREATE OR REPLACE FUNCTION public.venue_ad_report(_venue_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_venue_member(_venue_id) THEN
    RAISE EXCEPTION 'not allowed to view this venue ad report' USING ERRCODE = '42501';
  END IF;
  IF public.venue_business_plan(_venue_id) <> 'pro' THEN
    RAISE EXCEPTION 'ad report requires Pro' USING ERRCODE = '42501';
  END IF;
  RETURN (
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'ad_id', a.id, 'title', a.title, 'status', a.status,
      'impressions', COALESCE(i.shown, 0), 'reach', COALESCE(i.people, 0), 'clicks', COALESCE(i.clicks, 0),
      'click_rate', CASE WHEN COALESCE(i.shown, 0) > 0 THEN round(i.clicks * 100.0 / i.shown, 1) END
    ) ORDER BY a.created_at DESC), '[]'::jsonb)
    FROM public.venue_ads a
    LEFT JOIN LATERAL (
      SELECT sum(x.shown) AS shown, sum(x.clicks) AS clicks, count(DISTINCT x.profile_id) AS people
      FROM public.ad_impressions x WHERE x.ad_id = a.id
    ) i ON true
    WHERE a.venue_id = _venue_id
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.venue_ad_report(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.venue_ad_report(uuid) TO authenticated;