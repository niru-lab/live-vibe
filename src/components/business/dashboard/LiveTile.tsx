import { useEffect, useState } from 'react';
import { Broadcast } from '@phosphor-icons/react';
import { freshnessLabel, type BusinessLiveData } from '@/lib/businessDashboard';

export function FreshnessLabel({ updatedAt, refreshing }: { updatedAt: number; refreshing?: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 10_000);
    return () => window.clearInterval(timer);
  }, [updatedAt]);
  if (refreshing) return <>Daten werden aktualisiert …</>;
  return <>{updatedAt ? freshnessLabel(updatedAt, now) : 'Auswertung geladen'}</>;
}

function LiveValue({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-xl border border-border/70 bg-background/50 p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-3xl font-bold tabular-nums">{value}</p>
      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{hint}</p>
    </div>
  );
}

export function LiveTile({ live, updatedAt, error }: { live?: BusinessLiveData; updatedAt: number; error: Error | null }) {
  return (
    <section aria-labelledby="business-live-title" className="rounded-2xl border border-neon-pink/30 bg-gradient-to-br from-neon-pink/10 via-card/60 to-primary/10 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="business-live-title" className="flex items-center gap-2 font-display text-lg font-bold">
          <span className="relative flex h-2.5 w-2.5" aria-hidden>
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-neon-pink/60" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-neon-pink" />
          </span>
          Heute Abend live
        </h2>
        <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground" aria-live="polite">
          <Broadcast size={14} weight="thin" aria-hidden />
          {live ? <FreshnessLabel updatedAt={updatedAt} /> : error ? 'Live-Zahlen gerade nicht erreichbar' : 'Live-Zahlen werden geladen …'}
        </p>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <LiveValue
          label="Zusagen für heute"
          value={live ? live.going.toLocaleString('de-DE') : '—'}
          hint={live && live.events_tonight === 0 ? 'Für heute Abend ist kein Event eingetragen.' : 'Zusagen für deine Events von heute Abend.'}
        />
        <LiveValue
          label="Deals eingelöst"
          value={live ? live.redeemed.toLocaleString('de-DE') : '—'}
          hint="Erfolgreiche Scans seit 6 Uhr."
        />
        <LiveValue
          label="Gäste vor Ort"
          value={live ? (live.on_site === null ? '—' : live.on_site.toLocaleString('de-DE')) : '—'}
          hint={live && live.on_site === null ? 'Wird ab 3 Gästen angezeigt.' : 'In den letzten 30 Minuten vor Ort erkannt.'}
        />
      </div>
    </section>
  );
}
