// Tiny bridge so any hook can open the app-wide location sheets (mounted once in OnSiteLocationDialogs).
export type LocationAskKind = 'deal' | 'always';

type Listener = (kind: LocationAskKind, resolve: (ok: boolean) => void) => void;
let listener: Listener | null = null;

export const setLocationAskListener = (l: Listener | null) => { listener = l; };

/** Opens the sheet and resolves with the user's answer (false if nothing is mounted). */
export const askLocation = (kind: LocationAskKind): Promise<boolean> =>
  new Promise((resolve) => {
    if (!listener) { resolve(false); return; }
    listener(kind, resolve);
  });

const ALWAYS_ASKED_KEY = 'feyrn.location.always-asked';

/** The "Immer" offer is shown at most once per device (the OS shows its own prompt only once anyway). */
export const alwaysOfferPending = (): boolean => {
  try { return !localStorage.getItem(ALWAYS_ASKED_KEY); } catch { return false; }
};
export const markAlwaysOffered = () => {
  try { localStorage.setItem(ALWAYS_ASKED_KEY, new Date().toISOString()); } catch { /* ignore */ }
};
