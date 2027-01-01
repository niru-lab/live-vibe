import { useQuery } from '@tanstack/react-query';
import { VibeCheck, type VibeValue } from '@/components/create/VibeCheck';
import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '@/components/layout/AppLayout';
import { useAuth } from '@/contexts/AuthContext';
import { useProfile } from '@/hooks/useProfile';
import { useCreatePost } from '@/hooks/usePosts';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { DetailRow, PrimaryAction, WizardHeader } from '@/components/create/WizardParts';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { MusicSelector, type MusicTrack } from '@/components/create/MusicSelector';
import { VenueEventSelector, type SelectedTag } from '@/components/create/VenueEventSelector';
import { placeFromEvent, placeFromVenue, mediaSizeError, type TagPlace } from '@/lib/postTag';
import { LocationPicker, type PickedLocation } from '@/components/create/LocationPicker';
import { useGuestActivation } from '@/hooks/useGuestActivation';
import { FirstActionShareModal } from '@/components/share/FirstActionShareModal';
import { useAwardSocialCloud } from '@/hooks/useSocialCloud';
import { track } from '@/lib/analytics';
import { useLocationConsent } from '@/hooks/useLocationConsent';
import { takePendingPostMedia } from '@/lib/pendingPostMedia';
import { LocationPromptSheet } from '@/components/location/LocationPromptSheet';
import { readPosition } from '@/lib/geo';
import { Camera, MapPin, Sparkle, Lightning, SpinnerGap, Clock, UserPlus, X, CaretDown, ImageSquare, PencilSimple, MusicNote, ArrowRight, Storefront } from '@phosphor-icons/react';
import { goBack as historyBack } from '@/lib/goBack';

type Step = 1 | 2 | 3;

interface TaggedPerson {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
}


