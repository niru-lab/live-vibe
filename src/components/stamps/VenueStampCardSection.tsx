import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { CheckCircle, QrCode, Stamp } from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useScanVenues } from '@/hooks/useDealWallet';
import { activateErrorMessage, useActivateStampCard, useMyStampCards, useVenueStampCard } from '@/hooks/useStampCards';
import { stampCardHint } from '@/lib/stampCards';
import { StampCardFace } from './StampCard';
import { CounterScanSheet } from './CounterStamp';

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
  const [scanOpen, setScanOpen] = useState(false);

  if (!card || !venueId) return null;
  const own = mine?.find((m) => m.card_id === card.id);
  const isTeam = !!scanVenues?.some((v) => v.venue_id === venueId);

  const onActivate = () => {
    if (!user) { navigate('/auth'); return; }
    activate.mutate(card.id, {
      onSuccess: () => toast.success('Stempelkarte ist jetzt in deinem Profil 🎉', { description: 'Nach dem Kauf den Theken-QR scannen – 1 Stempel pro Tag.' }),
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
        footer={own ? stampCardHint(own) : `1 Stempel pro Tag – nach ${card.stamps_required} gibt’s ${card.reward}.`}
      />
      <div className="mt-2">
        {isTeam ? (
          <p className="text-center text-xs text-muted-foreground" data-testid="stamp-card-team-hint">So sehen Gäste eure Stempelkarte. Gäste stempeln selbst am Theken-QR (Feyrn for Business → Stempelkarte).</p>
        ) : own ? (
          <div className="flex gap-2">
            {!own.reward_id && (
              <Button className="h-11 flex-1 gap-2 rounded-2xl font-semibold" onClick={() => setScanOpen(true)} disabled={own.stamped_tonight} data-testid="stamp-card-scan">
                <QrCode weight="bold" className="h-4 w-4" />{own.stamped_tonight ? 'Heute gestempelt ✓' : 'Theken-QR scannen'}
              </Button>
            )}
            <Button variant="outline" className="h-11 flex-1 gap-2 rounded-2xl" onClick={() => navigate('/deals')} data-testid="stamp-card-open">
              <CheckCircle weight="fill" className="h-4 w-4 text-primary" />{own.reward_id ? 'Belohnung einlösen' : `Meine Karte · ${own.stamps}/${own.stamps_required}`}
            </Button>
          </div>
        ) : (
          <Button className="h-11 w-full rounded-2xl font-semibold text-white" style={{ background: 'var(--color-accent-gradient)' }}
            onClick={onActivate} disabled={activate.isPending} data-testid="stamp-card-activate">
            Stempelkarte aktivieren
          </Button>
        )}
      </div>
      <CounterScanSheet open={scanOpen} onClose={() => setScanOpen(false)} />
    </section>
  );
};
