import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useActivateOffer } from '@/hooks/useVenueOffers';
import { useLocationConsent } from '@/hooks/useLocationConsent';
import { claimErrorMessage, type VenueOffer } from '@/lib/offers';
import { track, type RsvpSurface } from '@/lib/analytics';
import { alwaysStatus } from '@/lib/geofence';
import { alwaysOfferPending, askLocation, markAlwaysOffered } from '@/lib/locationAsk';

/**
 * Activation flow shared by every place a ticket is shown.
 * Deals are redeemed on site only, so claiming needs location ("Beim Verwenden"). Afterwards the guest
 * may — voluntarily, once — allow "Immer" for reminders when walking past. Never required.
 */
export const useDealActivation = (surface: RsvpSurface) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const consent = useLocationConsent();
  const activate = useActivateOffer();

  const offerAlways = async () => {
    if (!alwaysOfferPending()) return;
    const status = await alwaysStatus();
    if (status !== 'whenInUse') return; // not on iPhone / already "Immer" / denied
    markAlwaysOffered();
    await askLocation('always');
  };

  const start = async (offer: VenueOffer) => {
    if (!user) {
      navigate(`/auth?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      return;
    }
    const enabled = consent.status ? consent.enabled : await consent.refresh().catch(() => false);
    if (!enabled && !(await askLocation('deal'))) {
      toast.message('Ohne Standort kein Deal', { description: 'Deals löst du direkt vor Ort ein – dafür brauchen wir kurz deinen Standort.' });
      return;
    }
    activate.mutate(offer.id, {
      onSuccess: (res) => {
        track('offer_activated', { offerId: offer.id, venueId: offer.venue_id, eventId: offer.event_id ?? undefined, surface });
        toast.success('Deal aktiviert 🎟️', { description: 'Vor Ort in „Meine Deals“ gedrückt halten zum Einlösen.' });
        navigate(`/deals?focus=${res.activation_id}`);
        window.setTimeout(() => void offerAlways(), 1200);
      },
      onError: (e) => toast.error(claimErrorMessage(e instanceof Error ? e.message : String(e))),
    });
  };

  return { start: (offer: VenueOffer) => void start(offer), pendingId: activate.isPending ? activate.variables : undefined };
};
