import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { lovable } from '@/integrations/lovable/index';
import {
  NATIVE_AUTH_PATH,
  NATIVE_CALLBACK_PREFIX,
  isSocialProvider,
  isValidChallenge,
  storeHandoff,
} from '@/lib/nativeAuth';

/**
 * Website page opened by the iOS app in the system Safari sheet (never inside the app's WebView).
 * Runs the normal Lovable Google/Apple sign-in, parks the session for the app (see lib/nativeAuth)
 * and jumps back with de.feyrn.app://login-callback. Public route; excluded from AuthUrlHandler and
 * OnboardingGate so nothing redirects it mid-flow.
 */
const STATE_KEY = 'feyrn.nativeAuth.web';
type WebState = { provider: 'google' | 'apple'; challenge: string };
type Phase = 'starting' | 'finishing' | 'done' | 'error';

const readState = (): WebState | null => {
  try {
    const raw = sessionStorage.getItem(STATE_KEY);
    const parsed = raw ? (JSON.parse(raw) as WebState) : null;
    return parsed && isSocialProvider(parsed.provider) && isValidChallenge(parsed.challenge) ? parsed : null;
  } catch {
    return null;
  }
};

/** Forget the website copy of the session WITHOUT revoking it server-side (the app now owns it). */
const dropLocalSession = () => {
  supabase.auth.stopAutoRefresh();
  const key = (supabase.auth as unknown as { storageKey?: string }).storageKey;
  try { if (key) localStorage.removeItem(key); } catch { /* ignore */ }
};

const waitForSession = async (timeoutMs = 15000) => {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const { data } = await supabase.auth.getSession();
    if (data.session) return data.session;
    await new Promise((r) => setTimeout(r, 400));
  }
  return null;
};

const backToApp = () => {
  window.location.href = `${NATIVE_CALLBACK_PREFIX}?ok=1`;
};

export default function NativeAuth() {
  const [phase, setPhase] = useState<Phase>('starting');
  const [message, setMessage] = useState('');
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;

    const params = new URLSearchParams(window.location.search);
    const returning = params.get('stage') === 'return';

    const finish = async (state: WebState) => {
      setPhase('finishing');
      const code = params.get('code');
      if (code) {
        try { await supabase.auth.exchangeCodeForSession(code); } catch { /* fall through to wait */ }
      }
      const session = await waitForSession();
      if (!session?.refresh_token) throw new Error('Anmeldung nicht abgeschlossen.');
      await storeHandoff(state.challenge, session.refresh_token);
      dropLocalSession();
      try { sessionStorage.removeItem(STATE_KEY); } catch { /* ignore */ }
      setPhase('done');
      backToApp();
    };

    (async () => {
      try {
        if (returning) {
          const state = readState();
          if (!state) throw new Error('Sitzung abgelaufen. Bitte in der App erneut versuchen.');
          await finish(state);
          return;
        }

        const provider = params.get('provider');
        const challenge = params.get('challenge');
        if (!isSocialProvider(provider) || !isValidChallenge(challenge)) {
          throw new Error('Ungültiger Anmeldelink. Bitte in der App erneut versuchen.');
        }
        const state: WebState = { provider, challenge };
        sessionStorage.setItem(STATE_KEY, JSON.stringify(state));
        dropLocalSession(); // always let the user pick the account fresh

        const result = await lovable.auth.signInWithOAuth(provider, {
          redirect_uri: `${window.location.origin}${NATIVE_AUTH_PATH}?stage=return`,
        });
        if ('redirected' in result && result.redirected) return; // continues with ?stage=return
        if ('error' in result && result.error) throw result.error;
        await finish(state); // popup flow returned tokens directly
      } catch (e) {
        setPhase('error');
        setMessage(e instanceof Error ? e.message : 'Anmeldung fehlgeschlagen.');
      }
    })();
  }, []);

  return (
    <div className="screen-safe flex min-h-[100dvh] flex-col items-center justify-center gap-4 px-6 text-center" style={{ background: '#08080f', color: '#fff' }}>
      {phase !== 'error' && (
        <span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-purple-400/30 border-t-purple-400" />
      )}
      <p className="text-sm opacity-80">
        {phase === 'starting' && 'Anmeldung wird gestartet …'}
        {phase === 'finishing' && 'Anmeldung wird abgeschlossen …'}
        {phase === 'done' && 'Geschafft! Zurück zu Feyrn …'}
        {phase === 'error' && message}
      </p>
      {(phase === 'done' || phase === 'error') && (
        <button type="button" onClick={backToApp} className="rounded-xl bg-purple-600 px-5 py-3 text-sm font-semibold">
          Zurück zur App
        </button>
      )}
    </div>
  );
}
