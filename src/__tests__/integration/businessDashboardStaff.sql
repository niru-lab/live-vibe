-- Run with supabase--run_sql; all fixtures roll back.
BEGIN;
CREATE TEMP TABLE business_dashboard_staff_results (result text);
DO $$
DECLARE
  owner_profile uuid; owner_user uuid; staff_user uuid;
  venue uuid := gen_random_uuid();
  blocked boolean; response jsonb;
BEGIN
  SELECT id, user_id INTO owner_profile, owner_user FROM public.profiles WHERE user_id IS NOT NULL ORDER BY created_at LIMIT 1;
  SELECT user_id INTO staff_user FROM public.profiles WHERE user_id IS NOT NULL AND user_id <> owner_user ORDER BY created_at LIMIT 1;
  INSERT INTO public.venues (id, name, category, owner_profile_id) VALUES (venue, 'TEST dashboard staff rollback', 'bar', owner_profile);
  INSERT INTO public.venue_staff (venue_id, user_id, added_by) VALUES (venue, staff_user, owner_profile);
  PERFORM set_config('request.jwt.claim.sub', staff_user::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', staff_user, 'role', 'authenticated')::text, true);
  blocked := false;
  BEGIN PERFORM public.venue_business_dashboard(venue, '7d'); EXCEPTION WHEN insufficient_privilege THEN blocked := true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Scan-only staff must not read dashboard'; END IF;
  PERFORM set_config('request.jwt.claim.sub', owner_user::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', owner_user, 'role', 'authenticated')::text, true);
  INSERT INTO public.subscriptions (user_id, venue_id, stripe_subscription_id, stripe_customer_id, product_id, price_id, status, current_period_start, current_period_end, environment)
  VALUES (owner_user, venue, 'dashboard_staff_' || gen_random_uuid()::text, 'test_customer', 'test_product', 'business_pro_monthly', 'active', now(), now()+interval '1 month', 'sandbox');
  response := public.venue_business_dashboard(venue, '12m');
  IF response->>'plan' <> 'pro' THEN RAISE EXCEPTION 'Pro must read twelve months'; END IF;
  INSERT INTO business_dashboard_staff_results VALUES ('PASS: scan-only staff excluded, Pro twelve-month access allowed');
END;
$$;
SELECT result FROM business_dashboard_staff_results;
ROLLBACK;