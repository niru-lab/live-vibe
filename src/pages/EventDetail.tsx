import { VisibleAttendees } from '@/components/events/VisibleAttendees';
import { VerifiedBadge } from '@/components/venue/VerifiedBadge';
import { useState, useEffect } from 'react';
import { track } from '@/lib/analytics';
import { LiveOfferList } from '@/components/offers/LiveOfferCard';
import { useEventLiveOffers } from '@/hooks/useVenueOffers';
import { useAwardSocialCloud } from '@/hooks/useSocialCloud';
import { useIsFollowing, useToggleFollow } from '@/hooks/useFollowStats';
import { EventSocialProofCard } from '@/components/social/EventSocialProof';
import { EventPostCta } from '@/components/social/EventPostCta';

import { useParams, useNavigate, Link } from 'react-router-dom';
import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import { AppLayout } from '@/components/layout/AppLayout';
import { useEventById, useDeleteEvent } from '@/hooks/useEvents';
import { useEventAttendees, useUserEventRSVP, useRSVP, useFriendsAttending } from '@/hooks/useEventAttendees';
import { useAuth } from '@/contexts/AuthContext';
import { useProfile } from '@/hooks/useProfile';
import { usePendingAttendees } from '@/hooks/useEventMessages';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { Progress } from '@/components/ui/progress';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { useToast } from '@/hooks/use-toast';
import { AttendeeManager } from '@/components/events/AttendeeManager';
import { ParticipantManager } from '@/components/events/ParticipantManager';
import { useMyParticipation, useSetParticipation } from '@/hooks/useEventParticipation';
import { Heart, PaperPlaneTilt, Hourglass, LockSimple, LockSimpleOpen } from '@phosphor-icons/react';
import { useEventPrivateAddress } from '@/hooks/useEventPrivateAddress';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { SafetyMenu } from '@/components/moderation/SafetyMenu';
import { ArrowLeft, CalendarBlank, Clock, MapPin, Users, CurrencyEur, TShirt, CheckCircle, XCircle, ShareNetwork, Flame, UserCheck, Trash, Camera, X } from '@phosphor-icons/react';
import { cn, getEventStatus } from '@/lib/utils';
import { goBack } from '@/lib/goBack';

const categoryEmojis: Record<string, string> = { club: '🎧', house_party: '🏠', bar: '🍸', festival: '🎪', concert: '🎤', other: '✨' };

