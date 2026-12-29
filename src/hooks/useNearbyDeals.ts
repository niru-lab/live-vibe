import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';

// Contract of drizzle/migrations/0029_deal_auto_nearby.sql. Keep generated types untouched.
export type NearbyDeal = {
  offer_id: string; venue_id: string; venue_name: string; title: string; display_text: string | null; distance_m: number;
};
type NearbyFunctions = {
  check_nearby_deals: { Args: { _lat: number; _lng: number }; Returns: NearbyDeal[] };
};
type NearbyDatabase = Omit<Database, 'public'> & {
  public: Omit<Database['public'], 'Functions'> & { Functions: Database['public']['Functions'] & NearbyFunctions };
};
const nearbyClient = supabase as unknown as SupabaseClient<NearbyDatabase>;

/** Banner text for a deal announced nearby. */
export const nearbyDealText = (d: Pick<NearbyDeal, 'venue_name' | 'title' | 'display_text' | 'distance_m'>, claimed = false) => ({
  title: claimed ? `📍 Dein Deal ist hier einlösbar: ${d.venue_name}` : `📍 Deal in deiner Nähe: ${d.venue_name}`,
  description: `${d.display_text ? `${d.display_text} · ` : ''}${d.title} · ${d.distance_m < 100 ? 'direkt hier' : `${Math.round(d.distance_m / 50) * 50} m entfernt`}`,
});

/**
 * "Deals automatisieren" (Stufe A): with the foreground position from the location ping, ask the server whether a
 * venue the user follows runs an automated deal within 500 m. The server applies every rule (consent, notifications,
 * follow, age, 1× per venue and night, max 3 per night) and files the notification in the bell; here we only show it.
 */
export const useNearbyDeals = () => {
  const navigate = useNavigate();
  const qc = useQueryClient();
  return useCallback(async (pos: { lat: number; lng: number }) => {
    const { data, error } = await nearbyClient.rpc('check_nearby_deals', { _lat: pos.lat, _lng: pos.lng });
    if (error || !data || data.length === 0) return;
    const deal = data[0];
    // A deal the guest already holds (wallet cache): open the wallet instead of the venue.
    const claimed = qc.getQueriesData<{ offer_id: string; status: string }[]>({ queryKey: ['deal-wallet'] })
      .some(([, items]) => !!items?.some((w) => w.offer_id === deal.offer_id && w.status === 'active'));
    const { title, description } = nearbyDealText(deal, claimed);
    toast(title, {
      description,
      duration: 10_000,
      action: claimed
        ? { label: 'Einlösen', onClick: () => navigate('/deals') }
        : { label: 'Ansehen', onClick: () => navigate(`/venues/${deal.venue_id}`) },
    });
    qc.invalidateQueries({ queryKey: ['notifications'] });
  }, [navigate, qc]);
};
