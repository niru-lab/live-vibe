-- Runs against Lovable Cloud with supabase--run_sql.
-- All fixtures and changes roll back; a failed assertion aborts the test.
BEGIN;
CREATE TEMP TABLE business_ad_pause_test_result (result text);

DO $$
DECLARE
  _profile_id uuid;
  _user_id uuid;
  _venue_id uuid := gen_random_uuid();
  _subscription_id text := 'test_ad_pause_' || gen_random_uuid()::text;
  _category text;
  _active integer;
  _paused integer;
  _rows integer;
  _debug text;
BEGIN
  SELECT p.id, p.user_id INTO _profile_id, _user_id
  FROM public.profiles p
  WHERE p.user_id IS NOT NULL
  ORDER BY p.created_at
  LIMIT 1;
  IF _profile_id IS NULL THEN
    RAISE EXCEPTION 'Test requires one profile';
  END IF;

  SELECT v.category INTO _category
  FROM public.venues v
  ORDER BY v.created_at DESC
  LIMIT 1;

  INSERT INTO public.venues (id, name, category, owner_profile_id)
  VALUES (_venue_id, 'TEST ad pause fixture', _category, _profile_id);

  INSERT INTO public.subscriptions (
    user_id, venue_id, stripe_subscription_id, stripe_customer_id,
    product_id, price_id, status, current_period_start, current_period_end,
    environment
  ) VALUES (
    _user_id, _venue_id, _subscription_id, 'test_customer',
    'test_product', 'business_pro_monthly', 'active', now(), now() + interval '1 month',
    'sandbox'
  );

  INSERT INTO public.venue_ads (venue_id, created_by, title, status, created_at)
  SELECT _venue_id, _user_id, 'TEST pause ' || n, 'active',
         now() + (n * interval '1 millisecond')
  FROM generate_series(1, 4) AS n;

  -- Pro (10) -> Prime (3): only the newest fourth ad pauses.
  UPDATE public.subscriptions
  SET price_id = 'business_prime_monthly'
  WHERE stripe_subscription_id = _subscription_id;

  SELECT count(*) FILTER (WHERE status = 'active'),
         count(*) FILTER (WHERE status = 'paused')
  INTO _active, _paused
  FROM public.venue_ads
  WHERE venue_id = _venue_id;
  IF _active <> 3 OR _paused <> 1 THEN
    RAISE EXCEPTION 'Downgrade expected 3 active and 1 paused, got % and %', _active, _paused;
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.venue_ads
    WHERE venue_id = _venue_id AND title = 'TEST pause 4' AND status <> 'paused'
  ) THEN
    SELECT string_agg(title || ':' || status || ':' || created_at::text, ', ' ORDER BY title)
    INTO _debug
    FROM public.venue_ads
    WHERE venue_id = _venue_id;
    RAISE EXCEPTION 'The newest extra ad was not paused: %', _debug;
  END IF;

  -- Paid period ends: all four ads pause, but none is deleted.
  UPDATE public.subscriptions
  SET status = 'canceled', current_period_end = now() - interval '1 second'
  WHERE stripe_subscription_id = _subscription_id;

  SELECT count(*) FILTER (WHERE status = 'active'), count(*)
  INTO _active, _rows
  FROM public.venue_ads
  WHERE venue_id = _venue_id;
  IF _active <> 0 OR _rows <> 4 THEN
    RAISE EXCEPTION 'Expiry expected 0 active and 4 retained ads, got % and %', _active, _rows;
  END IF;

  -- Upgrading restores capacity; the owner can reactivate the retained ads.
  UPDATE public.subscriptions
  SET price_id = 'business_pro_monthly', status = 'active',
      current_period_end = now() + interval '1 month'
  WHERE stripe_subscription_id = _subscription_id;
  UPDATE public.venue_ads SET status = 'active' WHERE venue_id = _venue_id;

  SELECT count(*) INTO _active
  FROM public.venue_ads
  WHERE venue_id = _venue_id AND status = 'active';
  IF _active <> 4 THEN
    RAISE EXCEPTION 'Upgrade expected 4 reactivatable ads, got %', _active;
  END IF;

  INSERT INTO business_ad_pause_test_result VALUES
    ('PASS: downgrade pauses newest extras, expiry pauses all, upgrade allows reactivation');
END;
$$;

SELECT result FROM business_ad_pause_test_result;
ROLLBACK;
