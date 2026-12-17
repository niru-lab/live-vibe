-- Run with supabase--run_sql; all fixtures roll back.
BEGIN;
CREATE TEMP TABLE feed_ads_results (result text);
DO $$
DECLARE
  owner_profile uuid; owner_user uuid;
  guest uuid; guest_user uuid; friend uuid;
  venue uuid := gen_random_uuid(); ad uuid := gen_random_uuid();
  n integer; s integer; parts jsonb; flag boolean; blocked boolean;
BEGIN
  SELECT id, user_id INTO owner_profile, owner_user FROM public.profiles WHERE user_id IS NOT NULL ORDER BY created_at LIMIT 1;
  SELECT id, user_id INTO guest, guest_user FROM public.profiles
    WHERE user_id IS NOT NULL AND id <> owner_profile AND COALESCE(role, '') <> 'venue_owner' ORDER BY created_at LIMIT 1;
  SELECT id INTO friend FROM public.profiles WHERE id NOT IN (owner_profile, guest) ORDER BY created_at LIMIT 1;
  IF guest IS NULL OR friend IS NULL THEN RAISE EXCEPTION 'fixtures need three profiles'; END IF;

  -- A clean guest from Hamburg who likes Techno and Cocktails, adult, agreed to marketing.
  DELETE FROM public.follows WHERE follower_id = guest;
  DELETE FROM public.likes WHERE user_id = guest;
  DELETE FROM public.blocks WHERE owner_profile IN (blocker_id, blocked_id) AND guest IN (blocker_id, blocked_id);
  UPDATE public.profiles SET music_genres = ARRAY['Techno'], favorite_drink = 'Cocktails', city = 'Hamburg',
    cities = ARRAY['Hamburg'], birthdate = DATE '2000-01-01' WHERE id = guest;
  INSERT INTO public.user_preferences (user_id, genres, preferred_days, budget_range, venue_types)
    VALUES (guest_user, '{}', '{}', NULL, '{}')
    ON CONFLICT (user_id) DO UPDATE SET genres = '{}', preferred_days = '{}', budget_range = NULL, venue_types = '{}';
  INSERT INTO public.user_consents (user_id, consent_type, granted, version, created_at)
    VALUES (guest_user, 'marketing', true, 'test', now() + interval '1 minute');

  INSERT INTO public.venues (id, name, category, owner_profile_id, city, verification_status)
    VALUES (venue, 'TEST ads rollback', 'club', owner_profile, 'Stuttgart', 'approved');
  INSERT INTO public.subscriptions (user_id, venue_id, stripe_subscription_id, stripe_customer_id, product_id, price_id, status, current_period_start, current_period_end, environment)
    VALUES (owner_user, venue, 'ads_' || gen_random_uuid()::text, 'test_customer', 'test_product', 'business_pro_monthly', 'active', now(), now() + interval '1 month', 'sandbox');
  INSERT INTO public.venue_ads (id, venue_id, created_by, title, status, reach, genres, drinks, starts_at)
    VALUES (ad, venue, owner_user, 'TEST Techno Nacht', 'active', 'germany', ARRAY['Techno'], ARRAY['Cocktails'], now() - interval '1 hour');

  SELECT is_alcohol INTO flag FROM public.venue_ads WHERE id = ad;
  IF NOT flag THEN RAISE EXCEPTION 'An ad promoting Cocktails must be flagged as alcohol'; END IF;

  -- Music 15 + drinks 10 = 25: below the threshold of 40.
  SELECT count(*) INTO n FROM public.ad_candidates(guest) c WHERE c.ad_id = ad;
  IF n <> 0 THEN RAISE EXCEPTION 'An ad below 40 points must not be shown'; END IF;

  -- Opened the venue on two different days: +15 = 40, Germany-wide reaches Hamburg.
  INSERT INTO public.ad_interest_signals (profile_id, kind, venue_id, day) VALUES
    (guest, 'venue_view', venue, current_date), (guest, 'venue_search', venue, current_date - 1);
  SELECT c.score, c.parts INTO s, parts FROM public.ad_candidates(guest) c WHERE c.ad_id = ad;
  IF s IS DISTINCT FROM 40 OR (parts->>'interest')::int <> 15 OR (parts->>'music')::int <> 15
     OR (parts->>'drinks')::int <> 10 OR (parts->>'near')::int <> 0 THEN
    RAISE EXCEPTION 'Expected 40 = interest 15 + music 15 + drinks 10, got % %', s, parts;
  END IF;

  -- Ten opens on one day count as one day of interest (8), not ten.
  UPDATE public.ad_interest_signals SET day = current_date WHERE profile_id = guest AND kind = 'venue_search';
  SELECT count(*) INTO n FROM public.ad_candidates(guest) c WHERE c.ad_id = ad;
  IF n <> 0 THEN RAISE EXCEPTION 'Interest on a single day must count only once'; END IF;
  UPDATE public.ad_interest_signals SET day = current_date - 1 WHERE profile_id = guest AND kind = 'venue_search';

  -- Reach limits: a city ad from Stuttgart does not reach Hamburg, a 100 km radius neither.
  UPDATE public.venue_ads SET reach = 'city' WHERE id = ad;
  SELECT count(*) INTO n FROM public.ad_candidates(guest) c WHERE c.ad_id = ad;
  IF n <> 0 THEN RAISE EXCEPTION 'A city ad must stay in its city'; END IF;
  UPDATE public.venue_ads SET reach = 'region' WHERE id = ad;
  SELECT count(*) INTO n FROM public.ad_candidates(guest) c WHERE c.ad_id = ad;
  IF n <> 0 THEN RAISE EXCEPTION 'A regional ad must stay within about 100 km'; END IF;
  UPDATE public.venue_ads SET reach = 'germany' WHERE id = ad;

  -- Interest fades: 8 to 14 days old counts half (15 -> 8), so 33 is below the threshold.
  UPDATE public.ad_interest_signals SET day = day - 9 WHERE profile_id = guest;
  SELECT count(*) INTO n FROM public.ad_candidates(guest) c WHERE c.ad_id = ad;
  IF n <> 0 THEN RAISE EXCEPTION 'Older interest must lose weight'; END IF;
  UPDATE public.ad_interest_signals SET day = day + 9 WHERE profile_id = guest;

  -- Someone the guest follows follows the venue: +5. Liking a post is covered by the same decay rule.
  INSERT INTO public.follows (follower_id, following_id) VALUES (guest, friend);
  INSERT INTO public.follows (follower_id, following_id) VALUES (friend, owner_profile) ON CONFLICT DO NOTHING;
  SELECT c.score, c.parts INTO s, parts FROM public.ad_candidates(guest) c WHERE c.ad_id = ad;
  IF s IS DISTINCT FROM 45 OR (parts->>'friends')::int <> 5 THEN RAISE EXCEPTION 'Shared followers must add 5, got % %', s, parts; END IF;

  -- Alcohol ads only for adults.
  UPDATE public.profiles SET birthdate = current_date - interval '17 years' WHERE id = guest;
  SELECT count(*) INTO n FROM public.ad_candidates(guest) c WHERE c.ad_id = ad;
  IF n <> 0 THEN RAISE EXCEPTION 'Alcohol ads must not reach minors'; END IF;
  UPDATE public.profiles SET birthdate = DATE '2000-01-01' WHERE id = guest;

  -- At most two impressions per day.
  INSERT INTO public.ad_impressions (ad_id, profile_id, shown) VALUES (ad, guest, 2);
  SELECT count(*) INTO n FROM public.ad_candidates(guest) c WHERE c.ad_id = ad;
  IF n <> 0 THEN RAISE EXCEPTION 'An ad must not be shown more than twice a day'; END IF;
  DELETE FROM public.ad_impressions WHERE ad_id = ad;

  -- "Nicht interessiert" removes the ad for good.
  INSERT INTO public.ad_dismissals (profile_id, ad_id, venue_id) VALUES (guest, ad, venue);
  SELECT count(*) INTO n FROM public.ad_candidates(guest) c WHERE c.ad_id = ad;
  IF n <> 0 THEN RAISE EXCEPTION 'A dismissed ad must never return'; END IF;
  DELETE FROM public.ad_dismissals WHERE ad_id = ad;

  -- Only approved venues advertise.
  UPDATE public.venues SET verification_status = 'pending' WHERE id = venue;
  SELECT count(*) INTO n FROM public.ad_candidates(guest) c WHERE c.ad_id = ad;
  IF n <> 0 THEN RAISE EXCEPTION 'Unapproved venues must not advertise'; END IF;
  UPDATE public.venues SET verification_status = 'approved' WHERE id = venue;

  -- Signals are written only through the endpoints, as the guest.
  PERFORM set_config('request.jwt.claim.sub', guest_user::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', guest_user, 'role', 'authenticated')::text, true);
  PERFORM public.record_ad_search('meine geheime suche nach lisa');
  SELECT count(*) INTO n FROM public.ad_interest_signals WHERE profile_id = guest AND kind = 'term_search';
  IF n <> 0 THEN RAISE EXCEPTION 'Free search text must never be stored'; END IF;
  PERFORM public.record_ad_search('Techno');
  SELECT (c.parts->>'search')::int INTO s FROM public.ad_candidates(guest) c WHERE c.ad_id = ad;
  IF s IS DISTINCT FROM 10 THEN RAISE EXCEPTION 'Searching the promoted genre must add 10, got %', s; END IF;
  PERFORM public.record_ad_impression(ad); PERFORM public.record_ad_impression(ad); PERFORM public.record_ad_impression(ad);
  PERFORM public.record_ad_click(ad);
  SELECT i.shown INTO n FROM public.ad_impressions i WHERE i.ad_id = ad AND i.profile_id = guest;
  IF n <> 2 THEN RAISE EXCEPTION 'Impressions per guest and day are capped at two, got %', n; END IF;
  DELETE FROM public.ad_impressions WHERE ad_id = ad;

  -- Without marketing consent: no preferences or searches are used, stored signals are wiped,
  -- and only ads from the guest's own city remain.
  INSERT INTO public.user_consents (user_id, consent_type, granted, version, created_at)
    VALUES (guest_user, 'marketing', false, 'test', now() + interval '2 minutes');
  SELECT count(*) INTO n FROM public.ad_candidates(guest) c WHERE c.ad_id = ad;
  IF n <> 0 THEN RAISE EXCEPTION 'Without consent a far-away ad must not be shown'; END IF;
  PERFORM public.record_ad_interest(venue);
  SELECT count(*) INTO n FROM public.ad_interest_signals WHERE profile_id = guest;
  IF n <> 0 THEN RAISE EXCEPTION 'Without consent no interest may be stored and old signals must be wiped'; END IF;
  UPDATE public.profiles SET city = 'Stuttgart', cities = ARRAY['Stuttgart'] WHERE id = guest;
  SELECT c.score, c.personalized, c.parts INTO s, flag, parts FROM public.ad_candidates(guest) c WHERE c.ad_id = ad;
  IF s IS DISTINCT FROM 10 OR flag OR parts ? 'music' THEN RAISE EXCEPTION 'Without consent only the city may count, got % %', s, parts; END IF;

  -- The venue's own team never gets its own ad; the report is Pro-only and has no guest identities.
  PERFORM set_config('request.jwt.claim.sub', owner_user::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', owner_user, 'role', 'authenticated')::text, true);
  SELECT count(*) INTO n FROM public.ad_candidates(owner_profile) c WHERE c.ad_id = ad;
  IF n <> 0 THEN RAISE EXCEPTION 'Owners must not be shown their own ad'; END IF;
  parts := public.venue_ad_report(venue);
  IF jsonb_array_length(parts) <> 1 OR (parts->0) ? 'profile_id' OR (parts->0->>'impressions')::int <> 0 THEN
    RAISE EXCEPTION 'The ad report must hold totals per ad only, got %', parts;
  END IF;
  UPDATE public.subscriptions SET price_id = 'business_prime_monthly' WHERE venue_id = venue;
  blocked := false;
  BEGIN PERFORM public.venue_ad_report(venue); EXCEPTION WHEN insufficient_privilege THEN blocked := true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Prime must not read the ad report'; END IF;
  PERFORM set_config('request.jwt.claim.sub', guest_user::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', guest_user, 'role', 'authenticated')::text, true);
  blocked := false;
  BEGIN PERFORM public.venue_ad_report(venue); EXCEPTION WHEN insufficient_privilege THEN blocked := true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Guests must not read an ad report'; END IF;

  IF has_function_privilege('authenticated', 'public.ad_candidates(uuid)', 'EXECUTE')
    OR has_function_privilege('authenticated', 'public.ad_signal_allowed(uuid)', 'EXECUTE')
    OR has_function_privilege('anon', 'public.feed_ads(integer)', 'EXECUTE')
    OR has_function_privilege('anon', 'public.record_ad_search(text)', 'EXECUTE')
    OR has_table_privilege('authenticated', 'public.ad_interest_signals', 'SELECT')
    OR has_table_privilege('authenticated', 'public.ad_impressions', 'SELECT')
    OR has_table_privilege('authenticated', 'public.ad_dismissals', 'SELECT') THEN
    RAISE EXCEPTION 'Scores, signals and impressions must not be readable by app users';
  END IF;
  INSERT INTO feed_ads_results VALUES ('PASS: threshold 40, distinct days, decay, reach, friends, adults-only alcohol, 2 per day, dismissal, approved venues, consent, private signals, Pro-only report');
END;
$$;
SELECT result FROM feed_ads_results;
ROLLBACK;
