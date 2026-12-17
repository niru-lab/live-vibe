import { Link, useSearchParams } from 'react-router-dom';
import { ArrowClockwise, DownloadSimple, LockSimple } from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useBusiness } from '@/hooks/useBusiness';
import { useBusinessAdReport, useBusinessDashboard, useBusinessDashboardPlan, useBusinessLive, useBusinessPersona, useBusinessVenues } from '@/hooks/useBusinessDashboard';
import {
  DASHBOARD_RANGES,
  DASHBOARD_TABS,
  DASHBOARD_RANGE_LABELS,
  exportBusinessDashboardCsv,
  isDashboardRangeAllowed,
  isPersonaAllowed,
  normalizeDashboardTab,
  normalizePersonaAges,
  planAtLeast,
  planName,
  type AudienceSegment,
  type BusinessDashboardRange,
  type PersonaAges,
  type PersonaMode,
} from '@/lib/businessDashboard';
import { DashboardPanel, EmptyState, PlanGate, rangeLockLabel } from '@/components/business/dashboard/DashboardPanel';
import {
  ActivityHeatmap,
  ActivityTimeline,
  AdsPerformance,
  DealsChart,
  EventsPerformance,
  FunnelChart,
  KpiGrid,
  RedemptionHours,
  ReturningSummary,
  ReviewSummary,
} from '@/components/business/dashboard/DashboardCharts';
import { AudienceSection } from '@/components/business/dashboard/AudiencePanels';
import { FreshnessLabel, LiveTile } from '@/components/business/dashboard/LiveTile';
import { PersonaModeToggle, PersonaPanel } from '@/components/business/dashboard/PersonaPanel';

