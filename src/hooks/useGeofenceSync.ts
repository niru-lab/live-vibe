import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useProfile } from '@/hooks/useProfile';
import { useDealWallet } from '@/hooks/useDealWallet';
import { useMyStampCards } from '@/hooks/useStampCards';
import { usePushPreferences } from '@/hooks/usePushPreferences';
import { readPosition } from '@/lib/geo';
import {
  alwaysStatus, buildRegions, clearRegions, consumeRecentTrigger, geofenceAvailable, setRegions, type GeofenceCandidate,
} from '@/lib/geofence';
import { walletCardState } from '@/lib/offers';

const MIN_GAP_MS = 10 * 60_000;

/**
 * Keeps the iPhone's watched places in sync (only with "Immer" + location consent on):
 * claimed deals ("Dein Deal ist hier einlösbar") and automated deals of venues the guest follows or
 * holds a card of. Runs on start, when the wallet changes and when the app comes back — at most every 10 min.
 * Without consent everything is removed at once.
 */
/** `enabled`: location consent; undefined while it is still loading (then nothing happens). */
export const useGeofenceSync = (enabled: boolean | undefined) => {
  const navigate = useNavigate();
  const { data: profile } = useProfile();
  const { data: wallet } = useDealWallet();
  const { data: cards } = useMyStampCards();
  const { data: prefs } = usePushPreferences(profile?.id);
  const last = useRef<{ at: number; key: string }>({ at: 0, key: '' });
  const available = geofenceAvailable();

  const pushAllowed = !prefs || (prefs.enabled !== false && prefs.event_enabled !== false);
  const walletKey = (wallet ?? []).map((w) => `${w.activation_id}:${w.status}`).join(',');
  const cardKey = (cards ?? []).map((c) => c.venue_id).join(',');

  // Consent off / push off: forget all places right away.
  useEffect(() => {
    if (!available) return;
    if (enabled === false || (enabled && !pushAllowed)) { last.current = { at: 0, key: '' }; void clearRegions(); }
  }, [available, enabled, pushAllowed]);

  useEffect(() => {
    if (!available || !enabled || !pushAllowed || !profile?.id) return;
    let cancelled = false;

    const sync = async (force: boolean) => {
      const key = `${walletKey}|${cardKey}`;
      if (!force && key === last.current.key && Date.now() - last.current.at < MIN_GAP_MS) return;
      if ((await alwaysStatus()) !== 'always') { void clearRegions(); return; }
      const candidates: GeofenceCandidate[] = [];

      const claimed = (wallet ?? []).filter((w) => w.status === 'active' && walletCardState(w) !== 'expired');
      const cardVenues = (cards ?? []).map((c) => c.venue_id);

      const { data: follows } = await supabase.from('follows').select('following_id').eq('follower_id', profile.id).limit(500);
      const followed = (follows ?? []).map((f) => f.following_id);
      const venueFilter: string[] = [];
      if (cardVenues.length) venueFilter.push(`id.in.(${cardVenues.join(',')})`);
      if (followed.length) venueFilter.push(`owner_profile_id.in.(${followed.join(',')})`);
      const claimedVenues = [...new Set(claimed.map((w) => w.venue_id))];
      if (claimedVenues.length) venueFilter.push(`id.in.(${claimedVenues.join(',')})`);
      if (!venueFilter.length) { await setRegions([]); return; }

      const { data: venues } = await supabase.from('venues').select('id, name, latitude, longitude').or(venueFilter.join(',')).limit(200);
      const vMap = new Map((venues ?? []).map((v) => [v.id, v]));

      for (const w of claimed) {
        const v = vMap.get(w.venue_id);
        candidates.push({
          kind: 'claimed', offerId: w.offer_id, venueId: w.venue_id, venueName: w.venue_name, lat: v?.latitude ?? null, lng: v?.longitude ?? null,
          title: w.title, displayText: w.display_text, startsAt: w.starts_at, endsAt: w.ends_at,
        });
      }

      const newVenueIds = (venues ?? []).map((v) => v.id).filter((id) => !claimedVenues.includes(id));
      if (newVenueIds.length) {
        const now = new Date();
        const { data: offers } = await supabase.from('venue_offers')
          .select('id, venue_id, title, display_text, starts_at, ends_at')
          .in('venue_id', newVenueIds)
          .eq('auto_nearby', true)
          .in('status', ['scheduled', 'active'])
          .gt('ends_at', now.toISOString())
          .lt('starts_at', new Date(now.getTime() + 24 * 3_600_000).toISOString())
          .limit(100);
        for (const o of offers ?? []) {
          const v = vMap.get(o.venue_id);
          if (!v) continue;
          candidates.push({
            kind: 'new', offerId: o.id, venueId: o.venue_id, venueName: v.name, lat: v.latitude, lng: v.longitude,
            title: o.title, displayText: o.display_text, startsAt: o.starts_at, endsAt: o.ends_at,
          });
        }
      }
      if (cancelled) return;
      await setRegions(buildRegions(candidates, new Date(), await readPosition()));
      last.current = { at: Date.now(), key };
    };

    const onVisible = async () => {
      if (document.visibilityState !== 'visible') return;
      const url = await consumeRecentTrigger();
      if (url && !cancelled) navigate(url);
      void sync(false).catch(() => undefined);
    };

    void onVisible();
    document.addEventListener('visibilitychange', onVisible);
    return () => { cancelled = true; document.removeEventListener('visibilitychange', onVisible); };
  }, [available, enabled, pushAllowed, profile?.id, walletKey, cardKey, wallet, cards, navigate]);
};
