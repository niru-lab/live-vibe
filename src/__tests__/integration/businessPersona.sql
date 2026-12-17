-- Run with supabase--run_sql; all fixtures roll back.
BEGIN;
CREATE TEMP TABLE business_persona_results (result text);
DO $$
DECLARE
  owner_profile uuid; owner_user uuid; staff_user uuid;
  venue uuid := gen_random_uuid();
  blocked boolean; response jsonb;
BEGIN
  SELECT id, user_id INTO owner_profile, owner_user FROM public.profiles WHERE user_id IS NOT NULL ORDER BY created_at LIMIT 1;
  SELECT user_id INTO staff_user FROM public.profiles WHERE user_id IS NOT NULL AND user_id <> owner_user ORDER BY created_at LIMIT 1;
  INSERT INTO public.venues (id, name, category, owner_profile_id, city) VALUES (venue, 'TEST persona rollback', 'bar', owner_profile, 'Stuttgart');
  INSERT INTO public.venue_staff (venue_id, user_id, added_by) VALUES (venue, staff_user, owner_profile);

  PERFORM set_config('request.jwt.claim.sub', staff_user::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', staff_user, 'role', 'authenticated')::text, true);
  blocked := false;
  BEGIN PERFORM public.venue_business_persona(venue, 'age', 18, 21, ''); EXCEPTION WHEN insufficient_privilege THEN blocked := true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Scan-only staff must not read the persona'; END IF;
  blocked := false;
  BEGIN PERFORM public.venue_business_live(venue); EXCEPTION WHEN insufficient_privilege THEN blocked := true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Scan-only staff must not read live numbers'; END IF;

  PERFORM set_config('request.jwt.claim.sub', owner_user::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', owner_user, 'role', 'authenticated')::text, true);
  blocked := false;
  BEGIN PERFORM public.venue_business_persona(venue, 'age', 18, 21, ''); EXCEPTION WHEN insufficient_privilege THEN blocked := true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Free must not read the persona'; END IF;

  INSERT INTO public.subscriptions (user_id, venue_id, stripe_subscription_id, stripe_customer_id, product_id, price_id, status, current_period_start, current_period_end, environment)
  VALUES (owner_user, venue, 'persona_' || gen_random_uuid()::text, 'test_customer', 'test_product', 'business_prime_monthly', 'active', now(), now()+interval '1 month', 'sandbox');
  blocked := false;
  BEGIN PERFORM public.venue_business_persona(venue, 'age', 18, 21, ''); EXCEPTION WHEN insufficient_privilege THEN blocked := true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Prime must not read the persona'; END IF;

  UPDATE public.subscriptions SET price_id = 'business_pro_monthly' WHERE venue_id = venue;
  blocked := false;
  BEGIN PERFORM public.venue_business_persona(venue, 'age', 17, 21, ''); EXCEPTION WHEN invalid_parameter_value THEN blocked := true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Ages below 18 must be rejected'; END IF;

  response := public.venue_business_persona(venue, 'age', 19, 19, '');
  IF (response->>'available')::boolean OR response->'total_floor' <> 'null'::jsonb OR response->'dimensions' <> '{}'::jsonb THEN
    RAISE EXCEPTION 'Fewer than ten people must expose neither size nor preferences';
  END IF;
  response := public.venue_business_persona(venue, 'genre', 18, 99, 'Techno');
  IF (response->>'available')::boolean OR jsonb_array_length(response->'genres') <> 0 THEN
    RAISE EXCEPTION 'Genres below ten people must not be offered or analysed';
  END IF;

  response := public.venue_business_live(venue);
  IF (response->>'going')::int <> 0 OR response->'on_site' <> 'null'::jsonb THEN RAISE EXCEPTION 'Live numbers must start empty and hide presence below three'; END IF;

  IF has_function_privilege('authenticated', 'public.business_persona_city_people(text)', 'EXECUTE')
    OR has_function_privilege('authenticated', 'public.business_persona_dimension(uuid[],text)', 'EXECUTE')
    OR has_function_privilege('anon', 'public.venue_business_persona(uuid,text,integer,integer,text)', 'EXECUTE')
    OR has_function_privilege('anon', 'public.venue_business_live(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Persona helpers and endpoints must not be public';
  END IF;
  INSERT INTO business_persona_results VALUES ('PASS: persona Pro-only, staff excluded, adults only, k=10, live presence hidden below three, helpers private');
END;
$$;
SELECT result FROM business_persona_results;
ROLLBACK;