export default function BusinessDashboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { venue: defaultVenue, plan: defaultPlan } = useBusiness();
  const venues = useBusinessVenues();
  const venueParam = searchParams.get('location');
  const venueId = venues.data?.some((venue) => venue.id === venueParam) ? venueParam! : defaultVenue?.id;
  const selectedVenue = venues.data?.find((venue) => venue.id === venueId) ?? defaultVenue;
  const selectedPlan = useBusinessDashboardPlan(venueId);

  const rangeParam = searchParams.get('zeitraum') as BusinessDashboardRange | null;
  const requestedRange: BusinessDashboardRange = rangeParam && DASHBOARD_RANGES.includes(rangeParam) ? rangeParam : '7d';
  const initialPlan = selectedPlan.data ?? (venueId === defaultVenue?.id ? defaultPlan : 'free');
  const range = isDashboardRangeAllowed(requestedRange, initialPlan) ? requestedRange : '7d';
  const segment: AudienceSegment = searchParams.get('publikum') === 'guests' ? 'guests' : 'interested';
  const activity = searchParams.get('aktivitaet') === 'guests' ? 'guests' : 'views';

  const {
    dashboard,
    dashboardError,
    isLoading,
    isRefetching,
    dataUpdatedAt,
    audience,
    audienceError,
    audienceLoading,
    refetch,
  } = useBusinessDashboard(venueId, range, segment);

  const plan = dashboard?.plan ?? initialPlan;
  const effectiveRange = isDashboardRangeAllowed(range, plan) ? range : '7d';

  const tab = normalizeDashboardTab(searchParams.get('bereich'));
  const liveOpen = tab === 'ueberblick';
  const live = useBusinessLive(liveOpen ? venueId : undefined);
  const personaMode: PersonaMode = searchParams.get('persona') === 'genre' ? 'genre' : 'age';
  const personaAges = normalizePersonaAges(searchParams.get('alter_von'), searchParams.get('alter_bis'));
  const personaGenre = searchParams.get('genre') ?? '';
  const persona = useBusinessPersona(venueId, !!dashboard && isPersonaAllowed(plan) && tab === 'publikum', { mode: personaMode, ages: personaAges, genre: personaGenre });
  const adReport = useBusinessAdReport(venueId, !!dashboard && planAtLeast(plan, 'pro') && tab === 'bewertungen');

  const setParam = (key: string, value: string) => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set(key, value);
      return next;
    });
  };

  const setPersonaAges = (ages: PersonaAges) => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set('alter_von', String(ages.min));
      next.set('alter_bis', String(ages.max));
      return next;
    });
  };

  const selectVenue = (id: string) => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set('location', id);
      next.set('zeitraum', '7d');
      return next;
    });
  };

  if (venues.isLoading || isLoading || selectedPlan.isLoading) {
    return <div className="flex min-h-[50dvh] items-center justify-center" aria-label="Dashboard wird geladen"><span className="inline-block h-7 w-7 animate-spin rounded-full border-2 border-primary/30 border-t-primary" /></div>;
  }

  if (dashboardError || venues.error || selectedPlan.error) {
    return (
      <div role="alert" className="mx-auto max-w-lg rounded-2xl border border-destructive/40 bg-card/60 p-6 text-center">
        <h1 className="font-display text-xl font-bold">Dashboard konnte nicht geladen werden</h1>
        <p className="mt-2 text-sm text-muted-foreground">Bitte prüfe deine Verbindung und versuch es erneut. Deine App und deine Anzeigen wurden nicht verändert.</p>
        <Button className="mt-5" onClick={() => { void refetch(); void venues.refetch(); }}>Erneut versuchen</Button>
      </div>
    );
  }

  if (!dashboard || !selectedVenue) {
    return <EmptyState title="Keine Location ausgewählt" description="Wähle eine Location, für die du Venue Intelligence sehen möchtest." />;
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-border/70 bg-gradient-to-br from-primary/10 via-card/60 to-neon-pink/5 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-[0.18em] text-primary">Feyrn for Business</p>
            <h1 className="mt-2 font-display text-3xl font-bold">Venue Intelligence</h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">Vom ersten Entdecken bis zum Wiederkommen: echte Kontakte, nachgewiesene Besuche und anonymisierte Publikumsgruppen.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary">{planName(plan)}</span>
            <Button asChild variant="outline" size="sm"><Link to="/business/ads">Ads Manager</Link></Button>
          </div>
        </div>
        <div className="mt-6 grid gap-3 lg:grid-cols-[minmax(210px,1fr)_auto_auto] lg:items-end">
          <div>
            <label htmlFor="business-venue" className="mb-1.5 block text-xs text-muted-foreground">Location</label>
            {venues.data && venues.data.length > 1 ? (
              <Select value={selectedVenue.id} onValueChange={selectVenue}>
                <SelectTrigger id="business-venue" className="bg-background/70"><SelectValue placeholder="Location wählen" /></SelectTrigger>
                <SelectContent>{venues.data.map((venue) => <SelectItem key={venue.id} value={venue.id}>{venue.name}{venue.city ? ` · ${venue.city}` : ''}</SelectItem>)}</SelectContent>
              </Select>
            ) : (
              <p id="business-venue" className="flex h-10 items-center rounded-md border border-border/70 bg-background/70 px-3 text-sm">{selectedVenue.name}</p>
            )}
          </div>
          <div>
            <p className="mb-1.5 text-xs text-muted-foreground">Zeitraum</p>
            <div className="flex gap-1 rounded-xl border border-border/70 bg-background/70 p-1" role="group" aria-label="Zeitraum">
              {DASHBOARD_RANGES.map((item) => {
                const allowed = isDashboardRangeAllowed(item, plan);
                return (
                  <button
                    key={item}
                    type="button"
                    disabled={!allowed}
                    title={allowed ? DASHBOARD_RANGE_LABELS[item] : rangeLockLabel(item)}
                    aria-pressed={effectiveRange === item}
                    onClick={() => setParam('zeitraum', item)}
                    className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-sm transition-colors ${effectiveRange === item ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground'} disabled:cursor-not-allowed disabled:opacity-45`}
                  >
                    {!allowed && <LockSimple size={12} weight="thin" aria-hidden />}{DASHBOARD_RANGE_LABELS[item]}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => { void refetch(); if (liveOpen) void live.refetch(); }} disabled={isRefetching}>
              <ArrowClockwise size={16} weight="thin" className={isRefetching ? 'animate-spin' : undefined} aria-hidden /> Aktualisieren
            </Button>
            {planAtLeast(plan, 'pro') ? (
              <Button variant="outline" size="sm" onClick={() => exportBusinessDashboardCsv(dashboard, audience, selectedVenue.name)}>
                <DownloadSimple size={16} weight="thin" aria-hidden /> CSV
              </Button>
            ) : (
              <Button asChild variant="outline" size="sm" title="CSV-Export ab Pro"><Link to="/business/plans"><LockSimple size={14} weight="thin" /> CSV ab Pro</Link></Button>
            )}
          </div>
        </div>
        <p className="mt-3 text-[11px] text-muted-foreground" aria-live="polite">
          <FreshnessLabel updatedAt={dataUpdatedAt} refreshing={isRefetching} /> · aktualisiert sich jede Minute von selbst
        </p>
      </header>

      <div role="tablist" aria-label="Dashboard-Bereiche" className="sticky top-0 z-20 -mx-1 flex gap-1 overflow-x-auto rounded-xl border border-border/70 bg-background/90 p-1 backdrop-blur">
        {DASHBOARD_TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            id={`dashboard-tab-${item.id}`}
            aria-selected={tab === item.id}
            aria-controls="dashboard-tabpanel"
            onClick={() => setParam('bereich', item.id)}
            className={`shrink-0 whitespace-nowrap rounded-lg px-4 py-2 text-sm transition-colors ${tab === item.id ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground'}`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id="dashboard-tabpanel" aria-labelledby={`dashboard-tab-${tab}`} className="space-y-6">
        {tab === 'ueberblick' && (
          <>
            <LiveTile live={live.data} updatedAt={live.dataUpdatedAt} error={live.error} />
            <KpiGrid data={dashboard} />
            <DashboardPanel title="Customer Journey" help="Die Stufen zeigen gemessene Kontakte und Aktionen im Zeitraum. Da Aufrufe und Shares keine Nutzer-ID enthalten, sind dies keine durchgehend eindeutigen Personen. Umwandlungsraten vergleichen jeweils zwei benachbarte Stufen und sind ab Prime sichtbar.">
              <FunnelChart data={dashboard} showConversion={planAtLeast(plan, 'prime')} />
            </DashboardPanel>
            <PlanGate plan={plan} required="prime">
              <DashboardPanel title="Aktivität im Zeitverlauf" help="Aufrufe, eindeutige Zusagen und eindeutige nachgewiesene Gäste pro Kalendertag. Vor Ort zählen bestätigte Event-Anwesenheit und verifizierte Vor-Ort-Posts. Standort-Präsenz wird nur kurz gespeichert; ältere Werte sind deshalb kein vollständiges Besuchsarchiv.">
                <ActivityTimeline points={dashboard.timeline} />
              </DashboardPanel>
            </PlanGate>
          </>
        )}
        {tab === 'publikum' && (
          <>
            <PlanGate plan={plan} required="prime">
              <DashboardPanel
                title="Publikum"
                help="Wähle Interessenten oder nachgewiesene Gäste. Alle Angaben sind eindimensionale, serverseitig anonymisierte Aggregate von Erwachsenen mit aktueller Analyse-Einwilligung."
                action={
                  <div className="flex gap-1 rounded-lg border border-border/70 p-1" role="group" aria-label="Publikumssegment">
                    <button type="button" aria-pressed={segment === 'interested'} onClick={() => setParam('publikum', 'interested')} className={`rounded-md px-3 py-1 text-xs ${segment === 'interested' ? 'bg-primary/15 text-primary' : 'text-muted-foreground'}`}>Interessenten</button>
                    <button type="button" aria-pressed={segment === 'guests'} onClick={() => setParam('publikum', 'guests')} className={`rounded-md px-3 py-1 text-xs ${segment === 'guests' ? 'bg-primary/15 text-primary' : 'text-muted-foreground'}`}>Gäste</button>
                  </div>
                }
              >
                <AudienceSection plan={plan} audience={audience} isLoading={audienceLoading} error={audienceError} />
              </DashboardPanel>
            </PlanGate>
            <PlanGate plan={plan} required="pro">
              <DashboardPanel
                title="Party Persona"
                help="Wähle ein Alter oder ein Genre und sieh, was diese Gruppe hört, trinkt und wann sie ausgeht. Grundlage sind alle Feyrn-Nutzer deiner Stadt, nicht nur deine Gäste: nur Erwachsene mit aktueller Analyse-Einwilligung, erst ab 10 Personen, Anteile auf 5 % gerundet und ohne genaue Personenzahlen."
                action={<PersonaModeToggle mode={personaMode} onMode={(mode) => setParam('persona', mode === 'genre' ? 'genre' : 'alter')} />}
              >
                {isPersonaAllowed(plan) ? (
                  <PersonaPanel
                    mode={personaMode}
                    ages={personaAges}
                    genre={personaGenre}
                    persona={persona.data}
                    isLoading={persona.isLoading}
                    error={persona.error}
                    onAges={setPersonaAges}
                    onGenre={(genre) => setParam('genre', genre)}
                  />
                ) : (
                  <EmptyState title="Party Persona" description="Alter oder Genre wählen und sehen, was diese Gruppe in deiner Stadt hört und trinkt." />
                )}
              </DashboardPanel>
            </PlanGate>
            <PlanGate plan={plan} required="pro">
              <DashboardPanel title="Wiederkehrende Gäste" help="Ein Stammgast hat mindestens zwei verschiedene nachgewiesene Besuchsnächte. Grundlage sind Besuchsnachweise und erfolgreiche Deal-Einlösungen; die Auswertung startet ab 10 Gästen.">
                <ReturningSummary returning={dashboard.returning} />
              </DashboardPanel>
            </PlanGate>
          </>
        )}
        {tab === 'deals' && (
          <>
            <PlanGate plan={plan} required="prime">
              <div className="grid gap-6 xl:grid-cols-2">
                <DashboardPanel title="Deals: aktiviert und eingelöst" help="Aktivierungen werden zum Zeitpunkt der Aktivierung gezählt. Einlösungen stammen ausschließlich aus erfolgreichen Scans; wiederholte oder fremde Codes zählen nicht.">
                  <DealsChart deals={dashboard.deals} />
                </DashboardPanel>
                <DashboardPanel title="Einlösungen nach Uhrzeit" help="Erfolgreiche Deal-Einlösungen nach lokaler Stunde. So erkennst du, wann aus einem Deal tatsächlich ein Besuch wird.">
                  <RedemptionHours values={dashboard.redemption_hours} />
                </DashboardPanel>
              </div>
            </PlanGate>
          </>
        )}
        {tab === 'events' && (
          <>
            <PlanGate plan={plan} required="prime">
              <DashboardPanel title="Events im Vergleich" help="Vergleiche Aufrufe, eindeutige Zusagen und nachgewiesene Gäste für Events im gewählten Zeitraum. Legacy-Events werden über den Venue-Inhaber zugeordnet, neue Events direkt über die Location.">
                <EventsPerformance events={dashboard.events} />
              </DashboardPanel>
            </PlanGate>
            <PlanGate plan={plan} required="prime">
              <DashboardPanel
                title="Wochentag × Uhrzeit"
                help="Die Heatmap zeigt, an welchen Wochentagen und zu welchen Uhrzeiten Aufrufe oder nachgewiesene Besuche entstehen. Es gibt keine weiteren Kombinationsfilter."
                action={
                  <div className="flex gap-1 rounded-lg border border-border/70 p-1" role="group" aria-label="Heatmap-Daten">
                    <button type="button" aria-pressed={activity === 'views'} onClick={() => setParam('aktivitaet', 'views')} className={`rounded-md px-3 py-1 text-xs ${activity === 'views' ? 'bg-primary/15 text-primary' : 'text-muted-foreground'}`}>Aufrufe</button>
                    <button type="button" aria-pressed={activity === 'guests'} onClick={() => setParam('aktivitaet', 'guests')} className={`rounded-md px-3 py-1 text-xs ${activity === 'guests' ? 'bg-primary/15 text-primary' : 'text-muted-foreground'}`}>Vor Ort</button>
                  </div>
                }
              >
                <ActivityHeatmap cells={dashboard.heatmap} kind={activity} />
              </DashboardPanel>
            </PlanGate>
          </>
        )}
        {tab === 'bewertungen' && (
          <>
            <DashboardPanel title="Bewertungen" help="Nur sichtbare Bewertungen aus nachgewiesenen Besuchen zählen. Gesamtnote und Kategorien erscheinen ab 5 Bewertungen im gewählten Zeitraum; Musik, Service, Getränke, Wartezeit und Verlauf sind ab Prime.">
              <ReviewSummary reviews={dashboard.reviews} detailed={planAtLeast(plan, 'prime')} />
            </DashboardPanel>
            <PlanGate plan={plan} required="pro">
              <DashboardPanel title="Werbeanzeigen" help="Einblendungen, erreichte Gäste, Klicks und Klickrate je Anzeige aus dem Feed der Feyrn-App. Es sind immer Summen – einzelne Gäste sind nie erkennbar.">
                <AdsPerformance items={adReport.data ?? []} isLoading={adReport.isLoading} error={!!adReport.error} />
              </DashboardPanel>
            </PlanGate>
          </>
        )}
      </div>
    </div>
  );
}
