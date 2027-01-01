import { toast } from '@/hooks/use-toast';
import { BellButton } from '@/components/profile/BellButton';
import { VenueDealsList } from '@/components/offers/VenueDealsList';
import { VenueStampCardSection } from '@/components/stamps/VenueStampCardSection';
import { VenueRatingBadge, VenueReviewsPanel } from '@/components/reviews/VenueRating';
import { useVenueByOwner, useVenueDeals } from '@/hooks/useVenueOffers';
import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { AppLayout } from '@/components/layout/AppLayout';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { ArrowLeft, DotsThree, ChatCircleDots, Prohibit, Flag, Check, Plus, Lock, EyeSlash } from '@phosphor-icons/react';
import { useProfile } from '@/hooks/useProfile';
import { useFollowStats, usePostsCount, useIsFollowing, useToggleFollow } from '@/hooks/useFollowStats';
import { useUserPosts } from '@/hooks/useUserPosts';
import { useIsBlockedEitherWay } from '@/hooks/useBlockUser';
import { BlockSheet } from '@/components/safety/BlockSheet';
import { ReportDialog } from '@/components/moderation/ReportDialog';
import { useUserLikes, useLikePost, type PostWithAuthor } from '@/hooks/usePosts';
import { PostDetailDialog } from '@/components/feed/PostDetailDialog';
import { SendMessageDialog } from '@/components/messaging/SendMessageDialog';
import { useAnalyticsConsent } from '@/hooks/useAnalyticsConsent';
import { track } from '@/lib/analytics';
import { recordAdInterest } from '@/hooks/useFeedAds';
import { goBack } from '@/lib/goBack';
import { isTextOnlyPost } from '@/lib/postMedia';
import { TextPostTile } from '@/components/feed/TextPostTile';

