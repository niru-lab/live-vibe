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
  // migration 0038 (optional: missing until the migration runs)
  ends_at?: string | null;
  muted?: boolean;
  reward_valid_until?: string | null;
  card_ended?: boolean;
}

export type StampScanResultCode =
  | 'stamped' | 'reward_earned' | 'already_stamped' | 'reward_redeemed' | 'reward_already_redeemed'
  | 'card_paused' | 'own_card' | 'wrong_venue' | 'not_found'
  // migration 0038: counter QR + press-and-hold
  | 'no_card' | 'card_expired' | 'too_far' | 'location_off' | 'venue_location_missing' | 'reward_expired';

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
  no_card: { title: 'Noch keine Karte', hint: 'Hol dir zuerst die Stempelkarte im Profil der Location.', ok: false },
  card_expired: { title: 'Karte abgelaufen', hint: 'Diese Stempelkarte gilt nicht mehr.', ok: false },
  too_far: { title: 'Nicht vor Ort', hint: 'Stempeln geht nur direkt bei der Location.', ok: false },
  location_off: { title: 'Standort aus', hint: 'Aktiviere deinen Standort, um zu stempeln und einzulösen.', ok: false },
  venue_location_missing: { title: 'Adresse fehlt', hint: 'Die Location hat noch keine Adresse hinterlegt.', ok: false },
  reward_expired: { title: 'Belohnung abgelaufen', hint: 'Die Einlösefrist ist vorbei.', ok: false },
};

// ── v2 (migration 0038): counter QR, validity, member messages ────────────────────
export type MessageFrequency = 'off' | 'weekly_1' | 'weekly_2';

export interface StampCardSettings {
  card_id: string;
  ends_at: string | null;
  max_members: number | null;
  members: number;
  counter_token: string;
  message_frequency: MessageFrequency;
  message_days: number[];
  message_time: string; // 'HH:MM:SS'
  message_text: string | null;
  venue_has_location: boolean;
}

export const COUNTER_URL_BASE = 'https://www.feyrn.de/s/';
export const counterUrl = (token: string) => `${COUNTER_URL_BASE}${token}`;

