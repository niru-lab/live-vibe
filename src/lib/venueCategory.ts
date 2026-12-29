// venues.category only allows 'bar' | 'club' | 'cafe' | 'restaurant' | 'other' (DB check constraint);
// the onboarding's finer choice is kept in venues.venue_type.
const ALLOWED = new Set(['bar', 'club', 'cafe', 'restaurant', 'other']);

export const venueCategoryFor = (venueType: string | null | undefined): string =>
  venueType && ALLOWED.has(venueType) ? venueType : 'other';
