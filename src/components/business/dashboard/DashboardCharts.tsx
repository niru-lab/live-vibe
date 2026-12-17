import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarCheck,
  Eye,
  MapPin,
  Minus,
  Star,
  UserPlus,
} from '@phosphor-icons/react';
import type {
  AdReportRow,
  BusinessDashboardData,
  DashboardMetrics,
  DealPerformance,
  EventPerformance,
  HeatmapCell,
  HourValue,
  ReturningGuests,
  ReviewPerformance,
  TimelinePoint,
} from '@/lib/businessDashboard';
import { buildFunnel, changePercent, displayAggregateCount } from '@/lib/businessDashboard';
import { EmptyState } from './DashboardPanel';

const PURPLE = 'hsl(var(--primary))';
const PINK = 'hsl(var(--neon-pink))';
const GRAY = 'hsl(var(--muted-foreground) / 0.45)';
const GRID = 'hsl(var(--border) / 0.55)';
const TOOLTIP_STYLE = {
  backgroundColor: 'hsl(var(--popover))',
  border: '0.5px solid hsl(var(--border))',
  borderRadius: '12px',
  color: 'hsl(var(--foreground))',
  fontSize: '12px',
};

const number = displayAggregateCount;
const shortDate = (date: string) => new Date(date).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });

function Sparkline({ points }: { points: { value: number }[] }) {
  return (
    <div className="h-10 w-24" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 4, right: 1, bottom: 4, left: 1 }}>
          <Line type="monotone" dataKey="value" stroke={PURPLE} strokeWidth={2} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function KpiGrid({ data }: { data: BusinessDashboardData }) {
  const definitions: { key: keyof DashboardMetrics; label: string; icon: typeof Eye }[] = [
    { key: 'views', label: 'Aufrufe', icon: Eye },
    { key: 'interest', label: 'Interessenten', icon: UserPlus },
    { key: 'going', label: 'Zusagen', icon: CalendarCheck },
    { key: 'guests', label: 'Gäste vor Ort', icon: MapPin },
  ];
  return (
    <section aria-label="Wichtigste Kennzahlen" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {definitions.map(({ key, label, icon: Icon }) => {
        const current = data.current[key];
        const previous = data.previous[key];
        const delta = changePercent(current, previous);
        const points = key !== 'interest' && data.timeline.length > 0
          ? data.timeline.map((point) => ({ value: point[key as keyof TimelinePoint] as number }))
          : [{ value: previous }, { value: current }];
        return (
          <article key={key} className="rounded-2xl border border-border/70 bg-card/60 p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="flex items-center gap-2 text-xs text-muted-foreground"><Icon size={17} weight="thin" aria-hidden />{label}</p>
                <p className="mt-3 font-display text-3xl font-bold tabular-nums">{number(current)}</p>
              </div>
              <Sparkline points={points} />
            </div>
            <p className="mt-3 flex items-center gap-1 text-xs text-muted-foreground">
              {delta === null ? <Minus size={14} weight="thin" aria-hidden /> : delta >= 0 ? <ArrowUpRight size={14} weight="thin" className="text-primary" aria-hidden /> : <ArrowDownRight size={14} weight="thin" className="text-neon-pink" aria-hidden />}
              {delta === null ? (previous === 0 && current > 0 ? 'Neu im Zeitraum' : 'Kein Vorzeitraum-Vergleich') : `${delta > 0 ? '+' : ''}${delta} % zum Vorzeitraum`}
            </p>
          </article>
        );
      })}
    </section>
  );
}

