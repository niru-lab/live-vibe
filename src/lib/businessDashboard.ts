import { BUSINESS_PLANS, PLAN_ORDER, type BusinessPlan } from '@/lib/businessPlans';

export type BusinessDashboardRange = '7d' | '90d' | '12m';
export type AudienceSegment = 'interested' | 'guests';

export const DASHBOARD_RANGES: BusinessDashboardRange[] = ['7d', '90d', '12m'];
export const DASHBOARD_RANGE_LABELS: Record<BusinessDashboardRange, string> = {
  '7d': '7 Tage',
  '90d': '90 Tage',
  '12m': '12 Monate',
};

export const rangeRequiredPlan = (range: BusinessDashboardRange): BusinessPlan =>
  range === '12m' ? 'pro' : range === '90d' ? 'prime' : 'free';

export const planAtLeast = (plan: BusinessPlan, required: BusinessPlan): boolean =>
  PLAN_ORDER.indexOf(plan) >= PLAN_ORDER.indexOf(required);

export const isDashboardRangeAllowed = (range: BusinessDashboardRange, plan: BusinessPlan): boolean =>
  planAtLeast(plan, rangeRequiredPlan(range));

export interface DashboardMetrics {
  views: number;
  interest: number;
  going: number;
  guests: number;
  redeemed: number;
  reviews: number;
}

export interface TimelinePoint {
  date: string;
  views: number;
  going: number;
  guests: number;
}

export interface HeatmapCell {
  kind: 'views' | 'guests';
  weekday: number;
  hour: number;
  value: number;
}

export interface DealPerformance {
  offer_id: string;
  title: string;
  activations: number;
  redemptions: number;
}

export interface HourValue {
  hour: number;
  value: number;
}

export interface ReviewPerformance {
  available: boolean;
  count: number;
  overall: number | null;
  music: number | null;
  service: number | null;
  drinks: number | null;
  wait: number | null;
  trend: { date: string; rating: number }[];
}

export interface EventPerformance {
  event_id: string;
  name: string;
  starts_at: string;
  views: number;
  going: number;
  guests: number;
}

export interface ReturningGuests {
  available: boolean;
  total: number | null;
  returning: number | null;
  percent: number | null;
}

export interface AdPerformance {
  ad_id: string;
  title: string;
  status: 'draft' | 'active' | 'paused';
  impressions: number | null;
  clicks: number | null;
  click_rate: number | null;
  redemptions: number | null;
}

/** Measured totals per ad from the guest feed (Pro). Never per guest. */
export interface AdReportRow {
  ad_id: string;
  title: string;
  status: 'draft' | 'active' | 'paused';
  impressions: number;
  reach: number;
  clicks: number;
  click_rate: number | null;
}

export interface BusinessDashboardData {
  plan: BusinessPlan;
  range: BusinessDashboardRange;
  from: string;
  to: string;
  generated_at: string;
  current: DashboardMetrics;
  previous: DashboardMetrics;
  timeline: TimelinePoint[];
  heatmap: HeatmapCell[];
  deals: DealPerformance[];
  redemption_hours: HourValue[];
  reviews: ReviewPerformance;
  events: EventPerformance[];
  returning: ReturningGuests;
  ads: { tracking_available: boolean; items: AdPerformance[] };
}

export interface AudienceRow {
  label: string;
  count: number | null;
  display_count: string;
  percent: number | null;
  city_count: number | null;
  city_percent: number | null;
}

export type AudienceDimension =
  | 'age'
  | 'genres'
  | 'cities'
  | 'drinks'
  | 'budget'
  | 'frequency'
  | 'days'
  | 'artists'
  | 'venue_types';

export interface BusinessAudienceData {
  segment: AudienceSegment;
  range: BusinessDashboardRange;
  total: number | null;
  display_total?: string;
  available: boolean;
  message?: string;
  dimensions: Partial<Record<AudienceDimension, AudienceRow[]>>;
  city?: string;
  city_total?: number | null;
  city_comparison?: boolean;
}

export const displayAggregateCount = (value: number | null | undefined): string =>
  value === null || value === undefined ? '—' : value > 0 && value < 10 ? '<10' : value.toLocaleString('de-DE');

/** Percentage change against the immediately preceding period of the same length. */
export const changePercent = (current: number, previous: number): number | null => {
  if (previous === 0) return null;
  return Math.round(((current - previous) / previous) * 100);
};

