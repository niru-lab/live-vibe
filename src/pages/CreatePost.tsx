import { useQuery } from '@tanstack/react-query';
import { VibeCheck, type VibeValue } from '@/components/create/VibeCheck';
import { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '@/components/layout/AppLayout';
import { useAuth } from '@/contexts/AuthContext';
import { useProfile } from '@/hooks/useProfile';
import { useCreatePost } from '@/hooks/usePosts';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { MusicSelector, type MusicTrack } from '@/components/create/MusicSelector';
import { VenueEventSelector, type SelectedTag } from '@/components/create/VenueEventSelector';
import { LocationPicker, type PickedLocation } from '@/components/create/LocationPicker';
import { useGuestActivation } from '@/hooks/useGuestActivation';
import { FirstActionShareModal } from '@/components/share/FirstActionShareModal';
import { useAwardSocialCloud } from '@/hooks/useSocialCloud';
import { track } from '@/lib/analytics';
import { useLocationConsent } from '@/hooks/useLocationConsent';
import { takePendingPostMedia } from '@/lib/pendingPostMedia';
import { LocationPromptSheet } from '@/components/location/LocationPromptSheet';
import { readPosition } from '@/lib/geo';
import { ArrowLeft, Camera, VideoCamera, MapPin, Sparkle, Lightning, SpinnerGap, Clock, Tag, InstagramLogo, UserPlus, X, CaretDown } from '@phosphor-icons/react';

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
  const [shareToInstagram, setShareToInstagram] = useState(false);
  const [locationError, setLocationError] = useState(false);
  const [taggedPerson, setTaggedPerson] = useState<TaggedPerson | null>(null);
  const [personQuery, setPersonQuery] = useState('');
  const [personResults, setPersonResults] = useState<TaggedPerson[]>([]);
  const [personSearchOpen, setPersonSearchOpen] = useState(false);
  const [vibe, setVibe] = useState<VibeValue>({ crowd: null, mood: null, musicFit: null });
  const [postAsVenue, setPostAsVenue] = useState(false);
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

  // Photo/video captured with the camera button in Discover.
  useEffect(() => {
    const file = takePendingPostMedia();
    if (file) { setSelectedFile(file); setPreviewUrl(URL.createObjectURL(file)); }
  }, []);

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) { setSelectedFile(file); const url = URL.createObjectURL(file); setPreviewUrl(url); }
  };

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
    // Moment X requires a location
    if (isMomentX && !pickedLocation) {
      setLocationError(true);
      toast({ variant: 'destructive', title: 'Location fehlt', description: 'Für Moment X musst du eine Location wählen.' });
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

      const linkedVenueId = pickedLocation?.venue_id || (selectedTag?.type === 'venue' ? selectedTag.id : null);
      const linkedEventId = selectedTag?.type === 'event' ? selectedTag.id : null;

      const created = await createPost.mutateAsync({
        media_url: publicUrl,
        media_type: mediaType,
        caption: caption || null,
        location_name: pickedLocation?.name || location || null,
        latitude: pickedLocation?.latitude ?? null,
        longitude: pickedLocation?.longitude ?? null,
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

      queryClient.invalidateQueries({ queryKey: ['guest-activation'] });
      toast({ title: 'Gepostet! 🎉', description: 'Dein Beitrag wurde erfolgreich geteilt.' });
      if (wasFirstPost && !shareFiredRef.current) {
        shareFiredRef.current = true;
        setShareOpen(true);
        return;
      }
      navigate('/');
    } catch (error: any) { console.error('Upload error:', error); toast({ variant: 'destructive', title: 'Fehler beim Upload', description: error.message || 'Bitte versuche es erneut.' }); }
    finally { setIsUploading(false); }
  };

  return (
    <AppLayout hideNav>
      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-border/50 bg-background/80 p-4 backdrop-blur-xl" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 16px)' }}>
        <div className="flex items-center gap-4"><Button variant="ghost" size="icon" onClick={() => window.history.length > 1 ? navigate(-1) : navigate('/')}><ArrowLeft weight="thin" className="h-5 w-5" /></Button><h1 className="font-display text-xl font-bold">Neuer Post</h1></div>
        <Button data-testid="post-submit-btn" onClick={handleSubmit} className="bg-gradient-to-r from-primary to-accent" disabled={isUploading}>
          {isUploading ? (<><SpinnerGap weight="thin" className="mr-2 h-4 w-4 animate-spin" />Lädt...</>) : 'Teilen'}
        </Button>
      </header>
      <div data-testid={isMomentX ? 'moment-x-composer' : 'post-composer'} className="p-4 space-y-6">
        {firstMode && (
          <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Sparkle weight="fill" className="h-4 w-4 text-primary" />Dein erster Post
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Foto wählen, kurz beschreiben, teilen. Mehr brauchst du nicht.
            </p>
          </div>
        )}
        <VibeCheck value={vibe} onChange={setVibe} />
        {myVenue && (
          <div className="flex items-center justify-between rounded-xl border border-border/50 bg-card p-3">
            <Label htmlFor="as-venue" className="text-sm">Als {myVenue.name} posten</Label>
            <Switch id="as-venue" checked={postAsVenue} onCheckedChange={setPostAsVenue} />
          </div>
        )}
        {!simple && (<>
        <div className="flex items-center justify-between rounded-2xl border border-primary/30 bg-primary/5 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-accent"><Lightning weight="fill" className="h-5 w-5 text-primary-foreground" /></div>
            <div><h3 className="font-semibold text-foreground">Moment-X</h3><p className="text-sm text-muted-foreground">Der beste Moment des Abends</p></div>
          </div>
          <Switch data-testid="moment-x-toggle" checked={isMomentX} onCheckedChange={(v) => { setIsMomentX(v); if (!v) setLocationError(false); }} />
        </div>
        <div className="flex items-center justify-between rounded-2xl border border-accent/30 bg-accent/5 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-accent to-orange-500"><Clock weight="fill" className="h-5 w-5 text-white" /></div>
            <div><h3 className="font-semibold text-foreground">Nur 24 Stunden</h3><p className="text-sm text-muted-foreground">Post löscht sich automatisch</p></div>
          </div>
          <Switch checked={is24hPost} onCheckedChange={setIs24hPost} />
        </div>

        {/* Instagram Share Toggle */}
        <div className="flex items-center justify-between rounded-2xl border border-pink-500/30 bg-pink-500/5 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-pink-500 via-purple-500 to-orange-400">
              <InstagramLogo weight="fill" className="h-5 w-5 text-white" />
            </div>
            <div>
              <h3 className="font-semibold text-foreground">Auf Instagram teilen</h3>
              <p className="text-sm text-muted-foreground">Auch als Instagram Story posten</p>
            </div>
          </div>
          <Switch checked={shareToInstagram} onCheckedChange={setShareToInstagram} />
        </div>
        {shareToInstagram && (
          <div className="rounded-xl border border-yellow-500/30 bg-yellow-500/5 p-3">
            <p className="text-xs text-yellow-200/80">
              ⚠️ Instagram-Integration wird noch eingerichtet. Dein Post wird vorerst nur auf feyrn veröffentlicht.
            </p>
          </div>
        )}
        </>)}
        <div className="space-y-3">
          <Label>Foto oder Video</Label>
          {previewUrl ? (
            <div className="relative aspect-square overflow-hidden rounded-2xl bg-muted">
              {selectedFile?.type.startsWith('video') ? <video src={previewUrl} className="h-full w-full object-cover" controls /> : <img src={previewUrl} alt="Preview" className="h-full w-full object-cover" />}
              <Button variant="secondary" size="sm" className="absolute bottom-3 right-3" onClick={() => { setSelectedFile(null); setPreviewUrl(null); }}>Ändern</Button>
            </div>
          ) : (
            <label className="flex aspect-square cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-border/50 bg-muted/50 transition-colors hover:border-primary/50 hover:bg-muted">
              <input type="file" accept="image/*,video/*" className="hidden" onChange={handleFileSelect} />
              <div className="flex flex-col items-center gap-3 text-muted-foreground">
                <div className="flex gap-2">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10"><Camera weight="thin" className="h-6 w-6 text-primary" /></div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-accent/10"><VideoCamera weight="thin" className="h-6 w-6 text-accent" /></div>
                </div>
                <div className="text-center"><p className="font-medium text-foreground">Foto oder Video auswählen</p><p className="text-sm">Tippe zum Hochladen</p></div>
              </div>
            </label>
          )}
        </div>
        {!simple && (<>
        <div className="space-y-2"><Label>Musik</Label><MusicSelector selectedTrack={selectedMusic} onSelect={setSelectedMusic} /></div>
        <div className="space-y-2">
          <div className="flex items-center gap-2"><Tag weight="thin" className="h-4 w-4 text-primary" /><Label>Venue oder Event markieren</Label></div>
          <VenueEventSelector selectedTag={selectedTag} onSelect={setSelectedTag} />
          {selectedTag && <p className="text-xs text-muted-foreground">⏱️ Post erscheint 24h im Feed von {selectedTag.name}</p>}
        </div>
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <UserPlus weight="thin" className="h-4 w-4 text-primary" />
            <Label>Person markieren</Label>
          </div>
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
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => { setTaggedPerson(null); setPersonQuery(''); }}
                aria-label="Markierung entfernen"
              >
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
                      onClick={() => {
                        setTaggedPerson(p);
                        setPersonQuery('');
                        setPersonResults([]);
                        setPersonSearchOpen(false);
                      }}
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
          {taggedPerson && (
            <p className="text-xs text-muted-foreground">
              🏷️ @{taggedPerson.username} sieht diesen Post in seinen Markierungen.
            </p>
          )}
        </div>
        </>)}
        <div className="space-y-2">
          <Label htmlFor="caption">Beschreibung</Label>
          <Textarea data-testid="post-text-input" id="caption" placeholder="Was geht gerade ab? 🎉" value={caption} onChange={(e) => setCaption(e.target.value)} className="min-h-[100px]" />
        </div>
        <div className="space-y-2">
          <Label>Location {isMomentX && <span className="text-primary">*</span>}</Label>
          <LocationPicker selected={pickedLocation} onSelect={(l) => { setPickedLocation(l); if (l) setLocationError(false); }} />
          {locationError && (
            <p data-testid="location-error" className="text-xs text-destructive">
              Für Moment X ist eine Location erforderlich.
            </p>
          )}
          {!simple && (
            <div className="relative">
              <MapPin weight="thin" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input id="location" placeholder="Oder freier Text…" value={location} onChange={(e) => setLocation(e.target.value)} className="pl-10" />
            </div>
          )}
        </div>
        {firstMode && (
          <div className="space-y-3 pb-4">
            <Button
              data-testid="post-submit-btn-primary"
              onClick={handleSubmit}
              disabled={isUploading}
              className="h-12 w-full bg-gradient-to-r from-primary to-accent text-base font-semibold"
            >
              {isUploading ? (<><SpinnerGap weight="thin" className="mr-2 h-5 w-5 animate-spin" />Lädt...</>) : 'Ersten Post teilen'}
            </Button>
            {simple && (
              <Button variant="ghost" className="w-full gap-2 text-muted-foreground" onClick={() => setShowAdvanced(true)}>
                <CaretDown weight="thin" className="h-4 w-4" />Mehr Optionen
              </Button>
            )}
          </div>
        )}
        {!simple && (
          <div className="rounded-xl bg-muted/50 p-4">
            <div className="flex items-center gap-2 text-sm font-medium text-foreground"><Sparkle weight="thin" className="h-4 w-4 text-primary" />Tipps für mehr Reichweite</div>
            <ul className="mt-2 space-y-1 text-sm text-muted-foreground"><li>• Poste im besten Moment der Party</li><li>• Nutze Moment-X für maximale Sichtbarkeit</li><li>• Tagge die Location für Club-Integration</li></ul>
          </div>
        )}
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
        onClose={() => { setShareOpen(false); navigate('/'); }}
      />
    </AppLayout>
  );
}