export default function EventDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: profile } = useProfile();
  const { toast } = useToast();
  const { data: event, isLoading } = useEventById(id);
  const { data: eventOffers } = useEventLiveOffers(id);
  const { data: attendees } = useEventAttendees(id);
  const { data: userRSVP } = useUserEventRSVP(id);
  const { data: friendsAttending } = useFriendsAttending(id);
  const rsvpMutation = useRSVP();
  const deleteEventMutation = useDeleteEvent();
  const [showAttendees, setShowAttendees] = useState(false);
  const [postCtaActive, setPostCtaActive] = useState(false);
  const [showPostCTA, setShowPostCTA] = useState(false);
  const awardSocialCloud = useAwardSocialCloud();
  const hostId = event?.creator_id;
  const { data: isFollowingHost } = useIsFollowing(hostId);
  const toggleFollow = useToggleFollow();
  const [showAttendeeManager, setShowAttendeeManager] = useState(false);
  const [showParticipantManager, setShowParticipantManager] = useState(false);
  const { data: pendingAttendees } = usePendingAttendees(id);
  const { data: myParticipation } = useMyParticipation(id);
  const setParticipation = useSetParticipation();
  // House party: the exact address comes only from the server, only for host + accepted guests.
  const isHouseParty = event?.category === 'house_party';
  const { data: privateAddress } = useEventPrivateAddress(id, isHouseParty && !!user);

  useEffect(() => {
    if (event?.id) track('event_detail_viewed', { eventId: event.id, eventType: event.category });
  }, [event?.id, event?.category]);


  const handleDeleteEvent = async () => {
    if (!event) return;
    try { await deleteEventMutation.mutateAsync(event.id); toast({ title: 'Event gelöscht', description: 'Das Event wurde erfolgreich entfernt.' }); navigate('/events'); }
    catch { toast({ variant: 'destructive', title: 'Fehler', description: 'Event konnte nicht gelöscht werden.' }); }
  };

  if (isLoading) return (<AppLayout hideNav><div className="p-4 space-y-4"><Skeleton className="aspect-video w-full rounded-xl" /><Skeleton className="h-8 w-3/4" /><Skeleton className="h-4 w-1/2" /><Skeleton className="h-32 w-full" /></div></AppLayout>);
  if (!event) return (<AppLayout hideNav><div className="flex flex-col items-center justify-center p-8 text-center"><h2 className="text-xl font-bold">Event nicht gefunden</h2><p className="text-muted-foreground mt-2">Das Event existiert nicht mehr.</p><Button onClick={() => navigate('/events')} className="mt-4">Zurück zu Events</Button></div></AppLayout>);

  const startsAt = new Date(event.starts_at);
  const endsAt = event.ends_at ? new Date(event.ends_at) : null;
  const isToday = new Date().toDateString() === startsAt.toDateString();
  const isSoon = startsAt.getTime() - Date.now() < 3 * 60 * 60 * 1000;
  const isCreator = profile?.id === event.creator_id;
  const goingCount = attendees?.goingCount || 0;
  const expectedAttendees = event.expected_attendees || 100;
  const fillPercentage = Math.min((goingCount / expectedAttendees) * 100, 100);
  const isPublicEvent = event.visibility === 'public';
  // A house party is always request-only — also when it is public.
  const directJoin = isPublicEvent && !isHouseParty;
  const publicPlace = [event.address?.trim(), event.city].filter(Boolean).join(', ');

  const handlePublicRSVP = async (status: 'going' | 'interested' | null) => {
    if (!user) { navigate('/auth'); return; }
    try {
      await rsvpMutation.mutateAsync({ eventId: event.id, status });
      if (status === 'going') {
        toast({ title: '🎉 Du bist dabei!', description: `Bis zum ${format(startsAt, 'dd. MMMM', { locale: de })}!` });
        setTimeout(() => setShowPostCTA(true), 800);
      } else if (status === 'interested') {
        toast({ title: '❤️ Gemerkt', description: 'Wir erinnern dich kurz vorher.' });
      } else {
        toast({ title: 'Abgesagt', description: 'Du wurdest von der Liste entfernt.' });
        setShowPostCTA(false);
      }
    } catch {
      toast({ variant: 'destructive', title: 'Fehler', description: 'Aktion konnte nicht ausgeführt werden.' });
    }
  };

  const handleFollowHost = async () => {
    if (!user) { navigate('/auth'); return; }
    if (!hostId) return;
    try {
      await toggleFollow.mutateAsync({ targetProfileId: hostId, isFollowing: !!isFollowingHost });
      if (!isFollowingHost) {
        track('venue_follow_from_event', { eventId: event.id, surface: 'event_detail' });
        awardSocialCloud.mutate({ action: 'venue_follow', refType: 'profile', refId: hostId });
        toast({ title: 'Du folgst jetzt diesem Spot' });
      } else {
        toast({ title: 'Nicht mehr gefolgt' });
      }
    } catch { toast({ variant: 'destructive', title: 'Fehler', description: 'Aktion konnte nicht ausgeführt werden.' }); }
  };


  const handleShare = async () => {
    track('share_clicked', { eventId: event.id, surface: 'event_detail' });
    try { await navigator.share({ title: event.name, text: `Check out ${event.name} at ${event.location_name}!`, url: window.location.href }); }
    catch { navigator.clipboard.writeText(window.location.href); toast({ title: 'Link kopiert!', description: 'Event-Link in Zwischenablage.' }); }
  };

  const isGoing = userRSVP?.status === 'going';
  const isInterested = userRSVP?.status === 'interested';


  return (
    <AppLayout hideNav>
      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-border/50 bg-background/80 p-4 backdrop-blur-xl" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 16px)' }}>
        <Button variant="ghost" size="icon" onClick={() => goBack(navigate, '/events')}><ArrowLeft weight="thin" className="h-5 w-5" /></Button>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={handleShare}><ShareNetwork weight="thin" className="h-5 w-5" /></Button>
          {!isCreator && event?.id && (
            <SafetyMenu targetType="event" targetId={event.id} />
          )}
          {isCreator && (
            <>
              <Button variant="outline" size="sm" onClick={() => setShowAttendeeManager(true)} className="gap-1.5 relative"><Users weight="thin" className="h-4 w-4" />Gäste{pendingAttendees && pendingAttendees.length > 0 && <Badge className="absolute -right-2 -top-2 h-5 w-5 rounded-full p-0 text-[10px] bg-red-500 animate-pulse">{pendingAttendees.length}</Badge>}</Button>
              <Button variant="outline" size="sm" onClick={() => navigate(`/events/${id}/edit`)}>Bearbeiten</Button>
              <AlertDialog>
                <AlertDialogTrigger asChild><Button variant="outline" size="icon" className="text-destructive hover:bg-destructive/10"><Trash weight="thin" className="h-4 w-4" /></Button></AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader><AlertDialogTitle>Event löschen?</AlertDialogTitle><AlertDialogDescription>Das Event "{event.name}" wird unwiderruflich gelöscht. Alle Zusagen und Nachrichten gehen verloren.</AlertDialogDescription></AlertDialogHeader>
                  <AlertDialogFooter><AlertDialogCancel>Abbrechen</AlertDialogCancel><AlertDialogAction onClick={handleDeleteEvent} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Löschen</AlertDialogAction></AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </>
          )}
        </div>
      </header>
      {isCreator && <AttendeeManager open={showAttendeeManager} onOpenChange={setShowAttendeeManager} eventId={event?.id || ''} eventName={event?.name || ''} eventAddress={isHouseParty ? (privateAddress ? `${privateAddress}, ${event?.city}` : `${event?.city} (Adresse bitte selbst ergänzen)`) : `${event?.address}, ${event?.city}`} />}
      {isCreator && <ParticipantManager open={showParticipantManager} onOpenChange={setShowParticipantManager} eventId={event?.id || ''} />}
      <div className="pb-24" data-testid="event-detail">
        <div className="relative aspect-video bg-muted">
          {event.cover_image_url ? <img src={event.cover_image_url} alt={event.name} className="h-full w-full object-cover" /> : <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-primary/20 to-accent/20"><span className="text-7xl">{categoryEmojis[event.category] || '🎉'}</span></div>}
          <div className="absolute left-3 top-3 flex gap-2">
            {(() => {
              const status = getEventStatus(event.starts_at, event.ends_at);
              return <Badge className={`${status.color} text-white`}>{status.label}</Badge>;
            })()}
            {isSoon && <Badge className="bg-accent/90 backdrop-blur"><span className="mr-1 inline-block h-2 w-2 animate-pulse rounded-full bg-white" />{isToday ? 'Heute' : 'Bald'}</Badge>}
            <Badge variant="outline" className="border-white/30 bg-background/60 backdrop-blur">{categoryEmojis[event.category]} {event.category.replace('_', ' ')}</Badge>
          </div>
          <div className="absolute right-3 top-3"><Badge variant="secondary" className="bg-background/80 backdrop-blur text-lg px-3 py-1">{event.is_free ? 'Kostenlos' : `${event.entry_price}€`}</Badge></div>
        </div>
        <div className="p-4 space-y-6">
          <div>
            <h1 data-testid="event-detail-title" className="font-display text-2xl font-bold text-foreground mb-2">{event.name}</h1>
            {(() => {
              const creator = Array.isArray(event.creator) ? event.creator[0] : event.creator;
              if (!creator?.username) return null;
              return (
                <div className="flex items-center gap-2 cursor-pointer" onClick={() => window.location.href = `/profile/${creator.username}`}>
                  <Avatar className="h-8 w-8"><AvatarImage src={creator.avatar_url || ''} /><AvatarFallback>{creator.display_name?.charAt(0)}</AvatarFallback></Avatar>
                  <div><span className="text-sm text-muted-foreground">von </span><span className="text-sm font-medium text-foreground hover:underline">@{creator.username}</span>{creator.is_verified && <VerifiedBadge className="ml-1" />}</div>
                </div>
              );
            })()}
          </div>
          <Sheet open={showAttendees} onOpenChange={setShowAttendees}>
            <SheetTrigger asChild>
              <button className="w-full rounded-2xl border border-border/50 bg-card p-4 text-left transition hover:border-primary/50">
                <div className="flex items-center justify-between mb-3"><div className="flex items-center gap-2"><Users weight="thin" className="h-5 w-5 text-primary" /><span className="font-semibold">{goingCount}/{expectedAttendees} zugesagt</span>{fillPercentage > 70 && <Badge variant="secondary" className="bg-orange-500/10 text-orange-500"><Flame weight="thin" className="mr-1 h-3 w-3" />Wird voll!</Badge>}</div><span className="text-sm text-primary">{Math.round(fillPercentage)}%</span></div>
                <Progress value={fillPercentage} className="h-2 mb-3" />
                {friendsAttending && friendsAttending.length > 0 && (
                  <div className="flex items-center gap-2"><div className="flex -space-x-2">{friendsAttending.slice(0, 4).map((friend) => (<Avatar key={friend.id} className="h-6 w-6 border-2 border-background"><AvatarImage src={friend.profile?.avatar_url || ''} /><AvatarFallback className="text-xs">{friend.profile?.display_name?.charAt(0)}</AvatarFallback></Avatar>))}</div><span className="text-sm text-muted-foreground">{friendsAttending.length} Freunde gehen</span></div>
                )}
                <VisibleAttendees eventId={event.id} />
              </button>
            </SheetTrigger>
            <SheetContent side="bottom" className="h-[70vh] rounded-t-3xl">
              <SheetHeader><SheetTitle>Zusagen ({goingCount})</SheetTitle></SheetHeader>
              <p className="mt-4 text-sm text-muted-foreground">Aus Datenschutzgründen zeigen wir keine vollständige Teilnehmerliste. Du siehst nur Leute, die ihre Teilnahme zeigen wollen.</p>
              <VisibleAttendees eventId={event.id} />
            </SheetContent>
          </Sheet>
          <div className="space-y-3 rounded-2xl border border-border/50 bg-card p-4">
            <div className="flex items-start gap-3" data-testid="event-place"><MapPin weight="thin" className="h-5 w-5 text-primary mt-0.5" /><div>
              <p className="font-medium">{event.location_name}</p>
              {isHouseParty && privateAddress ? (
                <>
                  <p className="text-sm font-medium text-foreground" data-testid="event-private-address">{privateAddress}, {event.city}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground"><LockSimpleOpen weight="fill" className="h-3.5 w-3.5 text-green-500" />{isCreator ? 'Sehen nur du und Gäste, denen du zusagst' : 'Für dich freigeschaltet – bitte nicht weitergeben'}</p>
                </>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground">{publicPlace || event.city}</p>
                  {isHouseParty && <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground" data-testid="event-address-locked"><LockSimple weight="fill" className="h-3.5 w-3.5 text-primary" />Genaue Adresse nach Zusage des Hosts</p>}
                </>
              )}
            </div></div>
            <div className="flex items-center gap-3"><CalendarBlank weight="thin" className="h-5 w-5 text-primary" /><p className="font-medium">{format(startsAt, 'EEEE, d. MMMM yyyy', { locale: de })}</p></div>
            <div className="flex items-center gap-3"><Clock weight="thin" className="h-5 w-5 text-primary" /><p className="font-medium">{format(startsAt, 'HH:mm')} Uhr{endsAt && ` – ${format(endsAt, 'HH:mm')} Uhr`}</p></div>
            {!event.is_free && <div className="flex items-center gap-3"><CurrencyEur weight="thin" className="h-5 w-5 text-primary" /><p className="font-medium">{event.entry_price}€ Eintritt</p></div>}
            {event.dresscode && <div className="flex items-center gap-3"><TShirt weight="thin" className="h-5 w-5 text-primary" /><p className="font-medium">{event.dresscode}</p></div>}
          </div>
          {event.description && <div className="rounded-2xl border border-border/50 bg-card p-4"><h3 className="font-semibold mb-2">Beschreibung</h3><p className="text-muted-foreground whitespace-pre-wrap">{event.description}</p></div>}
          {event.dos_and_donts && <div className="rounded-2xl border border-border/50 bg-card p-4"><h3 className="font-semibold mb-2">Dos & Don'ts</h3><p className="text-muted-foreground whitespace-pre-wrap">{event.dos_and_donts}</p></div>}
          {isCreator ? (
            <div className="rounded-2xl border border-primary/30 bg-gradient-to-r from-primary/5 to-accent/5 p-4 flex items-center justify-between gap-3">
              <div>
                <p className="font-semibold">Du hast dieses Event erstellt</p>
                <p className="text-xs text-muted-foreground">Verwalte Anfragen & Teilnehmer</p>
              </div>
              <Button onClick={() => setShowParticipantManager(true)} className="gap-2">
                <Users weight="thin" className="h-4 w-4" /> Teilnehmer
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {directJoin ? (
                // PUBLIC EVENT: direct join
                <div className="space-y-3">
                  {userRSVP?.status === 'going' && (
                    <div className="rounded-2xl border border-green-500/30 bg-green-500/10 p-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-green-500 font-semibold">
                        <CheckCircle weight="fill" className="h-5 w-5" />
                        Du bist dabei
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handlePublicRSVP(null)}
                        disabled={rsvpMutation.isPending}
                        className="text-muted-foreground"
                      >
                        Absagen
                      </Button>
                    </div>
                  )}

                  {isPublicEvent && userRSVP?.status === 'going' && showPostCTA && !isCreator && (
                    <div className="animate-in fade-in slide-in-from-bottom-2 relative overflow-hidden rounded-2xl border border-primary/30 bg-gradient-to-br from-primary/10 to-accent/10 p-4 duration-500">
                      <button
                        type="button"
                        onClick={() => setShowPostCTA(false)}
                        className="absolute right-3 top-3 rounded-full p-1 text-muted-foreground transition-colors hover:bg-white/10 hover:text-foreground"
                        aria-label="Schließen"
                      >
                        <X className="h-4 w-4" />
                      </button>
                      <div className="flex items-start gap-3 pr-6">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/20">
                          <Camera weight="thin" className="h-5 w-5 text-primary" />
                        </div>
                        <div className="space-y-1">
                          <p className="text-sm font-semibold">Zeig, dass du dabei bist</p>
                          <p className="text-xs text-muted-foreground">Poste über {event.name}</p>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        className="mt-3 w-full gap-2"
                        onClick={() => navigate(`/create?event_id=${event.id}&event_name=${encodeURIComponent(event.name)}`)}
                      >
                        <Camera weight="thin" className="h-4 w-4" />
                        Posten
                      </Button>
                    </div>
                  )}

                  {userRSVP?.status === 'interested' && (
                    <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-primary font-semibold">
                        <Heart weight="fill" className="h-5 w-5" />
                        Gemerkt
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handlePublicRSVP(null)}
                        disabled={rsvpMutation.isPending}
                        className="text-muted-foreground"
                      >
                        Entfernen
                      </Button>
                    </div>
                  )}

                  {!userRSVP?.status && (
                    <div className="grid grid-cols-2 gap-3">
                      <Button
                        variant="outline"
                        className="gap-2"
                        onClick={() => handlePublicRSVP('interested')}
                        disabled={rsvpMutation.isPending}
                      >
                        <Heart weight="thin" className="h-4 w-4" />
                        Merken
                      </Button>
                      <Button
                        className="bg-gradient-to-r from-primary to-accent gap-2"
                        onClick={() => handlePublicRSVP('going')}
                        disabled={rsvpMutation.isPending}
                      >
                        <CheckCircle weight="thin" className="h-4 w-4" />
                        Ich bin dabei
                      </Button>
                    </div>
                  )}
                </div>
              ) : (
                // PRIVATE EVENT: keep existing request flow unchanged
                <div className="space-y-3">
                  {myParticipation?.status === 'requested' && myParticipation?.host_accepted !== false && (
                    <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-sm">
                        <Hourglass weight="thin" className="h-5 w-5 text-primary animate-pulse" />
                        <span>Anfrage gesendet · warte auf Bestätigung</span>
                      </div>
                      <Button variant="ghost" size="sm" onClick={() => setParticipation.mutate({ eventId: event.id, status: null })} disabled={setParticipation.isPending}>
                        Zurückziehen
                      </Button>
                    </div>
                  )}
                  {(myParticipation?.status === 'accepted' || myParticipation?.host_accepted === true) && (
                    <div className="rounded-2xl border border-green-500/30 bg-green-500/10 p-4" data-testid="event-accepted">
                      <div className="flex items-center gap-2 font-semibold text-green-500"><CheckCircle weight="fill" className="h-5 w-5" /> Du bist dabei</div>
                      {isHouseParty && privateAddress && (
                        <p className="mt-2 text-sm text-foreground">📍 {privateAddress}, {event.city}</p>
                      )}
                    </div>
                  )}
                  {(myParticipation?.status === 'declined' || myParticipation?.host_accepted === false) && (
                    <div className="rounded-2xl border border-border/50 bg-muted/30 p-4 flex items-center gap-2 text-sm text-muted-foreground">
                      <XCircle weight="thin" className="h-5 w-5" /> Deine Anfrage wurde abgelehnt
                    </div>
                  )}
                  {(!myParticipation || myParticipation.status === 'interested') && (
                    <div className="grid grid-cols-2 gap-3">
                      <Button
                        variant="outline"
                        className="gap-2"
                        onClick={() => {
                          if (!user) { navigate('/auth'); return; }
                          const next = myParticipation?.status === 'interested' ? null : 'interested';
                          setParticipation.mutate({ eventId: event.id, status: next }, {
                            onSuccess: () => toast({ title: next ? '❤️ Gemerkt' : 'Aus Merkliste entfernt' }),
                          });
                        }}
                        disabled={setParticipation.isPending}
                      >
                        <Heart weight={myParticipation?.status === 'interested' ? 'fill' : 'thin'} className={cn('h-4 w-4', myParticipation?.status === 'interested' && 'text-red-500')} />
                        {myParticipation?.status === 'interested' ? 'Gemerkt' : 'Gefällt mir'}
                      </Button>
                      <Button
                        className="bg-gradient-to-r from-primary to-accent gap-2"
                        onClick={() => {
                          if (!user) { navigate('/auth'); return; }
                          setParticipation.mutate({ eventId: event.id, status: 'requested' }, {
                            onSuccess: () => toast({ title: '💬 Anfrage gesendet', description: 'Der Host wurde benachrichtigt.' }),
                            onError: () => toast({ variant: 'destructive', title: 'Fehler', description: 'Anfrage konnte nicht gesendet werden.' }),
                          });
                        }}
                        disabled={setParticipation.isPending}
                      >
                        <PaperPlaneTilt weight="thin" className="h-4 w-4" /> Anfragen
                      </Button>
                    </div>
                  )}
                </div>
              )}

              <EventSocialProofCard eventId={event.id} surface="event_detail" />

              <EventPostCta
                eventId={event.id}
                venueId={null}
                eventName={event.name}
                surface="event_detail"
                active={postCtaActive || isGoing}
              />

              {hostId && (
                <Button
                  variant="outline"
                  className="w-full gap-2 min-h-[44px]"
                  onClick={handleFollowHost}
                  disabled={toggleFollow.isPending}
                >
                  <UserCheck weight={isFollowingHost ? 'fill' : 'thin'} className="h-4 w-4" />
                  {isFollowingHost ? 'Du folgst diesem Spot' : 'Venue folgen'}
                </Button>
              )}

              <LiveOfferList offers={eventOffers} surface="event_detail" />

              <Button variant="ghost" className="w-full gap-2" onClick={handleShare}>
                <ShareNetwork weight="thin" className="h-4 w-4" /> Teilen
              </Button>
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
