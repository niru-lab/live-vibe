import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle, QrCode, WarningCircle, X } from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import { QrScanner } from '@/components/offers/QrScanner';
import { OnSiteError, useStampByCounter, type CounterStampRow, type OnSiteOutcome } from '@/hooks/useOnSite';
import { openAppSettings } from '@/lib/geo';
import { parseCounterToken } from '@/lib/stampCards';
import { cn } from '@/lib/utils';

export type CounterOutcome = OnSiteOutcome<CounterStampRow> | { ok: false; title: string; hint: string; result: string; row: null };

export const toCounterOutcome = (e: unknown): CounterOutcome => {
  const err = e instanceof OnSiteError ? e : null;
  return {
    ok: false,
    result: err?.code ?? 'failed',
    title: err?.code === 'location_off' ? 'Standort nötig' : err?.code === 'offline' ? 'Keine Verbindung' : 'Hat nicht geklappt',
    hint: err?.message ?? 'Bitte nochmal versuchen.',
    row: null,
  };
};

/** Result after scanning the counter QR: stamp progress or what to do now. */
export const CounterStampResult = ({ outcome, onAgain, onDone, onOpenVenue }: {
  outcome: CounterOutcome; onAgain?: () => void; onDone: () => void; onOpenVenue?: (venueId: string) => void;
}) => {
  const row = outcome.row;
  const showProgress = !!row && row.stamps != null && row.stamps_required != null && ['stamped', 'reward_earned', 'already_stamped'].includes(outcome.result);
  return (
    <div className="flex flex-col items-center text-center" data-testid="counter-result" data-result={outcome.result}>
      <span className={cn('flex h-20 w-20 items-center justify-center rounded-full', outcome.ok ? 'bg-green-500/15 text-green-500' : 'bg-amber-500/15 text-amber-500')}>
        {outcome.ok ? <CheckCircle weight="fill" className="h-12 w-12" /> : <WarningCircle weight="fill" className="h-12 w-12" />}
      </span>
      <p className="mt-3 text-xl font-black" data-testid="counter-result-title">{outcome.title}</p>
      {row?.venue_name && <p className="text-sm font-semibold text-muted-foreground">{row.venue_name}</p>}
      <p className="mt-2 max-w-xs text-sm text-muted-foreground">{outcome.hint}</p>
      {showProgress && (
        <div className="mt-4 flex flex-wrap justify-center gap-1.5" aria-label={`${row!.stamps} von ${row!.stamps_required} Stempeln`}>
          {Array.from({ length: row!.stamps_required! }, (_, i) => (
            <span key={i} className={cn('h-4 w-4 rounded-full border-2', i < (outcome.result === 'reward_earned' ? row!.stamps_required! : row!.stamps!) ? 'border-primary bg-primary' : 'border-dashed border-muted-foreground/40')} />
          ))}
        </div>
      )}
      {outcome.result === 'location_off' && (
        <button type="button" onClick={() => openAppSettings()} className="mt-3 text-sm font-semibold text-primary underline-offset-2 hover:underline">Einstellungen öffnen</button>
      )}
      <div className="mt-6 flex w-full max-w-xs flex-col gap-2">
        {outcome.result === 'no_card' && row?.venue_id && onOpenVenue ? (
          <Button className="h-11 rounded-2xl font-semibold" onClick={() => onOpenVenue(row.venue_id!)} data-testid="counter-open-venue">Zur Location – Karte holen</Button>
        ) : null}
        {!outcome.ok && onAgain && !['already_stamped', 'no_card', 'card_expired', 'own_card'].includes(outcome.result) && (
          <Button variant="outline" className="h-11 rounded-2xl" onClick={onAgain} data-testid="counter-again">Nochmal versuchen</Button>
        )}
        <Button variant={outcome.ok ? 'default' : 'ghost'} className="h-11 rounded-2xl font-semibold" onClick={onDone} data-testid="counter-done">Fertig</Button>
      </div>
    </div>
  );
};

/** Full-screen camera to scan the venue's counter QR (after buying something): +1 stamp, on site only. */
export const CounterScanSheet = ({ open, onClose, onOpenVenue }: { open: boolean; onClose: () => void; onOpenVenue?: (venueId: string) => void }) => {
  const stamp = useStampByCounter();
  const [outcome, setOutcome] = useState<CounterOutcome | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const busy = useRef(false);

  useEffect(() => { if (open) { setOutcome(null); setHint(null); busy.current = false; } }, [open]);

  if (!open) return null;

  const onDecode = (value: string) => {
    if (busy.current || outcome) return;
    const token = parseCounterToken(value);
    if (!token) { setHint('Das ist kein Theken-QR von Feyrn. Scanne den Aufsteller an der Theke.'); return; }
    busy.current = true;
    setHint(null);
    stamp.mutateAsync(token)
      .then(setOutcome)
      .catch((e) => setOutcome(toCounterOutcome(e)))
      .finally(() => { busy.current = false; });
  };

  return createPortal(
    <div className="fixed inset-0 z-[110] flex flex-col bg-background" role="dialog" aria-modal="true" aria-label="Theken-QR scannen" data-testid="counter-scan-sheet"
      style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 16px)' }}>
      <div className="flex items-center justify-between px-4">
        <p className="flex items-center gap-2 font-bold"><QrCode weight="bold" className="h-5 w-5 text-primary" />Theken-QR scannen</p>
        <button type="button" onClick={onClose} aria-label="Schließen" className="rounded-full glass-pill p-2" data-testid="counter-scan-close"><X className="h-5 w-5" /></button>
      </div>
      <div className="flex flex-1 flex-col justify-center px-4">
        {outcome ? (
          <CounterStampResult outcome={outcome} onAgain={() => setOutcome(null)} onDone={onClose} onOpenVenue={onOpenVenue} />
        ) : (
          <>
            <div className="mx-auto w-full max-w-sm overflow-hidden rounded-3xl">
              <QrScanner onDecode={onDecode} paused={stamp.isPending} fallbackHint="Alternativ: Scanne den Aufsteller mit der iPhone-Kamera." />
            </div>
            <p className={cn('mt-4 text-center text-sm', hint ? 'font-semibold text-amber-500' : 'text-muted-foreground')} data-testid="counter-scan-hint">
              {stamp.isPending ? 'Prüfe, ob du vor Ort bist…' : hint ?? 'Nach dem Kauf den QR-Code an der Theke scannen – 1 Stempel pro Tag.'}
            </p>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
};
