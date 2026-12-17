import { useState, lazy, Suspense, useCallback, useEffect, useRef } from 'react';
import { FilterState } from '@/components/discover/DiscoverFilters';
import { AppLayout } from '@/components/layout/AppLayout';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { MagnifyingGlass, Compass, ArrowsClockwise, Microphone, Camera } from '@phosphor-icons/react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useVoiceSearch } from '@/hooks/useVoiceSearch';
import { setPendingPostMedia } from '@/lib/pendingPostMedia';
import { FeyrnLogo } from '@/components/brand/FeyrnLogo';
import { DiscoverFilters } from '@/components/discover/DiscoverFilters';
import { RoomzSheet } from '@/components/discover/RoomzSheet';
import { useQueryClient } from '@tanstack/react-query';
import { useProfile } from '@/hooks/useProfile';
import { markSessionExploring } from '@/lib/nudgeConfig';
import { useAdSearchSignal } from '@/hooks/useFeedAds';

const StuttgartMap = lazy(() => import('@/components/maps/StuttgartMap').then(m => ({ default: m.StuttgartMap })));

// Normalize free-form city names → canonical keys used in StuttgartMap.cityCenters
const CITY_ALIASES: Record<string, string> = {
  'stuttgart': 'Stuttgart',
  'aalen': 'Aalen',
  'ulm': 'Ulm',
  'frankfurt': 'Frankfurt am Main',
  'frankfurt am main': 'Frankfurt am Main',
  'münchen': 'München',
  'munchen': 'München',
  'munich': 'München',
  'berlin': 'Berlin',
  'hamburg': 'Hamburg',
  'köln': 'Köln',
  'koeln': 'Köln',
  'cologne': 'Köln',
};

export default function Discover() {
  const { data: profile } = useProfile();
  const [searchQuery, setSearchQuery] = useState('');
  const navigate = useNavigate();
  const cameraInput = useRef<HTMLInputElement>(null);
  const voice = useVoiceSearch(
    (text) => setSearchQuery(text),
    (err) => toast.error(
      err === 'denied' ? 'Mikrofon/Spracherkennung nicht erlaubt – du kannst das in den iPhone-Einstellungen bei Feyrn ändern.'
        : err === 'unavailable' ? 'Sprachsuche ist auf diesem Gerät nicht verfügbar.'
        : 'Sprachsuche hat nicht geklappt. Versuch es nochmal.'),
  );
  // Camera button: take a photo or video, then continue in "Beitrag erstellen" with it.
  const onCameraCapture = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPendingPostMedia(file);
    navigate('/create');
  };
  useAdSearchSignal(searchQuery);
  const [selectedCity, setSelectedCity] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [filters, setFilters] = useState<FilterState | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [filterResetKey, setFilterResetKey] = useState(0);
  const userTouchedCity = useRef(false);
  const queryClient = useQueryClient();

  // Self-propelled exploring → suppress activation nudges for this session.
  useEffect(() => {
    markSessionExploring();
  }, []);

  // Auto-center on user's home city once profile loads (unless user already picked one)
  useEffect(() => {
    if (userTouchedCity.current) return;
    if (selectedCity) return;
    const raw = profile?.city?.trim().toLowerCase();
    if (!raw) return;
    const canonical = CITY_ALIASES[raw] || profile?.city;
    if (!canonical) return;
    setSelectedCity(canonical);
  }, [profile?.city, selectedCity]);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await queryClient.invalidateQueries({ queryKey: ['events'] });
    setTimeout(() => setIsRefreshing(false), 500);
  }, [queryClient]);

  return (
    <AppLayout>
      <div className="fixed inset-0 flex flex-col bg-background">
        <header className="z-40 border-b border-border bg-background/95 backdrop-blur-xl" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
          <div className="space-y-3 p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-full glass-pill">
                  <Compass weight="fill" className="h-4 w-4 text-primary" />
                </div>
                <FeyrnLogo size="sm" />
              </div>
              <Button variant="ghost" size="icon" className="h-9 w-9 rounded-full glass-pill" onClick={handleRefresh} disabled={isRefreshing}>
                <ArrowsClockwise weight="thin" className={`h-4 w-4 text-muted-foreground ${isRefreshing ? 'animate-spin' : ''}`} />
              </Button>
            </div>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <MagnifyingGlass weight="thin" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input data-testid="map-search-input" placeholder="Stuttgart | Techno | Heute..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-10 pr-20 glass-pill border-0 h-11 text-foreground placeholder:text-muted-foreground" />
                <div className="absolute right-2 top-1/2 -translate-y-1/2 flex gap-1">
                  {voice.supported && (
                    <Button type="button" variant="ghost" size="icon" aria-label={voice.listening ? 'Sprachsuche beenden' : 'Sprachsuche'}
                      aria-pressed={voice.listening} data-testid="map-voice-search" onClick={() => void voice.toggle()}
                      className={`h-7 w-7 ${voice.listening ? 'animate-pulse rounded-full bg-primary/20' : ''}`}>
                      <Microphone weight={voice.listening ? 'fill' : 'thin'} className={`h-4 w-4 ${voice.listening ? 'text-primary' : 'text-muted-foreground'}`} />
                    </Button>
                  )}
                  <Button type="button" variant="ghost" size="icon" aria-label="Foto oder Video aufnehmen und posten" data-testid="map-camera-post"
                    className="h-7 w-7" onClick={() => cameraInput.current?.click()}>
                    <Camera weight="thin" className="h-4 w-4 text-muted-foreground" />
                  </Button>
                  <input ref={cameraInput} type="file" accept="image/*,video/*" capture="environment" className="hidden" onChange={onCameraCapture} />
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <DiscoverFilters key={filterResetKey} onFiltersChange={(f) => {
                userTouchedCity.current = true;
                setSelectedCity(f.city);
                setFilters(f);
                const catMap: Record<string, string> = { 'Bar': 'bar', 'Club': 'club', 'Café': 'cafe', 'Events': 'event' };
                setSelectedCategory(f.category ? catMap[f.category] || null : null);
              }} />
              <RoomzSheet />
            </div>
          </div>
        </header>
        <div className="relative flex-1 min-h-0 mb-[calc(96px+env(safe-area-inset-bottom))]">
          <Suspense fallback={<Skeleton className="absolute inset-0 rounded-none" />}>
            <div className="absolute inset-0">
              <StuttgartMap selectedCity={selectedCity} selectedCategory={selectedCategory} searchQuery={searchQuery} filters={filters} onResetFilters={() => {
                userTouchedCity.current = true;
                setSearchQuery('');
                setSelectedCity(null);
                setSelectedCategory(null);
                setFilters(null);
                setFilterResetKey(key => key + 1);
              }} />
            </div>
          </Suspense>
        </div>

      </div>
    </AppLayout>
  );
}
