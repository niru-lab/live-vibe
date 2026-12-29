import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Bell, BellSlash, Gift, QrCode } from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import { RedeemSheet } from '@/components/redeem/HoldToRedeem';
import { useMyStampCards, useSetStampCardMuted } from '@/hooks/useStampCards';
import { useRedeemRewardByHold } from '@/hooks/useOnSite';
import { OFFER_CATEGORY_COLORS, asCategory } from '@/lib/offers';
import { stampCardHint, stampCardValidity, type MyStampCard } from '@/lib/stampCards';
import { StampCardFace } from './StampCard';
import { CounterScanSheet } from './CounterStamp';

const MyCard = ({ card, onScan, onRedeem }: { card: MyStampCard; onScan: () => void; onRedeem: () => void }) => {
  const navigate = useNavigate();
  const mute = useSetStampCardMuted();
  const validity = stampCardValidity(card);
  const live = card.card_status === 'active' && !card.card_ended;

  const toggleMute = () => {
    const next = !card.muted;
    mute.mutate({ memberId: card.member_id, muted: next }, {
      onSuccess: () => toast.success(next ? `Mitteilungen von ${card.venue_name} stumm` : `Mitteilungen von ${card.venue_name} wieder an`),
      onError: () => toast.error('Konnte nicht gespeichert werden.'),
    });
  };

  return (
    <div className="space-y-2" data-testid="my-stamp-card">
      <div className="relative">
        <StampCardFace
          venueName={card.venue_name}
          venueImageUrl={card.venue_image_url}
          reward={card.reward}
          stampsRequired={card.stamps_required}
          stamps={card.stamps}
          category={card.category}
          rewardReady={!!card.reward_id}
          dimmed={!live && !card.reward_id}
          footer={stampCardHint(card)}
        />
        {card.muted !== undefined && (
          <button
            type="button"
            onClick={toggleMute}
            disabled={mute.isPending}
            aria-label={card.muted ? 'Mitteilungen einschalten' : 'Mitteilungen stummschalten'}
            aria-pressed={!!card.muted}
            className="absolute right-3 top-3 rounded-full bg-black/25 p-2 text-white"
            data-testid="stamp-card-mute"
          >
            {card.muted ? <BellSlash weight="bold" className="h-4 w-4" /> : <Bell weight="bold" className="h-4 w-4" />}
          </button>
        )}
      </div>
      {validity && <p className="text-center text-[11px] text-muted-foreground" data-testid="stamp-card-validity">{validity}</p>}
      {card.reward_id ? (
        <Button className="h-11 w-full gap-2 rounded-2xl font-semibold text-white" style={{ background: 'var(--color-accent-gradient)' }}
          onClick={onRedeem} data-testid="stamp-card-redeem">
          <Gift weight="fill" className="h-4 w-4" />Belohnung einlösen
        </Button>
      ) : live ? (
        <Button variant="outline" className="h-11 w-full gap-2 rounded-2xl font-semibold" onClick={onScan}
          disabled={card.stamped_tonight} data-testid="stamp-card-scan">
          <QrCode weight="bold" className="h-4 w-4" />{card.stamped_tonight ? 'Heute schon gestempelt ✓' : 'Theken-QR scannen'}
        </Button>
      ) : null}
      <button type="button" onClick={() => navigate(`/venues/${card.venue_id}`)} className="w-full text-center text-[11px] text-muted-foreground underline-offset-2 hover:underline">
        Zu {card.venue_name}
      </button>
    </div>
  );
};

/**
 * Stempelkarten in the guest's profile. Stamps come from the venue's counter QR (scan after buying, 1 per day,
 * on site only); a full card's reward is redeemed by press-and-hold in front of the staff.
 */
export const MyStampCards = ({ hideWhenEmpty = true }: { hideWhenEmpty?: boolean }) => {
  const navigate = useNavigate();
  const { data: cards } = useMyStampCards();
  const redeem = useRedeemRewardByHold();
  const [scanOpen, setScanOpen] = useState(false);
  const [redeemFor, setRedeemFor] = useState<MyStampCard | null>(null);

  if (!cards || cards.length === 0) {
    if (hideWhenEmpty) return null;
    return <p className="py-6 text-center text-sm text-muted-foreground">Noch keine Stempelkarte. Hol dir eine im Profil deiner Lieblings-Location.</p>;
  }

  return (
    <section className="space-y-3" aria-label="Stempelkarten" data-testid="my-stamp-cards">
      <h2 className="text-sm font-semibold text-foreground">Stempelkarten</h2>
      {cards.map((c) => (
        <MyCard key={c.member_id} card={c} onScan={() => setScanOpen(true)} onRedeem={() => setRedeemFor(c)} />
      ))}
      <CounterScanSheet open={scanOpen} onClose={() => setScanOpen(false)} onOpenVenue={(id) => { setScanOpen(false); navigate(`/venues/${id}`); }} />
      {redeemFor?.reward_id && (
        <RedeemSheet
          open
          onClose={() => setRedeemFor(null)}
          title={redeemFor.reward_text ?? redeemFor.reward}
          subtitle={redeemFor.venue_name}
          details="Belohnung deiner Stempelkarte"
          colors={OFFER_CATEGORY_COLORS[asCategory(redeemFor.category)]}
          run={() => redeem.mutateAsync(redeemFor.reward_id!)}
          testId="reward-redeem"
        />
      )}
    </section>
  );
};
