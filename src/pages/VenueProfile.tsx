import { VerifiedBadge } from '@/components/venue/VerifiedBadge';
import { useEffect } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useVenueEvents, useVenueProfile, useVenueLinkedPosts, getVenueEventState } from '@/hooks/useVenueSheet';
import { VenueEventCard } from '@/components/maps/VenueEventCard';
import { VenueProfileFallback } from '@/components/maps/VenueProfileFallback';
import { useRsvpCounts } from '@/hooks/useEventAttendees';
import { track } from '@/lib/analytics';
import { VenueDealsList } from '@/components/offers/VenueDealsList';
import { VenueStampCardSection } from '@/components/stamps/VenueStampCardSection';
import { VenueRatingBadge, VenueReviewsPanel } from '@/components/reviews/VenueRating';
import { BellButton } from '@/components/profile/BellButton';
import { ArrowLeft, MapPin } from 'lucide-react';
import { recordAdInterest } from '@/hooks/useFeedAds';
import { goBack } from '@/lib/goBack';
import { isTextOnlyPost } from '@/lib/postMedia';
import { TextPostTile } from '@/components/feed/TextPostTile';

export default function VenueProfile() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { hash } = useLocation();

  const { state: profileState, profile, isClaimed, refetch } = useVenueProfile(id);
  const venue = profile as
    | (Record<string, unknown> & {
        id: string;
        name: string;
        owner_profile_id?: string | null;
        image_url?: string | null;
        description?: string | null;
        address?: string | null;
        city?: string | null;
        category?: string | null;
        is_verified?: boolean | null;
      })
    | null;
  const { data: venueEvents = [] } = useVenueEvents(id, venue?.owner_profile_id);
  const { primaryEvent, allRelevantEvents } = getVenueEventState(venueEvents);
  const event = primaryEvent;
  const otherEvents = allRelevantEvents.slice(1);
  const { data: posts, isLoading: postsLoading } = useVenueLinkedPosts(id, event?.id ?? null, 30);
  const { data: counts } = useRsvpCounts(allRelevantEvents.map((e) => e.id));

  // Deep link from "Venue hat auf deine Bewertung geantwortet" → jump to the reviews section.
  const venueLoaded = !!venue?.id;
  useEffect(() => {
    if (hash !== '#venue-reviews' || !venueLoaded) return;
    const t = window.setTimeout(() => document.getElementById('venue-reviews')?.scrollIntoView({ behavior: 'smooth' }), 300);
    return () => window.clearTimeout(t);
  }, [hash, venueLoaded]);

  useEffect(() => {
    if (venue?.id) track('venue_profile_opened_from_map', { venueId: venue.id, surface: 'venue_profile' });
    recordAdInterest(venue?.id);
  }, [venue?.id]);

  return (
    <AppLayout>
      <div className="mx-auto max-w-2xl px-4 pb-24 pt-4">
        <button
          onClick={() => goBack(navigate)}
          className="mb-3 flex min-h-[44px] items-center gap-1 text-sm text-muted-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Zurück
        </button>

        {profileState !== 'found' && (
          <VenueProfileFallback
            state={profileState}
            hasEvent={!!event}
            hasPosts={(posts?.length ?? 0) > 0}
            onBackToEvent={event ? () => navigate(`/events/${event.id}`) : undefined}
            onViewPosts={undefined}
            onRetry={refetch}
          />
        )}


        {venue && (
          <>
            {venue.image_url && (
              <img
                src={venue.image_url}
                alt={venue.name}
                className="mb-4 h-44 w-full rounded-xl object-cover"
              />
            )}
            <div className="flex items-start justify-between gap-3">
              <h1 className="text-xl font-semibold text-foreground">{venue.name}{venue.is_verified && <VerifiedBadge className="ml-1.5" />}</h1>
              <BellButton targetProfileId={venue.owner_profile_id} targetName={venue.name} isVenue className="shrink-0" />
            </div>
            <VenueRatingBadge venueId={venue.id} onClick={() => document.getElementById('venue-reviews')?.scrollIntoView({ behavior: 'smooth' })} />
            <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
              <MapPin className="h-3 w-3" />
              {[venue.address, venue.city].filter(Boolean).join(', ') || venue.category}
            </p>
            {venue.description && <p className="mt-3 text-sm text-foreground">{venue.description}</p>}

            <div className="mt-4 flex gap-2 text-xs text-muted-foreground">
              <span className="rounded-full bg-muted px-2 py-1">{venue.category}</span>
              <span className="rounded-full bg-muted px-2 py-1">{posts?.length ?? 0} Posts</span>
              {venue.is_verified && <span className="flex items-center gap-1 rounded-full bg-primary/20 px-2 py-1 text-primary"><VerifiedBadge size={14} />Verifiziert</span>}
            </div>

            <VenueStampCardSection venueId={venue.id} venueName={venue.name} venueImageUrl={venue.image_url} />

            <section className="mt-5" aria-label="Deals">
              <h2 className="mb-2 text-sm font-semibold text-foreground">Deals</h2>
              <VenueDealsList venueId={venue.id} venueName={venue.name} />
            </section>

            <section className="mt-6" aria-label="Bewertungen" id="venue-reviews">
              <h2 className="mb-2 text-sm font-semibold text-foreground">Bewertungen</h2>
              <VenueReviewsPanel venueId={venue.id} venueName={venue.name} />
            </section>

            {event && (
              <section className="mt-6 rounded-xl border border-border/60 p-4">
                <VenueEventCard
                  event={event}
                  surface="venue_profile"
                  counts={counts?.[event.id]}
                  onOpenDetail={() => navigate(`/events/${event.id}`)}
                />
              </section>
            )}

            {otherEvents.length > 0 && (
              <section className="mt-6">
                <h2 className="mb-2 text-sm font-semibold text-foreground">
                  Weitere Events dieses Venues ({otherEvents.length})
                </h2>
                <div className="space-y-2">
                  {otherEvents.map((e) => (
                    <VenueEventCard
                      key={e.id}
                      event={e}
                      variant="compact"
                      surface="venue_profile"
                      counts={counts?.[e.id]}
                      onOpenDetail={() => navigate(`/events/${e.id}`)}
                    />
                  ))}
                </div>
              </section>
            )}


            <section className="mt-6">
              <h2 className="mb-2 text-sm font-semibold text-foreground">Posts</h2>
              {postsLoading && (
                <div className="grid grid-cols-3 gap-1.5">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <Skeleton key={i} className="aspect-square rounded-lg" />
                  ))}
                </div>
              )}
              {!postsLoading && (posts?.length ?? 0) === 0 && (
                isClaimed ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    Noch keine Posts von dieser Location.
                  </p>
                ) : (
                  <VenueProfileFallback
                    state="not_found"
                    hasEvent={!!event}
                    onBackToEvent={event ? () => navigate(`/events/${event.id}`) : undefined}
                  />
                )
              )}
              {!postsLoading && (posts?.length ?? 0) > 0 && (
                <div className="grid grid-cols-3 gap-1.5">
                  {posts!.map((post) => (
                    <div key={post.id} className="relative aspect-square overflow-hidden rounded-lg bg-muted">
                      {isTextOnlyPost(post) ? (
                        <TextPostTile caption={post.caption} />
                      ) : post.media_type === 'video' ? (
                        <video src={post.media_url} className="h-full w-full object-cover" muted />
                      ) : (
                        <img
                          src={post.media_url}
                          alt={post.caption || 'Venue Post'}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      )}
                      {event && post.event_id === event.id && (
                        <span className="absolute left-1 top-1 rounded-full bg-primary/90 px-1.5 py-0.5 text-[9px] font-bold text-primary-foreground">
                          Event
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </AppLayout>
  );
}
