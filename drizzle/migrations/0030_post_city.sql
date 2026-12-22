-- Feed "Meine Stadt" / "Vor Ort" need every post's city.
-- posts.city was never filled by the app, so new posts never appeared in city feeds.
-- From now on the server fills it on insert; existing posts are backfilled once.
-- Priority: tagged venue → venue posted as → event (its city or its venue's) → post coordinates (nearest
-- active city ≤ 40 km) → the author's home city. Names are mapped to the canonical cities.name when possible,
-- so the feed can match a user's chosen cities exactly (case-insensitive).

-- ── 1. Nearest Feyrn city for a position (also used by the app for "Vor Ort"; the position is not stored) ──
CREATE OR REPLACE FUNCTION public.nearest_city(_lat double precision, _lng double precision, _max_km double precision DEFAULT 40)
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c.name
  FROM public.cities c
  WHERE c.is_active AND c.latitude IS NOT NULL AND c.longitude IS NOT NULL
    AND _lat BETWEEN -90 AND 90 AND _lng BETWEEN -180 AND 180
    AND 2 * 6371 * asin(sqrt(power(sin(radians(c.latitude - _lat) / 2), 2)
        + cos(radians(_lat)) * cos(radians(c.latitude)) * power(sin(radians(c.longitude - _lng) / 2), 2))) <= _max_km
  ORDER BY power(c.latitude - _lat, 2) + power((c.longitude - _lng) * cos(radians(_lat)), 2)
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.nearest_city(double precision, double precision, double precision) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.nearest_city(double precision, double precision, double precision) TO authenticated;

-- Canonical spelling: "stuttgart " → "Stuttgart" if it is a known city, otherwise the trimmed input.
CREATE OR REPLACE FUNCTION public.canonical_city(_name text)
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN nullif(btrim(_name), '') IS NULL OR lower(btrim(_name)) = 'andere' THEN NULL
    ELSE coalesce((SELECT c.name FROM public.cities c WHERE lower(c.name) = lower(btrim(_name)) LIMIT 1), btrim(_name))
  END;
$$;

CREATE OR REPLACE FUNCTION public.resolve_post_city(
  _venue_id uuid, _posted_as_venue_id uuid, _event_id uuid, _lat double precision, _lng double precision, _author_id uuid)
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(
    (SELECT public.canonical_city(coalesce(nullif(v.city, ''), v.address_city)) FROM public.venues v WHERE v.id = _venue_id),
    (SELECT public.canonical_city(coalesce(nullif(v.city, ''), v.address_city)) FROM public.venues v WHERE v.id = _posted_as_venue_id),
    (SELECT public.canonical_city(coalesce(nullif(e.city, ''),
              (SELECT coalesce(nullif(v.city, ''), v.address_city) FROM public.venues v WHERE v.id = e.venue_id)))
       FROM public.events e WHERE e.id = _event_id),
    CASE WHEN _lat IS NOT NULL AND _lng IS NOT NULL THEN public.nearest_city(_lat, _lng) END,
    (SELECT public.canonical_city(p.city) FROM public.profiles p WHERE p.id = _author_id)
  );
$$;
REVOKE ALL ON FUNCTION public.resolve_post_city(uuid, uuid, uuid, double precision, double precision, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.canonical_city(text) FROM PUBLIC, anon, authenticated;

-- ── 2. Fill on insert (the client never has to send it) ─────────────────────────
CREATE OR REPLACE FUNCTION public.set_post_city()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.city IS NULL OR btrim(NEW.city) = '' THEN
    NEW.city := public.resolve_post_city(NEW.venue_id, NEW.posted_as_venue_id, NEW.event_id, NEW.latitude, NEW.longitude, NEW.author_id);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_set_post_city ON public.posts;
CREATE TRIGGER trg_set_post_city BEFORE INSERT ON public.posts
  FOR EACH ROW EXECUTE FUNCTION public.set_post_city();

-- ── 3. Backfill existing posts once ──────────────────────────────────────────────
UPDATE public.posts p
SET city = public.resolve_post_city(p.venue_id, p.posted_as_venue_id, p.event_id, p.latitude, p.longitude, p.author_id)
WHERE p.city IS NULL OR btrim(p.city) = '';

CREATE INDEX IF NOT EXISTS posts_city_lower_created_idx ON public.posts (lower(city), created_at DESC);
