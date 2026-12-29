import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react';
import { ArrowsClockwise, BellRinging, CalendarBlank, DownloadSimple, Printer, QrCode, Warning } from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  useOwnerStampCardSettings, useRotateCounterToken, useSetStampCardMessages, useSetStampCardOptions,
} from '@/hooks/useStampCards';
import {
  MESSAGE_TEMPLATES, MESSAGE_TIMES, WEEKDAYS, counterUrl, daysNeeded, messageSettingsError, stampV2ErrorMessage, toggleDay,
  type MessageFrequency, type StampCardSettings,
} from '@/lib/stampCards';
import { cn } from '@/lib/utils';

/**
 * Feyrn for Business → Stempelkarte, v2 settings (migration 0038):
 * counter QR (download / print / renew), validity + max cards, weekly messages to card holders (free).
 */

const Section = ({ icon: Icon, title, text, children, testId }: {
  icon: typeof QrCode; title: string; text?: string; children: React.ReactNode; testId?: string;
}) => (
  <section className="space-y-3 rounded-2xl border border-border/70 bg-card/60 p-4 sm:p-5" data-testid={testId}>
    <div>
      <h2 className="flex items-center gap-2 font-semibold"><Icon weight="duotone" className="h-5 w-5 text-primary" />{title}</h2>
      {text && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{text}</p>}
    </div>
    {children}
  </section>
);

const Chip = ({ on, onClick, children, testId, disabled }: { on: boolean; onClick: () => void; children: React.ReactNode; testId?: string; disabled?: boolean }) => (
  <button type="button" aria-pressed={on} onClick={onClick} disabled={disabled} data-testid={testId}
    className={cn('rounded-full border px-3 py-1.5 text-sm transition-colors disabled:opacity-40',
      on ? 'border-primary bg-primary/15 font-medium text-primary' : 'border-border text-muted-foreground hover:border-primary/50')}>
    {children}
  </button>
);

/** Printable counter sign as PNG (white background, readable from a distance). */
function renderSign(qrCanvas: HTMLCanvasElement, venueName: string, reward: string): string {
  const W = 1240, H = 1754; // A5-ish portrait at print resolution
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#7c3aed'; ctx.fillRect(0, 0, W, 28);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#111111';
  ctx.font = '700 88px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText('Stempel sammeln', W / 2, 200);
  ctx.font = '500 52px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillStyle = '#444444';
  ctx.fillText(venueName.slice(0, 40), W / 2, 290);
  const q = 820;
  ctx.drawImage(qrCanvas, (W - q) / 2, 380, q, q);
  ctx.fillStyle = '#111111';
  ctx.font = '600 50px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText('Mit der Feyrn-App scannen', W / 2, 1330);
  ctx.font = '400 40px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillStyle = '#444444';
  ctx.fillText('1 Stempel pro Tag · Karte im Feyrn-Profil holen', W / 2, 1400);
  ctx.fillText(`Belohnung: ${reward.slice(0, 48)}`, W / 2, 1460);
  ctx.fillStyle = '#7c3aed';
  ctx.font = '700 56px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText('feyrn', W / 2, 1640);
  return c.toDataURL('image/png');
}

