import { cn } from '@/lib/utils';

interface Props {
  caption: string | null | undefined;
  /** Text size: 'sm' for 3-column grids and previews, 'md' for larger tiles. */
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

const SIZES = {
  xs: { text: 'text-[9px] leading-tight', clamp: 3, pad: 'p-1.5' },
  // top padding leaves room for badges like LIVE in the grid corners
  sm: { text: 'text-[11px] leading-snug', clamp: 4, pad: 'px-2.5 pb-2.5 pt-8' },
  md: { text: 'text-base leading-snug', clamp: 8, pad: 'p-5' },
} as const;

/** Tile for a text-only post (no photo/video): caption on the Feyrn violet→pink gradient. Fills its parent. */
export const TextPostTile = ({ caption, size = 'sm', className }: Props) => {
  const s = SIZES[size];
  const text = (caption ?? '').trim();
  return (
    <div
      data-testid="text-post-tile"
      className={cn('absolute inset-0 flex items-center justify-center text-center', s.pad, className)}
      style={{ background: 'linear-gradient(135deg, #7C3AED, #EC4899)' }}
    >
      <p
        className={cn('break-words font-semibold text-white', s.text)}
        style={{ display: '-webkit-box', WebkitLineClamp: s.clamp, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}
      >
        {text || '…'}
      </p>
    </div>
  );
};
