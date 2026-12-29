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
import { setEventPrivateAddress } from '@/hooks/useEventPrivateAddress';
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
import { FollowerInviteSelector } from '@/components/create/FollowerInviteSelector';
import { MapPin, CurrencyEur, TShirt, Camera, MusicNote, Lock, Globe, Users, CalendarBlank, ArrowRight, CheckCircle, Info } from '@phosphor-icons/react';
import { DetailRow, PrimaryAction, WizardHeader } from '@/components/create/WizardParts';
import { cn } from '@/lib/utils';
import { sendEventInvites, inviteToastText } from '@/lib/eventInvites';
import { goBack as historyBack } from '@/lib/goBack';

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
  // House party only: exact address, stored privately (host + accepted guests), never in the public event.
  private_address: z.string().max(300).optional(),
}).refine((data) => data.category !== 'house_party' || (data.private_address?.trim().length ?? 0) >= 5, {
  message: 'Bitte gib die genaue Adresse an – nur Gäste, denen du zusagst, sehen sie.', path: ['private_address'],
}).refine((data) => {
  const [h, m] = data.starts_at_time.split(':').map(Number);
  const dt = new Date(data.starts_at);
  dt.setHours(h, m, 0, 0);
  // 15 min grace: creating a 20:00 event at 20:05 (or a slow submit) must still work
  return dt.getTime() > Date.now() - 15 * 60_000;
}, { message: 'Datum muss in der Zukunft liegen', path: ['starts_at'] });

type EventFormData = z.infer<typeof eventSchema>;

// 'sport' stays valid in the schema/DB for old events, but isn't offered any more (nightlife focus).
const categories = [
  { value: 'club', label: 'Club', emoji: '🎧' },
  { value: 'house_party', label: 'Hausparty', emoji: '🏠' },
  { value: 'bar', label: 'Bar', emoji: '🍸' },
  { value: 'festival', label: 'Festival', emoji: '🎪' },
  { value: 'concert', label: 'Konzert', emoji: '🎤' },
  { value: 'other', label: 'Andere', emoji: '✨' },
] as const;

type Step = 1 | 2 | 3;
const STEP_TITLES: Record<Step, string> = { 1: 'Neues Event', 2: 'Location', 3: 'Cover & Details' };
const STEP_FIELDS: Record<1 | 2, (keyof EventFormData)[]> = {
  1: ['name', 'category', 'starts_at', 'starts_at_time'],
  2: ['location_name', 'city', 'area', 'private_address'],
};