const CounterQr = ({ settings, venueId, venueName, reward }: { settings: StampCardSettings; venueId: string; venueName: string; reward: string }) => {
  const rotate = useRotateCounterToken();
  const [confirm, setConfirm] = useState(false);
  const holder = useRef<HTMLDivElement>(null);
  const url = counterUrl(settings.counter_token);

  const sign = () => {
    const canvas = holder.current?.querySelector('canvas');
    if (!canvas) return null;
    return renderSign(canvas, venueName, reward);
  };
  const download = () => {
    const data = sign(); if (!data) return;
    const a = document.createElement('a');
    a.href = data; a.download = `feyrn-stempel-qr-${venueName.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`;
    a.click();
  };
  const print = () => {
    const data = sign(); if (!data) return;
    const w = window.open('', '_blank');
    if (!w) { toast.error('Bitte Pop-ups erlauben, um zu drucken.'); return; }
    w.document.write(`<!doctype html><title>Feyrn Stempel-QR</title><style>@page{margin:10mm}body{margin:0;display:flex;justify-content:center}img{width:100%;max-width:148mm}</style><img src="${data}" onload="setTimeout(()=>print(),200)">`);
    w.document.close();
  };

  return (
    <Section icon={QrCode} title="Theken-QR" testId="stamp-counter-qr"
      text="Stell den QR-Code an die Theke. Gäste mit deiner Karte scannen ihn nach dem Kauf – 1 Stempel pro Tag, nur direkt bei dir vor Ort. Dein Team muss nichts tun.">
      {!settings.venue_has_location && (
        <p className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300" data-testid="stamp-no-location">
          <Warning className="mt-0.5 h-4 w-4 shrink-0" />
          Für deine Location ist noch keine Adresse mit Standort hinterlegt. Ohne Standort kann niemand stempeln – trag die Adresse in deinem Venue-Profil ein.
        </p>
      )}
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
        <div className="rounded-2xl bg-white p-3"><QRCodeSVG value={url} size={148} level="M" aria-label="Theken-QR-Code" /></div>
        <div ref={holder} className="hidden" aria-hidden><QRCodeCanvas value={url} size={820} level="M" marginSize={2} /></div>
        <div className="flex w-full flex-col gap-2 sm:w-auto">
          <Button onClick={download} className="h-10 justify-start rounded-xl" data-testid="stamp-qr-download"><DownloadSimple className="mr-2 h-4 w-4" />Als Bild herunterladen</Button>
          <Button onClick={print} variant="outline" className="h-10 justify-start rounded-xl" data-testid="stamp-qr-print"><Printer className="mr-2 h-4 w-4" />Drucken / als PDF</Button>
          <Button onClick={() => setConfirm(true)} variant="ghost" className="h-10 justify-start rounded-xl text-muted-foreground" data-testid="stamp-qr-rotate"><ArrowsClockwise className="mr-2 h-4 w-4" />Neuen QR erzeugen</Button>
        </div>
      </div>
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Neuen QR-Code erzeugen?</AlertDialogTitle>
            <AlertDialogDescription>Der alte QR-Code funktioniert sofort nicht mehr. Druck danach den neuen aus und tausch ihn an der Theke aus. Gesammelte Stempel bleiben erhalten.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction data-testid="stamp-qr-rotate-confirm" onClick={() => rotate.mutate({ venueId, cardId: settings.card_id }, {
              onSuccess: () => toast.success('Neuer QR-Code erzeugt – bitte neu ausdrucken.'),
              onError: (e) => toast.error(stampV2ErrorMessage(e)),
            })}>Neu erzeugen</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Section>
  );
};

/** ISO date (yyyy-mm-dd) ↔ end of that day in Berlin (23:59). */
const toDateInput = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' }) : '');
const endOfBerlinDay = (date: string): string => {
  // 23:59 Berlin; the offset is taken from that date so summer/winter time is right.
  const probe = new Date(`${date}T12:00:00Z`);
  const berlinNoon = new Date(probe.toLocaleString('en-US', { timeZone: 'Europe/Berlin' }));
  const offsetMin = Math.round((berlinNoon.getTime() - new Date(probe.toLocaleString('en-US', { timeZone: 'UTC' })).getTime()) / 60000);
  return new Date(new Date(`${date}T23:59:00Z`).getTime() - offsetMin * 60000).toISOString();
};

const Options = ({ settings, venueId }: { settings: StampCardSettings; venueId: string }) => {
  const save = useSetStampCardOptions();
  const [until, setUntil] = useState(toDateInput(settings.ends_at));
  const [max, setMax] = useState(settings.max_members ? String(settings.max_members) : '');
  useEffect(() => { setUntil(toDateInput(settings.ends_at)); setMax(settings.max_members ? String(settings.max_members) : ''); }, [settings.ends_at, settings.max_members]);
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });

  const submit = () => {
    const maxN = max.trim() ? Number(max) : null;
    if (maxN !== null && (!Number.isInteger(maxN) || maxN < 1)) { toast.error('Anzahl Karten: ganze Zahl ab 1 – oder leer lassen.'); return; }
    if (maxN !== null && maxN < settings.members) { toast.error(`Es haben schon ${settings.members} Gäste die Karte – die Zahl darf nicht kleiner sein.`); return; }
    save.mutate({ venueId, cardId: settings.card_id, endsAt: until ? endOfBerlinDay(until) : null, maxMembers: maxN }, {
      onSuccess: () => toast.success('Laufzeit gespeichert'),
      onError: (e) => toast.error(stampV2ErrorMessage(e)),
    });
  };

  return (
    <Section icon={CalendarBlank} title="Laufzeit & Anzahl" testId="stamp-options"
      text="Nach dem Ablaufdatum verschwindet die Karte automatisch – aus deinem Profil und bei allen Gästen. Bereits freigeschaltete Belohnungen bleiben noch 14 Tage einlösbar.">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="font-medium">Gültig bis</span>
          <Input type="date" min={today} value={until} onChange={(e) => setUntil(e.target.value)} data-testid="stamp-ends-at" />
          <span className="block text-xs text-muted-foreground">Leer = ohne Ablaufdatum</span>
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium">Max. Anzahl Karten</span>
          <Input type="number" inputMode="numeric" min={1} placeholder="unbegrenzt" value={max} onChange={(e) => setMax(e.target.value)} data-testid="stamp-max-members" />
          <span className="block text-xs text-muted-foreground">{settings.members} Gäste haben die Karte schon</span>
        </label>
      </div>
      <Button onClick={submit} disabled={save.isPending} variant="outline" className="h-10 rounded-xl" data-testid="stamp-options-save">Speichern</Button>
    </Section>
  );
};

