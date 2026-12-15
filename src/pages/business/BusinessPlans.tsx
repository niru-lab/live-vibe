import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check } from '@phosphor-icons/react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { StripeEmbeddedCheckout } from '@/components/business/StripeEmbeddedCheckout';
import { useBusiness, useChangeBusinessPlan, useStartBusiness } from '@/hooks/useBusiness';
import { supabase } from '@/integrations/supabase/client';
import { getStripeEnvironment } from '@/lib/stripe';
import { BUSINESS_PLANS, PLAN_ORDER, formatPlanPrice, planChangeKind, type BusinessPlan } from '@/lib/businessPlans';

export default function BusinessPlans() {
  const navigate = useNavigate();
  const { venue, plan, subscription, hasChosenPlan, paymentsReady } = useBusiness();
  const startBusiness = useStartBusiness();
  const changePlan = useChangeBusinessPlan();
  const [checkoutPlan, setCheckoutPlan] = useState<BusinessPlan | null>(null);
  const [portalLoading, setPortalLoading] = useState(false);
  const [scheduledDowngradeAt, setScheduledDowngradeAt] = useState<string | null>(null);

  if (!venue) return null;
  const hasPaidPlan = plan !== 'free';

  const chooseFree = async () => {
    try {
      await startBusiness.mutateAsync(venue.id);
      navigate('/business/dashboard');
    } catch {
      toast.error('Das hat nicht geklappt. Bitte versuch es erneut.');
    }
  };

  const openPortal = async () => {
    setPortalLoading(true);
    const { data, error } = await supabase.functions.invoke('create-portal-session', {
      body: { venueId: venue.id, returnUrl: `${window.location.origin}/business/plans`, environment: getStripeEnvironment() },
    });
    setPortalLoading(false);
    if (error || !data?.url) {
      toast.error('Die Abo-Verwaltung ist gerade nicht erreichbar.');
      return;
    }
    window.open(data.url, '_blank', 'noopener');
  };

  const switchPlan = async (targetPlan: Exclude<BusinessPlan, 'free'>) => {
    if (!venue) return;
    try {
      const result = await changePlan.mutateAsync({ venueId: venue.id, targetPlan });
      if (result.outcome === 'upgraded') {
        setScheduledDowngradeAt(null);
        toast.success('Pro ist jetzt aktiv. Die Preisdifferenz wurde abgerechnet.');
      } else if (result.effectiveAt) {
        setScheduledDowngradeAt(result.effectiveAt);
        toast.success(`Prime wird am ${new Date(result.effectiveAt).toLocaleDateString('de-DE')} aktiv.`);
      }
    } catch {
      toast.error('Der Planwechsel hat nicht geklappt. Bitte versuch es erneut.');
    }
  };

  const action = (id: BusinessPlan) => {
    const isCurrent = hasChosenPlan && plan === id;
    if (isCurrent) return <Button variant="outline" disabled className="w-full">Dein aktueller Plan</Button>;
    if (hasPaidPlan) {
      if (id === 'free') {
        return <Button variant="outline" className="w-full" onClick={openPortal} disabled={portalLoading || changePlan.isPending}>Abo kündigen</Button>;
      }
      const upgrade = planChangeKind(plan, id) === 'upgrade';
      return (
        <Button variant="outline" className="w-full" onClick={() => switchPlan(id)} disabled={changePlan.isPending || portalLoading}>
          {upgrade ? `Jetzt auf ${BUSINESS_PLANS[id].name} upgraden` : `${BUSINESS_PLANS[id].name} zur nächsten Verlängerung`}
        </Button>
      );
    }
    if (id === 'free') {
      return (
        <Button variant="outline" className="w-full" onClick={chooseFree} disabled={startBusiness.isPending}>
          Kostenlos starten
        </Button>
      );
    }
    if (!paymentsReady) return <Button disabled className="w-full">Bald buchbar</Button>;
    return <Button className="w-full" onClick={() => setCheckoutPlan(id)}>{BUSINESS_PLANS[id].name} buchen</Button>;
  };

  return (
    <div>
      <h1 className="font-display text-3xl font-bold">Wähle deinen Plan</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Für {venue.name}. Upgrades gelten sofort, Downgrades zur nächsten Verlängerung. Beide Pläne sind monatlich kündbar.
      </p>

      {scheduledDowngradeAt && (
        <p className="mt-4 rounded-xl border border-border bg-card/60 px-4 py-3 text-sm text-muted-foreground">
          Dein Wechsel zu Prime ist vorgemerkt und wird am {new Date(scheduledDowngradeAt).toLocaleDateString('de-DE')} wirksam. Bis dahin bleibt Pro aktiv.
        </p>
      )}
      {subscription?.cancel_at_period_end && subscription.current_period_end && hasPaidPlan && (
        <p className="mt-4 rounded-xl border border-border bg-card/60 px-4 py-3 text-sm text-muted-foreground">
          Dein Abo ist gekündigt und läuft noch bis {new Date(subscription.current_period_end).toLocaleDateString('de-DE')}.
        </p>
      )}
      {subscription?.status === 'past_due' && (
        <p className="mt-4 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">
          Die letzte Zahlung ist fehlgeschlagen. Bitte prüfe deine Zahlungsart in der Abo-Verwaltung.
        </p>
      )}

      <div className="mt-8 grid gap-4 md:grid-cols-3">
        {PLAN_ORDER.map((id) => {
          const p = BUSINESS_PLANS[id];
          return (
            <section key={id} aria-label={p.name} className={`flex flex-col rounded-2xl border bg-card/60 p-6 ${id === 'prime' ? 'border-primary/60' : 'border-border'}`}>
              <h2 className="font-display text-lg font-bold">{p.name}</h2>
              <p className="mt-2">
                <span className="font-display text-3xl font-bold">{formatPlanPrice(id)}</span>
                <span className="text-sm text-muted-foreground"> / Monat</span>
              </p>
              <ul className="mb-6 mt-5 flex-1 space-y-2 text-sm text-muted-foreground">
                {p.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check weight="bold" className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    {f}
                  </li>
                ))}
              </ul>
              {action(id)}
            </section>
          );
        })}
      </div>

      {hasPaidPlan && (
        <Button variant="ghost" className="mt-6" onClick={openPortal} disabled={portalLoading}>
          Abo und Rechnungen verwalten
        </Button>
      )}

      <Dialog open={!!checkoutPlan} onOpenChange={(open) => !open && setCheckoutPlan(null)}>
        <DialogContent className="dark max-h-[90dvh] max-w-2xl overflow-y-auto text-foreground">
          <DialogHeader>
            <DialogTitle>{checkoutPlan ? `${BUSINESS_PLANS[checkoutPlan].name} buchen` : ''}</DialogTitle>
          </DialogHeader>
          {checkoutPlan && BUSINESS_PLANS[checkoutPlan].priceId && (
            <StripeEmbeddedCheckout
              priceId={BUSINESS_PLANS[checkoutPlan].priceId!}
              venueId={venue.id}
              returnUrl={`${window.location.origin}/business/checkout/return?session_id={CHECKOUT_SESSION_ID}`}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
