import { useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useProfile } from '@/hooks/useProfile';
import type { FeedAd } from '@/lib/feedAds';

/** Ads that fit the signed-in guest. Fit, consent, age and frequency are decided server-side. */
export const useFeedAds = (enabled = true) => {
  const { data: profile } = useProfile();
  const isGuest = !!profile?.id && profile.role !== 'venue_owner';
  return useQuery({
    queryKey: ['feed-ads', profile?.id],
    enabled: enabled && isGuest,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<FeedAd[]> => {
      const { data, error } = await supabase.rpc('feed_ads', { _limit: 3 });
      if (error) throw error;
      return (data ?? []) as FeedAd[];
    },
  });
};

// Counting must never block or break the feed.
const quiet = (call: PromiseLike<unknown>) => void Promise.resolve(call).then(undefined, () => undefined);

export const recordAdImpression = (adId: string) => quiet(supabase.rpc('record_ad_impression', { _ad_id: adId }));
export const recordAdClick = (adId: string) => quiet(supabase.rpc('record_ad_click', { _ad_id: adId }));

/** "Nicht interessiert": the ad never comes back for this guest. */
export const useDismissAd = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (adId: string) => {
      const { error } = await supabase.rpc('dismiss_ad', { _ad_id: adId });
      if (error) throw error;
    },
    onSuccess: (_d, adId) => {
      qc.setQueriesData<FeedAd[]>({ queryKey: ['feed-ads'] }, (ads) => ads?.filter((a) => a.ad_id !== adId));
    },
  });
};

const seenVenues = new Set<string>();

/**
 * A guest opened a venue: counts as interest for that venue's ads. The server keeps it only for
 * guests who agreed to marketing, once per day, for 30 days — and nobody can read it back.
 */
export const recordAdInterest = (venueId: string | null | undefined) => {
  if (!venueId || seenVenues.has(venueId)) return;
  seenVenues.add(venueId);
  quiet(supabase.rpc('record_ad_interest', { _venue_id: venueId }));
};

/** Reports a finished search; the server keeps it only when it names a known genre, drink, venue type or venue. */
export const useAdSearchSignal = (term: string) => {
  const last = useRef('');
  useEffect(() => {
    const clean = term.trim().toLowerCase();
    if (clean.length < 3 || clean.length > 40 || clean === last.current) return;
    const timer = window.setTimeout(() => {
      last.current = clean;
      quiet(supabase.rpc('record_ad_search', { _term: clean }));
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [term]);
};
