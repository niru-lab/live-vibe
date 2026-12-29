import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { useProfile } from '@/hooks/useProfile';
import type { Database } from '@/integrations/supabase/types';
import type { MessageFrequency, MyStampCard, StampCard, StampCardSettings, StampCardStats, StampScanResult } from '@/lib/stampCards';

// Contract of drizzle/migrations/0028_stamp_cards.sql. Keep generated types untouched.
type StampFunctions = {
  save_stamp_card: { Args: { _venue_id: string; _reward: string; _stamps_required: number; _category: string }; Returns: string };
  set_stamp_card_status: { Args: { _card_id: string; _status: string }; Returns: undefined };
  activate_stamp_card: { Args: { _card_id: string }; Returns: string };
  my_stamp_cards: { Args: Record<PropertyKey, never>; Returns: MyStampCard[] };
  scan_stamp_code: { Args: { _venue_id: string; _code: string }; Returns: StampScanResult[] };
  venue_stamp_card_stats: { Args: { _venue_id: string }; Returns: StampCardStats[] };
  // migration 0038
  owner_stamp_card_settings: { Args: { _venue_id: string }; Returns: StampCardSettings[] };
  set_stamp_card_options: { Args: { _card_id: string; _ends_at: string | null; _max_members: number | null }; Returns: undefined };
  set_stamp_card_messages: { Args: { _card_id: string; _frequency: string; _days: number[]; _time: string; _text: string | null }; Returns: undefined };
  rotate_stamp_counter_token: { Args: { _card_id: string }; Returns: string };
  set_stamp_card_muted: { Args: { _member_id: string; _muted: boolean }; Returns: undefined };
};
type StampDatabase = Omit<Database, 'public'> & {
  public: Omit<Database['public'], 'Functions'> & {
    Functions: Omit<Database['public']['Functions'], keyof StampFunctions> & StampFunctions;
  };
};
const stampClient = supabase as unknown as SupabaseClient<StampDatabase>;

const CARD_COLUMNS = 'id, venue_id, reward, stamps_required, category, min_age, status';

/** The venue's live card as guests see it (active only; RLS hides paused cards and 18+ cards from minors). */
export const useVenueStampCard = (venueId: string | null | undefined) =>
  useQuery({
    queryKey: ['venue-stamp-card', venueId],
    enabled: !!venueId,
    staleTime: 60_000,
    queryFn: async (): Promise<StampCard | null> => {
      const { data, error } = await stampClient
        .from('venue_stamp_cards')
        .select(CARD_COLUMNS)
        .eq('venue_id', venueId!)
        .eq('status', 'active')
        .maybeSingle();
      if (error) throw error;
      return (data as StampCard | null) ?? null;
    },
  });

/** Owner view (Feyrn for Business): the venue's current card incl. paused. */
export const useOwnerStampCard = (venueId: string | null | undefined) =>
  useQuery({
    queryKey: ['owner-stamp-card', venueId],
    enabled: !!venueId,
    queryFn: async (): Promise<StampCard | null> => {
      const { data, error } = await stampClient
        .from('venue_stamp_cards')
        .select(CARD_COLUMNS)
        .eq('venue_id', venueId!)
        .in('status', ['active', 'paused'])
        .maybeSingle();
      if (error) throw error;
      return (data as StampCard | null) ?? null;
    },
  });

export const useStampCardStats = (venueId: string | null | undefined, enabled = true) =>
  useQuery({
    queryKey: ['stamp-card-stats', venueId],
    enabled: !!venueId && enabled,
    refetchInterval: 60_000,
    queryFn: async (): Promise<StampCardStats | null> => {
      const { data, error } = await stampClient.rpc('venue_stamp_card_stats', { _venue_id: venueId! });
      if (error) throw error;
      return (Array.isArray(data) ? data[0] : data) ?? null;
    },
  });

/** Owner (FFB): counter QR, validity, member messages (migration 0038). Null until the migration runs. */
export const useOwnerStampCardSettings = (venueId: string | null | undefined, enabled = true) =>
  useQuery({
    queryKey: ['owner-stamp-card-settings', venueId],
    enabled: !!venueId && enabled,
    retry: false,
    queryFn: async (): Promise<StampCardSettings | null> => {
      const { data, error } = await stampClient.rpc('owner_stamp_card_settings', { _venue_id: venueId! });
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      return row ? { ...row, message_days: (row.message_days ?? []).map(Number) } : null;
    },
  });

const invalidateSettings = (qc: ReturnType<typeof useQueryClient>, venueId: string) => {
  qc.invalidateQueries({ queryKey: ['owner-stamp-card-settings', venueId] });
  qc.invalidateQueries({ queryKey: ['owner-stamp-card', venueId] });
};

export const useSetStampCardOptions = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { venueId: string; cardId: string; endsAt: string | null; maxMembers: number | null }) => {
      const { error } = await stampClient.rpc('set_stamp_card_options', { _card_id: v.cardId, _ends_at: v.endsAt, _max_members: v.maxMembers });
      if (error) throw error;
    },
    onSuccess: (_r, v) => invalidateSettings(qc, v.venueId),
  });
};

