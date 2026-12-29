import { useEffect, useState } from 'react';
import { BellRinging } from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import { openAppSettings } from '@/lib/geo';
import { alwaysStatus, geofenceAvailable, requestAlways, type AlwaysStatus } from '@/lib/geofence';

/** Privacy: voluntary "Immer" for deal reminders when walking past (iPhone only). Never required. */
export const AlwaysLocationRow = ({ locationOn }: { locationOn: boolean }) => {
  const [status, setStatus] = useState<AlwaysStatus>('unavailable');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!geofenceAvailable()) return;
    const read = () => { void alwaysStatus().then(setStatus); };
    read();
    document.addEventListener('visibilitychange', read);
    return () => document.removeEventListener('visibilitychange', read);
  }, []);

  if (status === 'unavailable' || !locationOn) return null;
  const on = status === 'always';

  const act = async () => {
    if (status === 'whenInUse' || status === 'notDetermined') {
      setBusy(true);
      const next = await requestAlways();
      setBusy(false);
      setStatus(next);
      if (next === 'always') return;
    }
    openAppSettings();
  };

  return (
    <div className="space-y-1" data-testid="privacy-always-row">
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-sm"><BellRinging weight="thin" className="h-4 w-4 text-muted-foreground" />Erinnerung im Vorbeigehen</span>
        <Button size="sm" variant="outline" className="h-8 shrink-0" disabled={busy} onClick={() => void act()}>
          {on ? 'An · ändern' : status === 'whenInUse' || status === 'notDetermined' ? 'Aktivieren' : 'Einstellungen'}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Freiwillig, mit Standort „Immer“: Dein iPhone meldet sich, wenn du an einem Spot mit deinem Deal vorbeikommst. Feyrn bekommt dabei keine Standortdaten.
      </p>
    </div>
  );
};