export default function UserProfile() {
  const { username } = useParams<{ username: string }>();
  const navigate = useNavigate();
  const { data: myProfile } = useProfile();
  const queryClient = useQueryClient();
  const [messageOpen, setMessageOpen] = useState(false);
  const [blockConfirmOpen, setBlockConfirmOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [selectedPost, setSelectedPost] = useState<PostWithAuthor | null>(null);
  const { data: likedPosts = [] } = useUserLikes();
  const likeMutation = useLikePost();

  const { data: profile, isLoading } = useQuery({
    queryKey: ['profile-by-username', username],
    queryFn: async () => {
      if (!username) return null;
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('username', username)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!username,
  });

  const isOwn = myProfile?.id === profile?.id;
  const { data: followStats } = useFollowStats(profile?.id);
  const { data: postsCount } = usePostsCount(profile?.id);
  const { data: isFollowing } = useIsFollowing(profile?.id);
  const { data: posts } = useUserPosts(profile?.id);
  // Deals are public only on venue accounts; guests' activated deals stay private in their wallet.
  const isVenueAccount = profile?.role === 'venue_owner';
  const { data: ownerVenue } = useVenueByOwner(profile?.id, isVenueAccount);
  const { data: venueDeals } = useVenueDeals(isVenueAccount ? ownerVenue?.id : undefined);
  const [section, setSection] = useState<'posts' | 'deals' | 'reviews'>('posts');
  // Anonymous view counter for the venue's business dashboard: no viewer identity is stored,
  // own visits don't count, and it only runs for guests who agreed to usage analysis.
  const { data: analyticsConsent } = useAnalyticsConsent(myProfile?.user_id ?? undefined);
  useEffect(() => {
    if (!ownerVenue?.id || !analyticsConsent || !myProfile?.id || myProfile.id === profile?.id) return;
    track('venue_profile_viewed', { venueId: ownerVenue.id, surface: 'venue_profile' });
  }, [ownerVenue?.id, analyticsConsent, myProfile?.id, profile?.id]);
  // Interest in this venue for its ads; kept server-side only for guests who agreed to marketing.
  useEffect(() => {
    if (ownerVenue?.id && myProfile?.id && myProfile.id !== profile?.id) recordAdInterest(ownerVenue.id);
  }, [ownerVenue?.id, myProfile?.id, profile?.id]);
  const toggleFollow = useToggleFollow();
  const { isBlocked, ready: blockReady } = useIsBlockedEitherWay(profile?.id);


  const handleFollow = () => {
    if (!profile) return;
    toggleFollow.mutate(
      { targetProfileId: profile.id, isFollowing: !!isFollowing },
      {
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ['posts'] }),
        onError: () => toast({ variant: 'destructive', title: 'Das hat nicht geklappt', description: 'Bitte versuch es gleich nochmal.' }),
      }
    );
  };

  if (isLoading) {
    return (
      <AppLayout>
        <div className="min-h-screen bg-[#0A0A0F] p-4 space-y-4">
          <Skeleton className="h-10 w-10 rounded-full" />
          <Skeleton className="h-40 w-full rounded-3xl" />
        </div>
      </AppLayout>
    );
  }

  if (!profile) {
    return (
      <AppLayout>
        <div className="min-h-screen bg-[#0A0A0F] flex flex-col items-center justify-center p-6 text-center">
          <p className="text-white text-lg font-bold mb-2">Profil nicht gefunden</p>
          <Button variant="outline" onClick={() => goBack(navigate)}>Zurück</Button>
        </div>
      </AppLayout>
    );
  }

  if (isOwn) {
    navigate('/profile', { replace: true });
    return null;
  }

  // Phase 0 client guard: if either side blocked, hide the profile.
  if (blockReady && isBlocked) {
    return (
      <AppLayout>
        <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6 text-center">
          <Prohibit weight="thin" className="h-10 w-10 text-muted-foreground mb-3" />
          <p className="text-foreground text-lg font-bold mb-1">Profil nicht verfügbar</p>
          <p className="text-xs text-muted-foreground mb-5 max-w-[260px]">
            Dieses Profil ist für dich nicht sichtbar. Blockierungen kannst du in den Einstellungen verwalten.
          </p>
          <Button variant="outline" onClick={() => goBack(navigate)}>Zurück</Button>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="fixed inset-0 -z-10 bg-background" />
      <div className="min-h-screen" data-testid="profile-container">
        <header className="flex items-center justify-between px-4 py-4" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 16px)' }}>
          <Button variant="ghost" size="icon" className="h-9 w-9 rounded-full glass-pill" onClick={() => goBack(navigate)}>
            <ArrowLeft weight="bold" className="h-4 w-4 text-foreground" />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-9 w-9 rounded-full glass-pill">
                <DotsThree weight="bold" className="h-5 w-5 text-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="bg-popover border-border text-popover-foreground min-w-[180px]">
              <DropdownMenuItem onClick={() => setMessageOpen(true)} className="gap-2 cursor-pointer">
                <ChatCircleDots weight="bold" className="h-4 w-4" />
                Nachricht senden
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setReportOpen(true)} className="gap-2 cursor-pointer">
                <Flag weight="bold" className="h-4 w-4" />
                Profil melden
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setBlockConfirmOpen(true)} className="gap-2 cursor-pointer text-destructive focus:text-destructive">
                <Prohibit weight="bold" className="h-4 w-4" />
                Blockieren
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        <div className="px-4 pb-24 space-y-5">
          <div className="relative overflow-hidden rounded-[28px] border border-border bg-card">
            <div className="absolute inset-0 opacity-60" style={{ background: 'radial-gradient(circle at 50% 0%, hsl(var(--primary) / 0.18), transparent 60%)' }} />
            <div className="relative p-6 flex flex-col items-center text-center">
              <Avatar className="h-[84px] w-[84px] border-2 border-background">
                <AvatarImage src={profile.avatar_url || ''} className="object-cover" />
                <AvatarFallback className="bg-muted text-xl text-foreground font-bold">{profile.display_name?.charAt(0).toUpperCase() || '?'}</AvatarFallback>
              </Avatar>
              <p className="mt-3 text-base font-bold text-foreground">{profile.display_name}</p>
              <p data-testid="profile-username" className="text-sm text-muted-foreground">@{profile.username}</p>
              {isVenueAccount && ownerVenue?.id && <VenueRatingBadge venueId={ownerVenue.id} onClick={() => setSection('reviews')} />}
              {profile.bio && <p className="mt-3 text-xs max-w-xs leading-relaxed text-muted-foreground">{profile.bio}</p>}

              <div className={`mt-5 grid w-full ${isVenueAccount ? 'grid-cols-4 max-w-[340px]' : 'grid-cols-3 max-w-[280px]'}`}>
                <div className="flex flex-col items-center px-2">
                  <span className="text-foreground font-bold text-[24px] leading-tight">{postsCount || 0}</span>
                  <span className="text-[12px] mt-0.5 text-muted-foreground">Posts</span>
                </div>
                <div className="flex flex-col items-center px-2 border-x border-border">
                  <span className="text-foreground font-bold text-[24px] leading-tight">0</span>
                  <span className="text-[12px] mt-0.5 text-muted-foreground">Events</span>
                </div>
                <div className="flex flex-col items-center px-2">
                  <span data-testid="follower-count" className="text-foreground font-bold text-[24px] leading-tight">{followStats?.followers || 0}</span>
                  <span className="text-[12px] mt-0.5 text-muted-foreground">Followers</span>
                </div>
                {isVenueAccount && (
                  <button type="button" onClick={() => setSection('deals')} data-testid="profile-deals-stat" className="flex flex-col items-center px-2 border-l border-border transition-opacity hover:opacity-80">
                    <span className="text-foreground font-bold text-[24px] leading-tight">{venueDeals?.length ?? 0}</span>
                    <span className="text-[12px] mt-0.5 text-muted-foreground">Deals</span>
                  </button>
                )}
              </div>

              <div className="mt-5 flex gap-2 w-full max-w-[280px]">
                <Button
                  data-testid="follow-btn"
                  onClick={handleFollow}
                  disabled={toggleFollow.isPending}
                  className={`flex-1 gap-1.5 ${isFollowing ? 'bg-muted text-foreground border border-border hover:bg-muted/80' : 'bg-gradient-to-r from-primary to-accent text-primary-foreground border-0'}`}
                >
                  {isFollowing ? <><Check weight="bold" className="h-4 w-4" /> Following</> : <><Plus weight="bold" className="h-4 w-4" /> Folgen</>}
                </Button>
                <Button data-testid="message-btn" onClick={() => setMessageOpen(true)} variant="outline" size="icon">
                  <ChatCircleDots weight="bold" className="h-4 w-4" />
                </Button>
                <BellButton
                  targetProfileId={profile.id}
                  targetName={profile.display_name || `@${profile.username}`}
                  isVenue={profile.role === 'venue_owner'}
                />
              </div>
            </div>
          </div>

          </div>

          {isVenueAccount && (
            <div className="mb-3 flex gap-1 rounded-full bg-muted/50 p-1" role="tablist">
              {(['posts', 'deals', 'reviews'] as const).map((k) => (
                <button key={k} type="button" role="tab" aria-selected={section === k} onClick={() => setSection(k)}
                  data-testid={k === 'deals' ? 'profile-deals-tab' : k === 'reviews' ? 'profile-reviews-tab' : undefined}
                  className={`flex-1 rounded-full py-1.5 text-sm transition ${section === k ? 'bg-background font-semibold text-foreground shadow' : 'text-muted-foreground'}`}>
                  {k === 'posts' ? 'Beiträge' : k === 'deals' ? `Deals${venueDeals?.length ? ` (${venueDeals.length})` : ''}` : 'Bewertungen'}
                </button>
              ))}
            </div>
          )}

          {isVenueAccount && section === 'reviews' ? (
            <VenueReviewsPanel venueId={ownerVenue?.id} venueName={ownerVenue?.name} />
          ) : isVenueAccount && section === 'deals' ? (
            <div className="space-y-5">
              <VenueStampCardSection venueId={ownerVenue?.id} venueName={ownerVenue?.name} venueImageUrl={ownerVenue?.image_url} />
              <VenueDealsList venueId={ownerVenue?.id} venueName={ownerVenue?.name} />
            </div>
          ) : (
          /* Posts grid */
          <div>
            {!isVenueAccount && <h2 className="text-sm font-semibold text-foreground mb-3">Beiträge</h2>}
            {!posts || posts.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center rounded-2xl border border-border bg-card">
                <Lock weight="thin" className="h-8 w-8 text-muted-foreground mb-2" />
                <p className="text-sm text-muted-foreground">Noch keine Beiträge</p>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-1">
                {posts.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setSelectedPost(p as unknown as PostWithAuthor)}
                    className="relative aspect-square overflow-hidden rounded-md bg-[#12121A] hover:opacity-80 transition-opacity"
                  >
                    {isTextOnlyPost(p) ? (
                      <TextPostTile caption={p.caption} />
                    ) : p.media_type === 'video' ? (
                      <video src={p.media_url} className="h-full w-full object-cover" muted />
                    ) : (
                      <img src={p.media_url} alt={p.caption || ''} className="h-full w-full object-cover" loading="lazy" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
          )}
        </div>


      <SendMessageDialog
        open={messageOpen}
        onOpenChange={setMessageOpen}
        recipient={{ id: profile.id, username: profile.username, display_name: profile.display_name, avatar_url: profile.avatar_url }}
      />

      <ReportDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        targetType="profile"
        targetId={profile.id}
      />

      <BlockSheet
        open={blockConfirmOpen}
        onOpenChange={setBlockConfirmOpen}
        target={{ id: profile.id, username: profile.username, display_name: profile.display_name, avatar_url: profile.avatar_url }}
        onBlocked={() => goBack(navigate)}
      />

      <PostDetailDialog
        post={selectedPost}
        isLiked={selectedPost ? likedPosts.includes(selectedPost.id) : false}
        onLike={(postId, isLiked) => likeMutation.mutate({ postId, isLiked })}
        onClose={() => setSelectedPost(null)}
      />
    </AppLayout>
  );
}
