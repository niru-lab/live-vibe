export type AuthProfile = { role: string | null; onboarding_complete: boolean | null };

/** Shared role/setup decision; callers retain their own profile retries. */
export function profileAuthDestination(profile: AuthProfile | null): string {
  if (!profile?.role) return '/role';
  if (!profile.onboarding_complete) return profile.role === 'venue_owner' ? '/onboarding-venue' : '/onboarding';
  return profile.role === 'venue_owner' ? '/events' : '/feed';
}

/** A saved Business return must never send a guest into the venue area. */
export function authReturnDestination(home: string, requested: string | null): string {
  if (home !== '/feed' && home !== '/events') return home;
  if (!requested?.startsWith('/') || requested.startsWith('//') || requested.includes('\\')) return home;
  const path = requested.split(/[?#]/)[0];
  if ((path === '/business' || path.startsWith('/business/')) && home !== '/events') return home;
  return requested;
}