export function FunnelChart({ data, showConversion }: { data: BusinessDashboardData; showConversion: boolean }) {
  const steps = buildFunnel(data.current);
  const max = Math.max(...steps.map((step) => step.value), 1);
  if (steps.every((step) => step.value === 0)) {
    return <EmptyState description="Sobald Gäste deine Location entdecken, Interesse zeigen oder vor Ort sind, entsteht hier die Customer Journey." />;
  }
  return (
    <div className="space-y-4">
      {steps.map((step, index) => (
        <div key={step.key}>
          <div className="mb-2 flex items-center justify-between gap-3 text-sm">
            <span>{step.label}</span>
            <span className="font-medium tabular-nums">{number(step.value)}</span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-gradient-to-r from-primary to-neon-pink"
              style={{ width: `${Math.max((step.value / max) * 100, step.value > 0 ? 2 : 0)}%`, opacity: 1 - index * 0.09 }}
            />
          </div>
          {showConversion && index > 0 && (
            <p className="mt-1 text-right text-[11px] text-muted-foreground">
              {step.conversion === null ? 'Keine Basis für eine Umwandlungsrate' : `${step.conversion} % vom vorherigen Schritt`}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

export function ActivityTimeline({ points }: { points: TimelinePoint[] }) {
  if (!points.length || points.every((point) => point.views + point.going + point.guests === 0)) {
    return <EmptyState description="Im gewählten Zeitraum wurden noch keine Aufrufe, Zusagen oder nachgewiesenen Besuche erfasst." />;
  }
  return (
    <div className="h-72 w-full" aria-label="Zeitverlauf von Aufrufen, Zusagen und Gästen">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="date" tickFormatter={shortDate} tickLine={false} axisLine={false} minTickGap={28} />
          <YAxis tickLine={false} axisLine={false} allowDecimals={false} />
          <Tooltip cursor={false} contentStyle={TOOLTIP_STYLE} formatter={(value, name) => [number(Number(value)), name]} labelFormatter={(date) => new Date(String(date)).toLocaleDateString('de-DE')} />
          <Line type="monotone" dataKey="views" name="Aufrufe" stroke={PURPLE} strokeWidth={2.2} dot={false} isAnimationActive={false} />
          <Line type="monotone" dataKey="going" name="Zusagen" stroke={PINK} strokeWidth={2} dot={false} isAnimationActive={false} />
          <Line type="monotone" dataKey="guests" name="Vor Ort" stroke={GRAY} strokeWidth={2} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

export function ActivityHeatmap({ cells, kind }: { cells: HeatmapCell[]; kind: 'views' | 'guests' }) {
  const lookup = useMemo(() => new Map(cells.filter((cell) => cell.kind === kind).map((cell) => [`${cell.weekday}-${cell.hour}`, cell.value])), [cells, kind]);
  const max = Math.max(...lookup.values(), 0);
  if (max === 0) {
    return <EmptyState description={kind === 'views' ? 'Noch keine Aufrufe für eine Tageszeit-Auswertung.' : 'Noch keine nachgewiesenen Besuche für eine Tageszeit-Auswertung.'} />;
  }
  return (
    <div className="overflow-x-auto pb-2">
      <div className="min-w-[780px] space-y-1" role="grid" aria-label={`Wochentag und Uhrzeit: ${kind === 'views' ? 'Aufrufe' : 'Vor Ort'}`}>
        <div className="grid grid-cols-[40px_repeat(24,minmax(0,1fr))] gap-1">
          <span />
          {Array.from({ length: 24 }, (_, hour) => <span key={hour} className="text-center text-[9px] text-muted-foreground">{hour}</span>)}
        </div>
          {WEEKDAYS.map((weekday, day) => (
            <div key={weekday} className="grid grid-cols-[40px_repeat(24,minmax(0,1fr))] gap-1">
              <span className="flex items-center text-[11px] text-muted-foreground">{weekday}</span>
              {Array.from({ length: 24 }, (_, hour) => {
                const value = lookup.get(`${day}-${hour}`) ?? 0;
                const alpha = value === 0 ? 0 : 0.18 + (value / max) * 0.82;
                return (
                  <span
                    key={hour}
                    role="gridcell"
                    aria-label={`${weekday}, ${hour} Uhr: ${number(value)}`}
                    title={`${weekday}, ${hour}:00–${hour + 1}:00 Uhr · ${number(value)}`}
                    className="aspect-square min-h-5 rounded-[4px] border border-border/30"
                    style={{ backgroundColor: value === 0 ? 'hsl(var(--muted))' : `hsl(var(--primary) / ${alpha})` }}
                  />
                );
              })}
            </div>
          ))}
      </div>
      <p className="mt-3 text-[11px] text-muted-foreground">Uhrzeiten in Europe/Berlin · dunkleres Lila bedeutet mehr Aktivität</p>
    </div>
  );
}

export function DealsChart({ deals }: { deals: DealPerformance[] }) {
  if (!deals.length) return <EmptyState description="Lege einen Deal an, um Aktivierungen und Einlösungen zu vergleichen." />;
  return (
    <div className="h-72 w-full" aria-label="Deal-Aktivierungen und Einlösungen">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={deals.slice(0, 8)} layout="vertical" margin={{ top: 4, right: 12, left: 12, bottom: 4 }}>
          <CartesianGrid stroke={GRID} horizontal={false} />
          <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} />
          <YAxis type="category" dataKey="title" width={110} tickLine={false} axisLine={false} tickFormatter={(title) => String(title).length > 16 ? `${String(title).slice(0, 15)}…` : title} />
          <Tooltip cursor={false} contentStyle={TOOLTIP_STYLE} formatter={(value, name) => [number(Number(value)), name]} />
          <Bar dataKey="activations" name="Aktiviert" fill={PURPLE} radius={[0, 4, 4, 0]} isAnimationActive={false} />
          <Bar dataKey="redemptions" name="Eingelöst" fill={PINK} radius={[0, 4, 4, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function RedemptionHours({ values }: { values: HourValue[] }) {
  if (!values.length) return <EmptyState description="Noch keine erfolgreichen Einlösungen im gewählten Zeitraum." />;
  return (
    <div className="h-48 w-full" aria-label="Einlösungen nach Uhrzeit">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={values} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="hour" tickFormatter={(hour) => `${hour} Uhr`} tickLine={false} axisLine={false} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
          <Tooltip cursor={false} contentStyle={TOOLTIP_STYLE} formatter={(value, name) => [number(Number(value)), name]} labelFormatter={(hour) => `${hour}:00 Uhr`} />
          <Bar dataKey="value" name="Einlösungen" fill={PURPLE} radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ReviewSummary({ reviews, detailed }: { reviews: ReviewPerformance; detailed: boolean }) {
  if (!reviews.available || reviews.overall === null) {
    return <EmptyState title="Noch zu wenige Bewertungen" description={`Die Auswertung erscheint ab 5 sichtbaren Bewertungen. Aktuell im Zeitraum: ${reviews.count}.`} />;
  }
  const categories = [
    { label: 'Musik', value: reviews.music },
    { label: 'Service', value: reviews.service },
    { label: 'Getränke', value: reviews.drinks },
    { label: 'Wartezeit', value: reviews.wait },
  ];
  return (
    <div className="space-y-6">
      <div className="flex items-end gap-3">
        <span className="font-display text-5xl font-bold tabular-nums">{reviews.overall.toLocaleString('de-DE', { maximumFractionDigits: 1 })}</span>
        <span className="pb-1 text-sm text-muted-foreground">/ 5 · {reviews.count} Bewertungen</span>
        <Star size={22} weight="fill" className="mb-1 text-primary" aria-hidden />
      </div>
      {detailed && (
        <div className="space-y-3">
          {categories.map((category) => (
            <div key={category.label} className="grid grid-cols-[80px_1fr_32px] items-center gap-3 text-xs">
              <span>{category.label}</span>
              <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${((category.value ?? 0) / 5) * 100}%` }} /></div>
              <span className="text-right tabular-nums">{category.value?.toLocaleString('de-DE', { maximumFractionDigits: 1 })}</span>
            </div>
          ))}
        </div>
      )}
      {detailed && reviews.trend.length > 0 && (
        <div className="h-44" aria-label="Verlauf der Gesamtnote">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={reviews.trend} margin={{ top: 8, right: 12, left: -22, bottom: 0 }}>
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis dataKey="date" tickFormatter={shortDate} tickLine={false} axisLine={false} />
              <YAxis domain={[1, 5]} tickLine={false} axisLine={false} />
              <Tooltip cursor={false} contentStyle={TOOLTIP_STYLE} />
              <Line type="monotone" dataKey="rating" name="Gesamtnote" stroke={PINK} strokeWidth={2} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

export function EventsPerformance({ events }: { events: EventPerformance[] }) {
  if (!events.length) return <EmptyState description="Keine Events im gewählten Zeitraum. Neue Eventdaten erscheinen hier nach Aufrufen, Zusagen oder Besuchen." />;
  return (
    <div className="space-y-6">
      <div className="h-72" aria-label="Vergleich der Events">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={events.slice(0, 8)} layout="vertical" margin={{ top: 4, right: 12, left: 12, bottom: 4 }}>
            <CartesianGrid stroke={GRID} horizontal={false} />
            <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} />
            <YAxis type="category" dataKey="name" width={110} tickLine={false} axisLine={false} tickFormatter={(name) => String(name).length > 16 ? `${String(name).slice(0, 15)}…` : name} />
            <Tooltip cursor={false} contentStyle={TOOLTIP_STYLE} formatter={(value, name) => [number(Number(value)), name]} />
            <Bar dataKey="views" name="Aufrufe" fill={PURPLE} radius={[0, 4, 4, 0]} isAnimationActive={false} />
            <Bar dataKey="going" name="Zusagen" fill={PINK} radius={[0, 4, 4, 0]} isAnimationActive={false} />
            <Bar dataKey="guests" name="Vor Ort" fill={GRAY} radius={[0, 4, 4, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="overflow-x-auto rounded-xl border border-border/70">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="text-left text-xs text-muted-foreground"><tr className="border-b border-border"><th className="px-4 py-3 font-medium">Event</th><th className="px-4 py-3 font-medium">Datum</th><th className="px-4 py-3 text-right font-medium">Aufrufe</th><th className="px-4 py-3 text-right font-medium">Zusagen</th><th className="px-4 py-3 text-right font-medium">Vor Ort</th></tr></thead>
          <tbody>{events.map((event) => <tr key={event.event_id} className="border-b border-border/50 last:border-0"><td className="px-4 py-3">{event.name}</td><td className="px-4 py-3 text-muted-foreground">{new Date(event.starts_at).toLocaleDateString('de-DE')}</td><td className="px-4 py-3 text-right tabular-nums">{number(event.views)}</td><td className="px-4 py-3 text-right tabular-nums">{number(event.going)}</td><td className="px-4 py-3 text-right tabular-nums">{number(event.guests)}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}

export function ReturningSummary({ returning }: { returning: ReturningGuests }) {
  if (!returning.available || returning.percent === null) {
    return <EmptyState title="Noch zu wenige nachgewiesene Besuche" description="Der Anteil wiederkehrender Gäste wird aus Datenschutzgründen erst ab 10 Gästen mit nachgewiesenen Besuchsnächten berechnet." />;
  }
  return (
    <div>
      <div className="flex items-end justify-between gap-4">
        <p className="font-display text-5xl font-bold tabular-nums">{returning.percent} %</p>
        <p className="pb-1 text-right text-xs text-muted-foreground">{number(returning.returning)} von {number(returning.total)} Gästen<br />mit mindestens 2 Besuchsnächten</p>
      </div>
      <div className="mt-5 h-3 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-gradient-to-r from-primary to-neon-pink" style={{ width: `${returning.percent}%` }} /></div>
    </div>
  );
}

export function AdsPerformance({ items, isLoading, error }: { items: AdReportRow[]; isLoading?: boolean; error?: boolean }) {
  const status = (ad: AdReportRow) => (ad.status === 'active' ? 'Aktiv' : ad.status === 'paused' ? 'Pausiert' : 'Entwurf');
  return (
    <div className="space-y-4">
      <p className="rounded-xl border border-border/70 bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">Gezählt wird, sobald eine Anzeige im Feed der App wirklich zu sehen war. Du siehst nur Summen je Anzeige – nie, welche Gäste sie gesehen oder angetippt haben.</p>
      {isLoading ? <p className="text-sm text-muted-foreground">Lädt …</p> : error ? <p className="text-sm text-muted-foreground">Die Anzeigen-Zahlen konnten nicht geladen werden.</p> : !items.length ? <EmptyState title="Noch keine Anzeigen" description="Sobald du im Ads Manager eine Anzeige schaltest, erscheinen hier ihre Zahlen." /> : (
        <div className="overflow-x-auto rounded-xl border border-border/70">
          <table className="w-full min-w-[600px] text-sm">
            <thead className="text-left text-xs text-muted-foreground"><tr className="border-b border-border"><th className="px-4 py-3 font-medium">Anzeige</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3 text-right font-medium">Einblendungen</th><th className="px-4 py-3 text-right font-medium">Erreichte Gäste</th><th className="px-4 py-3 text-right font-medium">Klicks</th><th className="px-4 py-3 text-right font-medium">Klickrate</th></tr></thead>
            <tbody>{items.map((ad) => <tr key={ad.ad_id} className="border-b border-border/50 last:border-0"><td className="px-4 py-3">{ad.title}</td><td className="px-4 py-3 text-muted-foreground">{status(ad)}</td><td className="px-4 py-3 text-right">{ad.impressions.toLocaleString('de-DE')}</td><td className="px-4 py-3 text-right">{ad.reach.toLocaleString('de-DE')}</td><td className="px-4 py-3 text-right">{ad.clicks.toLocaleString('de-DE')}</td><td className="px-4 py-3 text-right">{ad.click_rate === null ? '—' : `${ad.click_rate.toLocaleString('de-DE')} %`}</td></tr>)}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}
