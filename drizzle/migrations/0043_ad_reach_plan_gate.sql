-- Ad reach by plan (server-side, mirrors canUseAdReach in src/lib/businessPlans.ts):
--   Prime: 'city' ("Meine Stadt") · Pro: 'city' + 'cities' (up to 10 cities) · 'germany': locked for every plan
--   (Deutschland-Boost follows). Legacy 'region' and existing 'city' ads stay untouched.
-- Checked on insert, when the reach changes and when an ad goes live — pausing or deleting always works.
CREATE OR REPLACE FUNCTION public.enforce_venue_ad_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _limit integer;
  _active integer;
  _goes_live boolean := NEW.status = 'active' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'active');
BEGIN
  NEW.updated_at := now();

  IF TG_OP = 'INSERT' OR NEW.reach IS DISTINCT FROM OLD.reach OR _goes_live THEN
    IF NEW.reach = 'germany' THEN
      RAISE EXCEPTION 'AD_REACH_LOCKED';
    END IF;
    IF NEW.reach = 'cities' AND public.venue_business_plan(NEW.venue_id) <> 'pro' THEN
      RAISE EXCEPTION 'AD_REACH_REQUIRES_PRO';
    END IF;
  END IF;

  IF _goes_live THEN
    PERFORM 1 FROM public.venues WHERE id = NEW.venue_id FOR UPDATE;
    _limit := CASE public.venue_business_plan(NEW.venue_id)
                WHEN 'pro' THEN 10
                WHEN 'prime' THEN 3
                ELSE 0
              END;
    SELECT count(*) INTO _active
    FROM public.venue_ads
    WHERE venue_id = NEW.venue_id AND status = 'active' AND id <> NEW.id;
    IF _active >= _limit THEN
      RAISE EXCEPTION 'AD_LIMIT_REACHED';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.enforce_venue_ad_limit() FROM public, anon, authenticated;
