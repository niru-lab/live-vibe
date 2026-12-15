/**
 * Columns of `venues` that anon/authenticated may SELECT (migration 0016, column-level grants).
 * Never use select('*') on venues: it includes private contact columns (phone, whatsapp_ok,
 * contact_name, register_number) and fails with "permission denied". Admins use admin_venue_contacts().
 */
export const VENUE_PUBLIC_COLUMNS =
  'id,name,description,category,venue_type,address,address_street,address_zip,address_city,address_skipped,city,latitude,longitude,capacity,image_url,logo_url,website,imprint_url,opening_hours,offerings,price_tier,day_pattern,time_slots,owner_profile_id,is_verified,verification_status,verification_tier,verified_at,created_at,updated_at' as const;
