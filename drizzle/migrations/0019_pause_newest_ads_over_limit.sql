CREATE OR REPLACE FUNCTION public.pause_venue_ads_over_limit(_venue_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _limit integer;
  _paused integer;
BEGIN
  PERFORM 1 FROM public.venues WHERE id = _venue_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN 0;
  END IF;

  _limit := CASE public.venue_business_plan(_venue_id)
              WHEN 'pro' THEN 10
              WHEN 'prime' THEN 3
              ELSE 0
            END;

  -- Skip the oldest ads up to the limit; pause only newer extras.
  WITH ads_to_pause AS (
    SELECT a.id
    FROM public.venue_ads a
    WHERE a.venue_id = _venue_id AND a.status = 'active'
    ORDER BY a.created_at ASC, a.id ASC
    OFFSET _limit
  )
  UPDATE public.venue_ads a
  SET status = 'paused', updated_at = now()
  FROM ads_to_pause
  WHERE a.id = ads_to_pause.id;

  GET DIAGNOSTICS _paused = ROW_COUNT;
  RETURN _paused;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.pause_venue_ads_over_limit(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pause_venue_ads_over_limit(uuid) TO service_role;

SELECT public.pause_venue_ads_over_limit(v.id)
FROM public.venues v
WHERE EXISTS (
  SELECT 1 FROM public.venue_ads a
  WHERE a.venue_id = v.id AND a.status = 'active'
);
