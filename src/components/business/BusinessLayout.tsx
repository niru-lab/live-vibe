import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { FeyrnLogo } from '@/components/brand/FeyrnLogo';
import { useAuth } from '@/contexts/AuthContext';
import { useBusiness } from '@/hooks/useBusiness';
import { BUSINESS_PLANS } from '@/lib/businessPlans';
import { isNativeApp } from '@/lib/nativeSocialSignIn';
import { PaymentTestModeBanner } from './PaymentTestModeBanner';
import { ArrowLeft } from '@phosphor-icons/react';

export function BusinessAppLink() {
  const { user } = useAuth();
  return (
    <Button asChild variant="outline" size="sm" className="gap-2">
      <Link to={user ? '/feed' : '/'}>
        <ArrowLeft weight="bold" className="h-4 w-4" />
        Zur Feyrn-App
      </Link>
    </Button>
  );
}

export const BusinessBrand = () => (
  <Link to="/business" className="flex items-baseline gap-1.5" aria-label="feyrn for Business">
    <FeyrnLogo size="md" asLink={false} />
    <span className="text-sm font-medium text-muted-foreground">for Business</span>
  </Link>
);

const NAV = [
  { to: '/business/dashboard', label: 'Dashboard' },
  { to: '/business/ads', label: 'Ads Manager' },
  { to: '/business/stamps', label: 'Stempelkarte' },
  { to: '/business/plans', label: 'Plan' },
];

/** Shell of the signed-in business area: website only, venue owners only, plan first. */
export default function BusinessLayout() {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { venue, plan, hasChosenPlan, isLoading, error } = useBusiness();

  // Apple does not allow selling ads from inside the iPhone app.
  if (isNativeApp()) return <Navigate to="/" replace />;

  const switchAccount = async () => {
    await signOut();
    navigate(`/auth?redirect=${encodeURIComponent('/business/plans')}`, { replace: true });
  };

  let content = <Outlet />;
  if (isLoading) {
    content = (
      <div className="flex min-h-[50dvh] items-center justify-center">
        <span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
      </div>
    );
  } else if (error) {
    content = (
      <div className="mx-auto max-w-md rounded-2xl border border-border bg-card/60 p-6 text-center">
        <p className="text-sm text-muted-foreground">Der Bereich konnte nicht geladen werden. Bitte versuch es erneut.</p>
      </div>
    );
  } else if (!venue) {
    content = (
      <div className="mx-auto max-w-md rounded-2xl border border-border bg-card/60 p-6 text-center">
        <h1 className="font-display text-xl font-bold">Nur für Locations</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Feyrn for Business gehört zu einem Venue-Konto. Mit diesem Konto ist keine Location verbunden.
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <Button onClick={switchAccount}>Mit Venue-Konto anmelden</Button>
          <Button variant="ghost" onClick={() => navigate('/feed')}>Zurück zu Feyrn</Button>
        </div>
      </div>
    );
  } else if (!hasChosenPlan && location.pathname !== '/business/plans' && !location.pathname.startsWith('/business/checkout')) {
    return <Navigate to="/business/plans" replace />;
  }

  return (
    <div className="dark min-h-[100dvh] bg-background text-foreground">
      <PaymentTestModeBanner />
      <header className="border-b border-border/50" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
          <BusinessBrand />
          {venue && (
            <nav className="order-3 flex w-full gap-1 sm:order-none sm:w-auto" aria-label="Business">
              {NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `rounded-lg px-3 py-1.5 text-sm transition-colors ${
                      isActive ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          )}
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <BusinessAppLink />
            {venue && (
              <span className="hidden sm:inline">
                {venue.name} · {BUSINESS_PLANS[plan].name}
              </span>
            )}
            <Button variant="ghost" size="sm" onClick={async () => { await signOut(); navigate('/business', { replace: true }); }}>
              Abmelden
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">{content}</main>
    </div>
  );
}
