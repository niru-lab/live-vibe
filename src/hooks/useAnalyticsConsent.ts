import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/** True only when the signed-in user's latest "analytics" consent is granted. */
export const useAnalyticsConsent = (userId: string | undefined) =>
  useQuery({
    queryKey: ['analytics-consent', userId],
    enabled: !!userId,
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<boolean> => {
      const { data, error } = await supabase
        .from('user_consents')
        .select('granted')
        .eq('user_id', userId!)
        .eq('consent_type', 'analytics')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data?.granted === true;
    },
  });
