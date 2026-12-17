/** Ads from Feyrn for Business shown in the guest feed. Which ads fit a guest is decided server-side (`feed_ads`). */

export interface FeedAd {
  ad_id: string;
  title: string;
  body: string | null;
  venue_id: string;
  venue_name: string;
  venue_logo: string | null;
  venue_city: string | null;
  event_id: string | null;
}

/** An ad appears at the earliest after this many regular posts, and again after every further block. */
export const AD_FEED_INTERVAL = 5;

export type FeedItem<P> = { kind: 'post'; post: P } | { kind: 'ad'; ad: FeedAd };

export function interleaveAds<P>(posts: P[], ads: FeedAd[], every = AD_FEED_INTERVAL): FeedItem<P>[] {
  const items: FeedItem<P>[] = [];
  let next = 0;
  posts.forEach((post, index) => {
    items.push({ kind: 'post', post });
    if ((index + 1) % every === 0 && next < ads.length) items.push({ kind: 'ad', ad: ads[next++] });
  });
  return items;
}

export type AdReach = 'city' | 'region' | 'germany';

export const AD_REACH_OPTIONS: { id: AdReach; label: string; hint: string }[] = [
  { id: 'city', label: 'Meine Stadt', hint: 'Gäste aus deiner Stadt' },
  { id: 'region', label: 'Umkreis', hint: 'Bis etwa 100 km' },
  { id: 'germany', label: 'Deutschlandweit', hint: 'Alle, zu denen die Anzeige passt' },
];

export const adReachLabel = (reach: AdReach): string =>
  AD_REACH_OPTIONS.find((o) => o.id === reach)?.label ?? 'Meine Stadt';

/** Most music styles and drinks one ad can promote. Mirrored by the checks on `venue_ads`. */
export const AD_MAX_TAGS = 5;

const NON_ALCOHOLIC = new Set(['alkoholfrei', 'mate', 'kommt drauf an']);

/** Mirrors `enforce_venue_ad_targeting`: any other drink makes the ad an alcohol ad (adults only). */
export const promotesAlcohol = (drinks: string[]): boolean =>
  drinks.some((d) => d.trim() !== '' && !NON_ALCOHOLIC.has(d.trim().toLowerCase()));
