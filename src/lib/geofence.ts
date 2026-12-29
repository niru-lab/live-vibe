// Background "Deal hier einlösbar" reminders via iOS region monitoring (native plugin FeyrnGeofence,
// ios/App/App/FeyrnGeofence.swift). Only with the user's voluntary "Immer" location permission —
// claiming and redeeming never require it (Apple 5.1.1, DSGVO).
import { Capacitor, registerPlugin } from '@capacitor/core';

export type AlwaysStatus = 'unavailable' | 'notDetermined' | 'whenInUse' | 'always' | 'denied' | 'restricted';

/** One monitored place. Times are epoch milliseconds; the native side only notifies inside [startsAt, endsAt). */
export interface GeofenceRegion {
  id: string;
  venueId: string;
  lat: number;
  lng: number;
  radius: number;
  title: string;
  body: string;
  url: string;
  startsAt: number;
  endsAt: number;
}

interface FeyrnGeofencePlugin {
  status(): Promise<{ authorization: AlwaysStatus; regions: number }>;
  requestAlways(): Promise<{ authorization: AlwaysStatus }>;
  setRegions(opts: { regions: GeofenceRegion[] }): Promise<{ count: number }>;
  clear(): Promise<void>;
  consumeRecentTrigger(): Promise<{ url?: string | null }>;
}

const Native = registerPlugin<FeyrnGeofencePlugin>('FeyrnGeofence');

export const MAX_REGIONS = 20; // iOS limit per app
export const REGION_RADIUS_M = 150;

export const geofenceAvailable = (): boolean => {
  try {
    return Capacitor.getPlatform() === 'ios' && Capacitor.isPluginAvailable('FeyrnGeofence');
  } catch {
    return false;
  }
};

export async function alwaysStatus(): Promise<AlwaysStatus> {
  if (!geofenceAvailable()) return 'unavailable';
  try { return (await Native.status()).authorization; } catch { return 'unavailable'; }
}

export async function requestAlways(): Promise<AlwaysStatus> {
  if (!geofenceAvailable()) return 'unavailable';
  try { return (await Native.requestAlways()).authorization; } catch { return 'unavailable'; }
}

export async function setRegions(regions: GeofenceRegion[]): Promise<void> {
  if (!geofenceAvailable()) return;
  try { await Native.setRegions({ regions }); } catch { /* best effort */ }
}

export async function clearRegions(): Promise<void> {
  if (!geofenceAvailable()) return;
  try { await Native.clear(); } catch { /* best effort */ }
}

/** URL of a reminder that fired in the last minutes (so opening the app lands on the deal). */
export async function consumeRecentTrigger(): Promise<string | null> {
  if (!geofenceAvailable()) return null;
  try { return (await Native.consumeRecentTrigger()).url ?? null; } catch { return null; }
}

// ── pure: which places to watch ──────────────────────────────────────────────────────
export interface GeofenceCandidate {
  kind: 'claimed' | 'new';
  offerId: string;
  venueId: string;
  venueName: string;
  lat: number | null;
  lng: number | null;
  title: string;
  displayText: string | null;
  startsAt: string;
  endsAt: string;
}

const distanceM = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = 6_371_000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
};

/**
 * One region per venue (a claimed deal wins over a new one), only deals that still run, nearest first
 * (or soonest ending without a position), at most 20.
 */
export function buildRegions(candidates: GeofenceCandidate[], now: Date = new Date(), here?: { lat: number; lng: number } | null): GeofenceRegion[] {
  const t = now.getTime();
  const byVenue = new Map<string, GeofenceCandidate>();
  for (const c of candidates) {
    if (c.lat == null || c.lng == null || !Number.isFinite(c.lat) || !Number.isFinite(c.lng)) continue;
    const end = new Date(c.endsAt).getTime();
    if (!(end > t)) continue;
    if (new Date(c.startsAt).getTime() > t + 24 * 3_600_000) continue;
    const prev = byVenue.get(c.venueId);
    if (!prev || (prev.kind === 'new' && c.kind === 'claimed') || (prev.kind === c.kind && new Date(prev.endsAt).getTime() < end)) {
      byVenue.set(c.venueId, c);
    }
  }
  const list = [...byVenue.values()].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'claimed' ? -1 : 1;
    if (here) return distanceM(here, { lat: a.lat!, lng: a.lng! }) - distanceM(here, { lat: b.lat!, lng: b.lng! });
    return new Date(a.endsAt).getTime() - new Date(b.endsAt).getTime();
  });
  return list.slice(0, MAX_REGIONS).map((c) => ({
    id: `feyrn-${c.venueId}`,
    venueId: c.venueId,
    lat: c.lat!,
    lng: c.lng!,
    radius: REGION_RADIUS_M,
    title: c.kind === 'claimed' ? '📍 Dein Deal ist hier einlösbar' : '📍 Deal in deiner Nähe',
    body: `${c.venueName}: ${c.displayText ? `${c.displayText} · ` : ''}${c.title}`,
    url: c.kind === 'claimed' ? '/deals' : `/venues/${c.venueId}`,
    startsAt: new Date(c.startsAt).getTime(),
    endsAt: new Date(c.endsAt).getTime(),
  }));
}
