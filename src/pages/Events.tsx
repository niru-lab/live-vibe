import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { useEvents, useMyEvents } from '@/hooks/useEvents';
import { useEventRanking } from '@/hooks/useEventRanking';
import { useProfile } from '@/hooks/useProfile';
import { useMyRSVPs, useMyInvitations, useRespondToInvitation } from '@/hooks/useEventAttendees';
import { useMyUpcomingParticipations, useSetParticipation } from '@/hooks/useEventParticipation';

import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import {
  Confetti,
  MagnifyingGlass,
  Plus,
  ChartLineUp,
  CalendarStar,
  SlidersHorizontal,
  ArrowsClockwise,
  SquaresFour,
  Question,
  CheckCircle,
} from '@phosphor-icons/react';
import { useQueryClient } from '@tanstack/react-query';
import { EventHeroCard } from '@/components/events/EventHeroCard';
import { EventRequestCard } from '@/components/events/EventRequestCard';
import { EventsPromoCard } from '@/components/events/EventsPromoCard';
import { useRsvpCounts } from '@/hooks/useEventAttendees';
import { useMyPosition } from '@/hooks/useMyPosition';
import { FeyrnLogo } from '@/components/brand/FeyrnLogo';
import { format, addDays } from 'date-fns';
import { isEventOnDay } from '@/lib/eventCard';
import { de } from 'date-fns/locale';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { useVenueActivation } from '@/hooks/useVenueActivation';
import { VenueFirstEventNudge } from '@/components/events/VenueFirstEventNudge';

const CATEGORIES: { key: string; label: string }[] = [
  { key: 'club', label: 'Club' },
  { key: 'bar', label: 'Bar' },
  { key: 'house_party', label: 'House Party' },
  { key: 'festival', label: 'Festival' },
  { key: 'concert', label: 'Konzert' },
  { key: 'sport', label: 'Sport' },
  { key: 'other', label: 'Sonstiges' },
];


type DateFilter = { key: string; label: string; date: Date | null };

function buildDateFilters(): DateFilter[] {
  const today = new Date();
  const filters: DateFilter[] = [
    { key: 'all', label: 'Alle Tage', date: null },
    { key: 'today', label: 'Heute', date: today },
    { key: 'tomorrow', label: 'Morgen', date: addDays(today, 1) },
  ];
  for (let i = 2; i <= 6; i++) {
    const d = addDays(today, i);
    filters.push({
      key: `d${i}`,
      label: format(d, 'EEE, d. MMM', { locale: de }),
      date: d,
    });
  }
  return filters;
}

