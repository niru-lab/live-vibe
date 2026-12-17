import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import { useQuery } from '@tanstack/react-query';
import { AppLayout } from '@/components/layout/AppLayout';
import { useCreateEvent } from '@/hooks/useEvents';
import { useAuth } from '@/contexts/AuthContext';
import { useProfile } from '@/hooks/useProfile';
import { useVenueActivation } from '@/hooks/useVenueActivation';
import { FirstActionShareModal } from '@/components/share/FirstActionShareModal';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useToast } from '@/hooks/use-toast';
import { MusicSelector, type MusicTrack } from '@/components/create/MusicSelector';
import { FollowerInviteSelector } from '@/components/create/FollowerInviteSelector';
import { ArrowLeft, MapPin, CurrencyEur, TShirt, Camera, X, Plus, MusicNote, Play, CalendarBlank, Notepad, Lock, Globe, Users, CalendarIcon } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';

interface MediaItem { id: string; file: File; previewUrl: string; type: 'image' | 'video'; }

const eventSchema = z.object({
  name: z.string().trim().min(3, 'Name muss mindestens 3 Zeichen haben').max(120),
  description: z.string().max(2000).optional(),
  location_name: z.string().trim().min(2, 'Location ist erforderlich').max(120),
  area: z.string().trim().min(2, 'Gebiet ist erforderlich (z.B. Stuttgart West)').max(200),
  city: z.string().trim().min(2, 'Stadt ist erforderlich').max(80),
  starts_at: z.date({ required_error: 'Datum ist erforderlich' }),
  starts_at_time: z.string().min(1, 'Startzeit ist erforderlich'),
  ends_at_time: z.string().optional(),
  expected_attendees: z.number().min(1).optional(),
  is_free: z.boolean(),
  entry_price: z.number().min(0).optional(),
  dresscode: z.string().max(80).optional(),
  dos_and_donts: z.string().max(500).optional(),
  category: z.enum(['club', 'house_party', 'bar', 'festival', 'concert', 'sport', 'other']),
  music_genres: z.array(z.string()).default([]),
  visibility: z.enum(['public', 'private']),
  min_age: z.number().int().min(0).max(30).optional(),
}).refine((data) => {
  const [h, m] = data.starts_at_time.split(':').map(Number);
  const dt = new Date(data.starts_at);
  dt.setHours(h, m, 0, 0);
  return dt.getTime() > Date.now();
}, { message: 'Datum muss in der Zukunft liegen', path: ['starts_at'] });

type EventFormData = z.infer<typeof eventSchema>;

const categories = [
  { value: 'club', label: '🎧 Club', emoji: '🎧' },
  { value: 'house_party', label: '🏠 Hausparty', emoji: '🏠' },
  { value: 'bar', label: '🍸 Bar', emoji: '🍸' },
  { value: 'festival', label: '🎪 Festival', emoji: '🎪' },
  { value: 'concert', label: '🎤 Konzert', emoji: '🎤' },
  { value: 'sport', label: '⚽ Sport', emoji: '⚽' },
  { value: 'other', label: '✨ Andere', emoji: '✨' },
];

const GENRE_OPTIONS = ['Techno', 'House', 'Hip-Hop', 'Jazz', 'Indie', 'Pop', 'Latin', 'R&B', 'Afrobeats', 'Drum & Bass', 'Rock', 'Electronic', 'Reggaeton', 'Amapiano', 'Mixed'];

