import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { X } from '@phosphor-icons/react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { recordAdClick, recordAdImpression, useDismissAd } from '@/hooks/useFeedAds';
import type { FeedAd } from '@/lib/feedAds';

/** A venue's ad between feed posts: always labelled "Anzeige", with a way to hide it for good. */
export const FeedAdCard = ({ ad }: { ad: FeedAd }) => {
  const navigate = useNavigate();
  const dismiss = useDismissAd();
  const ref = useRef<HTMLElement>(null);

  // Count the ad once it is really on screen, not when it is merely loaded.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => {
      if (!entries[0].isIntersecting) return;
      recordAdImpression(ad.ad_id);
      io.disconnect();
    }, { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
  }, [ad.ad_id]);

  const open = () => {
    recordAdClick(ad.ad_id);
    navigate(ad.event_id ? `/events/${ad.event_id}` : `/venues/${ad.venue_id}`);
  };

  return (
    <article
      ref={ref}
      data-testid="feed-ad"
      aria-label={`Anzeige von ${ad.venue_name}`}
      className="animate-fade-in w-full overflow-hidden border border-primary/30 bg-card"
      style={{ borderRadius: '18px', padding: '14px' }}
    >
      <div className="flex items-center gap-2">
        <Avatar style={{ width: '28px', height: '28px' }} className="shrink-0">
          <AvatarImage src={ad.venue_logo || ''} alt="" />
          <AvatarFallback className="bg-muted text-[11px] text-muted-foreground">{ad.venue_name.charAt(0).toUpperCase()}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-foreground">{ad.venue_name}</p>
          <p className="text-[11px] text-muted-foreground">Anzeige{ad.venue_city ? ` · ${ad.venue_city}` : ''}</p>
        </div>
        <button
          type="button"
          onClick={() => dismiss.mutate(ad.ad_id)}
          disabled={dismiss.isPending}
          className="flex shrink-0 items-center gap-1 rounded-full border border-border/60 px-2.5 py-1 text-[11px] text-muted-foreground hover:text-foreground"
        >
          <X weight="bold" className="h-3 w-3" />
          Nicht interessiert
        </button>
      </div>
      <button type="button" onClick={open} className="mt-3 block w-full rounded-xl text-left focus:outline-none focus:ring-2 focus:ring-primary/40">
        <p className="text-base font-semibold text-foreground">{ad.title}</p>
        {ad.body && <p className="mt-1 text-sm text-muted-foreground">{ad.body}</p>}
        <span className="mt-3 inline-flex rounded-full bg-primary/15 px-3.5 py-1.5 text-xs font-medium text-primary">
          {ad.event_id ? 'Zum Event' : 'Zur Location'}
        </span>
      </button>
    </article>
  );
};
