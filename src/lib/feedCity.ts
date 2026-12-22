// Feed "Meine Stadt" / "Vor Ort": pure helpers (unit-tested).

type ProfileCities = { cities?: string[] | null; city?: string | null } | null | undefined;

/** All cities the user picked at sign-up ("Andere" doesn't count); old profiles fall back to `city`. */
export const userFeedCities = (profile: ProfileCities): string[] => {
  const list = [...(profile?.cities ?? []), ...(profile?.cities?.length ? [] : [profile?.city ?? ''])]
    .map((c) => (c ?? '').trim())
    .filter((c) => c && c.toLowerCase() !== 'andere');
  const seen = new Set<string>();
  return list.filter((c) => {
    const k = c.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};

/** PostgREST `or` filter: posts.city equals one of the cities (case-insensitive, exact — no wildcards). */
export const cityOrFilter = (cities: string[]): string =>
  cities
    .map((c) => c.replace(/["\\%_*]/g, '').trim())
    .filter(Boolean)
    .map((c) => `city.ilike."${c}"`)
    .join(',');

/** "Vor Ort · Aalen" when the current city is known. */
export const onsiteTabLabel = (currentCity: string | null | undefined) => (currentCity ? `Vor Ort · ${currentCity}` : 'Vor Ort');