export default function CreateEvent() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // Guided entry for the venue activation nudge (first event only).
  const firstEventMode = searchParams.get('first') === '1';
  const { user } = useAuth();
  const { data: profile } = useProfile();
  const { toast } = useToast();
  const createEvent = useCreateEvent();
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [selectedMusic, setSelectedMusic] = useState<MusicTrack | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const { isEligible: isFirstEventPending } = useVenueActivation();
  // Post-activation share step: opened exactly once, after the first successful event publish.
  const [shareOpen, setShareOpen] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | undefined>(undefined);
  const shareFiredRef = useRef(false);
  const [invitedFollowers, setInvitedFollowers] = useState<string[]>([]);

  // Venue partner → prefill location with their primary venue
  const { data: ownedVenue } = useQuery({
    queryKey: ['owned-venue', profile?.id],
    enabled: !!profile?.id && profile?.role === 'venue_owner',
    queryFn: async () => {
      const { data, error } = await supabase
        .from('venues')
        .select('id, name, address, city, latitude, longitude, category, verification_status')
        .eq('owner_profile_id', profile!.id)
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const form = useForm<EventFormData>({
    resolver: zodResolver(eventSchema),
    defaultValues: { name: '', description: '', location_name: '', area: '', city: '', is_free: true, entry_price: 0, category: 'other', music_genres: [], starts_at_time: '22:00', ends_at_time: '04:00', visibility: 'public' },
  });

  // Apply venue defaults once when owned venue arrives — don't overwrite if user already typed
  useEffect(() => {
    if (!ownedVenue) return;
    const v = form.getValues();
    const patch: Partial<EventFormData> = {};
    if (!v.location_name && ownedVenue.name) patch.location_name = ownedVenue.name;
    if (!v.area && ownedVenue.address) patch.area = ownedVenue.address;
    if (!v.city && ownedVenue.city) patch.city = ownedVenue.city;
    if (!v.category || v.category === 'other') {
      const c = ownedVenue.category;
      if (c === 'club' || c === 'bar') patch.category = c;
    }
    if (Object.keys(patch).length) form.reset({ ...v, ...patch });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownedVenue]);

  const handleFilesSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files; if (!files) return;
    const remainingSlots = 10 - mediaItems.length;
    const newFiles = Array.from(files).slice(0, remainingSlots);
    const newMediaItems: MediaItem[] = newFiles.map((file) => ({ id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`, file, previewUrl: URL.createObjectURL(file), type: file.type.startsWith('video') ? 'video' : 'image' }));
    setMediaItems((prev) => [...prev, ...newMediaItems]);
  };

  const removeMediaItem = (id: string) => {
    setMediaItems((prev) => {
      const item = prev.find((m) => m.id === id); if (item) URL.revokeObjectURL(item.previewUrl);
      return prev.filter((m) => m.id !== id);
    });
    if (currentSlide >= mediaItems.length - 1) setCurrentSlide(Math.max(0, mediaItems.length - 2));
  };

  const publishRef = useRef(true);
  const onSubmit = async (data: EventFormData) => {
    const publish = publishRef.current;
    if (!user) { navigate('/auth'); return; }
    setIsUploading(true);
    try {
      let coverImageUrl = null;
      if (mediaItems.length > 0) {
        const coverItem = mediaItems[0];
        const fileExt = coverItem.file.name.split('.').pop();
        const fileName = `${user.id}/event-covers/${Date.now()}.${fileExt}`;
        const { error: uploadError } = await supabase.storage.from('post-media').upload(fileName, coverItem.file);
        if (uploadError) throw uploadError;
        const { data: { publicUrl } } = supabase.storage.from('post-media').getPublicUrl(fileName);
        coverImageUrl = publicUrl;
      }
      const [hours, minutes] = data.starts_at_time.split(':').map(Number);
      const startsAt = new Date(data.starts_at); startsAt.setHours(hours, minutes, 0, 0);
      let endsAt = null;
      if (data.ends_at_time) {
        const [endHours, endMinutes] = data.ends_at_time.split(':').map(Number);
        endsAt = new Date(data.starts_at);
        if (endHours < hours || (endHours === hours && endMinutes < minutes)) endsAt.setDate(endsAt.getDate() + 1);
        endsAt.setHours(endHours, endMinutes, 0, 0);
      }
      const newEvent = await createEvent.mutateAsync({
        name: data.name, description: data.description || null, location_name: data.location_name, address: data.area, city: data.city,
        starts_at: startsAt.toISOString(), ends_at: endsAt?.toISOString() || null, expected_attendees: data.expected_attendees || null,
        is_free: data.is_free, entry_price: data.is_free ? 0 : (data.entry_price || 0), dresscode: data.dresscode || null,
        dos_and_donts: data.dos_and_donts || null, category: data.category, cover_image_url: coverImageUrl,
        music_genres: data.music_genres ?? [],
        visibility: data.visibility,
        min_age: data.min_age ?? null,
        status: publish ? 'published' : 'draft',
        venue_id: ownedVenue && ownedVenue.name === data.location_name ? ownedVenue.id : null,
        ...(ownedVenue && ownedVenue.name === data.location_name && ownedVenue.latitude != null && ownedVenue.longitude != null
          ? { latitude: ownedVenue.latitude, longitude: ownedVenue.longitude }
          : {}),
      });
      if (invitedFollowers.length > 0 && newEvent?.id) {
        const invitations = invitedFollowers.map((userId) => ({ event_id: newEvent.id, user_id: userId, status: 'invited' as const }));
        await supabase.from('event_attendees').insert(invitations);
      }
      if (!publish) { toast({ title: 'Entwurf gespeichert', description: 'Du findest ihn unter deinen Events.' }); navigate('/events'); return; }
      toast({ title: 'Event erstellt! 🎉', description: invitedFollowers.length > 0 ? `Dein Event ist live. ${invitedFollowers.length} Einladung(en) verschickt!` : 'Dein Event ist jetzt live.' });
      if (isFirstEventPending && !shareFiredRef.current) {
        shareFiredRef.current = true;
        setShareUrl(newEvent?.id ? `${window.location.origin}/events/${newEvent.id}` : undefined);
        setShareOpen(true);
        return;
      }
      navigate('/events');
    } catch (error) { console.error('Error:', error); toast({ variant: 'destructive', title: 'Fehler', description: 'Event konnte nicht erstellt werden.' }); }
    finally { setIsUploading(false); }
  };

  return (
    <AppLayout hideNav>
      <div className="flex h-screen flex-col">
        <header className="sticky top-0 z-40 flex items-center justify-between border-b border-border/50 bg-background/80 p-3 backdrop-blur-xl" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)' }}>
          <div className="flex items-center gap-3"><Button variant="ghost" size="icon" onClick={() => window.history.length > 1 ? navigate(-1) : navigate('/events')}><ArrowLeft weight="thin" className="h-5 w-5" /></Button><h1 className="font-display text-lg font-bold">Neues Event</h1></div>
        </header>
        <Form {...form}>
          <form data-testid="event-form" onSubmit={form.handleSubmit(onSubmit)} className="flex-1 overflow-y-auto space-y-3 p-4 pb-8">
            {firstEventMode && (
              <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4">
                <h2 className="text-sm font-semibold text-foreground">Dein erstes Event</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Name, Datum und Location genügen für den Start. Preise, Dresscode und Medien
                  kannst du später jederzeit ergänzen.
                </p>
              </div>
            )}
            {/* Media upload - compact */}
            <div className="space-y-2">
              <div className="flex items-center justify-between"><Label className="text-sm font-semibold">Medien</Label><span className="text-xs text-muted-foreground">{mediaItems.length}/10</span></div>
              {mediaItems.length > 0 ? (
                <>
                  <div className="relative h-[180px] overflow-hidden rounded-xl bg-muted">
                    {mediaItems[currentSlide]?.type === 'video' ? <video src={mediaItems[currentSlide].previewUrl} className="h-full w-full object-cover" controls /> : <img src={mediaItems[currentSlide]?.previewUrl} alt="Event cover" className="h-full w-full object-cover" />}
                    {mediaItems.length > 1 && (<div className="absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-1.5">{mediaItems.map((_, index) => (<button key={index} type="button" onClick={() => setCurrentSlide(index)} className={cn('h-1.5 w-1.5 rounded-full transition-all', index === currentSlide ? 'bg-white w-3' : 'bg-white/50')} />))}</div>)}
                  </div>
                  <div className="grid grid-cols-6 gap-1.5">
                    {mediaItems.map((item, index) => (
                      <div key={item.id} onClick={() => setCurrentSlide(index)} className={cn('group relative aspect-square cursor-pointer overflow-hidden rounded-md', currentSlide === index && 'ring-2 ring-primary')}>
                        {item.type === 'video' ? (<div className="relative h-full w-full"><video src={item.previewUrl} className="h-full w-full object-cover" /><Play weight="fill" className="absolute inset-0 m-auto h-3 w-3 text-white" /></div>) : <img src={item.previewUrl} alt="" className="h-full w-full object-cover" />}
                        <button type="button" onClick={(e) => { e.stopPropagation(); removeMediaItem(item.id); }} className="absolute right-0.5 top-0.5 rounded-full bg-black/70 p-0.5 opacity-0 transition group-hover:opacity-100"><X weight="thin" className="h-3 w-3 text-white" /></button>
                      </div>
                    ))}
                    {mediaItems.length < 10 && (<label className="flex aspect-square cursor-pointer items-center justify-center rounded-md border border-dashed border-border/50 bg-muted/50"><input type="file" accept="image/*,video/*" multiple className="hidden" onChange={handleFilesSelect} /><Plus weight="thin" className="h-4 w-4 text-muted-foreground" /></label>)}
                  </div>
                </>
              ) : (
                <label className="flex h-[140px] cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-border/50 bg-muted/50 transition-colors hover:border-primary/50">
                  <input type="file" accept="image/*,video/*" multiple className="hidden" onChange={handleFilesSelect} />
                  <Camera weight="thin" className="mb-1 h-7 w-7 text-muted-foreground" /><p className="text-sm text-muted-foreground">Foto / Video</p>
                </label>
              )}
            </div>

            {/* Soundtrack - compact */}
            <div className="rounded-xl border border-border/50 bg-card p-3">
              <div className="flex items-center gap-2 mb-2"><MusicNote weight="thin" className="h-4 w-4 text-primary" /><h2 className="text-sm font-semibold text-foreground">Soundtrack</h2></div>
              <MusicSelector selectedTrack={selectedMusic} onSelect={setSelectedMusic} />
            </div>

            {/* Event Details */}
            <div className="space-y-3 rounded-xl border border-border/50 bg-card p-3">
              <div className="flex items-center gap-2"><Notepad weight="thin" className="h-4 w-4 text-primary" /><h2 className="text-sm font-semibold text-foreground">Event-Details</h2></div>
              <FormField control={form.control} name="name" render={({ field }) => (<FormItem><FormLabel>Event-Name *</FormLabel><FormControl><Input data-testid="event-title-input" placeholder='z.B. "Techno Mondays @ Proton"' {...field} /></FormControl><FormMessage data-testid="event-title-error" /></FormItem>)} />
              <FormField control={form.control} name="category" render={({ field }) => (
                <FormItem><FormLabel>Kategorie *</FormLabel><div className="grid grid-cols-4 gap-1.5">{categories.map((cat) => (<button key={cat.value} type="button" onClick={() => field.onChange(cat.value)} className={cn('flex flex-col items-center gap-0.5 rounded-lg border p-2 transition-all text-center', field.value === cat.value ? 'border-primary bg-primary/10' : 'border-border/50 hover:border-primary/50')}><span className="text-lg">{cat.emoji}</span><span className="text-[10px] font-medium leading-tight">{cat.label.split(' ')[1]}</span></button>))}</div><FormMessage /></FormItem>
              )} />
              <FormField control={form.control} name="music_genres" render={({ field }) => {
                const selected = field.value ?? [];
                const toggle = (g: string) => field.onChange(selected.includes(g) ? selected.filter((x: string) => x !== g) : [...selected, g]);
                return (
                  <FormItem>
                    <FormLabel className="flex items-center gap-2"><MusicNote weight="thin" className="h-4 w-4" /> Genres</FormLabel>
                    <div className="flex flex-wrap gap-1.5">
                      {GENRE_OPTIONS.map((g) => {
                        const sel = selected.includes(g);
                        return (
                          <button key={g} type="button" onClick={() => toggle(g)}
                            className={cn('rounded-full border px-3 py-1 text-xs font-medium transition-all',
                              sel ? 'border-primary bg-primary/15 text-primary' : 'border-border/50 text-muted-foreground hover:border-primary/50')}>
                            {g}
                          </button>
                        );
                      })}
                    </div>
                    <FormMessage />
                  </FormItem>
                );
              }} />
              <FormField control={form.control} name="description" render={({ field }) => (<FormItem><FormLabel>Beschreibung</FormLabel><FormControl><Textarea placeholder="Erzähle mehr über dein Event..." className="min-h-[60px]" {...field} /></FormControl><FormMessage /></FormItem>)} />
            </div>

            {/* Location */}
            <div className="space-y-3 rounded-xl border border-border/50 bg-card p-3">
              <div className="flex items-center gap-2"><MapPin weight="thin" className="h-4 w-4 text-primary" /><h2 className="text-sm font-semibold text-foreground">Location</h2></div>
              <FormField control={form.control} name="city" render={({ field }) => (<FormItem><FormLabel>Stadt *</FormLabel><FormControl><Input placeholder="z.B. Stuttgart" {...field} /></FormControl><FormMessage /></FormItem>)} />
              <FormField control={form.control} name="location_name" render={({ field }) => (<FormItem><FormLabel>Location Name *</FormLabel><FormControl><Input placeholder="z.B. Proton The Club" {...field} /></FormControl><FormMessage /></FormItem>)} />
              <FormField control={form.control} name="area" render={({ field }) => (<FormItem><FormLabel>Adresse / Gebiet *</FormLabel><FormControl><Input placeholder="z.B. Königstraße 12" {...field} /></FormControl><FormMessage /></FormItem>)} />
            </div>

            {/* Date & Time */}
            <div className="space-y-3 rounded-xl border border-border/50 bg-card p-3">
              <div className="flex items-center gap-2"><CalendarBlank weight="thin" className="h-4 w-4 text-primary" /><h2 className="text-sm font-semibold text-foreground">Datum & Uhrzeit</h2></div>
              {/* Combined datetime-local for tests + a11y; syncs to date + starts_at_time */}
              <Input
                type="datetime-local"
                data-testid="event-datetime-input"
                aria-label="Datum und Uhrzeit"
                onChange={(e) => {
                  const v = e.target.value;
                  if (!v) return;
                  const [datePart, timePart] = v.split('T');
                  if (datePart) form.setValue('starts_at', new Date(datePart + 'T00:00:00'), { shouldValidate: true });
                  if (timePart) form.setValue('starts_at_time', timePart.slice(0, 5), { shouldValidate: true });
                }}
                className="hidden"
              />
              <FormField control={form.control} name="starts_at" render={({ field }) => (
                <FormItem className="flex flex-col">
                  <FormLabel>Datum *</FormLabel>
                  <Popover>
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button
                          variant="outline"
                          className={cn(
                            "w-full justify-start text-left font-normal",
                            !field.value && "text-muted-foreground"
                          )}
                        >
                          <CalendarIcon weight="thin" className="mr-2 h-4 w-4" />
                          {field.value ? (
                            format(field.value, "PPP", { locale: de })
                          ) : (
                            <span>Datum wählen</span>
                          )}
                        </Button>
                      </FormControl>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={field.value}
                        onSelect={field.onChange}
                        disabled={(date) => date < new Date(new Date().setHours(0, 0, 0, 0))}
                        initialFocus
                        className="pointer-events-auto"
                      />
                    </PopoverContent>
                  </Popover>
                  <FormMessage data-testid="event-date-error" />
                </FormItem>
              )} />
              <div className="grid grid-cols-2 gap-3">
                <FormField control={form.control} name="starts_at_time" render={({ field }) => (
                  <FormItem><FormLabel>Start *</FormLabel><FormControl><Input type="time" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={form.control} name="ends_at_time" render={({ field }) => (
                  <FormItem><FormLabel>Ende</FormLabel><FormControl><Input type="time" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
              </div>
            </div>

            {/* Visibility */}
            <div className="space-y-3 rounded-xl border border-border/50 bg-card p-3">
              <div className="flex items-center gap-2"><Globe weight="thin" className="h-4 w-4 text-primary" /><h2 className="text-sm font-semibold text-foreground">Sichtbarkeit</h2></div>
              <FormField control={form.control} name="visibility" render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-2.5">
                  <div className="space-y-0.5">
                    <FormLabel className="text-sm flex items-center gap-2">
                      {field.value === 'public' ? <><Globe weight="thin" className="h-4 w-4" /> Öffentlich</> : <><Lock weight="thin" className="h-4 w-4" /> Privat (nur Eingeladene)</>}
                    </FormLabel>
                  </div>
                  <FormControl>
                    <Switch
                      data-testid="event-visibility-toggle"
                      checked={field.value === 'public'}
                      onCheckedChange={(checked) => field.onChange(checked ? 'public' : 'private')}
                    />
                  </FormControl>
                </FormItem>
              )} />
            </div>

            {/* Gästeliste */}
            <div className="space-y-3 rounded-xl border border-border/50 bg-card p-3">
              <FollowerInviteSelector selectedIds={invitedFollowers} onSelectionChange={setInvitedFollowers} />
            </div>

            {/* Entry & Info */}
            <div className="space-y-3 rounded-xl border border-border/50 bg-card p-3">
              <div className="flex items-center gap-2"><CurrencyEur weight="thin" className="h-4 w-4 text-primary" /><h2 className="text-sm font-semibold text-foreground">Eintritt & Infos</h2></div>
              <FormField control={form.control} name="is_free" render={({ field }) => (<FormItem className="flex flex-row items-center justify-between rounded-lg border p-2.5"><div className="space-y-0.5"><FormLabel className="text-sm">Kostenlos</FormLabel></div><FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl></FormItem>)} />
              {!form.watch('is_free') && (<FormField control={form.control} name="entry_price" render={({ field }) => (<FormItem><FormLabel>Preis (€)</FormLabel><FormControl><Input type="number" {...field} onChange={e => field.onChange(parseFloat(e.target.value))} /></FormControl><FormMessage /></FormItem>)} />)}
              <FormField control={form.control} name="min_age" render={({ field }) => (<FormItem><FormLabel>Mindestalter (optional)</FormLabel><FormControl><Input type="number" inputMode="numeric" placeholder="z.B. 18" value={field.value ?? ''} onChange={e => field.onChange(e.target.value === '' ? undefined : parseInt(e.target.value, 10))} /></FormControl><p className="text-[11px] text-muted-foreground">Jüngere Nutzer sehen dein Event nicht.</p><FormMessage /></FormItem>)} />
              <FormField control={form.control} name="dresscode" render={({ field }) => (<FormItem><FormLabel className="flex items-center gap-2"><TShirt weight="thin" className="h-4 w-4" /> Dresscode</FormLabel><FormControl><Input placeholder="z.B. All Black, Casual..." {...field} /></FormControl><FormMessage /></FormItem>)} />
            </div>
          </form>
        </Form>
        {/* Sticky bottom submit button */}
        <div className="sticky bottom-0 z-40 border-t border-border/50 bg-background/95 backdrop-blur-xl p-3">
          <Button
            type="button"
            variant="ghost"
            className="mb-2 w-full"
            disabled={createEvent.isPending || isUploading}
            onClick={() => { publishRef.current = false; form.handleSubmit(onSubmit)(); }}
          >
            Als Entwurf speichern
          </Button>
          <Button
            data-testid="event-submit-btn"
            onClick={() => { publishRef.current = true; form.handleSubmit(onSubmit)(); }}
            className="w-full rounded-2xl bg-[hsl(var(--neon-purple))] hover:bg-[hsl(var(--neon-purple))]/90 text-white py-6 text-base font-semibold"
            disabled={createEvent.isPending || isUploading}
          >
            {isUploading ? 'Lädt...' : 'Event erstellen'}
          </Button>
        </div>
      </div>

      <FirstActionShareModal
        open={shareOpen}
        role="venue_owner"
        shareUrl={shareUrl}
        profileId={profile?.id}
        onClose={() => { setShareOpen(false); navigate('/events'); }}
      />
    </AppLayout>
  );
}
