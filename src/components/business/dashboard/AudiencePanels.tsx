import { LockSimple, UsersThree } from '@phosphor-icons/react';
import { EmptyState, PlanGate } from './DashboardPanel';
import type { AudienceDimension, AudienceRow, BusinessAudienceData } from '@/lib/businessDashboard';
import type { BusinessPlan } from '@/lib/businessPlans';

const DIMENSIONS: Record<AudienceDimension, { title: string; help: string }> = {
  age: { title: 'Altersgruppen', help: 'Altersangaben werden ausschließlich zu festen Gruppen zusammengefasst. Geburtsdaten und genaue Alter werden nicht angezeigt.' },
  genres: { title: 'Musikgenres · Top 8', help: 'Die häufigsten Genres im ausgewählten Segment. Mehrfachnennungen pro Person sind möglich.' },
  cities: { title: 'Herkunfts-Städte', help: 'Die im Profil angegebene Stadt, ausschließlich als zusammengefasste Gruppen.' },
  drinks: { title: 'Lieblingsgetränke · Top 8', help: 'Die häufigsten Getränkepräferenzen aus dem Onboarding.' },
  budget: { title: 'Budget pro Abend', help: 'Die selbst gewählten Budgetbereiche aus dem Onboarding.' },
  frequency: { title: 'Ausgehfrequenz', help: 'Wie oft dieses Publikum nach eigener Angabe ausgeht.' },
  days: { title: 'Lieblingstage', help: 'Bevorzugte Wochentage. Mehrfachnennungen pro Person sind möglich.' },
  artists: { title: 'Top 5 Artists', help: 'Die häufigsten Lieblings-Artists. Kategorien unter 10 Personen werden nicht einzeln ausgewiesen.' },
  venue_types: { title: 'Bevorzugte Venue-Typen', help: 'Die Arten von Locations, die dieses Publikum im Onboarding gewählt hat.' },
};

export function AudienceBars({ dimension, rows, cityComparison }: { dimension: AudienceDimension; rows?: AudienceRow[]; cityComparison: boolean }) {
  const config = DIMENSIONS[dimension];
  const usableRows = rows ?? [];
  return (
    <section className="rounded-2xl border border-border/70 bg-card/60 p-5">
      <h3 className="font-display text-base font-semibold">{config.title}</h3>
      <details className="mt-1 text-xs text-muted-foreground">
        <summary className="inline-flex cursor-pointer list-none rounded-md py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Was bedeutet das?</summary>
        <p className="mt-2 leading-relaxed">{config.help}</p>
      </details>
      <div className="mt-4">
        {usableRows.length === 0 ? (
          <EmptyState description="Für diese Auswertung gibt es nach der anonymen Gruppierung noch nicht genug Daten." />
        ) : (
          <div className="space-y-4">
            {usableRows.map((row) => (
              <div key={row.label}>
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="truncate">{row.label}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    {row.display_count}{row.percent !== null ? ` · ${row.percent} %` : ''}
                  </span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-gradient-to-r from-primary to-neon-pink" style={{ width: `${row.percent ?? (row.count === null ? 3 : 0)}%` }} />
                </div>
                {cityComparison && (
                  <div className="mt-1.5 flex items-center gap-2" aria-label={`Stadtvergleich ${row.label}`}>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted/60">
                      <div className="h-full rounded-full bg-muted-foreground/40" style={{ width: `${row.city_percent ?? 0}%` }} />
                    </div>
                    <span className="w-14 text-right text-[10px] tabular-nums text-muted-foreground">
                      {row.city_percent !== null ? `Stadt ${row.city_percent} %` : 'Stadt <10'}
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export function AudienceSection({
  plan,
  audience,
  isLoading,
  error,
}: {
  plan: BusinessPlan;
  audience?: BusinessAudienceData;
  isLoading: boolean;
  error: Error | null;
}) {
  if (isLoading) {
    return <div className="rounded-2xl border border-border/70 bg-card/60 p-8 text-sm text-muted-foreground">Publikumsdaten werden anonymisiert geladen …</div>;
  }
  if (error) {
    return <div role="alert" className="rounded-2xl border border-destructive/40 bg-card/60 p-6 text-sm">Die Publikumsdaten konnten nicht geladen werden.</div>;
  }
  if (!audience?.available) {
    return (
      <section className="rounded-2xl border border-border/70 bg-card/60 p-6">
        <UsersThree size={28} weight="thin" className="text-primary" aria-hidden />
        <h3 className="mt-3 font-display text-lg font-bold">Noch keine anonyme Auswertung</h3>
        <p className="mt-2 text-sm text-muted-foreground">{audience?.message ?? 'Noch zu wenige Gäste für eine anonyme Auswertung'}</p>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">Sobald mindestens 10 erwachsene Personen mit Analyse-Einwilligung im Segment sind, erscheinen hier ausschließlich zusammengefasste Gruppen.</p>
      </section>
    );
  }

  const cityComparison = plan === 'pro' && !!audience.city_comparison;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 bg-primary/5 p-4">
        <div>
          <p className="text-sm font-medium">{audience.total.toLocaleString('de-DE')} Personen im Segment</p>
          <p className="mt-1 text-xs text-muted-foreground">Nur Erwachsene mit aktueller Analyse-Einwilligung · Gruppen ab 10 Personen · keine Einzeldaten</p>
        </div>
        {plan === 'pro' && (
          <p className="text-xs text-muted-foreground">
            {cityComparison ? `Graue Balken: alle Feyrn-Nutzer in ${audience.city}` : 'Stadtvergleich ab 10 berechtigten Personen in der Stadt'}
          </p>
        )}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <AudienceBars dimension="age" rows={audience.dimensions.age} cityComparison={cityComparison} />
        <AudienceBars dimension="genres" rows={audience.dimensions.genres} cityComparison={cityComparison} />
        <AudienceBars dimension="cities" rows={audience.dimensions.cities} cityComparison={cityComparison} />
      </div>
      <PlanGate plan={plan} required="pro">
        <div className="grid gap-4 lg:grid-cols-2">
          {(['drinks', 'budget', 'frequency', 'days', 'artists', 'venue_types'] as AudienceDimension[]).map((dimension) => (
            <AudienceBars key={dimension} dimension={dimension} rows={audience.dimensions[dimension]} cityComparison={cityComparison} />
          ))}
        </div>
      </PlanGate>
      {plan === 'prime' && (
        <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground"><LockSimple size={14} weight="thin" /> Stadtvergleich und volles Publikum sind ab Pro verfügbar.</p>
      )}
    </div>
  );
}
