import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useBusiness, useVenueAds } from '@/hooks/useBusiness';
import { RANGE_LABELS, useVenueIntelligence, type AnalyticsRange } from '@/hooks/useVenueIntelligence';
import { BUSINESS_PLANS } from '@/lib/businessPlans';

const RANGES: AnalyticsRange[] = ['7d', '30d', 'all'];

export default function BusinessDashboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rangeParam = searchParams.get('zeitraum') as AnalyticsRange | null;
  const range: AnalyticsRange = rangeParam && RANGES.includes(rangeParam) ? rangeParam : '30d';

  const { venue, plan } = useBusiness();
  const { overview, events, isLoading } = useVenueIntelligence(range);
  const ads = useVenueAds(venue?.id);
  const activeAds = (ads.data ?? []).filter((a) => a.status === 'active').length;
  const planInfo = BUSINESS_PLANS[plan];

  const kpis = [
    { label: 'Profilaufrufe', value: overview?.venue_profile_views },
    { label: 'Event-Aufrufe', value: overview?.event_views },
    { label: 'Zusagen', value: overview?.going },
    { label: 'Interessiert', value: overview?.interested },
    { label: 'Eingelöste Deals', value: overview?.offer_activations },
    { label: 'Neue Follower', value: overview?.venue_follows },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold">Dashboard</h1>
          <p className="mt-1 text-sm text-muted-foreground">{venue?.name}</p>
        </div>
        <div className="flex gap-1 rounded-xl border border-border p-1" role="group" aria-label="Zeitraum">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={range === r}
              onClick={() => setSearchParams((prev) => { const next = new URLSearchParams(prev); next.set('zeitraum', r); return next; })}
              className={`rounded-lg px-3 py-1.5 text-sm ${range === r ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground'}`}
            >
              {RANGE_LABELS[r]}
            </button>
          ))}
        </div>
      </div>

      <section className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-primary/40 bg-primary/5 p-5">
        <div>
          <p className="text-xs uppercase tracking-widest text-muted-foreground">Dein Plan</p>
          <p className="mt-1 font-display text-xl font-bold">{planInfo.name}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {planInfo.maxActiveAds === 0
              ? 'Anzeigen schalten ist ab Prime möglich.'
              : `${activeAds} von ${planInfo.maxActiveAds} Anzeigen aktiv`}
          </p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline"><Link to="/business/plans">Plan ansehen</Link></Button>
          <Button asChild><Link to="/business/ads">Ads Manager</Link></Button>
        </div>
      </section>

      <section aria-label="Kennzahlen" className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-2xl border border-border bg-card/60 p-5">
            <p className="text-xs text-muted-foreground">{k.label}</p>
            <p className="mt-2 font-display text-3xl font-bold tabular-nums">
              {isLoading ? '–' : (k.value ?? 0).toLocaleString('de-DE')}
            </p>
          </div>
        ))}
      </section>

      <section className="mt-8">
        <h2 className="font-display text-lg font-bold">Deine Events</h2>
        {isLoading ? (
          <p className="mt-3 text-sm text-muted-foreground">Lädt …</p>
        ) : events.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">In diesem Zeitraum gibt es keine Events.</p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-2xl border border-border">
            <table className="w-full min-w-[520px] text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="px-4 py-3 font-medium">Event</th>
                  <th className="px-4 py-3 font-medium">Datum</th>
                  <th className="px-4 py-3 text-right font-medium">Aufrufe</th>
                  <th className="px-4 py-3 text-right font-medium">Zusagen</th>
                  <th className="px-4 py-3 text-right font-medium">Deals</th>
                </tr>
              </thead>
              <tbody>
                {events.slice(0, 10).map((e) => (
                  <tr key={e.event_id} className="border-b border-border/50 last:border-0">
                    <td className="px-4 py-3">{e.name}</td>
                    <td className="px-4 py-3 text-muted-foreground">{new Date(e.starts_at).toLocaleDateString('de-DE')}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{e.views}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{e.going}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{e.offer_activations}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
