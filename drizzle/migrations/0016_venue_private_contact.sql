-- Security fix: venue contact data (owner's mobile number, WhatsApp opt-in, contact person, register
-- number) was readable by everyone through the "Venues are viewable by everyone" policy.
-- Rows stay public; these four columns are no longer selectable by anon/authenticated.
-- Admins read them via admin_venue_contacts(); owners only ever write them (onboarding).
-- NOTE: column-level grants — a NEW public column on venues must be added to the GRANT below.

REVOKE SELECT ON public.venues FROM anon, authenticated;
GRANT SELECT (
  id, name, description, category, venue_type, address, address_street, address_zip, address_city,
  address_skipped, city, latitude, longitude, capacity, image_url, logo_url, website, imprint_url,
  opening_hours, offerings, price_tier, day_pattern, time_slots, owner_profile_id, is_verified,
  verification_status, verification_tier, verified_at, created_at, updated_at
) ON public.venues TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_venue_contacts(_ids uuid[])
RETURNS TABLE(venue_id uuid, contact_name text, phone text, whatsapp_ok boolean, register_number text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY
  SELECT v.id, v.contact_name, v.phone, v.whatsapp_ok, v.register_number
  FROM public.venues v WHERE v.id = ANY (_ids[1:200]);
END $$;
REVOKE ALL ON FUNCTION public.admin_venue_contacts(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_venue_contacts(uuid[]) TO authenticated;
