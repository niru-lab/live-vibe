import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useMyStampCards } from '@/hooks/useStampCards';
import { stampCardHint, type MyStampCard } from '@/lib/stampCards';
import { StampCardFlip } from './StampCard';

const MyCard = ({ card, flipped, onFlip }: { card: MyStampCard; flipped: boolean; onFlip: () => void }) => {
  const navigate = useNavigate();
  const [backMode, setBackMode] = useState<'stamp' | 'reward'>(card.reward_id ? 'reward' : 'stamp');
  // A new reward shows its code first; without a reward the back shows the stamp code.
  useEffect(() => { setBackMode(card.reward_id ? 'reward' : 'stamp'); }, [card.reward_id]);
  return (
    <div className="space-y-1.5" data-testid="my-stamp-card">
      <StampCardFlip
        flipped={flipped}
        onFlip={onFlip}
        venueName={card.venue_name}
        venueImageUrl={card.venue_image_url}
        reward={card.reward}
        stampsRequired={card.stamps_required}
        stamps={card.stamps}
        category={card.category}
        rewardReady={!!card.reward_id}
        dimmed={card.card_status !== 'active' && !card.reward_id}
        footer={stampCardHint(card)}
        qrToken={card.qr_token}
        shortCode={card.short_code}
        rewardQrToken={card.reward_qr_token}
        rewardShortCode={card.reward_short_code}
        rewardText={card.reward_text}
        backMode={backMode}
        onBackModeChange={setBackMode}
      />
      <button type="button" onClick={() => navigate(`/venues/${card.venue_id}`)} className="w-full text-center text-[11px] text-muted-foreground underline-offset-2 hover:underline">
        Zu {card.venue_name}
      </button>
    </div>
  );
};

/**
 * Stempelkarten in the guest's profile. Tap a card → it turns around and shows the QR code.
 * While a card is turned, it refreshes every few seconds: a new stamp shows up right after the scan.
 */
export const MyStampCards = ({ hideWhenEmpty = true }: { hideWhenEmpty?: boolean }) => {
  const [flippedId, setFlippedId] = useState<string | null>(null);
  const { data: cards } = useMyStampCards({ live: !!flippedId });
  const seen = useRef<Record<string, string>>({});

  // Celebrate a new stamp / reward that arrived while the card was shown at the bar, then turn it back.
  useEffect(() => {
    if (!cards) return;
    for (const c of cards) {
      const sig = `${c.stamps}|${c.reward_id ?? ''}|${c.rewards_redeemed}`;
      const prev = seen.current[c.member_id];
      seen.current[c.member_id] = sig;
      if (!prev || prev === sig) continue;
      const [prevStamps, prevReward, prevRedeemed] = prev.split('|');
      if (c.rewards_redeemed > Number(prevRedeemed)) toast.success(`Belohnung eingelöst: ${c.reward_text ?? c.reward} 🥂`);
      else if (c.reward_id && c.reward_id !== prevReward) toast.success(`Karte voll! ${c.reward} wartet auf dich 🎉`);
      else if (c.stamps !== Number(prevStamps)) toast.success(`+1 Stempel bei ${c.venue_name} (${c.stamps}/${c.stamps_required})`);
      if (flippedId === c.member_id) setFlippedId(null);
    }
  }, [cards, flippedId]);

  if (!cards || cards.length === 0) {
    if (hideWhenEmpty) return null;
    return <p className="py-6 text-center text-sm text-muted-foreground">Noch keine Stempelkarte. Aktiviere eine im Profil deiner Lieblings-Location.</p>;
  }

  return (
    <section className="space-y-3" aria-label="Stempelkarten" data-testid="my-stamp-cards">
      <h2 className="text-sm font-semibold text-foreground">Stempelkarten</h2>
      {cards.map((c) => (
        <MyCard key={c.member_id} card={c} flipped={flippedId === c.member_id} onFlip={() => setFlippedId((id) => (id === c.member_id ? null : c.member_id))} />
      ))}
    </section>
  );
};
