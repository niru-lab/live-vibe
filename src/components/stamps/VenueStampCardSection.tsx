import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { CheckCircle, Stamp } from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useScanVenues } from '@/hooks/useDealWallet';
import { activateErrorMessage, useActivateStampCard, useMyStampCards, useVenueStampCard } from '@/hooks/useStampCards';
import { stampCardHint } from '@/lib/stampCards';
import { StampCardFace } from './StampCard';

interface Props {
  venueId: string | null | undefined;
  venueName: string | null | undefined;
  venueImageUrl?: string | null;
}

/** "Stempelkarte" on a venue's public profile: guests activate it here; it then lives in their profile. */
export const VenueStampCardSection = ({ venueId, venueName, venueImageUrl }: Props) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: card } = useVenueStampCard(venueId);
  const { data: mine } = useMyStampCards();
  const { data: scanVenues } = useScanVenues();
  const activate = useActivateStampCard();

  if (!card || !venueId) return null;
  const own = mine?.find((m) => m.card_id === card.id);
  const isTeam = !!scanVenues?.some((v) => v.venue_id === venueId);

  const onActivate = () => {
    if (!user) { navigate('/auth'); return; }
    activate.mutate(card.id, {
      onSuccess: () => toast.success('Stempelkarte ist jetzt in deinem Profil 🎉'),
      onError: (e) => toast.error(activateErrorMessage(e)),
    });
  };

  return (
    <section className="mt-5" aria-label="Stempelkarte" data-testid="venue-stamp-card">
      <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-foreground"><Stamp weight="fill" className="h-4 w-4 text-primary" />Stempelkarte</h2>
      <StampCardFace
        venueName={venueName ?? ''}
        venueImageUrl={venueImageUrl}
        reward={card.reward}
        stampsRequired={card.stamps_required}
        stamps={own?.stamps ?? 0}
        category={card.category}
        rewardReady={!!own?.reward_id}
        footer={own ? stampCardHint(own) : `Pro Besuch 1 Stempel – nach ${card.stamps_required} gibt’s ${card.reward}.`}
      />
      <div className="mt-2">
        {isTeam ? (
          <p className="text-center text-xs text-muted-foreground" data-testid="stamp-card-team-hint">So sehen Gäste eure Stempelkarte. Stempeln: über „Deals scannen“.</p>
        ) : own ? (
          <Button variant="outline" className="w-full gap-2" onClick={() => navigate('/deals')} data-testid="stamp-card-open">
            <CheckCircle weight="fill" className="h-4 w-4 text-primary" />In deinem Profil · {own.stamps}/{own.stamps_required}
          </Button>
        ) : (
          <Button className="h-11 w-full rounded-2xl font-semibold text-white" style={{ background: 'var(--color-accent-gradient)' }}
            onClick={onActivate} disabled={activate.isPending} data-testid="stamp-card-activate">
            Stempelkarte aktivieren
          </Button>
        )}
      </div>
    </section>
  );
};