export default function Events() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('discover');
  const [search, setSearch] = useState('');
  const [dateKey, setDateKey] = useState<string>('all');
  
  const [category, setCategory] = useState<string | null>(null);
  const [genre, setGenre] = useState<string | null>(null);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  const [myEventsView, setMyEventsView] = useState<'zugesagt' | 'anstehend' | 'vergangen'>('anstehend');

  const dateFilters = useMemo(buildDateFilters, []);
  const activeDate = dateFilters.find((f) => f.key === dateKey)?.date ?? null;

  const { data: myProfile } = useProfile();
  const isVenueOwner = myProfile?.role === 'venue_owner';
  const { data: allEvents = [], isLoading: discoverLoading } = useEvents();
  const { data: myEvents, isLoading: myEventsLoading } = useMyEvents();
  const { data: myRSVPs, isLoading: rsvpsLoading } = useMyRSVPs();
  const { data: participations = [], isLoading: partLoading } = useMyUpcomingParticipations();
  const { data: invitations = [], isLoading: invitesLoading } = useMyInvitations();
  const setParticipation = useSetParticipation();
  const respondInvitation = useRespondToInvitation();

  const availableGenres = useMemo(() => {
    const genreSet = new Set<string>();
    allEvents.forEach((e: any) => {
      const genres: string[] = (e.music_genres ?? e.genres ?? []) as string[];
      genres.forEach((g) => { if (g) genreSet.add(g); });
    });
    return Array.from(genreSet).sort();
  }, [allEvents]);

  const filteredEvents = useMemo(() => {
    return allEvents.filter((e: any) => {
      if (
        search &&
        !`${e.name} ${e.location_name ?? ''} ${e.city ?? ''}`
          .toLowerCase()
          .includes(search.toLowerCase())
      ) return false;
      if (activeDate && !isEventOnDay(e, activeDate)) return false;
      if (category && (e.category ?? '') !== category) return false;
      if (genre) {
        const eventGenres: string[] = (e.music_genres ?? e.genres ?? []) as string[];
        if (!eventGenres.includes(genre)) return false;
      }
      return true;
    });
  }, [allEvents, search, activeDate, category, genre]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (dateKey !== 'all') count++;
    if (category !== null) count++;
    if (genre !== null) count++;
    return count;
  }, [dateKey, category, genre]);

  const hasActiveFilters = search !== '' || dateKey !== 'all' || category !== null || genre !== null;

  const activeFilterDescription = useMemo(() => {
    const parts: string[] = [];
    if (dateKey !== 'all') {
      const label = dateFilters.find((f) => f.key === dateKey)?.label;
      if (label) parts.push(label);
    }
    if (category) {
      const label = CATEGORIES.find((c) => c.key === category)?.label;
      if (label) parts.push(label);
    }
    if (genre) parts.push(genre);
    if (search) parts.push(`"${search}"`);
    return parts.join(', ');
  }, [dateKey, category, genre, search, dateFilters]);

  const resetAllFilters = () => {
    setDateKey('all');
    setCategory(null);
    setGenre(null);
    setSearch('');
  };

  // Soft personalization (city + genre) – reorders only, never filters.
  const rankedEvents = useEventRanking(filteredEvents as any);



  const { isEligible: venueActivationEligible, isLoading: venueActivationLoading } = useVenueActivation();
  const [venueNudgeDismissed, setVenueNudgeDismissed] = useState(false);
  const showVenueActivation = venueActivationEligible && !venueNudgeDismissed;

  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['events'] }),
      queryClient.invalidateQueries({ queryKey: ['rsvp-counts'] }),
      queryClient.invalidateQueries({ queryKey: ['my-rsvp-map'] }),
    ]);
    setTimeout(() => setRefreshing(false), 400);
  };
  const { data: myPosition } = useMyPosition();

  const pending = participations.filter((p: any) => p.status === 'requested');
  const accepted = participations.filter((p: any) => p.status === 'accepted');

  // One batched count query for every card on screen ("248 sind dabei", crowd badge, +N avatars).
  const countIds = useMemo(() => {
    const ids = new Set<string>();
    rankedEvents.forEach((e: any) => ids.add(e.id));
    pending.forEach((p: any) => p.event?.id && ids.add(p.event.id));
    invitations.forEach((i: any) => i.event?.id && ids.add(i.event.id));
    (myEvents ?? []).forEach((e: any) => e?.id && ids.add(e.id));
    (myRSVPs ?? []).forEach((r: any) => r.event?.id && ids.add(r.event.id));
    return Array.from(ids);
  }, [rankedEvents, pending, invitations, myEvents, myRSVPs]);
  const { data: counts } = useRsvpCounts(countIds);

  return (
    <AppLayout>
      <div className="fixed inset-0 bg-background -z-10" />

      {/* Header */}
      <header className="px-4 pb-2" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 16px)' }}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full glass-pill">
              <CalendarStar weight="fill" className="h-4 w-4 text-primary" />
            </div>
            <FeyrnLogo size="sm" />
          </div>
          <div className="flex items-center gap-2">
            {isVenueOwner && (
              <button
                onClick={() => navigate('/venue')}
                aria-label="Venue Dashboard"
                className="flex h-9 items-center gap-2 rounded-full bg-muted/60 px-3 text-xs text-foreground"
              >
                <ChartLineUp weight="bold" className="h-4 w-4 text-primary" />
                Dashboard
              </button>
            )}
            <button
              onClick={refresh}
              disabled={refreshing}
              aria-label="Aktualisieren"
              data-testid="events-refresh"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-card shadow-sm ring-1 ring-border/50 transition active:scale-95"
            >
              <ArrowsClockwise weight="bold" className={cn('h-5 w-5 text-foreground', refreshing && 'animate-spin')} />
            </button>
          </div>
        </div>
      </header>

      {venueActivationLoading ? (
        <div className="space-y-4 px-5 pt-8">
          <Skeleton className="mx-auto h-20 w-20 rounded-full" />
          <Skeleton className="mx-auto h-6 w-2/3" />
          <Skeleton className="mx-auto h-4 w-1/2" />
        </div>
      ) : showVenueActivation ? (
        <VenueFirstEventNudge
          onCreate={() => navigate('/events/create?first=1')}
          onExplore={() => setVenueNudgeDismissed(true)}
        />
      ) : (
      <>


      {/* Search */}
      <div className="px-5 pt-3">
        <div className="flex h-12 items-center gap-3 rounded-full bg-muted/60 px-5">
          <MagnifyingGlass weight="regular" className="h-5 w-5 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Events suchen…"
            className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
          />
        </div>
      </div>

      {/* Filter: one centred button; date, type and genre live in the sheet */}
      <div className="mt-4 flex justify-center px-5">
        <button
          onClick={() => setFilterSheetOpen(true)}
          data-testid="events-filter-btn"
          className={cn(
            'flex items-center gap-2 rounded-full border px-6 py-2.5 text-sm font-semibold transition',
            activeFilterCount > 0
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-border bg-card text-foreground hover:border-primary/50'
          )}
          aria-label="Filter öffnen"
        >
          <SlidersHorizontal weight="bold" className="h-4 w-4" />
          Filter
          {activeFilterCount > 0 && (
            <span className="ml-1 flex h-5 w-5 items-center justify-center rounded-full bg-primary-foreground text-primary text-xs font-bold">
              {activeFilterCount}
            </span>
          )}
        </button>
      </div>

      {/* Filter bottom sheet */}
      <Sheet open={filterSheetOpen} onOpenChange={setFilterSheetOpen}>
        <SheetContent side="bottom" className="rounded-t-3xl pb-8">
          <SheetHeader>
            <SheetTitle>Filter</SheetTitle>
          </SheetHeader>

          {/* Date section */}
          <div className="mt-6">
            <h4 className="mb-3 text-sm font-semibold text-muted-foreground">Datum</h4>
            <div className="flex flex-wrap gap-2">
              {dateFilters.map((f) => (
                <Chip key={f.key} active={dateKey === f.key} onClick={() => setDateKey(f.key)}>
                  {f.label}
                </Chip>
              ))}
            </div>
          </div>

          {/* Category section */}
          <div className="mt-6">
            <h4 className="mb-3 text-sm font-semibold text-muted-foreground">Art</h4>
            <div className="flex flex-wrap gap-2">
              <Chip active={category === null} onClick={() => setCategory(null)}>Alle Arten</Chip>
              {CATEGORIES.map((c) => (
                <Chip key={c.key} active={category === c.key} onClick={() => setCategory(c.key)}>
                  {c.label}
                </Chip>
              ))}
            </div>
          </div>

          {/* Genre section (only when events carry genres) */}
          {availableGenres.length > 0 && (
            <div className="mt-6">
              <h4 className="mb-3 text-sm font-semibold text-muted-foreground">Genre</h4>
              <div className="flex flex-wrap gap-2">
                <Chip active={genre === null} onClick={() => setGenre(null)}>Alle Genres</Chip>
                {availableGenres.map((g) => (
                  <Chip key={g} active={genre === g} onClick={() => setGenre(g)}>{g}</Chip>
                ))}
              </div>
            </div>
          )}

          {/* Action buttons */}
          <div className="mt-8 flex gap-3">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => {
                setDateKey('all');
                setCategory(null);
                setGenre(null);
              }}
            >
              Zurücksetzen
            </Button>
            <Button className="flex-1" onClick={() => setFilterSheetOpen(false)}>
              Anwenden
            </Button>
          </div>
        </SheetContent>
      </Sheet>



      {/* Tabs */}
      <div className="px-5 pt-4">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid w-full grid-cols-3 bg-transparent border-b border-border rounded-none p-0 h-auto">
            <TabsTrigger value="discover" className="gap-2 rounded-none bg-transparent px-0 py-3 text-muted-foreground data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:font-semibold data-[state=active]:tab-underline-active data-[state=active]:shadow-none">
              <SquaresFour weight="bold" className="h-4 w-4" /> Entdecken
            </TabsTrigger>
            <TabsTrigger value="requested" className="gap-2 rounded-none bg-transparent px-0 py-3 text-muted-foreground data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:font-semibold data-[state=active]:tab-underline-active data-[state=active]:shadow-none">
              <Question weight="bold" className="h-4 w-4" /> Angefragt
              {(pending.length + invitations.length) > 0 && (
                <Badge className="ml-1.5 h-5 min-w-5 rounded-full bg-primary px-1.5 text-xs text-primary-foreground border-0">{pending.length + invitations.length}</Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="my-events" className="gap-2 rounded-none bg-transparent px-0 py-3 text-muted-foreground data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:font-semibold data-[state=active]:tab-underline-active data-[state=active]:shadow-none">
              <CheckCircle weight="bold" className="h-4 w-4" /> Meine
            </TabsTrigger>
          </TabsList>

          <div className="pt-5 pb-2" data-testid="events-list">
            <TabsContent value="discover" className="mt-0 space-y-4">
              {discoverLoading ? (
                <EventListSkeleton />
              ) : filteredEvents.length === 0 ? (
                hasActiveFilters ? (
                  <div className="flex flex-col items-center justify-center py-20 text-center">
                    <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-muted/60">
                      <MagnifyingGlass weight="regular" className="h-10 w-10 text-muted-foreground" />
                    </div>
                    <h2 className="mb-2 text-lg font-semibold">Keine Events gefunden</h2>
                    <p className="mb-6 max-w-xs text-sm text-muted-foreground">
                      Für: {activeFilterDescription}
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                      <Button variant="outline" onClick={resetAllFilters}>Filter zurücksetzen</Button>
                      <Button onClick={() => navigate('/discover')}>Auf der Karte entdecken</Button>
                    </div>
                  </div>
                ) : (
                  <EmptyState
                    title="Keine Events gefunden"
                    description="Gerade sind keine Events verfügbar."
                    onAction={() => navigate('/events/create')}
                    actionLabel="Event erstellen"
                    onSecondaryAction={() => navigate('/discover')}
                    secondaryLabel="Karte entdecken"
                  />
                )
              ) : (
                <>
                  {rankedEvents.map((event: any) => (
                    <EventHeroCard key={event.id} event={event} counts={counts?.[event.id]} myPosition={myPosition} />
                  ))}
                  <EventsPromoCard
                    title="Noch mehr Events?"
                    subtitle="Entdecke die Karte!"
                    onClick={() => navigate('/discover')}
                    testId="events-map-promo"
                  />
                </>
              )}
            </TabsContent>

            <TabsContent value="requested" className="mt-0 space-y-4">
              {!user ? (
                <EmptyState title="Nicht angemeldet" description="Melde dich an, um deine Anfragen zu sehen." onAction={() => navigate('/auth')} actionLabel="Anmelden" />
              ) : partLoading || invitesLoading ? (
                <EventListSkeleton />
              ) : pending.length === 0 && invitations.length === 0 ? (
                <EmptyState
                  title="Noch keine Anfrage?"
                  description="Such dir ein Event aus und frag an – hier siehst du dann, ob du dabei bist."
                  onAction={() => setActiveTab('discover')}
                  actionLabel="Events entdecken"
                />
              ) : (
                <>
                  {invitations.length > 0 && (
                    <section className="space-y-3">
                      <SectionLabel title={`Einladungen (${invitations.length})`} />
                      {invitations.filter((inv: any) => inv.event).map((inv: any) => (
                        <EventRequestCard
                          key={inv.id}
                          event={inv.event}
                          status="invited"
                          going={counts?.[inv.event.id]?.going}
                          myPosition={myPosition}
                          footer={
                          <div className="flex gap-2">
                            <Button size="sm" variant="ghost" className="flex-1 text-muted-foreground" onClick={() => respondInvitation.mutate({ attendeeId: inv.id, accept: false }, { onSuccess: () => toast.success('Einladung abgelehnt') })} disabled={respondInvitation.isPending}>
                              Ablehnen
                            </Button>
                            <Button size="sm" className="flex-1" onClick={() => respondInvitation.mutate({ attendeeId: inv.id, accept: true }, { onSuccess: () => toast.success('Du bist dabei! 🎉') })} disabled={respondInvitation.isPending}>
                              Annehmen
                            </Button>
                          </div>
                          }
                        />
                      ))}
                    </section>
                  )}

                  {pending.length > 0 && (
                    <section className="space-y-3">
                      <SectionLabel title={`Ausstehend (${pending.length})`} />
                      {pending.filter((p: any) => p.event).map((p: any) => (
                        <EventRequestCard
                          key={p.id}
                          event={p.event}
                          status="requested"
                          going={counts?.[p.event.id]?.going}
                          myPosition={myPosition}
                          footer={
                            <button
                              type="button"
                              className="w-full py-1 text-center text-xs font-medium text-muted-foreground"
                              onClick={() => setParticipation.mutate({ eventId: p.event.id, status: null }, { onSuccess: () => toast.success('Anfrage zurückgezogen') })}
                              disabled={setParticipation.isPending}
                            >
                              Anfrage zurückziehen
                            </button>
                          }
                        />
                      ))}
                    </section>
                  )}
                  <EventsPromoCard
                    title="Noch mehr Events?"
                    subtitle="Such dir dein nächstes aus."
                    onClick={() => setActiveTab('discover')}
                    testId="events-requested-promo"
                  />
                </>
              )}
            </TabsContent>

            <TabsContent value="my-events" className="mt-0 space-y-4">
              {!user ? (
                <EmptyState title="Nicht angemeldet" description="Melde dich an, um deine Events zu sehen." onAction={() => navigate('/auth')} actionLabel="Anmelden" />
              ) : (myEventsLoading || rsvpsLoading) ? (
                <EventListSkeleton />
              ) : (
                (() => {
                  const now = Date.now();
                  const endedAt = (e: any) => new Date(e?.ends_at ?? new Date(new Date(e?.starts_at).getTime() + 6 * 3600 * 1000)).getTime();
                  const hosted = (myEvents ?? []).filter((e: any) => e);
                  // Only real commitments count as "Zugesagt": pending requests live under "Angefragt", a host's "no" or a
                  // guest's own cancel never shows up here (house parties: accepted = host_accepted).
                  const guestEvents = (myRSVPs ?? [])
                    .filter((r) => (['going', 'accepted', 'interested'].includes(r.status) || r.host_accepted === true) && r.status !== 'declined' && r.host_accepted !== false)
                    .map((r: any) => r.event).filter(Boolean);

                  const anstehend = hosted.filter((e: any) => endedAt(e) >= now).sort((a: any, b: any) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime());
                  const zugesagt = guestEvents.filter((e: any) => endedAt(e) >= now).sort((a: any, b: any) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime());
                  const pastMap = new Map<string, any>();
                  [...hosted, ...guestEvents].filter((e: any) => endedAt(e) < now).forEach((e: any) => pastMap.set(e.id, e));
                  const vergangen = Array.from(pastMap.values()).sort((a: any, b: any) => new Date(b.starts_at).getTime() - new Date(a.starts_at).getTime());

                  const list = myEventsView === 'zugesagt' ? zugesagt : myEventsView === 'anstehend' ? anstehend : vergangen;

                  if (hosted.length === 0 && guestEvents.length === 0) {
                    return <EmptyState title="Noch nichts hier" description="Erstelle ein Event oder sag bei einem zu." onAction={() => navigate('/events/create')} actionLabel="Event erstellen" />;
                  }

                  return (
                    <>
                      <Button variant="outline" className="w-full gap-2 rounded-full" onClick={() => navigate('/events/create')} data-testid="create-event-btn">
                        <Plus weight="bold" className="h-4 w-4" /> Event erstellen
                      </Button>
                      <div className="flex gap-2">
                        <button onClick={() => setMyEventsView('zugesagt')} className={cn('rounded-full px-4 py-1.5 text-xs font-medium transition', myEventsView === 'zugesagt' ? 'bg-primary text-primary-foreground' : 'bg-muted/60 text-muted-foreground')}>
                          Zugesagt ({zugesagt.length})
                        </button>
                        <button onClick={() => setMyEventsView('anstehend')} className={cn('rounded-full px-4 py-1.5 text-xs font-medium transition', myEventsView === 'anstehend' ? 'bg-primary text-primary-foreground' : 'bg-muted/60 text-muted-foreground')}>
                          Anstehend ({anstehend.length})
                        </button>
                        <button onClick={() => setMyEventsView('vergangen')} className={cn('rounded-full px-4 py-1.5 text-xs font-medium transition', myEventsView === 'vergangen' ? 'bg-primary text-primary-foreground' : 'bg-muted/60 text-muted-foreground')}>
                          Vergangen ({vergangen.length})
                        </button>
                      </div>
                      {list.length === 0 ? (
                        <EmptyState
                          title={myEventsView === 'zugesagt' ? 'Keine Zusagen' : myEventsView === 'anstehend' ? 'Keine anstehenden Events' : 'Keine vergangenen Events'}
                          description={myEventsView === 'zugesagt' ? 'Sobald ein Host dich bestätigt, erscheint das Event hier.' : myEventsView === 'anstehend' ? 'Erstelle dein nächstes Event.' : 'Deine vergangenen Events erscheinen hier.'}
                          onAction={myEventsView === 'anstehend' ? () => navigate('/events/create') : myEventsView === 'zugesagt' ? () => setActiveTab('discover') : undefined}
                          actionLabel={myEventsView === 'anstehend' ? 'Event erstellen' : myEventsView === 'zugesagt' ? 'Events entdecken' : undefined}
                        />
                      ) : (
                        list.map((event: any) => (
                          <EventHeroCard key={event.id} event={event} counts={counts?.[event.id]} myPosition={myPosition} />
                        ))
                      )}
                    </>
                  );
                })()
              )}
            </TabsContent>
          </div>
        </Tabs>
      </div>
      </>
      )}
    </AppLayout>
  );
}

