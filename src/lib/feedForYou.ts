// Feed tab "Für dich": pure helpers (unit-tested).
// The list itself comes from the database function `feed_for_you` (migration 0045):
// own posts, people I follow or who follow me, venues I follow, events with my music.

export const FEED_TAB_LABELS = { all: 'Für dich', city: 'Meine Stadt' } as const;

/**
 * True when the server does not know `feed_for_you` yet (migration 0045 not applied).
 * Then the app falls back to the old "newest posts" list instead of showing an error.
 */
export const isMissingFeedFunction = (error: unknown): boolean => {
  if (!error || typeof error !== 'object') return false;
  const e = error as { code?: unknown; message?: unknown };
  const code = typeof e.code === 'string' ? e.code : '';
  const message = typeof e.message === 'string' ? e.message : '';
  return code === 'PGRST202' || code === '42883' || /feed_for_you/.test(message) && /(not find|does not exist)/i.test(message);
};

export const EMPTY_FOR_YOU = {
  title: 'Noch nichts für dich',
  text: 'Hier siehst du Posts von Leuten, denen du folgst oder die dir folgen, von Venues, denen du folgst, und von Events mit deiner Musik.',
  action: 'Meine Stadt ansehen',
} as const;
