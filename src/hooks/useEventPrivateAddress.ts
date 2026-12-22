import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';

// Contract of drizzle/migrations/0031_house_party_privacy.sql. Keep generated types untouched.
type PrivateFunctions = {
  event_private_address: { Args: { _event_id: string }; Returns: string | null };
  set_event_private_address: { Args: { _event_id: string; _address: string }; Returns: undefined };
};
type PrivateDatabase = Omit<Database, 'public'> & {
  public: Omit<Database['public'], 'Functions'> & { Functions: Database['public']['Functions'] & PrivateFunctions };
};
const privateClient = supabase as unknown as SupabaseClient<PrivateDatabase>;

/**
 * Exact address of a house party. The server returns it only to the host and accepted guests;
 * everyone else gets null (and sees only city + Stadtteil).
 */
export const useEventPrivateAddress = (eventId: string | null | undefined, enabled = true) =>
  useQuery({
    queryKey: ['event-private-address', eventId],
    enabled: !!eventId && enabled,
    retry: false,
    queryFn: async (): Promise<string | null> => {
      const { data, error } = await privateClient.rpc('event_private_address', { _event_id: eventId! });
      if (error) return null;
      return data ?? null;
    },
  });

export const setEventPrivateAddress = async (eventId: string, address: string) => {
  const { error } = await privateClient.rpc('set_event_private_address', { _event_id: eventId, _address: address });
  if (error) throw error;
};

export const useSetEventPrivateAddress = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ eventId, address }: { eventId: string; address: string }) => setEventPrivateAddress(eventId, address),
    onSuccess: (_r, v) => qc.invalidateQueries({ queryKey: ['event-private-address', v.eventId] }),
  });
};