export const useSetStampCardMessages = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { venueId: string; cardId: string; frequency: MessageFrequency; days: number[]; time: string; text: string }) => {
      const { error } = await stampClient.rpc('set_stamp_card_messages', {
        _card_id: v.cardId, _frequency: v.frequency, _days: v.days, _time: v.time, _text: v.text.trim() || null,
      });
      if (error) throw error;
    },
    onSuccess: (_r, v) => invalidateSettings(qc, v.venueId),
  });
};

export const useRotateCounterToken = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { venueId: string; cardId: string }) => {
      const { data, error } = await stampClient.rpc('rotate_stamp_counter_token', { _card_id: v.cardId });
      if (error) throw error;
      return data as string;
    },
    onSuccess: (_r, v) => invalidateSettings(qc, v.venueId),
  });
};

const invalidateOwner = (qc: ReturnType<typeof useQueryClient>, venueId: string) => {
  qc.invalidateQueries({ queryKey: ['owner-stamp-card', venueId] });
  qc.invalidateQueries({ queryKey: ['venue-stamp-card', venueId] });
  qc.invalidateQueries({ queryKey: ['stamp-card-stats', venueId] });
};

export const useSaveStampCard = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { venueId: string; reward: string; stampsRequired: number; category: string }) => {
      const { data, error } = await stampClient.rpc('save_stamp_card', {
        _venue_id: v.venueId, _reward: v.reward.trim(), _stamps_required: v.stampsRequired, _category: v.category,
      });
      if (error) throw error;
      return data as string;
    },
    onSuccess: (_id, v) => invalidateOwner(qc, v.venueId),
  });
};

export const useSetStampCardStatus = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { venueId: string; cardId: string; status: 'active' | 'paused' | 'archived' }) => {
      const { error } = await stampClient.rpc('set_stamp_card_status', { _card_id: v.cardId, _status: v.status });
      if (error) throw error;
    },
    onSuccess: (_r, v) => invalidateOwner(qc, v.venueId),
  });
};

const cacheKey = (profileId: string) => `feyrn.stamp-cards.${profileId}`;
function readCache(profileId: string): MyStampCard[] | undefined {
  try {
    const raw = localStorage.getItem(cacheKey(profileId));
    return raw ? (JSON.parse(raw) as MyStampCard[]) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The guest's own stamp cards (shown in the profile). Cached on the device so the QR code still opens
 * without reception; polled every few seconds while a card is flipped so the new stamp appears right after the scan.
 */
export const useMyStampCards = (opts?: { live?: boolean }) => {
  const { data: profile } = useProfile();
  const query = useQuery({
    queryKey: ['my-stamp-cards', profile?.id],
    enabled: !!profile?.id,
    networkMode: 'offlineFirst',
    staleTime: 30_000,
    refetchInterval: opts?.live ? 3_000 : 60_000,
    initialData: () => (profile?.id ? readCache(profile.id) : undefined),
    initialDataUpdatedAt: 0,
    queryFn: async (): Promise<MyStampCard[]> => {
      const { data, error } = await stampClient.rpc('my_stamp_cards');
      if (error) throw error;
      return data ?? [];
    },
  });

  useEffect(() => {
    if (!profile?.id || !query.data || query.isPlaceholderData) return;
    try { localStorage.setItem(cacheKey(profile.id), JSON.stringify(query.data)); } catch { /* storage full */ }
  }, [profile?.id, query.data, query.isPlaceholderData]);

  return query;
};

export const useActivateStampCard = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (cardId: string) => {
      const { data, error } = await stampClient.rpc('activate_stamp_card', { _card_id: cardId });
      if (error) throw error;
      return data as string;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['my-stamp-cards'] }),
  });
};

/** Bar scanner: stamp ('S…') or redeem a reward ('R…'). */
export const useScanStampCode = () =>
  useMutation({
    mutationFn: async (v: { venueId: string; code: string }): Promise<StampScanResult> => {
      const { data, error } = await stampClient.rpc('scan_stamp_code', { _venue_id: v.venueId, _code: v.code });
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      if (!row) throw new Error('empty result');
      return row;
    },
  });

export const activateErrorMessage = (e: unknown): string => {
  const m = String(e instanceof Error ? e.message : (e as { message?: string })?.message ?? e);
  if (m.includes('card_age_restricted')) return 'Diese Stempelkarte gibt es erst ab 18.';
  if (m.includes('card_own_venue')) return 'Bei deiner eigenen Location kannst du nicht sammeln.';
  if (m.includes('card_unavailable')) return 'Diese Stempelkarte ist gerade nicht verfügbar.';
  if (m.includes('card_expired')) return 'Diese Stempelkarte ist abgelaufen.';
  if (m.includes('card_full')) return 'Alle Stempelkarten sind schon vergeben.';
  return 'Konnte die Stempelkarte nicht aktivieren. Bitte nochmal versuchen.';
};

/** Guest: mute / unmute the venue's messages for one card (migration 0038). */
export const useSetStampCardMuted = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { memberId: string; muted: boolean }) => {
      const { error } = await stampClient.rpc('set_stamp_card_muted', { _member_id: v.memberId, _muted: v.muted });
      if (error) throw error;
    },
    onSuccess: (_d, v) => {
      qc.setQueriesData<MyStampCard[]>({ queryKey: ['my-stamp-cards'] }, (old) =>
        old?.map((c) => (c.member_id === v.memberId ? { ...c, muted: v.muted } : c)));
    },
  });
};
