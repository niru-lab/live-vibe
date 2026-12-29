import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { useLocationConsent } from '@/hooks/useLocationConsent';
import { readFix, type LocationFix } from '@/lib/geo';
import { askLocation } from '@/lib/locationAsk';
import { dealHoldMessage } from '@/lib/offers';
import { guestStampMessage } from '@/lib/stampCards';

// Contract of drizzle/migrations/0038_stamp_deal_v2.sql. Keep generated types untouched.
export interface CounterStampRow {
  result: string; card_id: string | null; venue_id: string | null; venue_name: string | null; reward: string | null;
  stamps: number | null; stamps_required: number | null; open_rewards: number | null;
}
export interface RewardHoldRow { result: string; reward: string | null; venue_name: string | null; redeemed_at: string | null }
export interface DealHoldRow { result: string; offer_title: string | null; display_text: string | null; venue_name: string | null; redeemed_at: string | null }

type Fix = { _lat: number; _lng: number; _accuracy: number | null };
type OnSiteFunctions = {
  stamp_by_counter: { Args: { _token: string } & Fix; Returns: CounterStampRow[] };
  redeem_stamp_reward_by_hold: { Args: { _reward_id: string } & Fix; Returns: RewardHoldRow[] };
  redeem_deal_by_hold: { Args: { _activation_id: string } & Fix; Returns: DealHoldRow[] };
};
type OnSiteDatabase = Omit<Database, 'public'> & {
  public: Omit<Database['public'], 'Functions'> & { Functions: Database['public']['Functions'] & OnSiteFunctions };
};
const onSiteClient = supabase as unknown as SupabaseClient<OnSiteDatabase>;

/** Outcome shown to the guest: the server result plus the copy for it. */
export interface OnSiteOutcome<Row> {
  ok: boolean;
  title: string;
  hint: string;
  result: string;
  row: Row | null;
}

export class OnSiteError extends Error {
  constructor(public code: 'location_off' | 'offline' | 'too_many_attempts' | 'failed', message: string) {
    super(message);
  }
}

/**
 * Location for an on-site action: switches the user's location consent on if needed (that asks the OS),
 * then reads one fresh, precise position. Throws OnSiteError('location_off') if that's not possible.
 */
export const useOnSiteFix = () => {
  const consent = useLocationConsent();
  return async (): Promise<LocationFix> => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new OnSiteError('offline', 'Keine Verbindung – Stempeln und Einlösen brauchen Internet.');
    }
    const enabled = consent.status ? consent.enabled : await consent.refresh().catch(() => false);
    if (!enabled) {
      // Explain first (sheet), then the OS prompt; without a mounted sheet ask the OS directly.
      const on = await askLocation('deal');
      if (!on) throw new OnSiteError('location_off', 'Ohne Standort können wir nicht prüfen, ob du vor Ort bist.');
    }
    const fix = await readFix();
    if (!fix) throw new OnSiteError('location_off', 'Dein Standort ist gerade nicht verfügbar. Ist er in den Einstellungen erlaubt?');
    return fix;
  };
};

const toFix = (f: LocationFix): Fix => ({ _lat: f.lat, _lng: f.lng, _accuracy: f.accuracy });
const firstRow = <T,>(data: T[] | T | null): T | null => (Array.isArray(data) ? data[0] ?? null : data);
const rpcError = (e: { message?: string }) =>
  e.message?.includes('too_many_attempts')
    ? new OnSiteError('too_many_attempts', 'Zu viele Versuche – warte ein paar Minuten.')
    : new OnSiteError('failed', 'Das hat nicht geklappt. Bitte nochmal versuchen.');

/** Scan the counter QR: one stamp per day, only on site. */
export const useStampByCounter = () => {
  const qc = useQueryClient();
  const getFix = useOnSiteFix();
  return useMutation({
    mutationFn: async (token: string): Promise<OnSiteOutcome<CounterStampRow>> => {
      const fix = await getFix();
      const { data, error } = await onSiteClient.rpc('stamp_by_counter', { _token: token, ...toFix(fix) });
      if (error) throw rpcError(error);
      const row = firstRow(data);
      const msg = guestStampMessage(row?.result);
      return { ...msg, result: row?.result ?? 'not_found', row };
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['my-stamp-cards'] }),
  });
};

/** Redeem an open stamp-card reward by press-and-hold. */
export const useRedeemRewardByHold = () => {
  const qc = useQueryClient();
  const getFix = useOnSiteFix();
  return useMutation({
    mutationFn: async (rewardId: string): Promise<OnSiteOutcome<RewardHoldRow>> => {
      const fix = await getFix();
      const { data, error } = await onSiteClient.rpc('redeem_stamp_reward_by_hold', { _reward_id: rewardId, ...toFix(fix) });
      if (error) throw rpcError(error);
      const row = firstRow(data);
      const msg = guestStampMessage(row?.result);
      return { ...msg, result: row?.result ?? 'not_found', row };
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['my-stamp-cards'] }),
  });
};

/** Redeem a claimed deal by press-and-hold. */
export const useRedeemDealByHold = () => {
  const qc = useQueryClient();
  const getFix = useOnSiteFix();
  return useMutation({
    mutationFn: async (activationId: string): Promise<OnSiteOutcome<DealHoldRow>> => {
      const fix = await getFix();
      const { data, error } = await onSiteClient.rpc('redeem_deal_by_hold', { _activation_id: activationId, ...toFix(fix) });
      if (error) throw rpcError(error);
      const row = firstRow(data);
      const msg = dealHoldMessage(row?.result);
      return { ...msg, result: row?.result ?? 'expired', row };
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['deal-wallet'] });
      qc.invalidateQueries({ queryKey: ['venue-offers'] });
    },
  });
};
