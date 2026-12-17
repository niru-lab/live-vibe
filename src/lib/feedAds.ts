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

/** `region` (about 100 km) is no longer offered; older ads keep it. */
export type AdReach = 'city' | 'region' | 'cities' | 'germany';

export const AD_REACH_OPTIONS: { id: AdReach; label: string; hint: string }[] = [
  { id: 'city', label: 'Meine Stadt', hint: 'Gäste aus deiner Stadt' },
  { id: 'cities', label: 'Ausgewählte Städte', hint: 'Du wählst die Städte' },
  { id: 'germany', label: 'Deutschlandweit', hint: 'Alle, zu denen die Anzeige passt' },
];

export const adReachLabel = (reach: AdReach): string =>
  reach === 'region' ? 'Umkreis' : AD_REACH_OPTIONS.find((o) => o.id === reach)?.label ?? 'Meine Stadt';

/** Most cities one ad can target. Mirrored by the check on `venue_ads.target_cities`. */
export const AD_MAX_CITIES = 10;

/** Age groups a venue can target. Ids and limits mirror `ad_age_group` and the check on `venue_ads.age_groups`. */
export const AD_AGE_GROUPS: { id: string; label: string; min: number; max: number }[] = [
  { id: '18-21', label: '18–21', min: 18, max: 21 },
  { id: '22-26', label: '22–26', min: 22, max: 26 },
  { id: '27-30', label: '27–30', min: 27, max: 30 },
  { id: '31-35', label: '31–35', min: 31, max: 35 },
  { id: '36-45', label: '36–45', min: 36, max: 45 },
  { id: '46+', label: '46+', min: 46, max: Infinity },
];

/** The age group a guest of this age falls into; minors belong to none. */
export const adAgeGroup = (age: number | null | undefined): string | null =>
  age == null ? null : AD_AGE_GROUPS.find((g) => age >= g.min && age <= g.max)?.id ?? null;

export const adAgeGroupLabel = (id: string): string => AD_AGE_GROUPS.find((g) => g.id === id)?.label ?? id;

export interface AdAudience {
  reach: AdReach;
  target_cities: string[];
  age_groups: string[];
  genres: string[];
  drinks: string[];
  venue_types: string[];
}

/** One line describing who an ad is for, e.g. "Berlin, Hamburg · 18–21 Jahre · Techno · Club". */
export function adAudienceSummary(ad: AdAudience): string {
  const place = ad.reach === 'cities' && ad.target_cities.length > 0 ? ad.target_cities.join(', ') : adReachLabel(ad.reach);
  const ages = AD_AGE_GROUPS.filter((g) => ad.age_groups.includes(g.id)).map((g) => g.label);
  return [place, ages.length > 0 ? `${ages.join(', ')} Jahre` : null, ...ad.genres, ...ad.drinks, ...ad.venue_types]
    .filter(Boolean)
    .join(' · ');
}

/** Most music styles and drinks one ad can promote. Mirrored by the checks on `venue_ads`. */
export const AD_MAX_TAGS = 5;

const NON_ALCOHOLIC = new Set(['alkoholfrei', 'mate', 'kommt drauf an']);

/** Mirrors `enforce_venue_ad_targeting`: any other drink makes the ad an alcohol ad (adults only). */
export const promotesAlcohol = (drinks: string[]): boolean =>
  drinks.some((d) => d.trim() !== '' && !NON_ALCOHOLIC.has(d.trim().toLowerCase()));
