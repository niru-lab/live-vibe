import { useEffect } from 'react';
import { counterTokenFromUrl } from '@/lib/stampCards';
import { useNavigate } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { supabase } from '@/integrations/supabase/client';
import { resolvePostAuthRoute } from '@/lib/authRouting';
import { completeNativeAuth, hasPendingNativeAuth, isNativeAuthCallback } from '@/lib/nativeAuth';
import { toast } from '@/hooks/use-toast';

export const NATIVE_AUTH_EVENT = 'feyrn:native-auth-finished';

/**
 * Mounted once in App (inside the router), native only. Receives de.feyrn.app://login-callback
 * after Google/Apple sign-in in the Safari sheet, claims the session and continues into the
 * normal role/onboarding flow (resolvePostAuthRoute) — so the onboarding questions still appear.
 */
export const NativeAuthBridge = () => {
  const navigate = useNavigate();

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const handles: Array<{ remove: () => Promise<void> }> = [];
    let cancelled = false;
    let busy = false;

    const finish = async () => {
      if (busy || !hasPendingNativeAuth()) return;
      busy = true;
      try {
        const { Browser } = await import('@capacitor/browser');
        await Browser.close().catch(() => undefined);
        const ok = await completeNativeAuth();
        if (!ok) {
          toast({ variant: 'destructive', title: 'Anmeldung fehlgeschlagen', description: 'Bitte versuch es noch einmal.' });
          return;
        }
        const { data } = await supabase.auth.getUser();
        if (data.user) navigate(await resolvePostAuthRoute(data.user), { replace: true });
      } finally {
        busy = false;
        window.dispatchEvent(new Event(NATIVE_AUTH_EVENT));
      }
    };

    void (async () => {
      const [{ App }, { Browser }] = await Promise.all([import('@capacitor/app'), import('@capacitor/browser')]);
      if (cancelled) return;
      handles.push(await App.addListener('appUrlOpen', ({ url }) => {
        if (isNativeAuthCallback(url)) { void finish(); return; }
        // Counter QR of a stamp card (feyrn.de/s/… or de.feyrn.app://s/…) → stamp page.
        const counter = counterTokenFromUrl(url);
        if (counter) navigate(`/s/${counter}`);
      }));
      // User closed the Safari sheet without finishing: give the callback a moment, then reset buttons.
      handles.push(await Browser.addListener('browserFinished', () => {
        window.setTimeout(() => {
          if (!busy) window.dispatchEvent(new Event(NATIVE_AUTH_EVENT));
        }, 1500);
      }));
      // Cold start through the callback URL.
      const launch = await App.getLaunchUrl();
      if (isNativeAuthCallback(launch?.url)) void finish();
      else {
        const counter = counterTokenFromUrl(launch?.url);
        if (counter) navigate(`/s/${counter}`);
      }
    })();

    return () => {
      cancelled = true;
      handles.forEach((h) => void h.remove());
    };
  }, [navigate]);

  return null;
};
