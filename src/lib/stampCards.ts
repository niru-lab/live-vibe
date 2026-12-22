// Stempelkarten: pure helpers (kept separate so they can be unit-tested).
// Contract of drizzle/migrations/0028_stamp_cards.sql. Keep generated types untouched.

import type { OfferCategory } from '@/lib/offers';

export type StampCardStatus = 'active' | 'paused' | 'archived';

/** A venue's card as the public (or its owner) sees it. */
export interface StampCard {
  id: string;
  venue_id: string;
  reward: string;
  stamps_required: number;
  category: OfferCategory;
  min_age: number | null;
  status: StampCardStatus;
}

/** One card in the guest's profile (my_stamp_cards). */
export interface MyStampCard {
  member_id: string;
  card_id: string;
  venue_id: string;
  venue_name: string;
  venue_image_url: string | null;
  reward: string;
  category: string;
  stamps: number;
  stamps_required: number;
  card_status: StampCardStatus;
  qr_token: string;
  short_code: string;
  stamped_tonight: boolean;
  last_stamp_at: string | null;
  reward_id: string | null;
  reward_text: string | null;
  reward_qr_token: string | null;
  reward_short_code: string | null;
  reward_earned_at: string | null;
  rewards_redeemed: number;
}

export type StampScanResultCode =
  | 'stamped' | 'reward_earned' | 'already_stamped' | 'reward_redeemed' | 'reward_already_redeemed'
  | 'card_paused' | 'own_card' | 'wrong_venue' | 'not_found';

export interface StampScanResult {
  result: StampScanResultCode;
  reward: string | null;
  stamps: number | null;
  stamps_required: number | null;
  open_rewards: number | null;
  guest_username: string | null;
  guest_display_name: string | null;
  guest_avatar_url: string | null;
  at: string | null;
}

export interface StampCardStats {
  members: number;
  stamps_7d: number;
  stamps_total: number;
  rewards_earned: number;
  rewards_redeemed: number;
  recent: { at: string; result: StampScanResultCode; scanner: string }[];
}

export const STAMP_MIN = 3;
export const STAMP_MAX = 20;
export const STAMP_PRESETS = [5, 8, 10] as const;
export const REWARD_MAX = 60;
export const REWARD_SUGGESTIONS = ['1 Drink gratis', '1 Shot gratis', 'Freier Eintritt', '1 Longdrink gratis'];

export const STAMP_SCAN_MESSAGES: Record<StampScanResultCode, { title: string; hint: string; ok: boolean }> = {
  stamped: { title: 'Stempel gesetzt ✅', hint: 'Der Gast sieht den Stempel sofort auf seiner Karte.', ok: true },
  reward_earned: { title: 'Karte voll 🎉', hint: 'Stempel gesetzt – der Gast hat jetzt eine Belohnung für den nächsten Besuch.', ok: true },
  reward_redeemed: { title: 'Belohnung gültig ✅', hint: 'Belohnung ausgeben – ist jetzt verbraucht.', ok: true },
  already_stamped: { title: 'Heute schon gestempelt', hint: 'Pro Karte gibt es einen Stempel pro Abend.', ok: false },
  reward_already_redeemed: { title: 'Bereits eingelöst', hint: 'Diese Belohnung wurde schon ausgegeben.', ok: false },
  card_paused: { title: 'Karte pausiert', hint: 'Die Stempelkarte ist gerade pausiert – in Feyrn for Business wieder aktivieren.', ok: false },
  own_card: { title: 'Eigene Karte', hint: 'Team-Mitglieder können bei der eigenen Location nicht sammeln.', ok: false },
  wrong_venue: { title: 'Falscher Spot', hint: 'Diese Stempelkarte gehört zu einem anderen Spot.', ok: false },
  not_found: { title: 'Unbekannter Code', hint: 'Code prüfen oder QR-Code nochmal scannen.', ok: false },
};

export const stampScanMessage = (result: string | null | undefined) =>
  STAMP_SCAN_MESSAGES[(result as StampScanResultCode) in STAMP_SCAN_MESSAGES ? (result as StampScanResultCode) : 'not_found'];

export type ScanCode = { kind: 'deal' | 'stamp'; code: string };

/**
 * What the scanner sends where. Deals: 64-hex QR token or 6-character backup code.
 * Stempelkarte: 's'/'r' + 64 hex (QR) or 'S'/'R' + 6 characters (backup code). Dashes/spaces ignored.
 */
export const parseScanCode = (raw: string): ScanCode | null => {
  const v = raw.trim().replace(/[\s-]/g, '');
  if (/^[0-9a-f]{64}$/i.test(v)) return { kind: 'deal', code: v.toLowerCase() };
  if (/^[sr][0-9a-f]{64}$/i.test(v)) return { kind: 'stamp', code: v.toLowerCase() };
  if (/^[SR][A-Za-z0-9]{6}$/i.test(v)) return { kind: 'stamp', code: v.toUpperCase() };
  if (/^[A-Za-z0-9]{6}$/.test(v)) return { kind: 'deal', code: v.toUpperCase() };
  return null;
};

/** 'S7K4QPX' → 'S7K-4QPX' for reading out at the bar. */
export const formatStampCode = (code: string): string => {
  const c = code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return c.length === 7 ? `${c.slice(0, 3)}-${c.slice(3)}` : c;
};

export const clampStamps = (n: number) => Math.min(STAMP_MAX, Math.max(STAMP_MIN, Math.round(n || 0)));

/** How many stamps are still missing until the reward. */
export const stampsLeft = (stamps: number, required: number) => Math.max(0, required - stamps);

export const stampCardHint = (c: Pick<MyStampCard, 'stamps' | 'stamps_required' | 'reward' | 'reward_id' | 'stamped_tonight' | 'card_status'>) => {
  if (c.reward_id) return 'Belohnung bereit – tippe auf die Karte und zeig den Code an der Bar.';
  if (c.card_status === 'paused') return 'Die Location hat die Karte gerade pausiert.';
  if (c.stamped_tonight) return 'Heute schon gestempelt – beim nächsten Besuch geht’s weiter.';
  const left = stampsLeft(c.stamps, c.stamps_required);
  return `Noch ${left} Stempel bis: ${c.reward}`;
};
