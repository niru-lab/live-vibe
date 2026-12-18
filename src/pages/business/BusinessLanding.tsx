import { Navigate, useNavigate } from 'react-router-dom';
import { ArrowRight, Check } from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { BusinessAppLink, BusinessBrand } from '@/components/business/BusinessLayout';
import { BUSINESS_PLANS, PLAN_ORDER, formatPlanPrice } from '@/lib/businessPlans';
import { isNativeApp } from '@/lib/nativeSocialSignIn';

export default function BusinessLanding() {
  const navigate = useNavigate();
  const { user } = useAuth();

  if (isNativeApp()) return <Navigate to="/" replace />;

  // /business/plans is protected: signed-out visitors go through the normal sign-in and come back.
  const start = () => navigate('/business/plans');

  return (
    <div className="dark min-h-[100dvh] bg-background text-foreground">
      <header className="border-b border-border/50" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <BusinessBrand />
          <div className="flex flex-wrap items-center gap-2">
          <BusinessAppLink />
          <Button size="sm" onClick={start} className="gap-2">
            {user ? 'Zum Dashboard' : 'Anmelden'}
            <ArrowRight weight="bold" className="h-4 w-4" />
          </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
        <p className="text-xs font-bold uppercase tracking-[0.24em] text-primary">Für Bars, Clubs und Veranstalter</p>
        <h1 className="mt-4 max-w-3xl font-display text-4xl font-bold leading-tight sm:text-6xl">
          Bring deine Location vor die Leute, die heute ausgehen.
        </h1>
        <p className="mt-5 max-w-xl text-base text-muted-foreground">
          Sieh, wie deine Location auf Feyrn läuft, und schalte Anzeigen. Du meldest dich mit deinem bestehenden Venue-Konto an.
        </p>
        <Button size="lg" onClick={start} className="mt-8 gap-2">
          Mit Venue-Konto anmelden
          <ArrowRight weight="bold" className="h-4 w-4" />
        </Button>

        <section aria-label="Pläne" className="mt-16 grid gap-4 md:grid-cols-3">
          {PLAN_ORDER.map((id) => {
            const p = BUSINESS_PLANS[id];
            return (
              <div key={id} className={`rounded-2xl border bg-card/60 p-6 ${id === 'prime' ? 'border-primary/60' : 'border-border'}`}>
                <h2 className="font-display text-lg font-bold">{p.name}</h2>
                <p className="mt-2">
                  <span className="font-display text-3xl font-bold">{formatPlanPrice(id)}</span>
                  <span className="text-sm text-muted-foreground"> / Monat</span>
                </p>
                <ul className="mt-5 space-y-2 text-sm text-muted-foreground">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check weight="bold" className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      {f}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </section>
      </main>
    </div>
  );
}