/** Conversion between two neighbouring funnel steps; null when there is no baseline. */
export const funnelConversion = (current: number, next: number): number | null =>
  current > 0 ? Math.round((next / current) * 100) : null;

export interface FunnelStep {
  key: keyof DashboardMetrics;
  label: string;
  value: number;
  conversion: number | null;
}

export const buildFunnel = (metrics: DashboardMetrics): FunnelStep[] => {
  const definitions: { key: keyof DashboardMetrics; label: string }[] = [
    { key: 'views', label: 'Gesehen' },
    { key: 'interest', label: 'Interessiert' },
    { key: 'going', label: 'Zugesagt' },
    { key: 'guests', label: 'Vor Ort' },
    { key: 'redeemed', label: 'Deal eingelöst' },
    { key: 'reviews', label: 'Bewertet' },
  ];
  return definitions.map((definition, index) => ({
    ...definition,
    value: metrics[definition.key],
    conversion: index === 0 ? null : funnelConversion(metrics[definitions[index - 1].key], metrics[definition.key]),
  }));
};

const csvCell = (value: unknown): string => {
  let text = value === null || value === undefined ? '' : String(value);
  // Spreadsheet formulas must never be inferred from user-entered venue, event or deal names.
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** Aggregate-only Pro export. No profile IDs, names, handles or individual visits are accepted here. */
export const buildBusinessDashboardCsv = (
  data: BusinessDashboardData,
  audience: BusinessAudienceData | undefined,
  venueName: string,
): string => {
  if (data.plan !== 'pro') throw new Error('CSV export requires Pro');
  const rows: unknown[][] = [
    ['Feyrn for Business – anonymisierte Gesamtauswertung'],
    ['Location', venueName],
    ['Zeitraum', DASHBOARD_RANGE_LABELS[data.range]],
    ['Von', data.from],
    ['Bis', data.to],
    [],
    ['Kennzahl', 'Aktueller Zeitraum', 'Vorzeitraum'],
    ['Aufrufe', displayAggregateCount(data.current.views), displayAggregateCount(data.previous.views)],
    ['Interesse', displayAggregateCount(data.current.interest), displayAggregateCount(data.previous.interest)],
    ['Zusagen', displayAggregateCount(data.current.going), displayAggregateCount(data.previous.going)],
    ['Vor Ort', displayAggregateCount(data.current.guests), displayAggregateCount(data.previous.guests)],
    ['Deals eingelöst', displayAggregateCount(data.current.redeemed), displayAggregateCount(data.previous.redeemed)],
    ['Bewertungen', displayAggregateCount(data.current.reviews), displayAggregateCount(data.previous.reviews)],
    [],
    ['Zeitverlauf: Datum', 'Aufrufe', 'Zusagen', 'Vor Ort'],
    ...data.timeline.map((point) => [point.date, displayAggregateCount(point.views), displayAggregateCount(point.going), displayAggregateCount(point.guests)]),
    [],
    ['Deal', 'Aktivierungen', 'Einlösungen'],
    ...data.deals.map((deal) => [deal.title, displayAggregateCount(deal.activations), displayAggregateCount(deal.redemptions)]),
    [],
    ['Event', 'Datum', 'Aufrufe', 'Zusagen', 'Vor Ort'],
    ...data.events.map((event) => [event.name, event.starts_at, displayAggregateCount(event.views), displayAggregateCount(event.going), displayAggregateCount(event.guests)]),
    [],
    ['Bewertungen (sichtbar)', displayAggregateCount(data.reviews.count)],
    ['Gesamtnote', data.reviews.overall],
    ['Musik', data.reviews.music],
    ['Service', data.reviews.service],
    ['Getränke', data.reviews.drinks],
    ['Wartezeit', data.reviews.wait],
    [],
    ['Stammgäste', data.returning.available ? data.returning.percent : 'Noch zu wenige Gäste'],
  ];

  if (audience?.available) {
    rows.push([], ['Publikum', audience.segment === 'guests' ? 'Gäste' : 'Interessenten'], ['Personen insgesamt', audience.total]);
    Object.entries(audience.dimensions).forEach(([dimension, values]) => {
      rows.push([], [dimension, 'Personen', 'Anteil in %', 'Stadt: Personen', 'Stadt: Anteil in %']);
      values?.forEach((row) => rows.push([row.label, row.display_count, row.percent, row.city_count ?? '<10', row.city_percent]));
    });
  }

  return `\uFEFF${rows.map((row) => row.map(csvCell).join(';')).join('\r\n')}`;
};

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export async function deliverFile(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type });
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (error) {
      if ((error as DOMException).name === 'AbortError') return;
    }
  }
  downloadBlob(blob, filename);
}

