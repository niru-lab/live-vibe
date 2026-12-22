import { QRCodeSVG } from 'qrcode.react';
import { ArrowsClockwise, Check, Gift, Lightning } from '@phosphor-icons/react';
import { OFFER_CATEGORY_COLORS, OFFER_CATEGORY_EMOJI, asCategory } from '@/lib/offers';
import { formatStampCode } from '@/lib/stampCards';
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

interface StampCardFlipProps extends StampCardFaceProps {
  flipped: boolean;
  onFlip: () => void;
  qrToken: string;
  shortCode: string;
  /** Open reward: the back shows the reward code first. */
  rewardQrToken?: string | null;
  rewardShortCode?: string | null;
  rewardText?: string | null;
  backMode: 'stamp' | 'reward';
  onBackModeChange: (m: 'stamp' | 'reward') => void;
}

/** The guest's card: tap → it turns around and shows the QR code the bar scans. */
export const StampCardFlip = ({
  flipped, onFlip, qrToken, shortCode, rewardQrToken, rewardShortCode, rewardText, backMode, onBackModeChange, ...face
}: StampCardFlipProps) => {
  const showReward = backMode === 'reward' && !!rewardQrToken;
  const value = showReward ? rewardQrToken! : qrToken;
  const code = showReward ? rewardShortCode! : shortCode;
  return (
    <div className="[perspective:1200px]">
      <div
        role="button"
        tabIndex={0}
        aria-pressed={flipped}
        aria-label={flipped ? 'Karte umdrehen: Stempel ansehen' : 'Karte umdrehen: QR-Code zeigen'}
        onClick={onFlip}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onFlip(); } }}
        data-testid="stamp-card-flip"
        className={cn(
          'relative grid cursor-pointer transition-transform duration-500 [transform-style:preserve-3d]',
          flipped && '[transform:rotateY(180deg)]',
        )}
      >
        <div className={cn('col-start-1 row-start-1 [backface-visibility:hidden]', flipped && 'pointer-events-none')}>
          <StampCardFace {...face} />
        </div>
        <div className={cn('col-start-1 row-start-1 [backface-visibility:hidden] [transform:rotateY(180deg)]', !flipped && 'pointer-events-none')} aria-hidden={!flipped}>
          <div className="flex h-full flex-col items-center justify-center rounded-3xl bg-white p-4 text-center text-gray-900 shadow-xl ring-1 ring-black/5" data-testid="stamp-card-back">
            {rewardQrToken && (
              <div className="mb-2 flex gap-1 rounded-full bg-gray-100 p-1 text-xs" onClick={(e) => e.stopPropagation()}>
                <button type="button" onClick={() => onBackModeChange('reward')} className={cn('rounded-full px-3 py-1', showReward ? 'bg-gray-900 font-semibold text-white' : 'text-gray-600')} data-testid="stamp-back-reward">Belohnung</button>
                <button type="button" onClick={() => onBackModeChange('stamp')} className={cn('rounded-full px-3 py-1', !showReward ? 'bg-gray-900 font-semibold text-white' : 'text-gray-600')} data-testid="stamp-back-stamp">Stempeln</button>
              </div>
            )}
            {flipped && (
              <QRCodeSVG value={value} size={176} level="M" marginSize={2} className="h-auto w-full max-w-[176px]" data-testid="stamp-qr" />
            )}
            <p className="mt-1 font-mono text-xl font-black tracking-[0.18em]" data-testid="stamp-short-code">{formatStampCode(code)}</p>
            <p className="mt-1 text-xs text-gray-500">
              {showReward ? `Zeig den Code an der Bar: ${rewardText ?? 'Belohnung'}` : 'Nach dem Kauf an der Bar scannen lassen'}
            </p>
            <p className="mt-2 flex items-center gap-1 text-[11px] text-gray-400"><ArrowsClockwise className="h-3 w-3" />Tippen zum Umdrehen</p>
          </div>
        </div>
      </div>
    </div>
  );
};
