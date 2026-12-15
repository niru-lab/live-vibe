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
  -- Serialise with ad activation, which takes the same venue lock.
  PERFORM 1 FROM public.venues WHERE id = _venue_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN 0;
  END IF;

  _limit := CASE public.venue_business_plan(_venue_id)
              WHEN 'pro' THEN 10
              WHEN 'prime' THEN 3
              ELSE 0
            END;

  -- Keep the oldest active ads; pause only the newest extras.
  WITH ads_to_pause AS (
    SELECT a.id
    FROM public.venue_ads a
    WHERE a.venue_id = _venue_id AND a.status = 'active'
    ORDER BY a.created_at DESC, a.id DESC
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

CREATE OR REPLACE FUNCTION public.sync_venue_ads_after_subscription_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.venue_id IS NOT NULL THEN
      PERFORM public.pause_venue_ads_over_limit(OLD.venue_id);
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.venue_id IS NOT NULL AND OLD.venue_id IS DISTINCT FROM NEW.venue_id THEN
      PERFORM public.pause_venue_ads_over_limit(OLD.venue_id);
    END IF;
  END IF;

  IF NEW.venue_id IS NOT NULL THEN
    PERFORM public.pause_venue_ads_over_limit(NEW.venue_id);
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.sync_venue_ads_after_subscription_change() FROM public, anon, authenticated;

CREATE TRIGGER subscriptions_sync_venue_ad_limit
  AFTER INSERT OR UPDATE OR DELETE ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.sync_venue_ads_after_subscription_change();

-- Bring already-running ads under the same rule immediately.
SELECT public.pause_venue_ads_over_limit(v.id)
FROM public.venues v
WHERE EXISTS (
  SELECT 1 FROM public.venue_ads a
  WHERE a.venue_id = v.id AND a.status = 'active'
);
