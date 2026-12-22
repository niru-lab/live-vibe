import { useQuery } from '@tanstack/react-query';
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { readPosition } from '@/lib/geo';

// Contract of drizzle/migrations/0030_post_city.sql. Keep generated types untouched.
type CityFunctions = {
  nearest_city: { Args: { _lat: number; _lng: number; _max_km?: number }; Returns: string | null };
};
type CityDatabase = Omit<Database, 'public'> & {
  public: Omit<Database['public'], 'Functions'> & { Functions: Database['public']['Functions'] & CityFunctions };
};
const cityClient = supabase as unknown as SupabaseClient<CityDatabase>;

export type CurrentCity =
  | { status: 'ok'; city: string }
  | { status: 'no_position' } // permission missing or no GPS fix
  | { status: 'no_city' }; // no Feyrn city within 40 km

/**
 * "Vor Ort": the Feyrn city the user is in right now. One foreground position read → nearest known city
 * (server-side lookup). The position itself is neither stored nor sent anywhere else.
 */
export const useCurrentCity = (enabled: boolean) =>
  useQuery({
    queryKey: ['current-city'],
    enabled,
    staleTime: 10 * 60_000,
    retry: false,
    queryFn: async (): Promise<CurrentCity> => {
      const pos = await readPosition();
      if (!pos) return { status: 'no_position' };
      const { data, error } = await cityClient.rpc('nearest_city', { _lat: pos.lat, _lng: pos.lng });
      if (error) throw error;
      return data ? { status: 'ok', city: data } : { status: 'no_city' };
    },
  });
