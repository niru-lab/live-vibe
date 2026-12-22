/**
 * What a tagged venue/event contributes to a post: the venue to link (venue profile, "Vor Ort" check)
 * and public coordinates for Moment X. Private events and house parties never hand out coordinates –
 * their exact place is private, so the author must pick a location themselves.
 */
export type TagPlace = { tagId: string; venueId: string | null; coords: { lat: number; lng: number } | null };

type Coords = { latitude: number | null; longitude: number | null } | null | undefined;

const toCoords = (c: Coords) =>
  c && typeof c.latitude === 'number' && typeof c.longitude === 'number' && Number.isFinite(c.latitude) && Number.isFinite(c.longitude)
    ? { lat: c.latitude, lng: c.longitude }
    : null;

export const placeFromVenue = (v: { id: string; latitude: number | null; longitude: number | null }): TagPlace => ({
  tagId: v.id,
  venueId: v.id,
  coords: toCoords(v),
});

export const placeFromEvent = (e: {
  id: string;
  venue_id: string | null;
  latitude: number | null;
  longitude: number | null;
  category: string;
  visibility: string;
  venue?: { latitude: number | null; longitude: number | null } | null;
}): TagPlace => {
  const hidden = e.category === 'house_party' || e.visibility !== 'public';
  return {
    tagId: e.id,
    venueId: e.venue_id,
    coords: hidden ? null : toCoords(e) ?? toCoords(e.venue),
  };
};

/** Upload limits – checked before uploading so users get a clear message instead of a failed upload. */
export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

export const mediaSizeError = (file: { size: number; type: string }): string | null => {
  const isVideo = file.type.startsWith('video');
  const max = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  if (file.size <= max) return null;
  return isVideo
    ? `Video zu groß (max. ${MAX_VIDEO_BYTES / 1024 / 1024} MB). Kürze es oder nimm ein kürzeres auf.`
    : `Bild zu groß (max. ${MAX_IMAGE_BYTES / 1024 / 1024} MB).`;
};
