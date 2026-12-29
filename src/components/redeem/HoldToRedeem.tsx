import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle, HandTap, MapPin, WarningCircle, X } from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import { useProfile } from '@/hooks/useProfile';
import { OnSiteError, type OnSiteOutcome } from '@/hooks/useOnSite';
import { openAppSettings } from '@/lib/geo';
import { cn } from '@/lib/utils';

export const HOLD_MS = 1500;

const clock = (d: Date) => d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/**
 * Press-and-hold button: fills up over HOLD_MS and fires once. Letting go earlier cancels.
 * Works with touch, mouse and keyboard (hold Space/Enter).
 */
export const HoldButton = ({ onComplete, disabled, label = 'Gedrückt halten', testId = 'hold-button' }: {
  onComplete: () => void; disabled?: boolean; label?: string; testId?: string;
}) => {
  const [progress, setProgress] = useState(0);
  const [hint, setHint] = useState(false);
  const start = useRef<number | null>(null);
  const raf = useRef(0);
  const done = useRef(false);

  const stop = useCallback((completed: boolean) => {
    cancelAnimationFrame(raf.current);
    const held = start.current != null ? performance.now() - start.current : 0;
    start.current = null;
    if (!completed && !done.current) {
      setProgress(0);
      if (held > 80) setHint(true);
    }
  }, []);

  const tick = useCallback(() => {
    if (start.current == null) return;
    const p = Math.min(1, (performance.now() - start.current) / HOLD_MS);
    setProgress(p);
    if (p >= 1) {
      done.current = true;
      stop(true);
      try { navigator.vibrate?.(40); } catch { /* no vibration */ }
      onComplete();
      return;
    }
    raf.current = requestAnimationFrame(tick);
  }, [onComplete, stop]);

  const begin = () => {
    if (disabled || start.current != null || done.current) return;
    setHint(false);
    start.current = performance.now();
    try { navigator.vibrate?.(10); } catch { /* no vibration */ }
    raf.current = requestAnimationFrame(tick);
  };

  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  useEffect(() => { if (!disabled) { done.current = false; setProgress(0); } }, [disabled]);

  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        data-testid={testId}
        disabled={disabled}
        aria-label={`${label} – ${HOLD_MS / 1000} Sekunden`}
        onPointerDown={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); begin(); }}
        onPointerUp={() => stop(false)}
        onPointerCancel={() => stop(false)}
        onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); begin(); } }}
        onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') stop(false); }}
        onContextMenu={(e) => e.preventDefault()}
        className="relative h-16 w-full max-w-xs select-none overflow-hidden rounded-full bg-white text-base font-bold text-gray-900 shadow-lg transition active:scale-[0.98] disabled:opacity-60"
        style={{ WebkitUserSelect: 'none', WebkitTouchCallout: 'none', touchAction: 'none' }}
      >
        <span className="absolute inset-y-0 left-0 bg-primary/25" style={{ width: `${progress * 100}%` }} aria-hidden />
        <span className="relative flex items-center justify-center gap-2">
          <HandTap weight="fill" className="h-5 w-5" />
          {progress > 0 && progress < 1 ? 'Weiter halten…' : label}
        </span>
      </button>
      <p className={cn('text-xs', hint ? 'font-semibold text-white' : 'text-white/75')}>
        {hint ? 'Etwas länger halten – bis der Balken voll ist.' : 'Erst vor dem Team drücken – danach ist es verbraucht.'}
      </p>
    </div>
  );
};

/** Proof screen for the staff: moving light, live clock and the guest's name, so a screenshot is easy to tell apart. */
export const LiveRedeemScreen = ({ title, subtitle, redeemedAt, colors, onClose, testId = 'live-redeem' }: {
  title: string; subtitle?: string | null; redeemedAt: Date; colors: [string, string]; onClose: () => void; testId?: string;
}) => {
  const { data: profile } = useProfile();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  const ago = Math.max(0, Math.floor((now.getTime() - redeemedAt.getTime()) / 1000));
  const agoText = ago < 60 ? `vor ${ago} Sek.` : `vor ${Math.floor(ago / 60)} Min.`;

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden text-white" style={{ background: `linear-gradient(150deg, ${colors[0]}, ${colors[1]})` }} data-testid={testId}>
      <span className="pointer-events-none absolute -inset-y-10 left-0 w-1/3 animate-live-sweep bg-white/25 blur-2xl" aria-hidden />
      <div className="relative flex flex-1 flex-col items-center justify-center px-6 text-center">
        <div className="relative mb-6 flex h-28 w-28 items-center justify-center">
          <span className="absolute inset-0 animate-live-ring rounded-full bg-white/40" aria-hidden />
          <span className="relative flex h-28 w-28 items-center justify-center rounded-full bg-white text-green-600 shadow-2xl">
            <CheckCircle weight="fill" className="h-20 w-20" />
          </span>
        </div>
        <p className="text-sm font-bold uppercase tracking-[0.3em] text-white/85">Eingelöst</p>
        <p className="mt-2 text-3xl font-black leading-tight" data-testid={`${testId}-title`}>{title}</p>
        {subtitle && <p className="mt-2 flex items-center gap-1 text-base font-semibold text-white/90"><MapPin weight="fill" className="h-4 w-4" />{subtitle}</p>}
        {profile?.display_name || profile?.username ? (
          <p className="mt-1 text-sm text-white/80">für {profile.display_name || `@${profile.username}`}</p>
        ) : null}
        <p className="mt-8 font-mono text-5xl font-black tabular-nums tracking-tight" data-testid={`${testId}-clock`}>{clock(now)}</p>
        <p className="mt-1 text-xs text-white/80">Live · eingelöst um {clock(redeemedAt)} ({agoText})</p>
      </div>
      <div className="relative px-6" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 20px)' }}>
        <Button onClick={onClose} className="h-12 w-full rounded-2xl bg-white/95 font-bold text-gray-900 hover:bg-white" data-testid={`${testId}-close`}>Fertig</Button>
      </div>
    </div>
  );
};