export default function CreatePost() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: profile } = useProfile();
  const { toast } = useToast();
  const createPost = useCreatePost();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  // First-post mode: only a lightweight entry from the guest activation nudge.
  const firstMode = searchParams.get('first') === '1';
  // Contextual entry from an event/venue surface — keeps the real relation.
  const contextEventId = searchParams.get('eventId');
  const contextVenueId = searchParams.get('venueId');
  const awardSocialCloud = useAwardSocialCloud();
  const [showAdvanced, setShowAdvanced] = useState(false);
  const { isEligible: isFirstPostPending } = useGuestActivation();
  // Post-activation share step: opened exactly once, after the first successful publish.
  const [shareOpen, setShareOpen] = useState(false);
  const locationConsent = useLocationConsent();
  const [locationPromptOpen, setLocationPromptOpen] = useState(false);
  const shareFiredRef = useRef(false);
  const simple = firstMode && !showAdvanced;



  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState('');
  const [pickedLocation, setPickedLocation] = useState<PickedLocation | null>(null);
  const [isMomentX, setIsMomentX] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [selectedMusic, setSelectedMusic] = useState<MusicTrack | null>(null);
  const [is24hPost, setIs24hPost] = useState(false);
  const [selectedTag, setSelectedTag] = useState<SelectedTag | null>(null);
  const [locationError, setLocationError] = useState(false);
  // Venue + public coordinates of the tagged venue/event (Moment X can use them instead of a picked location).
  const [tagPlace, setTagPlace] = useState<TagPlace | null>(null);
  const [taggedPerson, setTaggedPerson] = useState<TaggedPerson | null>(null);
  const [personQuery, setPersonQuery] = useState('');
  const [personResults, setPersonResults] = useState<TaggedPerson[]>([]);
  const [personSearchOpen, setPersonSearchOpen] = useState(false);
  const [vibe, setVibe] = useState<VibeValue>({ crowd: null, mood: null, musicFit: null });
  const [postAsVenue, setPostAsVenue] = useState(false);
  // Wizard: 1 = Kamera & Medien, 2 = Modus & Vibe, 3 = Details & Teilen. The first post skips step 2.
  const [step, setStep] = useState<Step>(1);
  const [openRow, setOpenRow] = useState<'location' | 'person' | 'music' | null>(null);
  const { data: myVenue } = useQuery({
    queryKey: ['my-venue-membership', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from('venue_members')
        .select('venue_id, venues(name)')
        .eq('user_id', user!.id)
        .limit(1)
        .maybeSingle();
      if (!data) return null;
      const v = (data as any).venues;
      return { id: data.venue_id as string, name: (Array.isArray(v) ? v[0] : v)?.name as string };
    },
  });

  // Preselect the event/venue relation when the composer is opened from an
  // event or venue surface (?eventId= / ?venueId=). Real relation, no guessing.
  useEffect(() => {
    if (!contextEventId && !contextVenueId) return;
    let cancelled = false;
    (async () => {
      if (contextEventId) {
        const { data } = await supabase
          .from('events')
          .select('id,name,cover_image_url')
          .eq('id', contextEventId)
          .maybeSingle();
        if (data && !cancelled) {
          setSelectedTag({ type: 'event', id: data.id, name: data.name, imageUrl: data.cover_image_url || undefined });
          return;
        }
      }
      if (contextVenueId) {
        const { data } = await supabase
          .from('venues')
          .select('id,name,image_url,category')
          .eq('id', contextVenueId)
          .maybeSingle();
        if (data && !cancelled) {
          setSelectedTag({
            type: 'venue',
            id: data.id,
            name: data.name,
            imageUrl: data.image_url || undefined,
            category: data.category,
          });
        }
      }
    })();
    return () => { cancelled = true; };
  }, [contextEventId, contextVenueId]);

  // Pre-fill event from URL params (e.g. coming from EventDetail RSVP CTA)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const eventId = params.get('event_id');
    const eventName = params.get('event_name');
    if (eventId && eventName) {
      setSelectedTag({ type: 'event', id: eventId, name: decodeURIComponent(eventName) });
    }
  }, []);

  useEffect(() => {
    if (taggedPerson) return;
    const q = personQuery.trim();
    if (q.length < 1) { setPersonResults([]); return; }
    let cancelled = false;
    const t = setTimeout(async () => {
      const { data } = await supabase
        .from('profiles')
        .select('id, username, display_name, avatar_url')
        .or(`username.ilike.%${q}%,display_name.ilike.%${q}%`)
        .neq('id', profile?.id ?? '00000000-0000-0000-0000-000000000000')
        .limit(8);
      if (!cancelled) setPersonResults((data as TaggedPerson[]) || []);
    }, 250);
    return () => { cancelled = true; clearTimeout(t); };
  }, [personQuery, taggedPerson, profile?.id]);

  useEffect(() => {
    if (!selectedTag) { setTagPlace(null); return; }
    let cancelled = false;
    (async () => {
      if (selectedTag.type === 'venue') {
        const { data } = await supabase.from('venues').select('id,latitude,longitude').eq('id', selectedTag.id).maybeSingle();
        if (!cancelled) setTagPlace(data ? placeFromVenue(data) : null);
      } else {
        const { data } = await supabase
          .from('events')
          .select('id,venue_id,latitude,longitude,category,visibility,venue:venues(latitude,longitude)')
          .eq('id', selectedTag.id)
          .maybeSingle();
        if (!cancelled) setTagPlace(data ? placeFromEvent(data as unknown as Parameters<typeof placeFromEvent>[0]) : null);
      }
    })();
    return () => { cancelled = true; };
  }, [selectedTag]);
  const currentTagPlace = selectedTag && tagPlace?.tagId === selectedTag.id ? tagPlace : null;
  useEffect(() => { if (currentTagPlace?.coords) setLocationError(false); }, [currentTagPlace]);

  const acceptFile = useCallback((file: File): boolean => {
    const err = mediaSizeError(file);
    if (err) { toast({ variant: 'destructive', title: 'Datei zu groß', description: err }); return false; }
    return true;
  }, [toast]);

  // Photo/video captured with the camera button in Discover.
  useEffect(() => {
    const file = takePendingPostMedia();
    if (file && acceptFile(file)) { setSelectedFile(file); setPreviewUrl(URL.createObjectURL(file)); setStep(firstMode ? 3 : 2); }
  }, [firstMode, acceptFile]);

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file && acceptFile(file)) { setSelectedFile(file); const url = URL.createObjectURL(file); setPreviewUrl(url); setStep(simple ? 3 : 2); }
  };

  const clearMedia = () => { setSelectedFile(null); setPreviewUrl(null); };
  const nextFromMedia = () => setStep(simple ? 3 : 2);
  const goBack = () => {
    if (step === 3) { setStep(simple ? 1 : 2); return; }
    if (step === 2) { setStep(1); return; }
    historyBack(navigate, '/');
  };

  // A Moment-X without location must show the error inside the (opened) location row.
  useEffect(() => {
    if (locationError) { setStep(3); setOpenRow('location'); }
  }, [locationError]);

  // Location off + photo/video → explain "Vor Ort" first. Posting without location always works.
  const handleSubmit = () => {
    if (!user || !profile) { navigate('/auth'); return; }
    if (!validatePost()) return;
    if (selectedFile && !locationConsent.enabled && !locationConsent.isLoading) {
      setLocationPromptOpen(true);
      return;
    }
    submitPost(locationConsent.enabled);
  };

  const acceptLocationPrompt = async () => {
    setLocationPromptOpen(false);
    const on = await locationConsent.enable('post_hint');
    submitPost(on);
  };

  const declineLocationPrompt = () => {
    setLocationPromptOpen(false);
    submitPost(false);
  };

  const validatePost = (): boolean => {
    // Moment X needs a place on the map: a picked location, or a tagged venue/public event with coordinates
    if (isMomentX && !pickedLocation && !currentTagPlace?.coords) {
      setLocationError(true);
      toast({ variant: 'destructive', title: 'Location fehlt', description: selectedTag ? 'Für diesen Spot ist kein öffentlicher Ort hinterlegt – wähl bitte eine Location.' : 'Für Moment X musst du eine Location wählen.' });
      return false;
    }
    setLocationError(false);

    if (!selectedFile && !caption.trim()) {
      toast({ variant: 'destructive', title: 'Leerer Post', description: 'Bitte füge ein Foto/Video hinzu oder schreibe etwas.' });
      return false;
    }
    return true;
  };

  const submitPost = async (withLocation: boolean) => {
    if (!user || !profile) { navigate('/auth'); return; }
    if (!validatePost()) return;
    setIsUploading(true);
    try {
      let publicUrl = '';
      let mediaType: 'image' | 'video' = 'image';
      if (selectedFile) {
        const fileExt = selectedFile.name.split('.').pop();
        const fileName = `${user.id}/${Date.now()}.${fileExt}`;
        const { error: uploadError } = await supabase.storage.from('post-media').upload(fileName, selectedFile);
        if (uploadError) throw uploadError;
        publicUrl = supabase.storage.from('post-media').getPublicUrl(fileName).data.publicUrl;
        mediaType = selectedFile.type.startsWith('video') ? 'video' : 'image';
      }
      const shouldExpire = is24hPost || selectedTag !== null || isMomentX;
      const expiresAt = shouldExpire ? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() : null;

      // Event tags link the event's venue too (venue profile feed, "Vor Ort" check, venue Social-Cloud points).
      const linkedVenueId = pickedLocation?.venue_id || (selectedTag?.type === 'venue' ? selectedTag.id : null) || currentTagPlace?.venueId || null;
      const tagCoords = !pickedLocation && isMomentX ? currentTagPlace?.coords ?? null : null;
      const linkedEventId = selectedTag?.type === 'event' ? selectedTag.id : null;

      const created = await createPost.mutateAsync({
        media_url: publicUrl,
        media_type: mediaType,
        caption: caption || null,
        location_name: pickedLocation?.name || location || (tagCoords ? selectedTag?.name : null) || null,
        latitude: pickedLocation?.latitude ?? tagCoords?.lat ?? null,
        longitude: pickedLocation?.longitude ?? tagCoords?.lng ?? null,
        is_moment_x: isMomentX,
        music_url: selectedMusic?.url || null,
        music_title: selectedMusic?.title || null,
        music_artist: selectedMusic?.artist || null,
        expires_at: expiresAt,
        venue_id: linkedVenueId,
        event_id: linkedEventId,
        location_id: taggedPerson?.id ?? null,
        crowd_level: vibe.crowd,
        mood: vibe.mood,
        music_fit: vibe.musicFit,
        posted_as_venue_id: postAsVenue && myVenue ? myVenue.id : null,
      });

      // "Vor Ort": only with location on; server checks distance (≤ 200 m) to the tagged venue.
      if (withLocation && linkedVenueId && created?.id) {
        readPosition().then((pos) => {
          if (!pos) return;
          supabase
            .rpc('verify_post_location', { _post_id: created.id, _lat: pos.lat, _lng: pos.lng })
            .then(({ data }) => { if (data) queryClient.invalidateQueries({ queryKey: ['posts'] }); });
        });
      }

      // Social Cloud: rewarded once per event/venue (server-side idempotent).
      if (linkedEventId) {
        track('event_linked_post_created', { eventId: linkedEventId, venueId: linkedVenueId ?? undefined });
        track('social_cloud_nudge_completed', { eventId: linkedEventId });
        awardSocialCloud.mutate({ action: 'event_linked_post', refType: 'event', refId: linkedEventId, silent: true });
      } else if (linkedVenueId) {
        awardSocialCloud.mutate({ action: 'venue_linked_post', refType: 'venue', refId: linkedVenueId, silent: true });
      }
      const wasFirstPost = isFirstPostPending;
      // Close all detail rows: unmounts the music selector, which stops a running preview
      // (the first-post share sheet keeps this page open – bug 01.01.2027).
      setOpenRow(null);

      queryClient.invalidateQueries({ queryKey: ['guest-activation'] });
      toast({ title: 'Gepostet! 🎉', description: 'Dein Beitrag wurde erfolgreich geteilt.' });
      if (wasFirstPost && !shareFiredRef.current) {
        shareFiredRef.current = true;
        setShareOpen(true);
        return;
      }
      navigate('/feed');
    } catch (error: any) { console.error('Upload error:', error); toast({ variant: 'destructive', title: 'Fehler beim Upload', description: error.message || 'Bitte versuche es erneut.' }); }
    finally { setIsUploading(false); }
  };

  const stepTitle = step === 1 ? 'Neuer Post' : step === 2 ? 'Modus & Vibe' : 'Teilen';
  const isVideo = selectedFile?.type.startsWith('video') ?? false;
  const locationBadge = pickedLocation?.name || selectedTag?.name || location.trim() || null;
  const toggleRow = (row: 'location' | 'person' | 'music') => setOpenRow((cur) => (cur === row ? null : row));

  return (
    <AppLayout hideNav>
      <div className="flex flex-col" style={{ minHeight: '100dvh' }}>
      <WizardHeader title={stepTitle} step={step} onBack={goBack} />

      <div data-testid={isMomentX ? 'moment-x-composer' : 'post-composer'} data-step={step} className="flex flex-1 flex-col">
        {step === 1 && (
          <div className="flex flex-1 flex-col p-4">
            {firstMode && (
              <div className="mb-4 rounded-2xl border border-primary/30 bg-primary/5 p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-foreground"><Sparkle weight="fill" className="h-4 w-4 text-primary" />Dein erster Post</div>
                <p className="mt-1 text-sm text-muted-foreground">Foto wählen, kurz beschreiben, teilen. Mehr brauchst du nicht.</p>
              </div>
            )}
            <div className="relative mx-auto aspect-[4/5] max-h-[58vh] w-full overflow-hidden rounded-3xl border border-white/10 bg-zinc-950">
              {previewUrl ? (
                <>
                  {isVideo ? <video src={previewUrl} className="h-full w-full object-cover" controls playsInline /> : <img src={previewUrl} alt="Vorschau" className="h-full w-full object-cover" />}
                  <button type="button" data-testid="media-change" onClick={clearMedia} className="absolute bottom-3 right-3 rounded-full bg-black/60 px-4 py-1.5 text-sm font-medium text-white backdrop-blur">Ändern</button>
                </>
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-5 px-6 text-center">
                  <p className="text-sm text-zinc-400">Halt den Moment fest – Foto oder Video.</p>
                  <div className="flex items-center gap-6">
                    <label className="flex cursor-pointer flex-col items-center gap-2" data-testid="media-camera">
                      <input type="file" accept="image/*,video/*" capture="environment" className="hidden" onChange={handleFileSelect} />
                      <span className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-white/80 p-1">
                        <span className="flex h-full w-full items-center justify-center rounded-full" style={{ background: 'var(--color-accent-gradient)' }}><Camera weight="fill" className="h-7 w-7 text-white" /></span>
                      </span>
                      <span className="text-sm font-medium text-white">Foto aufnehmen</span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm font-medium text-white" data-testid="media-gallery">
                      <input type="file" accept="image/*,video/*" className="hidden" onChange={handleFileSelect} />
                      <ImageSquare weight="bold" className="h-4 w-4" />Galerie
                    </label>
                  </div>
                </div>
              )}
            </div>
            <div className="mt-auto space-y-2 pt-4" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}>
              <PrimaryAction data-testid="wizard-next" onClick={nextFromMedia} disabled={!selectedFile}>Weiter <ArrowRight weight="bold" className="ml-2 h-4 w-4" /></PrimaryAction>
              {!selectedFile && (
                <button type="button" data-testid="text-only" onClick={nextFromMedia} className="flex w-full items-center justify-center gap-1.5 py-2 text-sm text-muted-foreground">
                  <PencilSimple weight="bold" className="h-4 w-4" />Nur Text posten
                </button>
              )}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="flex flex-1 flex-col p-4">
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col justify-between gap-3 rounded-2xl border border-border/60 bg-card p-4">
                  <div><Lightning weight="fill" className="h-5 w-5 text-primary" /><h3 className="mt-2 font-semibold text-foreground">Moment-X</h3><p className="text-xs text-muted-foreground">Der beste Moment des Abends</p></div>
                  <Switch data-testid="moment-x-toggle" className="self-end" checked={isMomentX} onCheckedChange={(v) => { setIsMomentX(v); if (!v) setLocationError(false); }} />
                </div>
                <div className="flex flex-col justify-between gap-3 rounded-2xl border border-border/60 bg-card p-4">
                  <div><Clock weight="fill" className="h-5 w-5 text-primary" /><h3 className="mt-2 font-semibold text-foreground">Nur 24 Stunden</h3><p className="text-xs text-muted-foreground">Löscht sich automatisch</p></div>
                  <Switch data-testid="post-24h-toggle" className="self-end" checked={is24hPost} onCheckedChange={setIs24hPost} />
                </div>
              </div>
              {isMomentX && <p className="px-1 text-xs text-muted-foreground">Für Moment-X wählst du im nächsten Schritt eine Location oder markierst einen Club/eine Bar.</p>}
              {myVenue && (
                <div className="flex items-center justify-between rounded-2xl border border-border/60 bg-card p-4">
                  <Label htmlFor="as-venue" className="flex items-center gap-2 text-sm"><Storefront weight="fill" className="h-4 w-4 text-primary" />Als {myVenue.name} posten</Label>
                  <Switch id="as-venue" checked={postAsVenue} onCheckedChange={setPostAsVenue} />
                </div>
              )}
              <VibeCheck value={vibe} onChange={setVibe} />
            </div>
            <div className="mt-auto space-y-1 pt-4" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}>
              <PrimaryAction data-testid="wizard-next" onClick={() => setStep(3)}>Weiter <ArrowRight weight="bold" className="ml-2 h-4 w-4" /></PrimaryAction>
              <button type="button" data-testid="wizard-skip" onClick={() => setStep(3)} className="w-full py-2 text-sm text-muted-foreground">Überspringen</button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="flex flex-1 flex-col">
            <div className="flex-1 space-y-3 p-4">
              <div className="flex gap-3">
                {previewUrl && (
                  <button type="button" data-testid="preview-thumb" aria-label="Foto oder Video ändern" onClick={() => setStep(1)} className="h-[88px] w-[88px] shrink-0 overflow-hidden rounded-xl bg-zinc-950">
                    {isVideo ? <video src={previewUrl} className="h-full w-full object-cover" muted playsInline /> : <img src={previewUrl} alt="Vorschau" className="h-full w-full object-cover" />}
                  </button>
                )}
                <Textarea data-testid="post-text-input" id="caption" aria-label="Beschreibung" placeholder="Was geht gerade ab? 🎉" value={caption} onChange={(e) => setCaption(e.target.value)} className="min-h-[88px] flex-1 rounded-xl" />
              </div>

              <DetailRow testId="row-location" icon={<MapPin weight="bold" className="h-5 w-5" />} label={`Venue, Event oder Ort${isMomentX ? ' *' : ''}`} badge={locationBadge} open={openRow === 'location'} onToggle={() => toggleRow('location')}>
                <VenueEventSelector selectedTag={selectedTag} onSelect={setSelectedTag} />
                {selectedTag && <p className="text-xs text-muted-foreground">⏱️ Post erscheint 24h im Feed von {selectedTag.name}</p>}
                <LocationPicker selected={pickedLocation} onSelect={(l) => { setPickedLocation(l); if (l) setLocationError(false); }} />
                {locationError && <p data-testid="location-error" className="text-xs text-destructive">Für Moment X ist eine Location erforderlich.</p>}
                {!simple && (
                  <div className="relative">
                    <MapPin weight="thin" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input id="location" placeholder="Oder freier Text…" value={location} onChange={(e) => setLocation(e.target.value)} className="pl-10" />
                  </div>
                )}
              </DetailRow>

              {!simple && (
                <DetailRow testId="row-person" icon={<UserPlus weight="bold" className="h-5 w-5" />} label="Person markieren" badge={taggedPerson ? `@${taggedPerson.username}` : null} open={openRow === 'person'} onToggle={() => toggleRow('person')}>
                  {taggedPerson ? (
                    <div data-testid="tagged-person" className="flex items-center gap-3 rounded-xl border border-border bg-muted/40 px-3 py-2">
                      <Avatar className="h-8 w-8">
                        <AvatarImage src={taggedPerson.avatar_url || ''} className="object-cover" />
                        <AvatarFallback className="text-xs">{taggedPerson.display_name?.charAt(0).toUpperCase() || '?'}</AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium truncate">{taggedPerson.display_name}</div>
                        <div className="text-[11px] text-muted-foreground truncate">@{taggedPerson.username}</div>
                      </div>
                      <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => { setTaggedPerson(null); setPersonQuery(''); }} aria-label="Markierung entfernen">
                        <X weight="bold" className="h-4 w-4" />
                      </Button>
                    </div>
                  ) : (
                    <div className="relative">
                      <Input
                        data-testid="tag-person-input"
                        placeholder="Person suchen (@username oder Name)…"
                        value={personQuery}
                        onChange={(e) => { setPersonQuery(e.target.value); setPersonSearchOpen(true); }}
                        onFocus={() => setPersonSearchOpen(true)}
                      />
                      {personSearchOpen && personResults.length > 0 && (
                        <ul className="absolute z-30 left-0 right-0 mt-1 max-h-60 overflow-y-auto rounded-xl border border-border bg-card shadow-lg">
                          {personResults.map((p) => (
                            <li
                              key={p.id}
                              data-testid="tag-person-result"
                              className="flex items-center gap-3 px-3 py-2 hover:bg-accent/50 cursor-pointer"
                              onClick={() => { setTaggedPerson(p); setPersonQuery(''); setPersonResults([]); setPersonSearchOpen(false); }}
                            >
                              <Avatar className="h-7 w-7">
                                <AvatarImage src={p.avatar_url || ''} className="object-cover" />
                                <AvatarFallback className="text-[10px]">{p.display_name?.charAt(0).toUpperCase() || '?'}</AvatarFallback>
                              </Avatar>
                              <div className="flex-1 min-w-0">
                                <div className="text-sm truncate">{p.display_name}</div>
                                <div className="text-[11px] text-muted-foreground truncate">@{p.username}</div>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                  {taggedPerson && <p className="text-xs text-muted-foreground">🏷️ @{taggedPerson.username} sieht diesen Post in seinen Markierungen.</p>}
                </DetailRow>
              )}

              {!simple && (
                <DetailRow testId="row-music" icon={<MusicNote weight="bold" className="h-5 w-5" />} label="Musik hinzufügen" badge={selectedMusic?.title ?? null} open={openRow === 'music'} onToggle={() => toggleRow('music')}>
                  <MusicSelector selectedTrack={selectedMusic} onSelect={setSelectedMusic} />
                </DetailRow>
              )}

              {simple && (
                <Button variant="ghost" data-testid="more-options" className="w-full gap-2 text-muted-foreground" onClick={() => { setShowAdvanced(true); setStep(2); }}>
                  <CaretDown weight="thin" className="h-4 w-4" />Mehr Optionen
                </Button>
              )}
            </div>
            <div className="sticky bottom-0 z-30 border-t border-border/50 bg-background/90 px-4 pt-3 backdrop-blur-xl pb-[calc(env(safe-area-inset-bottom)+12px)]">
              <PrimaryAction data-testid="post-submit-btn" onClick={handleSubmit} disabled={isUploading}>
                {isUploading ? (<><SpinnerGap weight="bold" className="mr-2 h-5 w-5 animate-spin" />Lädt...</>) : firstMode ? 'Ersten Post teilen' : 'Teilen'}
              </PrimaryAction>
            </div>
          </div>
        )}
      </div>
      </div>

      <LocationPromptSheet
        open={locationPromptOpen}
        variant="post"
        busy={locationConsent.saving}
        onAccept={acceptLocationPrompt}
        onDecline={declineLocationPrompt}
      />

      <FirstActionShareModal
        open={shareOpen}
        role="guest"
        profileId={profile?.id}
        onClose={() => { setShareOpen(false); navigate('/feed'); }}
      />
    </AppLayout>
  );
}