/** Accepts the full counter URL or the bare token ('t' + 32 hex). */
export const parseCounterToken = (raw: string): string | null => {
  const v = raw.trim();
  const m = v.match(/(?:\/s\/)?(t[0-9a-f]{32})(?:[/?#].*)?$/i);
  return m ? m[1].toLowerCase() : null;
};

export const WEEKDAYS: { iso: number; short: string }[] = [
  { iso: 1, short: 'Mo' }, { iso: 2, short: 'Di' }, { iso: 3, short: 'Mi' }, { iso: 4, short: 'Do' },
  { iso: 5, short: 'Fr' }, { iso: 6, short: 'Sa' }, { iso: 7, short: 'So' },
];
export const MESSAGE_TIMES = Array.from({ length: 25 }, (_, i) => {
  const mins = 9 * 60 + i * 30; // 09:00 … 21:00
  return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
});
export const MESSAGE_TEMPLATES = [
  'Komm vorbei – dein nächster Stempel wartet!',
  'Heute ist ein guter Tag für einen Stempel ☕',
  'Neue Woche, neuer Stempel – wir freuen uns auf dich!',
];
export const daysNeeded = (f: MessageFrequency) => (f === 'weekly_2' ? 2 : f === 'weekly_1' ? 1 : 0);

/** Toggle a weekday, keeping at most the number the frequency allows (oldest pick drops out). */
export const toggleDay = (days: number[], iso: number, f: MessageFrequency): number[] => {
  if (days.includes(iso)) return days.filter((d) => d !== iso);
  const max = daysNeeded(f);
  if (max === 0) return days;
  return [...days, iso].slice(-max);
};

export const messageSettingsError = (f: MessageFrequency, days: number[], time: string, text: string): string | null => {
  if (f === 'off') return null;
  if (days.length !== daysNeeded(f)) return f === 'weekly_2' ? 'Wähle zwei Wochentage.' : 'Wähle einen Wochentag.';
  if (time < '09:00' || time > '21:00') return 'Mitteilungen gehen nur zwischen 9 und 21 Uhr raus.';
  const t = text.trim();
  if (t && (t.length < 5 || t.length > 140)) return 'Der Text braucht 5 bis 140 Zeichen.';
  return null;
};

export const stampV2ErrorMessage = (e: unknown): string => {
  const m = String(e instanceof Error ? e.message : (e as { message?: string })?.message ?? e);
  if (m.includes('ends_in_past')) return 'Das Ablaufdatum muss in der Zukunft liegen.';
  if (m.includes('invalid_max_members')) return 'Anzahl Karten: 1 bis 100.000.';
  if (m.includes('pick_one_day')) return 'Wähle einen Wochentag.';
  if (m.includes('pick_two_days')) return 'Wähle zwei Wochentage.';
  if (m.includes('invalid_time')) return 'Mitteilungen gehen nur zwischen 9 und 21 Uhr raus.';
  if (m.includes('invalid_text')) return 'Der Text braucht 5 bis 140 Zeichen.';
  if (m.includes('Could not find the function') || m.includes('does not exist')) return 'Diese Funktion wird gerade freigeschaltet – bitte später nochmal versuchen.';
  return 'Das hat nicht geklappt. Bitte nochmal versuchen.';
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
  if (c.reward_id) return 'Belohnung bereit – an der Bar „Gedrückt halten“ und dem Team zeigen.';
  if (c.card_status === 'paused') return 'Die Location hat die Karte gerade pausiert.';
  if (c.stamped_tonight) return 'Heute schon gestempelt – beim nächsten Besuch geht’s weiter.';
  const left = stampsLeft(c.stamps, c.stamps_required);
  return `Noch ${left} Stempel bis: ${c.reward}`;
};

// ── v2 guest side (counter QR + press-and-hold) ──────────────────────────────────────
/** What the guest sees after scanning the counter QR or holding to redeem a reward. */
export const GUEST_STAMP_MESSAGES: Record<StampScanResultCode, { title: string; hint: string; ok: boolean }> = {
  stamped: { title: '+1 Stempel ✅', hint: 'Bis zum nächsten Besuch!', ok: true },
  reward_earned: { title: 'Karte voll 🎉', hint: 'Deine Belohnung wartet – beim nächsten Besuch an der Bar gedrückt halten.', ok: true },
  reward_redeemed: { title: 'Belohnung eingelöst 🥂', hint: 'Zeig dem Team diesen Bildschirm.', ok: true },
  already_stamped: { title: 'Heute schon gestempelt', hint: 'Pro Tag gibt es einen Stempel – ab 6 Uhr morgens wieder.', ok: false },
  reward_already_redeemed: { title: 'Schon eingelöst', hint: 'Diese Belohnung hast du bereits bekommen.', ok: false },
  card_paused: { title: 'Karte pausiert', hint: 'Die Location hat die Stempelkarte gerade pausiert.', ok: false },
  own_card: { title: 'Eigene Location', hint: 'Als Team-Mitglied kannst du hier nicht sammeln.', ok: false },
  wrong_venue: { title: 'Falscher Spot', hint: 'Dieser QR-Code gehört zu einer anderen Location.', ok: false },
  not_found: { title: 'QR-Code unbekannt', hint: 'Dieser Theken-QR gilt nicht mehr. Frag das Team nach dem aktuellen.', ok: false },
  no_card: { title: 'Noch keine Karte', hint: 'Hol dir zuerst die Stempelkarte im Profil der Location – dann nochmal scannen.', ok: false },
  card_expired: { title: 'Karte abgelaufen', hint: 'Diese Stempelkarte gilt nicht mehr.', ok: false },
  too_far: { title: 'Nicht vor Ort', hint: 'Stempeln und Einlösen geht nur direkt bei der Location.', ok: false },
  location_off: { title: 'Standort nötig', hint: 'Schalte deinen Standort ein – nur so wissen wir, dass du vor Ort bist.', ok: false },
  venue_location_missing: { title: 'Adresse fehlt', hint: 'Die Location hat noch keine Adresse hinterlegt. Sag dem Team Bescheid.', ok: false },
  reward_expired: { title: 'Belohnung abgelaufen', hint: 'Die Einlösefrist ist leider vorbei.', ok: false },
};

export const guestStampMessage = (result: string | null | undefined) =>
  GUEST_STAMP_MESSAGES[(result as StampScanResultCode) in GUEST_STAMP_MESSAGES ? (result as StampScanResultCode) : 'not_found'];

const dateDe = (iso: string) => new Date(iso).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Berlin' });

/** Validity line under a guest's card ('' = nothing to say). */
export const stampCardValidity = (c: Pick<MyStampCard, 'ends_at' | 'card_ended' | 'reward_id' | 'reward_valid_until'>): string => {
  if (c.card_ended) {
    return c.reward_id && c.reward_valid_until ? `Karte beendet · Belohnung noch bis ${dateDe(c.reward_valid_until)} einlösbar` : 'Karte beendet';
  }
  return c.ends_at ? `Gültig bis ${dateDe(c.ends_at)}` : '';
};

/** Counter-QR deep link (https://www.feyrn.de/s/<token> or de.feyrn.app://s/<token>) → token, else null. */
export const counterTokenFromUrl = (url: string | null | undefined): string | null => {
  if (!url) return null;
  const m = url.trim().match(/^(?:https?:\/\/(?:www\.)?feyrn\.de|de\.feyrn\.app:\/)\/s\/(t[0-9a-f]{32})(?:[/?#].*)?$/i);
  return m ? m[1].toLowerCase() : null;
};

/** Custom-scheme link that opens the counter QR in the installed app. */
export const counterAppLink = (token: string) => `de.feyrn.app://s/${token}`;
