CREATE TABLE public.subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  venue_id uuid REFERENCES public.venues(id) ON DELETE SET NULL,
  stripe_subscription_id text NOT NULL UNIQUE,
  stripe_customer_id text NOT NULL,
  product_id text NOT NULL,
  price_id text NOT NULL,
  status text NOT NULL DEFAULT 'active',
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  environment text NOT NULL DEFAULT 'sandbox',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX subscriptions_user_id_idx ON public.subscriptions (user_id, created_at DESC);
CREATE INDEX subscriptions_venue_id_idx ON public.subscriptions (venue_id, created_at DESC);
GRANT SELECT ON public.subscriptions TO authenticated;
GRANT ALL ON public.subscriptions TO service_role;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read their venue subscription" ON public.subscriptions
  FOR SELECT TO authenticated
  USING (
    user_id = (select auth.uid())
    OR venue_id IN (SELECT v.id FROM public.venues v WHERE v.owner_profile_id = (select public.current_profile_id()))
  );

CREATE TABLE public.venue_business (
  venue_id uuid PRIMARY KEY REFERENCES public.venues(id) ON DELETE CASCADE,
  started_by uuid NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.venue_business TO authenticated;
GRANT ALL ON public.venue_business TO service_role;
ALTER TABLE public.venue_business ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read their business start" ON public.venue_business
  FOR SELECT TO authenticated
  USING (venue_id IN (SELECT v.id FROM public.venues v WHERE v.owner_profile_id = (select public.current_profile_id())));

CREATE OR REPLACE FUNCTION public.start_venue_business(_venue_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_venue_owner(_venue_id) THEN
    RAISE EXCEPTION 'NOT_VENUE_OWNER';
  END IF;
  INSERT INTO public.venue_business (venue_id, started_by)
  VALUES (_venue_id, auth.uid())
  ON CONFLICT (venue_id) DO NOTHING;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.start_venue_business(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.start_venue_business(uuid) TO authenticated, service_role;

-- Plan of a venue: 'pro' / 'prime' from a running subscription, otherwise 'free'.
CREATE OR REPLACE FUNCTION public.venue_business_plan(_venue_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((
    SELECT CASE s.price_id
             WHEN 'business_pro_monthly' THEN 'pro'
             WHEN 'business_prime_monthly' THEN 'prime'
           END
    FROM public.subscriptions s
    WHERE s.venue_id = _venue_id
      AND s.price_id IN ('business_pro_monthly', 'business_prime_monthly')
      AND (
        (s.status IN ('active', 'trialing', 'past_due') AND (s.current_period_end IS NULL OR s.current_period_end > now()))
        OR (s.status = 'canceled' AND s.current_period_end > now())
      )
    ORDER BY (s.price_id = 'business_pro_monthly') DESC, s.created_at DESC
    LIMIT 1
  ), 'free');
$$;
REVOKE EXECUTE ON FUNCTION public.venue_business_plan(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.venue_business_plan(uuid) TO authenticated, service_role;

CREATE TABLE public.venue_ads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id uuid NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 60),
  body text CHECK (body IS NULL OR char_length(body) <= 200),
  target_city text,
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'paused')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at IS NULL OR ends_at > starts_at)
);
CREATE INDEX venue_ads_venue_id_idx ON public.venue_ads (venue_id, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.venue_ads TO authenticated;
GRANT ALL ON public.venue_ads TO service_role;
ALTER TABLE public.venue_ads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read their ads" ON public.venue_ads
  FOR SELECT TO authenticated
  USING (venue_id IN (SELECT v.id FROM public.venues v WHERE v.owner_profile_id = (select public.current_profile_id())));
CREATE POLICY "Owners create their ads" ON public.venue_ads
  FOR INSERT TO authenticated
  WITH CHECK (
    created_by = (select auth.uid())
    AND venue_id IN (SELECT v.id FROM public.venues v WHERE v.owner_profile_id = (select public.current_profile_id()))
  );
CREATE POLICY "Owners update their ads" ON public.venue_ads
  FOR UPDATE TO authenticated
  USING (venue_id IN (SELECT v.id FROM public.venues v WHERE v.owner_profile_id = (select public.current_profile_id())))
  WITH CHECK (venue_id IN (SELECT v.id FROM public.venues v WHERE v.owner_profile_id = (select public.current_profile_id())));
CREATE POLICY "Owners delete their ads" ON public.venue_ads
  FOR DELETE TO authenticated
  USING (venue_id IN (SELECT v.id FROM public.venues v WHERE v.owner_profile_id = (select public.current_profile_id())));

-- Running ads at the same time: Kostenlos 0, Prime 3, Pro 10.
CREATE OR REPLACE FUNCTION public.enforce_venue_ad_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _limit integer;
  _active integer;
BEGIN
  NEW.updated_at := now();
  IF NEW.status = 'active' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'active') THEN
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
CREATE TRIGGER venue_ads_enforce_limit
  BEFORE INSERT OR UPDATE ON public.venue_ads
  FOR EACH ROW EXECUTE FUNCTION public.enforce_venue_ad_limit();