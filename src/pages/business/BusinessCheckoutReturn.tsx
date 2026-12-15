import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useBusiness } from '@/hooks/useBusiness';
import { BUSINESS_PLANS } from '@/lib/businessPlans';

const MAX_CHECKS = 15;

export default function BusinessCheckoutReturn() {
  const [searchParams] = useSearchParams();
  const sessionId = searchParams.get('session_id');
  const { plan, refetch } = useBusiness();
  const [checks, setChecks] = useState(0);
  const confirmed = plan !== 'free';

  // The plan unlocks once the payment is confirmed; that can take a few seconds.
  useEffect(() => {
    if (confirmed || !sessionId || checks >= MAX_CHECKS) return;
    const t = setTimeout(() => {
      refetch();
      setChecks((c) => c + 1);
    }, 2000);
    return () => clearTimeout(t);
  }, [confirmed, sessionId, checks, refetch]);

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-border bg-card/60 p-6 text-center">
      {!sessionId ? (
        <>
          <h1 className="font-display text-xl font-bold">Keine Zahlung gefunden</h1>
          <Button asChild className="mt-5"><Link to="/business/plans">Zur Planauswahl</Link></Button>
        </>
      ) : confirmed ? (
        <>
          <h1 className="font-display text-xl font-bold">{BUSINESS_PLANS[plan].name} ist aktiv</h1>
          <p className="mt-2 text-sm text-muted-foreground">Danke! Du kannst jetzt Anzeigen schalten.</p>
          <Button asChild className="mt-5"><Link to="/business/dashboard">Zum Dashboard</Link></Button>
        </>
      ) : checks >= MAX_CHECKS ? (
        <>
          <h1 className="font-display text-xl font-bold">Zahlung wird noch bestätigt</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Das dauert länger als üblich. Dein Plan wird freigeschaltet, sobald die Zahlung bestätigt ist.
          </p>
          <Button asChild variant="outline" className="mt-5"><Link to="/business/plans">Zur Planauswahl</Link></Button>
        </>
      ) : (
        <>
          <span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
          <p className="mt-3 text-sm text-muted-foreground">Zahlung wird bestätigt …</p>
        </>
      )}
    </div>
  );
}
