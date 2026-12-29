import { Check, Gift, Lightning } from '@phosphor-icons/react';
import { OFFER_CATEGORY_COLORS, OFFER_CATEGORY_EMOJI, asCategory } from '@/lib/offers';
import { cn } from '@/lib/utils';

interface StampCardFaceProps {
  venueName: string;
  venueImageUrl?: string | null;
  reward: string;
  stampsRequired: number;
  stamps: number;
  category: string;
  /** Small line at the bottom (progress hint or call to action). */
  footer?: string;
  rewardReady?: boolean;
  dimmed?: boolean;
}

/** Front of a stamp card: venue, reward and the stamp grid. Also the live preview in Feyrn for Business. */
export const StampCardFace = ({
  venueName, venueImageUrl, reward, stampsRequired, stamps, category, footer, rewardReady, dimmed,
}: StampCardFaceProps) => {
  const cat = asCategory(category);
  const [from, to] = OFFER_CATEGORY_COLORS[cat];
  const filled = rewardReady ? stampsRequired : Math.min(stamps, stampsRequired);
  return (
    <div
      className={cn('relative overflow-hidden rounded-3xl p-5 text-white shadow-xl ring-1 ring-white/10', dimmed && 'opacity-70 grayscale-[50%]')}
      style={{ background: `linear-gradient(135deg, ${from}, ${to})` }}
      data-testid="stamp-card-face"
    >
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white/20 text-lg">
          {venueImageUrl ? <img src={venueImageUrl} alt="" className="h-full w-full object-cover" /> : OFFER_CATEGORY_EMOJI[cat]}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-white/80">{venueName} · Stempelkarte</p>
          <p className="truncate text-lg font-black leading-tight">{stampsRequired} Stempel = {reward}</p>
        </div>
      </div>

      <div className={cn('mt-4 grid gap-2', stampsRequired > 10 ? 'grid-cols-7' : 'grid-cols-5')} aria-label={`${filled} von ${stampsRequired} Stempeln`}>
        {Array.from({ length: stampsRequired }, (_, i) => {
          const on = i < filled;
          const last = i === stampsRequired - 1;
          return (
            <div
              key={i}
              data-testid={on ? 'stamp-filled' : 'stamp-empty'}
              className={cn(
                'flex aspect-square items-center justify-center rounded-full border-2 transition-all duration-300',
                on ? 'scale-100 border-white bg-white text-gray-900 shadow' : 'border-dashed border-white/50 bg-white/10 text-white/70',
              )}
            >
              {on ? <Check weight="bold" className="h-1/2 w-1/2" /> : last ? <Gift weight="fill" className="h-1/2 w-1/2" /> : <Lightning weight="fill" className="h-2/5 w-2/5 opacity-40" />}
            </div>
          );
        })}
      </div>

      {footer && <p className="mt-4 text-center text-xs font-medium text-white/90">{footer}</p>}
    </div>
  );
};
