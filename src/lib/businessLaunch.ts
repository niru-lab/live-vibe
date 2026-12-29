/**
 * Feyrn for Business is still under construction: it is open only on Lovable
 * preview hosts and local development; every published host shows the
 * under-construction page. Remove the gate in App.tsx to launch.
 * This only selects what is shown — it never authorises anyone.
 */
const PREVIEW_SUFFIXES = ['.lovable.app', '.gpt-eng.com', '.gptengineer.run'];
const LIVE_PREVIEW_SUFFIXES = ['.lovableproject.com', '.lovableproject-dev.com'];
const STATIC_PREVIEW = /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/;
const DEV_PROJECT = /^project--[0-9a-f-]{36}-dev$/;
const BRANDED_LIVE = /^live--[0-9a-f-]{36}(?:-thr[_-][a-z0-9]+)?$/;

export function isPreviewHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1') return true;
  if (LIVE_PREVIEW_SUFFIXES.some((s) => host.endsWith(s))) return true;
  const suffix = PREVIEW_SUFFIXES.find((s) => host.endsWith(s));
  if (!suffix) return false;
  const labels = host.slice(0, -suffix.length).split('.');
  const first = labels[0];
  if (STATIC_PREVIEW.test(first) || DEV_PROJECT.test(first)) return labels.length <= 2;
  return BRANDED_LIVE.test(first) && labels.length === 2;
}

export function isBusinessOpen(hostname: string = window.location.hostname): boolean {
  return isPreviewHost(hostname);
}

/**
 * The guest web app is not open yet either: on published hosts a browser sees
 * the "bald verfügbar" page with a link to /beta. These paths stay reachable
 * because people need them before launch (beta sign-up, legal pages incl.
 * account deletion, unsubscribe and password-reset links, the native app's
 * /native-auth sign-in). /business keeps its own under-construction page.
 */
const ALWAYS_OPEN_PATHS = [
  '/beta', '/impressum', '/datenschutz', '/agb', '/community', '/support',
  '/konto-loeschen', '/unsubscribe', '/reset-password', '/native-auth', '/business',
  // Theken-QR of a stamp card: the page itself sends browsers to the app.
  '/s',
];

export function isAlwaysOpenPath(pathname: string): boolean {
  const path = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  return ALWAYS_OPEN_PATHS.some((p) => path === p || path.startsWith(`${p}/`));
}

/** True when a browser on a published host must see the coming-soon page instead. */
export function showWebComingSoon(
  pathname: string,
  hostname: string = window.location.hostname,
  native = false,
): boolean {
  if (native || isPreviewHost(hostname)) return false;
  return !isAlwaysOpenPath(pathname);
}