const startOfDay = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
/** Default start: today 22:00 — or, if that has passed, the next full half hour + 30 min. */
const defaultStart = (now = new Date()): { date: Date; time: string } => {
  const today22 = new Date(now); today22.setHours(22, 0, 0, 0);
  if (today22.getTime() > now.getTime()) return { date: startOfDay(now), time: '22:00' };
  const t = new Date(now.getTime() + 30 * 60_000);
  t.setMinutes(t.getMinutes() < 30 ? 30 : 60, 0, 0);
  return { date: startOfDay(t), time: `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}` };
};
const sameDay = (a?: Date, b?: Date) => !!a && !!b && startOfDay(a).getTime() === startOfDay(b).getTime();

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
  const [step, setStep] = useState<Step>(1);
  const [openRow, setOpenRow] = useState<'music' | 'entry' | 'guests' | null>(null);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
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

  const [initialStart] = useState(defaultStart);
  const form = useForm<EventFormData>({
    resolver: zodResolver(eventSchema),
    defaultValues: { name: '', description: '', location_name: '', area: '', city: '', is_free: true, entry_price: 0, category: 'other', music_genres: [], starts_at: initialStart.date, starts_at_time: initialStart.time, ends_at_time: '04:00', visibility: 'public' },
  });

  // A field marked invalid by "Weiter" clears its message as soon as it's fixed.
  useEffect(() => {
    const sub = form.watch((_v, { name }) => {
      if (name && form.getFieldState(name as keyof EventFormData).invalid) form.trigger(name as keyof EventFormData);
    });
    return () => sub.unsubscribe();
  }, [form]);

  // Home city as default location city (venues get theirs from the venue below).
  useEffect(() => {
    const home = profile?.city?.trim();
    if (home && home.toLowerCase() !== 'andere' && !form.getValues('city')) form.setValue('city', home);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.city]);

  // Apply venue defaults once when owned venue arrives — don't overwrite if user already typed
  useEffect(() => {
    if (!ownedVenue) return;
    const v = form.getValues();
    const patch: Partial<EventFormData> = {};
    if (!v.location_name && ownedVenue.name) patch.location_name = ownedVenue.name;
    if (!v.area && ownedVenue.address) patch.area = ownedVenue.address;
    if ((!v.city || v.city === profile?.city) && ownedVenue.city) patch.city = ownedVenue.city;
    if (!v.category || v.category === 'other') {
      const c = ownedVenue.category;
      if (c === 'club' || c === 'bar') patch.category = c;
    }
    if (Object.keys(patch).length) form.reset({ ...v, ...patch });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownedVenue]);

  // One cover image/video (only the first media item was ever uploaded).
  const handleCoverSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setMediaItems((prev) => {
      prev.forEach((m) => URL.revokeObjectURL(m.previewUrl));
      return [{ id: `${Date.now()}`, file, previewUrl: URL.createObjectURL(file), type: file.type.startsWith('video') ? 'video' : 'image' }];
    });
  };
  const removeCover = () => setMediaItems((prev) => { prev.forEach((m) => URL.revokeObjectURL(m.previewUrl)); return []; });

  const goNext = async () => {
    if (step === 3) return;
    const ok = await form.trigger(STEP_FIELDS[step]);
    if (ok) setStep((step + 1) as Step);
  };
  const goBack = () => {
    if (step > 1) { setStep((step - 1) as Step); return; }
    historyBack(navigate, '/events');
  };
  // A field from an earlier step is invalid on submit → jump there so the message is visible.
  const onInvalid = (errors: Partial<Record<keyof EventFormData, unknown>>) => {
    const keys = Object.keys(errors) as (keyof EventFormData)[];
    if (keys.some((k) => STEP_FIELDS[1].includes(k))) setStep(1);
    else if (keys.some((k) => STEP_FIELDS[2].includes(k))) setStep(2);
    else if (keys.some((k) => k === 'entry_price' || k === 'min_age')) setOpenRow('entry');
    else if (keys.some((k) => k === 'dresscode' || k === 'ends_at_time')) setOpenRow('guests');
  };
  const submitWith = (publish: boolean) => { publishRef.current = publish; form.handleSubmit(onSubmit, onInvalid)(); };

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
      // House party: the exact address goes to the private place (host + accepted guests only).
      if (data.category === 'house_party' && data.private_address?.trim() && newEvent?.id) {
        try { await setEventPrivateAddress(newEvent.id, data.private_address.trim()); }
        catch { toast({ variant: 'destructive', title: 'Adresse nicht gespeichert', description: 'Das Event ist erstellt, aber die private Adresse fehlt. Schick sie akzeptierten Gästen bitte per Nachricht.' }); }
      }
      // Drafts are invisible to guests, so invitations (and their push) only go out for published events.
      if (!publish) {
        toast({ title: 'Entwurf gespeichert', description: invitedFollowers.length > 0 ? 'Du findest ihn unter deinen Events. Einladungen werden erst bei veröffentlichten Events verschickt.' : 'Du findest ihn unter deinen Events.' });
        navigate('/events'); return;
      }
      const invites = newEvent?.id && invitedFollowers.length > 0
        ? await sendEventInvites(newEvent.id, invitedFollowers, (row) => supabase.from('event_attendees').insert(row))
        : { sent: 0, failed: 0, total: 0 };
      toast({
        variant: invites.total > 0 && invites.sent === 0 ? 'destructive' : undefined,
        title: 'Event erstellt! 🎉',
        description: inviteToastText(invites),
      });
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

  const startsAt = form.watch('starts_at');
  const category = form.watch('category');
  const isFree = form.watch('is_free');
  const genres = form.watch('music_genres') ?? [];
  const minAge = form.watch('min_age');
  const dresscode = form.watch('dresscode');
  const today = startOfDay(new Date());
  const tomorrow = addDays(today, 1);
  const dateChip = sameDay(startsAt, today) ? 'today' : sameDay(startsAt, tomorrow) ? 'tomorrow' : 'other';
  const cover = mediaItems[0];
  const busy = createEvent.isPending || isUploading;
  const toggleRow = (row: 'music' | 'entry' | 'guests') => setOpenRow((cur) => (cur === row ? null : row));
  const setDate = (d: Date) => form.setValue('starts_at', d, { shouldValidate: form.formState.isSubmitted });
  const chip = (on: boolean) => cn('rounded-full border px-3.5 py-2 text-sm font-medium transition-colors',
    on ? 'border-primary bg-primary/15 text-foreground' : 'border-border/60 text-muted-foreground hover:border-primary/50');

  return (
    <AppLayout hideNav>
      <div className="flex flex-col" style={{ minHeight: '100dvh' }}>
        <WizardHeader title={STEP_TITLES[step]} step={step} onBack={goBack} />
        <Form {...form}>
          <form data-testid="event-form" data-step={step} onSubmit={(e) => { e.preventDefault(); if (step < 3) goNext(); else submitWith(true); }} className="flex flex-1 flex-col">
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

            {step === 1 && (
              <div className="flex-1 space-y-5 p-4">
                {firstEventMode && (
                  <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4">
                    <h2 className="text-sm font-semibold text-foreground">Dein erstes Event</h2>
                    <p className="mt-1 text-sm text-muted-foreground">Name, Datum und Location genügen für den Start. Preise, Dresscode und Cover kannst du später jederzeit ergänzen.</p>
                  </div>
                )}
                <FormField control={form.control} name="name" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Event-Name</FormLabel>
                    <FormControl><Input data-testid="event-title-input" placeholder='z. B. „Rooftop Techno Night“' className="h-12 text-base" {...field} /></FormControl>
                    <FormMessage data-testid="event-title-error" />
                  </FormItem>
                )} />

                <FormField control={form.control} name="category" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Kategorie</FormLabel>
                    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" data-testid="event-category-pills">
                      {categories.map((c) => (
                        <button key={c.value} type="button" onClick={() => field.onChange(c.value)} aria-pressed={field.value === c.value}
                          data-testid={`event-category-${c.value}`} className={cn(chip(field.value === c.value), 'shrink-0')}>
                          {c.emoji} {c.label}
                        </button>
                      ))}
                    </div>
                    <FormMessage />
                  </FormItem>
                )} />

                <FormField control={form.control} name="starts_at" render={() => (
                  <FormItem>
                    <FormLabel>Wann?</FormLabel>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className={chip(dateChip === 'today')} onClick={() => setDate(today)} data-testid="event-date-today">Heute</button>
                      <button type="button" className={chip(dateChip === 'tomorrow')} onClick={() => setDate(tomorrow)} data-testid="event-date-tomorrow">Morgen</button>
                      <Popover open={datePickerOpen} onOpenChange={setDatePickerOpen}>
                        <PopoverTrigger asChild>
                          <button type="button" className={cn(chip(dateChip === 'other'), 'flex items-center gap-1.5')} data-testid="event-date-other">
                            <CalendarBlank weight="bold" className="h-4 w-4" />
                            {dateChip === 'other' && startsAt ? format(startsAt, 'EEE, d. MMM', { locale: de }) : 'Datum…'}
                          </button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <Calendar mode="single" selected={startsAt}
                            onSelect={(d) => { if (d) { setDate(d); setDatePickerOpen(false); } }}
                            disabled={(date) => date < today} initialFocus className="pointer-events-auto" />
                        </PopoverContent>
                      </Popover>
                    </div>
                    <FormMessage data-testid="event-date-error" />
                  </FormItem>
                )} />

                <FormField control={form.control} name="starts_at_time" render={({ field }) => (
                  <FormItem className="flex items-center justify-between gap-3 space-y-0 rounded-2xl border border-border/60 bg-card px-4 py-2.5">
                    <FormLabel className="text-sm">Startzeit</FormLabel>
                    <FormControl><Input type="time" className="w-28 text-center" data-testid="event-start-time" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />

                <FormField control={form.control} name="visibility" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Sichtbarkeit</FormLabel>
                    <div className="grid grid-cols-2 gap-1 rounded-2xl bg-muted p-1" role="radiogroup" data-testid="event-visibility-toggle">
                      {([['public', 'Öffentlich', Globe], ['private', 'Privat', Lock]] as const).map(([v, l, Icon]) => (
                        <button key={v} type="button" role="radio" aria-checked={field.value === v} onClick={() => field.onChange(v)} data-testid={`event-visibility-${v}`}
                          className={cn('flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-medium transition-colors',
                            field.value === v ? 'bg-primary/15 text-foreground ring-1 ring-primary' : 'text-muted-foreground')}>
                          <Icon weight={field.value === v ? 'fill' : 'regular'} className="h-4 w-4" />{l}
                        </button>
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground">{field.value === 'public' ? 'Alle sehen dein Event auf der Karte und in Events.' : 'Nur Eingeladene sehen dein Event.'}</p>
                    {category === 'house_party' && <p className="text-xs text-muted-foreground" data-testid="event-house-party-request-hint">🏠 Hausparty: Gäste fragen an – du entscheidest, wer kommt.</p>}
                  </FormItem>
                )} />
              </div>
            )}

            {step === 2 && (
              <div className="flex-1 space-y-4 p-4">
                {ownedVenue && (
                  <button type="button" data-testid="event-my-spot"
                    onClick={() => {
                      form.setValue('location_name', ownedVenue.name, { shouldValidate: true });
                      if (ownedVenue.address) form.setValue('area', ownedVenue.address, { shouldValidate: true });
                      if (ownedVenue.city) form.setValue('city', ownedVenue.city, { shouldValidate: true });
                    }}
                    className={cn('flex w-full items-center gap-3 rounded-2xl border p-4 text-left transition-colors',
                      form.watch('location_name') === ownedVenue.name ? 'border-primary bg-primary/10' : 'border-border/60 bg-card')}>
                    <MapPin weight="fill" className="h-5 w-5 shrink-0 text-primary" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">Mein Spot: {ownedVenue.name}</p>
                      <p className="truncate text-xs text-muted-foreground">{[ownedVenue.address, ownedVenue.city].filter(Boolean).join(', ')}</p>
                    </div>
                    {form.watch('location_name') === ownedVenue.name && <CheckCircle weight="fill" className="h-5 w-5 shrink-0 text-green-500" />}
                  </button>
                )}
                <FormField control={form.control} name="location_name" render={({ field }) => (
                  <FormItem><FormLabel>Location Name</FormLabel><FormControl><Input placeholder={category === 'house_party' ? 'z. B. Hausparty bei Tim' : 'z. B. Proton The Club'} {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={form.control} name="city" render={({ field }) => (
                  <FormItem><FormLabel>Stadt</FormLabel><FormControl><Input placeholder="z. B. Stuttgart" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={form.control} name="area" render={({ field }) => (
                  <FormItem>
                    <FormLabel>{category === 'house_party' ? 'Stadtteil' : 'Adresse / Gebiet'}</FormLabel>
                    <FormControl><Input placeholder={category === 'house_party' ? 'z. B. Stuttgart-West' : 'z. B. Königstraße 12'} {...field} /></FormControl>
                    {category === 'house_party' && (
                      <p className="text-xs text-muted-foreground">Öffentlich sichtbar. Auf der Karte erscheint deine Party nur ungefähr in dieser Gegend.</p>
                    )}
                    <FormMessage />
                  </FormItem>
                )} />
                {category === 'house_party' && (
                  <FormField control={form.control} name="private_address" render={({ field }) => (
                    <FormItem className="rounded-2xl border border-primary/30 bg-primary/5 p-4" data-testid="event-private-address">
                      <FormLabel className="flex items-center gap-1.5"><Lock weight="fill" className="h-4 w-4 text-primary" />Genaue Adresse</FormLabel>
                      <FormControl><Input placeholder="Straße, Hausnummer, ggf. Klingel/Etage" autoComplete="street-address" {...field} value={field.value ?? ''} /></FormControl>
                      <p className="flex items-start gap-1.5 text-xs text-muted-foreground" data-testid="event-house-party-hint">
                        <Info weight="fill" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                        Nur du und Gäste, deren Anfrage du annimmst, sehen die Adresse. Alle anderen sehen nur Stadtteil und Stadt.
                      </p>
                      <FormMessage />
                    </FormItem>
                  )} />
                )}
              </div>
            )}

            {step === 3 && (
              <div className="flex-1 space-y-3 p-4">
                <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-white/10 bg-zinc-950" data-testid="event-cover">
                  {cover ? (
                    <>
                      {cover.type === 'video'
                        ? <video src={cover.previewUrl} className="h-full w-full object-cover" controls playsInline />
                        : <img src={cover.previewUrl} alt="Event-Cover" className="h-full w-full object-cover" />}
                      <div className="absolute bottom-3 right-3 flex gap-2">
                        <button type="button" onClick={removeCover} className="rounded-full bg-black/60 px-3 py-1.5 text-xs font-medium text-white backdrop-blur" data-testid="event-cover-remove">Entfernen</button>
                        <label className="cursor-pointer rounded-full bg-black/60 px-3 py-1.5 text-xs font-medium text-white backdrop-blur">
                          <input type="file" accept="image/*,video/*" className="hidden" onChange={handleCoverSelect} />Cover ändern
                        </label>
                      </div>
                    </>
                  ) : (
                    <label className="flex h-full cursor-pointer flex-col items-center justify-center gap-2 text-zinc-300">
                      <input type="file" accept="image/*,video/*" className="hidden" onChange={handleCoverSelect} data-testid="event-cover-input" />
                      <Camera weight="thin" className="h-8 w-8" />
                      <span className="text-sm font-medium">Cover hinzufügen</span>
                      <span className="text-xs text-zinc-500">optional · Foto oder Video</span>
                    </label>
                  )}
                </div>

                <FormField control={form.control} name="description" render={({ field }) => (
                  <FormItem><FormControl><Textarea aria-label="Beschreibung" placeholder="Beschreibung – was erwartet deine Gäste?" className="min-h-[80px] rounded-xl" {...field} /></FormControl><FormMessage /></FormItem>
                )} />

                <DetailRow testId="row-music" icon={<MusicNote weight="bold" className="h-5 w-5" />} label="Musik & Genres"
                  badge={genres.length ? genres.slice(0, 2).join(', ') + (genres.length > 2 ? ` +${genres.length - 2}` : '') : null}
                  open={openRow === 'music'} onToggle={() => toggleRow('music')}>
                  <FormField control={form.control} name="music_genres" render={({ field }) => {
                    const selected = field.value ?? [];
                    const toggle = (g: string) => field.onChange(selected.includes(g) ? selected.filter((x: string) => x !== g) : [...selected, g]);
                    return (
                      <div className="flex flex-wrap gap-1.5">
                        {GENRE_OPTIONS.map((g) => (
                          <button key={g} type="button" onClick={() => toggle(g)} aria-pressed={selected.includes(g)}
                            className={cn('rounded-full border px-3 py-1 text-xs font-medium transition-all',
                              selected.includes(g) ? 'border-primary bg-primary/15 text-primary' : 'border-border/50 text-muted-foreground hover:border-primary/50')}>
                            {g}
                          </button>
                        ))}
                      </div>
                    );
                  }} />
                </DetailRow>

                <DetailRow testId="row-entry" icon={<CurrencyEur weight="bold" className="h-5 w-5" />} label="Eintritt & Mindestalter"
                  badge={[isFree ? 'Kostenlos' : `${form.watch('entry_price') ?? 0} €`, minAge ? `ab ${minAge}` : null].filter(Boolean).join(' · ')}
                  open={openRow === 'entry'} onToggle={() => toggleRow('entry')}>
                  <FormField control={form.control} name="is_free" render={({ field }) => (
                    <FormItem className="flex flex-row items-center justify-between space-y-0"><FormLabel className="text-sm">Kostenlos</FormLabel><FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl></FormItem>
                  )} />
                  {!isFree && (
                    <FormField control={form.control} name="entry_price" render={({ field }) => (
                      <FormItem><FormLabel>Preis an der Abendkasse (€)</FormLabel><FormControl><Input type="number" inputMode="decimal" {...field} onChange={(e) => field.onChange(parseFloat(e.target.value))} /></FormControl><FormMessage /></FormItem>
                    )} />
                  )}
                  <FormField control={form.control} name="min_age" render={({ field }) => (
                    <FormItem><FormLabel>Mindestalter (optional)</FormLabel><FormControl><Input type="number" inputMode="numeric" placeholder="z. B. 18" value={field.value ?? ''} onChange={(e) => field.onChange(e.target.value === '' ? undefined : parseInt(e.target.value, 10))} /></FormControl><p className="text-[11px] text-muted-foreground">Jüngere Nutzer sehen dein Event nicht.</p><FormMessage /></FormItem>
                  )} />
                </DetailRow>

                <DetailRow testId="row-guests" icon={<Users weight="bold" className="h-5 w-5" />} label="Follower, Dresscode & Ende"
                  badge={[invitedFollowers.length ? `${invitedFollowers.length} eingeladen` : null, dresscode || null].filter(Boolean).join(' · ') || null}
                  open={openRow === 'guests'} onToggle={() => toggleRow('guests')}>
                  <FollowerInviteSelector selectedIds={invitedFollowers} onSelectionChange={setInvitedFollowers} />
                  <FormField control={form.control} name="dresscode" render={({ field }) => (
                    <FormItem><FormLabel className="flex items-center gap-2"><TShirt weight="thin" className="h-4 w-4" /> Dresscode</FormLabel><FormControl><Input placeholder="z. B. All Black, Casual…" {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="ends_at_time" render={({ field }) => (
                    <FormItem className="flex items-center justify-between gap-3 space-y-0"><FormLabel className="text-sm">Ende (optional)</FormLabel><FormControl><Input type="time" className="w-28 text-center" {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                </DetailRow>
              </div>
            )}

            {/* Thumb zone */}
            <div className="sticky bottom-0 z-30 space-y-1 border-t border-border/50 bg-background/90 px-4 pt-3 backdrop-blur-xl pb-[calc(env(safe-area-inset-bottom)+12px)]">
              {step < 3 ? (
                <PrimaryAction type="button" onClick={goNext} data-testid="wizard-next">Weiter <ArrowRight weight="bold" className="ml-2 h-4 w-4" /></PrimaryAction>
              ) : (
                <>
                  <PrimaryAction type="button" data-testid="event-submit-btn" onClick={() => submitWith(true)} disabled={busy}>
                    {isUploading ? 'Lädt…' : 'Event veröffentlichen 🔥'}
                  </PrimaryAction>
                  <Button type="button" variant="ghost" className="w-full text-muted-foreground" disabled={busy} onClick={() => submitWith(false)} data-testid="event-draft-btn">
                    Als Entwurf speichern
                  </Button>
                </>
              )}
            </div>
          </form>
        </Form>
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
