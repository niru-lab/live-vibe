import { useEffect, useRef, useState } from 'react';
import { useLocationConsent } from '@/hooks/useLocationConsent';
import { requestAlways } from '@/lib/geofence';
import { setLocationAskListener, type LocationAskKind } from '@/lib/locationAsk';
import { LocationPromptSheet } from './LocationPromptSheet';

/**
 * App-wide sheets for on-site features (mounted once in App):
 * - 'deal': claiming a deal needs location ("Beim Verwenden") — explained first, then the OS prompt.
 * - 'always': voluntary upgrade to "Immer" for reminders when walking past. Never required.
 */
export const OnSiteLocationDialogs = () => {
  const consent = useLocationConsent();
  const [kind, setKind] = useState<LocationAskKind | null>(null);
  const [busy, setBusy] = useState(false);
  const resolver = useRef<((ok: boolean) => void) | null>(null);

  useEffect(() => {
    setLocationAskListener((k, resolve) => {
      resolver.current?.(false);
      resolver.current = resolve;
      setKind(k);
    });
    return () => setLocationAskListener(null);
  }, []);

  const finish = (ok: boolean) => {
    resolver.current?.(ok);
    resolver.current = null;
    setKind(null);
    setBusy(false);
  };

  const accept = async () => {
    setBusy(true);
    if (kind === 'deal') finish(await consent.enable('on_site'));
    else finish((await requestAlways()) === 'always');
  };

  return (
    <LocationPromptSheet
      open={!!kind}
      variant={kind ?? 'deal'}
      busy={busy || consent.saving}
      onAccept={() => void accept()}
      onDecline={() => finish(false)}
    />
  );
};