const Messages = ({ settings, venueId }: { settings: StampCardSettings; venueId: string }) => {
  const save = useSetStampCardMessages();
  const [freq, setFreq] = useState<MessageFrequency>(settings.message_frequency);
  const [days, setDays] = useState<number[]>(settings.message_days);
  const [time, setTime] = useState(settings.message_time.slice(0, 5));
  const [text, setText] = useState(settings.message_text ?? '');
  const error = messageSettingsError(freq, days, time, text);

  const pickFreq = (f: MessageFrequency) => { setFreq(f); setDays((d) => d.slice(-daysNeeded(f))); };
  const submit = () => {
    if (error) { toast.error(error); return; }
    save.mutate({ venueId, cardId: settings.card_id, frequency: freq, days, time, text }, {
      onSuccess: () => toast.success(freq === 'off' ? 'Mitteilungen ausgeschaltet' : 'Mitteilungen gespeichert'),
      onError: (e) => toast.error(stampV2ErrorMessage(e)),
    });
  };

  return (
    <Section icon={BellRinging} title="Mitteilungen an Gäste mit Karte" testId="stamp-messages"
      text="Gratis. Geht als Push nur an Gäste, die deine Karte haben – sie können dich jederzeit stummschalten. Nie nachts.">
      <div className="flex flex-wrap gap-2">
        <Chip on={freq === 'off'} onClick={() => pickFreq('off')} testId="msg-freq-off">Aus</Chip>
        <Chip on={freq === 'weekly_1'} onClick={() => pickFreq('weekly_1')} testId="msg-freq-1">1× pro Woche</Chip>
        <Chip on={freq === 'weekly_2'} onClick={() => pickFreq('weekly_2')} testId="msg-freq-2">2× pro Woche</Chip>
      </div>
      {freq !== 'off' && (
        <>
          <div className="space-y-1">
            <p className="text-sm font-medium">{freq === 'weekly_2' ? 'An welchen zwei Tagen?' : 'An welchem Tag?'}</p>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map((d) => (
                <Chip key={d.iso} on={days.includes(d.iso)} onClick={() => setDays((cur) => toggleDay(cur, d.iso, freq))} testId={`msg-day-${d.iso}`}>{d.short}</Chip>
              ))}
            </div>
          </div>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Uhrzeit</span>
            <select value={time} onChange={(e) => setTime(e.target.value)} data-testid="msg-time"
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-base sm:w-40">
              {MESSAGE_TIMES.map((t) => <option key={t} value={t}>{t} Uhr</option>)}
            </select>
          </label>
          <div className="space-y-1.5">
            <p className="text-sm font-medium">Text</p>
            <div className="flex flex-wrap gap-1.5">
              {MESSAGE_TEMPLATES.map((t) => <Chip key={t} on={text === t} onClick={() => setText(t)}>{t}</Chip>)}
            </div>
            <Textarea value={text} onChange={(e) => setText(e.target.value.slice(0, 140))} rows={2} data-testid="msg-text"
              placeholder="Leer lassen = „Komm vorbei – dein nächster Stempel wartet (3/8).“" />
            <p className="text-right text-xs text-muted-foreground">{text.trim().length}/140</p>
          </div>
        </>
      )}
      {error && freq !== 'off' && <p className="text-xs text-destructive" data-testid="msg-error">{error}</p>}
      <Button onClick={submit} disabled={save.isPending || !!error} variant="outline" className="h-10 rounded-xl" data-testid="msg-save">Speichern</Button>
    </Section>
  );
};

export const StampCardSettingsPanel = ({ venueId, venueName, reward }: { venueId: string; venueName: string; reward: string }) => {
  const { data: settings, isLoading, isError } = useOwnerStampCardSettings(venueId);
  if (isLoading) return null;
  if (isError || !settings) {
    return (
      <p className="rounded-2xl border border-dashed border-border bg-card/40 p-4 text-sm text-muted-foreground" data-testid="stamp-settings-pending">
        Theken-QR, Laufzeit und Mitteilungen werden gerade freigeschaltet und erscheinen hier in Kürze.
      </p>
    );
  }
  return (
    <div className="space-y-4" data-testid="stamp-settings">
      <CounterQr settings={settings} venueId={venueId} venueName={venueName} reward={reward} />
      <Options settings={settings} venueId={venueId} />
      <Messages settings={settings} venueId={venueId} />
    </div>
  );
};