type Phase = { kind: 'idle' } | { kind: 'working' } | { kind: 'done'; at: Date; title: string } | { kind: 'error'; title: string; hint: string; settings?: boolean };

/**
 * Full-screen redeem flow: confirm → hold → server check (on site, valid) → live screen.
 * `run` does the location read + RPC and resolves with the server's outcome.
 */
export const RedeemSheet = ({ open, onClose, title, subtitle, details, colors, run, testId = 'redeem-sheet' }: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string | null;
  details?: string | null;
  colors: [string, string];
  run: () => Promise<OnSiteOutcome<{ redeemed_at?: string | null } | null>>;
  testId?: string;
}) => {
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  useEffect(() => { if (open) setPhase({ kind: 'idle' }); }, [open]);

  if (!open) return null;

  const go = async () => {
    setPhase({ kind: 'working' });
    try {
      const out = await run();
      if (out.ok) {
        const at = out.row?.redeemed_at ? new Date(out.row.redeemed_at) : new Date();
        setPhase({ kind: 'done', at, title });
      } else {
        setPhase({ kind: 'error', title: out.title, hint: out.hint, settings: out.result === 'location_off' });
      }
    } catch (e) {
      const err = e instanceof OnSiteError ? e : null;
      setPhase({
        kind: 'error',
        title: err?.code === 'location_off' ? 'Standort nötig' : err?.code === 'offline' ? 'Keine Verbindung' : 'Hat nicht geklappt',
        hint: err?.message ?? 'Bitte nochmal versuchen.',
        settings: err?.code === 'location_off',
      });
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[120]" role="dialog" aria-modal="true" aria-label={title} data-testid={testId}>
      {phase.kind === 'done' ? (
        <LiveRedeemScreen title={phase.title} subtitle={subtitle} redeemedAt={phase.at} colors={colors} onClose={onClose} />
      ) : (
        <div className="absolute inset-0 flex flex-col text-white" style={{ background: `linear-gradient(150deg, ${colors[0]}, ${colors[1]})`, paddingTop: 'calc(env(safe-area-inset-top) + 12px)' }}>
          <div className="flex justify-end px-4">
            <button type="button" onClick={onClose} aria-label="Schließen" className="rounded-full bg-black/20 p-2" data-testid={`${testId}-close`}>
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
            {subtitle && <p className="text-xs font-bold uppercase tracking-[0.25em] text-white/80">{subtitle}</p>}
            <p className="mt-2 text-3xl font-black leading-tight">{title}</p>
            {details && <p className="mt-2 max-w-xs text-sm text-white/85">{details}</p>}
            {phase.kind === 'error' && (
              <div className="mt-6 w-full max-w-xs rounded-2xl bg-black/25 p-4 text-left" data-testid={`${testId}-error`}>
                <p className="flex items-center gap-2 font-bold"><WarningCircle weight="fill" className="h-5 w-5" />{phase.title}</p>
                <p className="mt-1 text-sm text-white/90">{phase.hint}</p>
                {phase.settings && openAppSettingsAvailable() && (
                  <button type="button" className="mt-2 text-sm font-semibold underline" onClick={() => openAppSettings()}>Einstellungen öffnen</button>
                )}
              </div>
            )}
          </div>
          <div className="px-6" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 24px)' }}>
            {phase.kind === 'working' ? (
              <p className="py-5 text-center text-sm font-semibold" data-testid={`${testId}-working`}>Prüfe, ob du vor Ort bist…</p>
            ) : (
              <HoldButton onComplete={go} label={phase.kind === 'error' ? 'Nochmal gedrückt halten' : 'Gedrückt halten zum Einlösen'} testId={`${testId}-hold`} />
            )}
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
};

const openAppSettingsAvailable = () => {
  try { return /iPhone|iPad|iPod/.test(navigator.userAgent) && 'Capacitor' in window; } catch { return false; }
};