export const exportBusinessDashboardCsv = (
  data: BusinessDashboardData,
  audience: BusinessAudienceData | undefined,
  venueName: string,
): void => {
  const csv = buildBusinessDashboardCsv(data, audience, venueName);
  const safeName = venueName.toLocaleLowerCase('de-DE').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'location';
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  void deliverFile(blob, `feyrn-${safeName}-${data.range}.csv`);
};

export const planName = (plan: BusinessPlan): string => BUSINESS_PLANS[plan].name;

/** The open dashboard re-reads its numbers once a minute. */
export const DASHBOARD_REFRESH_MS = 60_000;

export interface BusinessLiveData {
  night: string;
  generated_at: string;
  events_tonight: number;
  going: number;
  redeemed: number;
  /** null below 3 people, like the Discover map. */
  on_site: number | null;
}

export const freshnessLabel = (updatedAt: number, now: number): string => {
  const seconds = Math.max(0, Math.round((now - updatedAt) / 1000));
  if (seconds < 10) return 'Stand: gerade eben';
  if (seconds < 60) return `Stand: vor ${seconds} Sekunden`;
  const minutes = Math.floor(seconds / 60);
  return minutes === 1 ? 'Stand: vor 1 Minute' : `Stand: vor ${minutes} Minuten`;
};

export type PersonaMode = 'age' | 'genre';
export type PersonaDimension = 'genres' | 'age' | 'drinks' | 'days' | 'budget' | 'venue_types';
export const PERSONA_MIN_AGE = 18;
export const PERSONA_MAX_AGE = 99;

export interface PersonaAges {
  min: number;
  max: number;
}

export interface PersonaRow {
  label: string;
  /** Rounded to 5 % steps by the server; exact counts never leave it. */
  percent: number;
}

export interface BusinessPersonaData {
  mode: PersonaMode;
  city: string | null;
  available: boolean;
  message?: string;
  total_floor: number | null;
  age_min: number | null;
  age_max: number | null;
  genre: string | null;
  genres: string[];
  suggested: PersonaAges | null;
  dimensions: Partial<Record<PersonaDimension, PersonaRow[]>>;
}

/** Party Persona covers adults only: ages are clamped to 18–99 and put in order. */
export const normalizePersonaAges = (min: unknown, max: unknown): PersonaAges => {
  const parse = (value: unknown): number | null => {
    const parsed = typeof value === 'number' ? value : parseInt(String(value ?? ''), 10);
    return Number.isFinite(parsed) ? parsed : null;
  };
  const clamp = (value: number) => Math.min(PERSONA_MAX_AGE, Math.max(PERSONA_MIN_AGE, Math.trunc(value)));
  const low = clamp(parse(min) ?? PERSONA_MIN_AGE);
  const high = clamp(parse(max) ?? low + 3);
  return low <= high ? { min: low, max: high } : { min: high, max: low };
};

export const personaAgeLabel = ({ min, max }: PersonaAges): string =>
  min === max ? `${min} Jahre` : max >= PERSONA_MAX_AGE ? `ab ${min} Jahren` : `${min}–${max} Jahre`;

export const personaPercentLabel = (percent: number): string => (percent < 5 ? 'unter 5 %' : `ca. ${percent} %`);

export const isPersonaAllowed = (plan: BusinessPlan): boolean => planAtLeast(plan, 'pro');

/** Dashboard sections shown as tabs; the open one lives in the URL (`bereich`). */
export const DASHBOARD_TABS = [
  { id: 'ueberblick', label: 'Überblick' },
  { id: 'publikum', label: 'Publikum' },
  { id: 'deals', label: 'Deals' },
  { id: 'events', label: 'Events' },
  { id: 'bewertungen', label: 'Bewertungen & Anzeigen' },
] as const;
export type DashboardTab = (typeof DASHBOARD_TABS)[number]['id'];

export const normalizeDashboardTab = (value: unknown): DashboardTab =>
  DASHBOARD_TABS.find((tab) => tab.id === value)?.id ?? 'ueberblick';
