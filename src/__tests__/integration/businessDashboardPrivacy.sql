-- Run with supabase--run_sql; all test changes are rolled back.
BEGIN;
CREATE TEMP TABLE business_dashboard_test_results (result text);
DO $$
DECLARE
  owner_profile uuid;
  owner_user uuid;
  other_user uuid;
  venue uuid := gen_random_uuid();
  sub text := 'dashboard_test_' || gen_random_uuid()::text;
  response jsonb;
  blocked boolean;
BEGIN
  SELECT id, user_id INTO owner_profile, owner_user FROM public.profiles WHERE user_id IS NOT NULL ORDER BY created_at LIMIT 1;
  SELECT user_id INTO other_user FROM public.profiles WHERE user_id IS NOT NULL AND user_id <> owner_user ORDER BY created_at LIMIT 1;
  IF owner_user IS NULL OR other_user IS NULL THEN RAISE EXCEPTION 'Two existing profiles required'; END IF;
  INSERT INTO public.venues (id, name, category, owner_profile_id) VALUES (venue, 'TEST dashboard privacy rollback', 'bar', owner_profile);
  PERFORM set_config('request.jwt.claim.sub', owner_user::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', owner_user, 'role', 'authenticated')::text, true);
  response := public.venue_business_dashboard(venue, '7d');
  IF response->>'plan' <> 'free' OR jsonb_array_length(response->'timeline') <> 0 THEN RAISE EXCEPTION 'Free plan must return only its included sections'; END IF;
  blocked := false;
  BEGIN PERFORM public.venue_business_dashboard(venue, '90d'); EXCEPTION WHEN insufficient_privilege THEN blocked := true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Free must not access 90 days'; END IF;
  blocked := false;
  BEGIN PERFORM public.venue_business_dashboard(venue, NULL); EXCEPTION WHEN invalid_parameter_value THEN blocked := true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Null range must be rejected'; END IF;
  INSERT INTO public.subscriptions (user_id, venue_id, stripe_subscription_id, stripe_customer_id, product_id, price_id, status, current_period_start, current_period_end, environment)
  VALUES (owner_user, venue, sub, 'dashboard_test_customer', 'dashboard_test_product', 'business_prime_monthly', 'active', now(), now()+interval '1 month', 'sandbox');
  response := public.venue_business_dashboard(venue, '90d');
  IF response->>'plan' <> 'prime' THEN RAISE EXCEPTION 'Prime must access 90 days'; END IF;
  blocked := false;
  BEGIN PERFORM public.venue_business_dashboard(venue, '12m'); EXCEPTION WHEN insufficient_privilege THEN blocked := true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Prime must not access 12 months'; END IF;
  response := public.venue_business_audience(venue, 'guests', '7d');
  IF (response->>'available')::boolean OR response->'total' <> 'null'::jsonb OR response->'dimensions' <> '{}'::jsonb THEN RAISE EXCEPTION 'Small audience must expose neither exact size nor dimensions'; END IF;
  UPDATE public.profiles SET age=17, birthdate=NULL WHERE id=owner_profile;
  INSERT INTO public.user_consents (user_id, consent_type, granted, version, created_at) VALUES (owner_user, 'analytics', true, 'test', now()+interval '1 minute');
  IF public.business_profile_analytics_eligible(owner_profile) THEN RAISE EXCEPTION 'Minor must be excluded'; END IF;
  UPDATE public.profiles SET age=24 WHERE id=owner_profile;
  IF NOT public.business_profile_analytics_eligible(owner_profile) THEN RAISE EXCEPTION 'Consenting adult should be eligible'; END IF;
  INSERT INTO public.user_consents (user_id, consent_type, granted, version, created_at) VALUES (owner_user, 'analytics', false, 'test', now()+interval '2 minutes');
  IF public.business_profile_analytics_eligible(owner_profile) THEN RAISE EXCEPTION 'Latest refusal must override older consent'; END IF;
  IF public.business_audience_dimension(ARRAY[owner_profile], '{}'::uuid[], 'age', false) <> '[]'::jsonb THEN RAISE EXCEPTION 'Dimension below ten must be hidden'; END IF;
  PERFORM set_config('request.jwt.claim.sub', other_user::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', other_user, 'role', 'authenticated')::text, true);
  blocked := false;
  BEGIN PERFORM public.venue_business_dashboard(venue, '7d'); EXCEPTION WHEN insufficient_privilege THEN blocked := true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Nonmember must not read dashboard'; END IF;
  IF has_function_privilege('authenticated', 'public.business_audience_dimension(uuid[],uuid[],text,boolean)', 'EXECUTE') OR has_function_privilege('anon', 'public.venue_business_dashboard(uuid,text)', 'EXECUTE') THEN RAISE EXCEPTION 'Private helpers or dashboard must not be public'; END IF;
  INSERT INTO business_dashboard_test_results VALUES ('PASS: membership, plan ranges, null rejection, k=10, adult/latest-consent eligibility and private helpers');
END;
$$;
SELECT result FROM business_dashboard_test_results;
ROLLBACK;