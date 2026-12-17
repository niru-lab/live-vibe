import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useProfile } from '@/hooks/useProfile';
import { VENUE_PUBLIC_COLUMNS } from '@/lib/venueColumns';
import type { BusinessPlan } from '@/lib/businessPlans';
import {
  DASHBOARD_REFRESH_MS,
  type AdReportRow,
  type AudienceSegment,
  type BusinessAudienceData,
  type BusinessDashboardData,
  type BusinessDashboardRange,
  type BusinessLiveData,
  type BusinessPersonaData,
  type PersonaAges,
  type PersonaMode,
} from '@/lib/businessDashboard';

export interface BusinessVenueOption {
  id: string;
  name: string;
  city: string | null;
}

export const useBusinessVenues = () => {
  const { data: profile, isLoading } = useProfile();
  const query = useQuery({
    queryKey: ['business-dashboard-venues', profile?.id],
    enabled: !!profile?.id,
    staleTime: 60_000,
    queryFn: async (): Promise<BusinessVenueOption[]> => {
      const { data, error } = await supabase
        .from('venues')
        .select(VENUE_PUBLIC_COLUMNS)
        .eq('owner_profile_id', profile!.id)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true });
      if (error) throw error;
      return (data ?? []).map((venue) => ({ id: venue.id, name: venue.name, city: venue.city }));
    },
  });
  return { ...query, isLoading: isLoading || query.isLoading };
};

export const useBusinessDashboardPlan = (venueId: string | undefined) => useQuery({
  queryKey: ['business-dashboard-plan', venueId],
  enabled: !!venueId,
  staleTime: 30_000,
  queryFn: async (): Promise<BusinessPlan> => {
    const { data, error } = await supabase.rpc('venue_business_plan', { _venue_id: venueId! });
    if (error) throw error;
    return data as BusinessPlan;
  },
});

const EMPTY_METRICS = { views: 0, interest: 0, going: 0, guests: 0, redeemed: 0, reviews: 0 };

const normalizeDashboard = (raw: BusinessDashboardData): BusinessDashboardData => ({
  ...raw,
  current: { ...EMPTY_METRICS, ...raw.current },
  previous: { ...EMPTY_METRICS, ...raw.previous },
  timeline: raw.timeline ?? [],
  heatmap: raw.heatmap ?? [],
  deals: raw.deals ?? [],
  redemption_hours: raw.redemption_hours ?? [],
  events: raw.events ?? [],
  reviews: raw.reviews ?? {
    available: false,
    count: 0,
    overall: null,
    music: null,
    service: null,
    drinks: null,
    wait: null,
    trend: [],
  },
  returning: raw.returning ?? { available: false, total: null, returning: null, percent: null },
  ads: raw.ads ?? { tracking_available: false, items: [] },
});

export const useBusinessDashboard = (
  venueId: string | undefined,
  range: BusinessDashboardRange,
  segment: AudienceSegment,
) => {
  const dashboard = useQuery({
    queryKey: ['business-intelligence-dashboard', venueId, range],
    enabled: !!venueId,
    staleTime: 30_000,
    refetchInterval: DASHBOARD_REFRESH_MS,
    queryFn: async (): Promise<BusinessDashboardData> => {
      const { data, error } = await supabase.rpc('venue_business_dashboard', {
        _venue_id: venueId!,
        _range: range,
      });
      if (error) throw error;
      return normalizeDashboard(data as unknown as BusinessDashboardData);
    },
  });

  const plan = dashboard.data?.plan;
  const audience = useQuery({
    queryKey: ['business-intelligence-audience', venueId, range, segment],
    enabled: !!venueId && !!plan && plan !== 'free',
    staleTime: 30_000,
    queryFn: async (): Promise<BusinessAudienceData> => {
      const { data, error } = await supabase.rpc('venue_business_audience', {
        _venue_id: venueId!,
        _segment: segment,
        _range: range,
      });
      if (error) throw error;
      return data as unknown as BusinessAudienceData;
    },
  });

  return {
    dashboard: dashboard.data,
    dashboardError: dashboard.error,
    isLoading: dashboard.isLoading,
    isRefetching: dashboard.isRefetching || audience.isRefetching,
    dataUpdatedAt: dashboard.dataUpdatedAt,
    audience: audience.data,
    audienceError: audience.error,
    audienceLoading: audience.isLoading && plan !== 'free',
    refetch: async () => {
      await dashboard.refetch();
      if (plan && plan !== 'free') await audience.refetch();
    },
  };
};

/** Tonight's counters; re-read once a minute while the dashboard is open and visible. */
export const useBusinessLive = (venueId: string | undefined) => useQuery({
  queryKey: ['business-intelligence-live', venueId],
  enabled: !!venueId,
  staleTime: 30_000,
  refetchInterval: DASHBOARD_REFRESH_MS,
  queryFn: async (): Promise<BusinessLiveData> => {
    const { data, error } = await supabase.rpc('venue_business_live', { _venue_id: venueId! });
    if (error) throw error;
    return data as unknown as BusinessLiveData;
  },
});

export interface PersonaSelection {
  mode: PersonaMode;
  ages: PersonaAges;
  genre: string;
}

/** Pro-only market persona of the venue's city; the server enforces plan, adults, consent and k = 10. */
export const useBusinessPersona = (venueId: string | undefined, enabled: boolean, selection: PersonaSelection) => useQuery({
  queryKey: ['business-intelligence-persona', venueId, selection.mode, selection.ages.min, selection.ages.max, selection.genre],
  enabled: !!venueId && enabled,
  staleTime: 5 * 60_000,
  queryFn: async (): Promise<BusinessPersonaData> => {
    const { data, error } = await supabase.rpc('venue_business_persona', {
      _venue_id: venueId!,
      _mode: selection.mode,
      _age_min: selection.ages.min,
      _age_max: selection.ages.max,
      _genre: selection.genre,
    });
    if (error) throw error;
    const raw = data as unknown as BusinessPersonaData;
    return { ...raw, genres: raw.genres ?? [], dimensions: raw.dimensions ?? {}, suggested: raw.suggested ?? null };
  },
});

/** Pro-only totals per ad (impressions, people reached, clicks); the server enforces membership and plan. */
export const useBusinessAdReport = (venueId: string | undefined, enabled: boolean) => useQuery({
  queryKey: ['business-intelligence-ads', venueId],
  enabled: !!venueId && enabled,
  staleTime: 30_000,
  refetchInterval: DASHBOARD_REFRESH_MS,
  queryFn: async (): Promise<AdReportRow[]> => {
    const { data, error } = await supabase.rpc('venue_ad_report', { _venue_id: venueId! });
    if (error) throw error;
    return (data as unknown as AdReportRow[]) ?? [];
  },
});
