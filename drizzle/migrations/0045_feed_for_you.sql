-- Feed tab "Für dich" (was "Alle"): only posts with a real connection to the viewer.
-- Before: "Alle" loaded the newest posts of everyone; follows and interests only changed the order,
-- so any stranger's brand-new post landed on top of every feed.
-- Now a post is shown when at least one is true:
--   1. the viewer wrote it
--   2. the author is someone the viewer follows, or someone who follows the viewer
--   3. it was posted at / as a venue whose owner the viewer follows
--   4. it belongs to an event whose music matches the viewer's genres (onboarding answers)
-- "Meine Stadt" and "Vor Ort" stay unchanged. Ranking (useFeedAlgorithm) stays unchanged.
-- SECURITY INVOKER: the posts policy (blocks, visibility) still applies to every row.
-- Impact: display only. No data is written or counted differently; Feyrn for Business reads nothing from here.

-- Newest-first scan without a full table scan (the existing created_at indexes all start with another column).
CREATE INDEX IF NOT EXISTS posts_created_desc_idx ON public.posts (created_at DESC) WHERE deleted_at IS NULL;

CREATE OR REPLACE FUNCTION public.feed_for_you(
  _before timestamptz DEFAULT NULL,
  _limit integer DEFAULT 20,
  _city text DEFAULT NULL
)
RETURNS SETOF public.posts
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  WITH me AS (
    SELECT p.id,
      ARRAY(SELECT DISTINCT lower(btrim(x))
            FROM unnest(COALESCE(p.music_genres, '{}'::text[]) || COALESCE(up.genres, '{}'::text[])) x
            WHERE btrim(x) <> '') AS genres
    FROM public.profiles p
    LEFT JOIN public.user_preferences up ON up.user_id = p.user_id
    WHERE p.id = public.current_profile_id()
  ),
  following AS (
    SELECT f.following_id AS pid FROM public.follows f JOIN me ON f.follower_id = me.id
  ),
  circle AS (
    SELECT pid FROM following
    UNION
    SELECT f.follower_id FROM public.follows f JOIN me ON f.following_id = me.id
  )
  SELECT po.*
  FROM public.posts po
  CROSS JOIN me
  WHERE po.deleted_at IS NULL
    AND (_before IS NULL OR po.created_at < _before)
    AND (NULLIF(btrim(COALESCE(_city, '')), '') IS NULL
         OR position(lower(btrim(_city)) IN lower(COALESCE(po.city, ''))) > 0)
    AND (
      po.author_id = me.id
      OR po.author_id IN (SELECT pid FROM circle)
      OR EXISTS (SELECT 1 FROM public.venues v
                 WHERE v.id IN (po.venue_id, po.posted_as_venue_id)
                   AND v.owner_profile_id IN (SELECT pid FROM following))
      OR (cardinality(me.genres) > 0 AND po.event_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.events e CROSS JOIN LATERAL unnest(COALESCE(e.music_genres, '{}'::text[])) g
            WHERE e.id = po.event_id AND lower(btrim(g)) = ANY (me.genres)))
    )
  ORDER BY po.created_at DESC
  LIMIT LEAST(GREATEST(COALESCE(_limit, 20), 1), 50);
$$;

REVOKE EXECUTE ON FUNCTION public.feed_for_you(timestamptz, integer, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.feed_for_you(timestamptz, integer, text) TO authenticated;
