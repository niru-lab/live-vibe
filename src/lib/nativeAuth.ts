import { supabase } from '@/integrations/supabase/client';

/**
 * Google / Apple sign-in for the native iOS app (contract: drizzle/migrations/0014_native_auth_handoff.sql).
 *
 * The Lovable OAuth broker needs a real browser, so the app opens the published website's
 * `/native-auth` page in the system Safari sheet (@capacitor/browser). That page signs in and
 * stores its refresh token under a SHA-256 challenge, then opens `de.feyrn.app://login-callback`.
 * The app claims the token with the matching verifier (PKCE-style) — no tokens ever travel in a URL.
 */

export type SocialProvider = 'google' | 'apple';

export const NATIVE_AUTH_PATH = '/native-auth';
export const NATIVE_CALLBACK_PREFIX = 'de.feyrn.app://login-callback';
const VERIFIER_KEY = 'feyrn.nativeAuth.verifier';

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export const createVerifier = (): string => {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return b64url(bytes); // 43 chars
};

export const challengeFor = async (verifier: string): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return b64url(new Uint8Array(digest)); // 43 chars
};

export const isValidChallenge = (value: string | null): value is string =>
  !!value && /^[A-Za-z0-9_-]{43}$/.test(value);

export const isSocialProvider = (value: string | null): value is SocialProvider =>
  value === 'google' || value === 'apple';

export const isNativeAuthCallback = (url: string | undefined | null): boolean =>
  !!url && url.startsWith(NATIVE_CALLBACK_PREFIX);

// The contract is not in the generated types until the migration is applied.
type HandoffRpc = {
  rpc(fn: 'create_native_auth_handoff', args: { _challenge: string; _refresh_token: string }): Promise<{ error: Error | null }>;
  rpc(fn: 'claim_native_auth_handoff', args: { _verifier: string }): Promise<{ data: string | null; error: Error | null }>;
};
const handoffClient = supabase as unknown as HandoffRpc;

/** Website side: park the current session's refresh token under the app's challenge. */
export const storeHandoff = async (challenge: string, refreshToken: string) => {
  const { error } = await handoffClient.rpc('create_native_auth_handoff', { _challenge: challenge, _refresh_token: refreshToken });
  if (error) throw error;
};

/** App side: remember the verifier until the callback arrives (survives a WebView reload). */
export const rememberVerifier = (verifier: string) => {
  try { sessionStorage.setItem(VERIFIER_KEY, verifier); } catch { /* memory only */ }
  pendingVerifier = verifier;
};
let pendingVerifier: string | null = null;
const takeVerifier = (): string | null => {
  let v = pendingVerifier;
  try { v = v ?? sessionStorage.getItem(VERIFIER_KEY); sessionStorage.removeItem(VERIFIER_KEY); } catch { /* ignore */ }
  pendingVerifier = null;
  return v;
};
export const hasPendingNativeAuth = (): boolean => {
  if (pendingVerifier) return true;
  try { return !!sessionStorage.getItem(VERIFIER_KEY); } catch { return false; }
};

/** App side: exchange the verifier for a session. Returns true when signed in. */
export const completeNativeAuth = async (): Promise<boolean> => {
  const verifier = takeVerifier();
  if (!verifier) return false;
  const { data: refreshToken, error } = await handoffClient.rpc('claim_native_auth_handoff', { _verifier: verifier });
  if (error || !refreshToken) return false;
  const { data, error: refreshError } = await supabase.auth.refreshSession({ refresh_token: refreshToken });
  return !refreshError && !!data.session;
};
