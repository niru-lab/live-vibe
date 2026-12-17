import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useProfile } from '@/hooks/useProfile';
import { getStripeEnvironment, paymentsEnvironmentOrNull } from '@/lib/stripe';
import { planFromSubscription, type BusinessPlan } from '@/lib/businessPlans';
import type { AdReach } from '@/lib/feedAds';

export interface BusinessSubscription {
  price_id: string;
  status: string;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
}

/** The signed-in owner's venue, its plan and whether Feyrn for Business was started. */
export const useBusiness = () => {
  const { user } = useAuth();
  const { data: profile, isLoading: profileLoading } = useProfile();
  const env = paymentsEnvironmentOrNull();

  const venue = useQuery({
    queryKey: ['business-venue', profile?.id],
    enabled: !!profile?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('venues')
        .select('id, name, city, verification_status')
        .eq('owner_profile_id', profile!.id)
        .order('created_at', { ascending: true })
        .limit(1);
      if (error) throw error;
      return data?.[0] ?? null;
    },
  });
  const venueId = venue.data?.id;

  const state = useQuery({
    queryKey: ['business-state', venueId, env],
    enabled: !!venueId,
    queryFn: async () => {
      const startedReq = supabase.from('venue_business').select('venue_id').eq('venue_id', venueId!).maybeSingle();
      const subReq = env
        ? supabase
            .from('subscriptions')
            .select('price_id, status, current_period_end, cancel_at_period_end')
            .eq('venue_id', venueId!)
            .eq('environment', env)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null });
      const [started, sub] = await Promise.all([startedReq, subReq]);
      if (started.error) throw started.error;
      if (sub.error) throw sub.error;
      return { started: !!started.data, subscription: (sub.data as BusinessSubscription | null) ?? null };
    },
  });

  const subscription = state.data?.subscription ?? null;
  const plan: BusinessPlan = planFromSubscription(subscription);

  return {
    user,
    venue: venue.data ?? null,
    plan,
    subscription,
    /** A plan was picked: Kostenlos started or a paid plan is running. */
    hasChosenPlan: !!state.data?.started || plan !== 'free',
    paymentsReady: env !== null,
    isLoading: profileLoading || (!!profile?.id && venue.isPending) || (!!venueId && state.isPending),
    error: venue.error ?? state.error,
    refetch: state.refetch,
  };
};

export const useStartBusiness = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (venueId: string) => {
      const { error } = await supabase.rpc('start_venue_business', { _venue_id: venueId });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['business-state'] }),
  });
};

export interface BusinessPlanChangeResult {
  outcome: 'upgraded' | 'downgrade_scheduled';
  targetPlan: Exclude<BusinessPlan, 'free'>;
  effectiveAt?: string;
}

export const useChangeBusinessPlan = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ venueId, targetPlan }: { venueId: string; targetPlan: Exclude<BusinessPlan, 'free'> }): Promise<BusinessPlanChangeResult> => {
      const { data, error } = await supabase.functions.invoke('change-business-plan', {
        body: { venueId, targetPlan, environment: getStripeEnvironment() },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data as BusinessPlanChangeResult;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['business-state'] });
      qc.invalidateQueries({ queryKey: ['venue-ads'] });
    },
  });
};

export interface VenueAd {
  id: string;
  venue_id: string;
  title: string;
  body: string | null;
  target_city: string | null;
  starts_at: string;
  ends_at: string | null;
  status: 'draft' | 'active' | 'paused';
  created_at: string;
  reach: AdReach;
  genres: string[];
  drinks: string[];
  is_alcohol: boolean;
  event_id: string | null;
  target_cities: string[];
  age_groups: string[];
  venue_types: string[];
}

const AD_COLUMNS = 'id, venue_id, title, body, target_city, starts_at, ends_at, status, created_at, reach, genres, drinks, is_alcohol, event_id, target_cities, age_groups, venue_types';

export const useVenueAds = (venueId: string | undefined) =>
  useQuery({
    queryKey: ['venue-ads', venueId],
    enabled: !!venueId,
    queryFn: async (): Promise<VenueAd[]> => {
      const { data, error } = await supabase
        .from('venue_ads')
        .select(AD_COLUMNS)
        .eq('venue_id', venueId!)
        .order('created_at', { ascending: false })
        .order('id', { ascending: true })
        .limit(200);
      if (error) throw error;
      return (data ?? []) as VenueAd[];
    },
  });

export interface NewAd {
  venue_id: string;
  title: string;
  body: string | null;
  starts_at: string;
  ends_at: string | null;
  reach: AdReach;
  genres: string[];
  drinks: string[];
  event_id: string | null;
  target_cities: string[];
  age_groups: string[];
  venue_types: string[];
}

/** Cities an ad can target: the same active cities guests pick from when they sign up. */
export const useAdCities = () =>
  useQuery({
    queryKey: ['ad-cities'],
    staleTime: 60 * 60 * 1000,
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await supabase.from('cities').select('name').eq('is_active', true).order('name').limit(500);
      if (error) throw error;
      return (data ?? []).map((c) => String(c.name)).filter(Boolean);
    },
  });

/** Upcoming events of the venue that an ad can promote. */
export const useVenueAdEvents = (venueId: string | undefined, ownerProfileId: string | undefined) =>
  useQuery({
    queryKey: ['venue-ad-events', venueId, ownerProfileId],
    enabled: !!venueId && !!ownerProfileId,
    queryFn: async (): Promise<{ id: string; name: string; starts_at: string }[]> => {
      const { data, error } = await supabase
        .from('events')
        .select('id, name, starts_at')
        .or(`venue_id.eq.${venueId},creator_id.eq.${ownerProfileId}`)
        .is('deleted_at', null)
        .gte('starts_at', new Date().toISOString())
        .order('starts_at', { ascending: true })
        .order('id', { ascending: true })
        .limit(50);
      if (error) throw error;
      return data ?? [];
    },
  });

export const useCreateAd = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ad: NewAd) => {
      const { error } = await supabase.from('venue_ads').insert({ ...ad, status: 'draft' });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['venue-ads'] }),
  });
};

export const useSetAdStatus = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: VenueAd['status'] }) => {
      const { error } = await supabase.from('venue_ads').update({ status }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['venue-ads'] }),
  });
};

export const useDeleteAd = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('venue_ads').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['venue-ads'] }),
  });
};