/* ---------- Subcomponents ---------- */

function Chip({ active, onClick, children }: { active?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'shrink-0 rounded-2xl px-5 py-3 text-sm font-medium transition whitespace-nowrap',
        active
          ? 'bg-primary text-primary-foreground shadow-sm'
          : 'bg-muted/60 text-foreground/80 hover:bg-muted'
      )}
    >
      {children}
    </button>
  );
}

function SectionLabel({ title, icon }: { title: string; icon?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
      {icon}
      {title}
    </div>
  );
}

function EventListSkeleton() {
  return (
    <div className="space-y-4">
      {[...Array(3)].map((_, i) => (
        <Skeleton key={i} className="aspect-[16/9] w-full rounded-[28px]" />
      ))}
    </div>
  );
}

interface EmptyStateProps { title: string; description: string; onAction?: () => void; actionLabel?: string; onSecondaryAction?: () => void; secondaryLabel?: string; }

function EmptyState({ title, description, onAction, actionLabel, onSecondaryAction, secondaryLabel }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-3xl bg-[#FBEBDD]/70 px-6 py-12 text-center dark:bg-primary/10" data-testid="events-empty">
      <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-background/70">
        <Confetti weight="duotone" className="h-10 w-10 text-primary" />
      </div>
      <h2 className="mb-2 text-lg font-bold">{title}</h2>
      <p className="mb-6 max-w-xs text-sm text-muted-foreground">{description}</p>
      <div className="flex flex-wrap justify-center gap-2">
        {onAction && actionLabel && <Button onClick={onAction} className="rounded-full px-6">{actionLabel}</Button>}
        {onSecondaryAction && secondaryLabel && <Button onClick={onSecondaryAction} variant="outline" className="rounded-full px-6">{secondaryLabel}</Button>}
      </div>
    </div>
  );
}
