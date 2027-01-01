import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import Map, { Marker, Popup, Source, Layer, NavigationControl } from 'react-map-gl/mapbox';
import { MapEventRsvp } from '@/components/maps/MapEventRsvp';
import type { FilterState } from '@/components/discover/DiscoverFilters';
import { matchesEventFilters, filterVenues, filterPosts, hasContentFilters, VENUE_CATEGORY_MAP } from '@/lib/discoverFilters';
import { VenueSheet, type SheetVenue } from '@/components/maps/VenueSheet';
import { track } from '@/lib/analytics';

import type { MapRef } from 'react-map-gl/mapbox';
import 'mapbox-gl/dist/mapbox-gl.css';
import { Link } from 'react-router-dom';
import { useEvents, useVenues } from '@/hooks/useEvents';
import { useProfile } from '@/hooks/useProfile';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Calendar, MapPin, Users, Image } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import { getEventStatus } from '@/lib/utils';

import { MAPBOX_TOKEN } from '@/lib/mapbox';
import { EventSocialContext } from '@/components/events/EventSocialContext';
import { approximateDistanceKm, isInMapArea, type MapArea } from '@/lib/mapArea';
import { useEventHeat } from '@/hooks/useEventHeat';
import { heatMarkerSize, heatPhase, heatScore } from '@/lib/eventHeat';
import { isTextOnlyPost } from '@/lib/postMedia';
import { TextPostTile } from '@/components/feed/TextPostTile';

// feyrn dark map style
const MAP_STYLE = 'mapbox://styles/mapbox/dark-v11';

// Stuttgart area coordinates for events without exact lat/lng
const stuttgartAreas: Record<string, [number, number]> = {
  'stuttgart': [48.7758, 9.1829],
  'mitte': [48.7758, 9.1829],
  'stuttgart mitte': [48.7758, 9.1829],
  'west': [48.7720, 9.1550],
  'stuttgart west': [48.7720, 9.1550],
  'ost': [48.7850, 9.2100],
  'stuttgart ost': [48.7850, 9.2100],
  'süd': [48.7550, 9.1750],
  'stuttgart süd': [48.7550, 9.1750],
  'nord': [48.8050, 9.1800],
  'stuttgart nord': [48.8050, 9.1800],
  'bad cannstatt': [48.8060, 9.2150],
  'cannstatt': [48.8060, 9.2150],
  'vaihingen': [48.7300, 9.1050],
  'degerloch': [48.7450, 9.1700],
  'feuerbach': [48.8100, 9.1550],
  'zuffenhausen': [48.8350, 9.1700],
  'untertürkheim': [48.7750, 9.2450],
  'heslach': [48.7580, 9.1650],
  'killesberg': [48.8000, 9.1680],
  'botnang': [48.7850, 9.1380],
  'weilimdorf': [48.8150, 9.1100],
  'möhringen': [48.7250, 9.1500],
  'sillenbuch': [48.7450, 9.2150],
  'plieningen': [48.7100, 9.2050],
  'stammheim': [48.8400, 9.1500],
  'mühlhausen': [48.8350, 9.2100],
  'wangen': [48.7700, 9.2350],
  'hedelfingen': [48.7650, 9.2500],
  'obertürkheim': [48.7600, 9.2550],
  'rotenberg': [48.7850, 9.2450],
  'aalen': [48.8375, 10.0933],
  'wasseralfingen': [48.8580, 10.0760],
  'frankfurt': [50.1109, 8.6821],
  'frankfurt am main': [50.1109, 8.6821],
  'sachsenhausen': [50.1000, 8.6850],
  'bornheim': [50.1200, 8.7100],
  'bockenheim': [50.1200, 8.6350],
  'nordend': [50.1250, 8.6900],
  'westend': [50.1200, 8.6600],
  'bahnhofsviertel': [50.1070, 8.6650],
  'altstadt': [50.1109, 8.6821],
  'berlin': [52.5200, 13.4050],
  'hamburg': [53.5511, 9.9937],
  'münchen': [48.1351, 11.5820],
  'köln': [50.9375, 6.9603],
};

type CityCoords = Record<string, [number, number]>;

/** Centre of a city: known map centres, then the Feyrn `cities` table (any active city). Case-insensitive. */
const cityCenterFor = (city: string | null | undefined, extra?: CityCoords): [number, number] | null => {
  const key = (city ?? '').toLowerCase().trim();
  if (!key) return null;
  const known = Object.entries(cityCenters).find(([name]) => name.toLowerCase() === key || name.toLowerCase().startsWith(`${key} `));
  if (known) return known[1].center;
  if (extra?.[key]) return extra[key];
  if (stuttgartAreas[key]) return stuttgartAreas[key];
  return null;
};

const getEventCoordinates = (city: string, area: string, extra?: CityCoords): [number, number] | null => {
  const areaLower = area?.toLowerCase().trim() || '';
  const cityLower = city?.toLowerCase().trim() || '';
  if (stuttgartAreas[areaLower]) return stuttgartAreas[areaLower];
  const withCity = `${cityLower} ${areaLower}`;
  if (stuttgartAreas[withCity]) return stuttgartAreas[withCity];
  if (stuttgartAreas[cityLower]) return stuttgartAreas[cityLower];
  if (cityLower.includes('stuttgart')) return stuttgartAreas['stuttgart'];
  return cityCenterFor(city, extra);
};

// Privacy: For house parties the user is not accepted to, fuzz the exact
// coordinates to a directional offset (~1.2km) from the city center and
// replace the address with a cardinal direction label.
const DIR_LABELS = ['Osten', 'Nordosten', 'Norden', 'Nordwesten', 'Westen', 'Südwesten', 'Süden', 'Südosten'];
function fuzzHouseParty(lat: number, lng: number, city?: string | null, extra?: CityCoords): { coords: [number, number]; label: string } {
  // Offset from the party's own city centre (never another city's); unknown city → around the rough position itself.
  const center = cityCenterFor(city, extra) ?? [lat, lng];
  const dLat = lat - center[0];
  const dLng = lng - center[1];
  const angle = Math.atan2(dLat, dLng); // radians: 0=E, π/2=N
  const idx = ((Math.round((angle * 180 / Math.PI) / 45) % 8) + 8) % 8;
  const label = DIR_LABELS[idx];
  const offsetKm = 1.2;
  const offLat = Math.sin(angle) * (offsetKm / 111);
  const offLng = Math.cos(angle) * (offsetKm / (111 * Math.cos(center[0] * Math.PI / 180)));
  return { coords: [center[0] + offLat, center[1] + offLng], label };
}

const categoryColors: Record<string, string> = {
  bar: '#f97316',
  club: '#a855f7',
  cafe: '#22c55e',
  event: '#ef4444',
  restaurant: '#3b82f6',
  other: '#6b7280',
};

const categoryLabels: Record<string, string> = {
  bar: 'Bar',
  club: 'Club',
  cafe: 'Café',
  event: 'Events',
};

const timeSlotLabels: Record<string, string> = {
  breakfast: 'Frühstück',
  day: 'Day-Vibe',
  afterwork: 'Afterwork',
  night: 'Nightlife',
  sunrise: 'Bis Sonnenaufgang',
  flex: 'Flexibel',
};

const priceTierLabels: Record<string, string> = {
  student: '💸 Student-friendly',
  mid: '💸💸 Mittelklasse',
  premium: '💸💸💸 Premium',
  free: '🎁 Free',
};

const cityCenters: Record<string, { center: [number, number]; zoom: number }> = {
  'Stuttgart': { center: [48.7758, 9.1829], zoom: 13 },
  'Aalen': { center: [48.8375, 10.0933], zoom: 13 },
  'Ulm': { center: [48.4011, 9.9876], zoom: 13 },
  'Frankfurt am Main': { center: [50.1109, 8.6821], zoom: 12.5 },
  'München': { center: [48.1351, 11.5820], zoom: 12.5 },
  'Berlin': { center: [52.5200, 13.4050], zoom: 12 },
  'Hamburg': { center: [53.5511, 9.9937], zoom: 12 },
  'Köln': { center: [50.9375, 6.9603], zoom: 12.5 },
  'Düsseldorf': { center: [51.2277, 6.7735], zoom: 12.5 },
  'Leipzig': { center: [51.3397, 12.3731], zoom: 12.5 },
  'Dortmund': { center: [51.5136, 7.4653], zoom: 12.5 },
  'Essen': { center: [51.4556, 7.0116], zoom: 12.5 },
  'Bremen': { center: [53.0793, 8.8017], zoom: 12.5 },
  'Dresden': { center: [51.0504, 13.7373], zoom: 12.5 },
  'Hannover': { center: [52.3759, 9.7320], zoom: 12.5 },
  'Nürnberg': { center: [49.4521, 11.0767], zoom: 12.5 },
  'Duisburg': { center: [51.4344, 6.7623], zoom: 12.5 },
  'Bochum': { center: [51.4818, 7.2162], zoom: 12.5 },
  'Wuppertal': { center: [51.2562, 7.1508], zoom: 12.5 },
  'Bielefeld': { center: [52.0302, 8.5325], zoom: 12.5 },
  'Bonn': { center: [50.7374, 7.0982], zoom: 12.5 },
  'Münster': { center: [51.9607, 7.6261], zoom: 12.5 },
  'Mannheim': { center: [49.4875, 8.4660], zoom: 12.5 },
  'Karlsruhe': { center: [49.0069, 8.4037], zoom: 12.5 },
  'Augsburg': { center: [48.3705, 10.8978], zoom: 12.5 },
  'Wiesbaden': { center: [50.0782, 8.2398], zoom: 12.5 },
};

const normalizeSearchText = (value?: string | null) =>
  (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

// Heatmap layer style
const heatmapLayer: any = {
  id: 'events-heat',
  type: 'heatmap',
  source: 'events-heatmap',
  paint: {
    'heatmap-weight': ['interpolate', ['linear'], ['get', 'intensity'], 0, 0, 20, 1],
    'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 0, 1, 15, 3],
    'heatmap-color': [
      'interpolate', ['linear'], ['heatmap-density'],
      0, 'rgba(0,0,0,0)',
      0.1, 'rgba(103,0,255,0.15)',
      0.3, 'rgba(147,51,234,0.3)',
      0.5, 'rgba(168,85,247,0.45)',
      0.7, 'rgba(236,72,153,0.6)',
      0.9, 'rgba(239,68,68,0.75)',
      1, 'rgba(255,255,255,0.9)',
    ],
    'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 0, 15, 15, 30],
    'heatmap-opacity': 0.8,
  },
};

interface StuttgartMapProps {
  selectedCity?: string | null;
  selectedCategory?: string | null;
  searchQuery?: string;
  filters?: FilterState | null;
  onResetFilters?: () => void;
}

export function StuttgartMap({ selectedCity, selectedCategory: externalCategory, searchQuery = '', filters = null, onResetFilters }: StuttgartMapProps) {
  const [internalCategory, setInternalCategory] = useState<string | null>(null);
  const selectedCategory = externalCategory ?? internalCategory;
  // Filter categories (multi) win over the single legend category: e.g. ['bar','club','event'].
  const filterCategoryKeys = (filters?.category ?? []).join('|');
  const activeCategories = useMemo<string[]>(() => {
    const fromFilter = (filters?.category ?? []).map((c) => VENUE_CATEGORY_MAP[c]).filter(Boolean);
    if (fromFilter.length) return fromFilter;
    return selectedCategory ? [selectedCategory] : [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterCategoryKeys, selectedCategory]);
  const showEvents = activeCategories.length === 0 || activeCategories.includes('event');
  const venueCategories = activeCategories.filter((c) => c !== 'event');
  const setSelectedCategory = (cat: string | null) => setInternalCategory(cat);
  const [legendCollapsed, setLegendCollapsed] = useState(true);
  const [popupInfo, setPopupInfo] = useState<any>(null);
  const [sheetVenue, setSheetVenue] = useState<SheetVenue | null>(null);
  const { data: events, isLoading: eventsLoading } = useEvents();
  const { data: venues, isLoading: venuesLoading } = useVenues();
  const navigate = useNavigate();
  const mapRef = useRef<MapRef>(null);
  const { data: profile } = useProfile();
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [searchArea, setSearchArea] = useState<MapArea | null>(null);
  const [areaDirty, setAreaDirty] = useState(false);
  const [mapCenter, setMapCenter] = useState<[number, number]>([48.7758, 9.1829]);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    setSearchArea(null);
    setAreaDirty(false);
    setSelectedEventId(null);
    setPopupInfo(null);
  }, [selectedCity, searchQuery, filters, externalCategory]);

  useEffect(() => {
    if (!selectedEventId) return;
    const card = cardRefs.current[selectedEventId];
    const rail = card?.parentElement;
    if (card && rail) rail.scrollTo({ left: card.offsetLeft - rail.offsetLeft - 12, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [selectedEventId]);

  const searchThisArea = () => {
    const bounds = mapRef.current?.getBounds();
    const center = mapRef.current?.getCenter();
    if (!bounds || !center) return;
    setSearchArea({ west: bounds.getWest(), east: bounds.getEast(), south: bounds.getSouth(), north: bounds.getNorth() });
    setMapCenter([center.lat, center.lng]);
    setAreaDirty(false);
    setSelectedEventId(null);
    setPopupInfo(null);
  };

  useEffect(() => {
    track('event_map_viewed', { surface: 'map' });
  }, []);


  // All active Feyrn cities → every event (incl. house parties) gets a map position in its own city.
  const { data: cityCoords } = useQuery({
    queryKey: ['city-coords'],
    staleTime: 60 * 60_000,
    queryFn: async (): Promise<CityCoords> => {
      const { data } = await supabase.from('cities').select('name, latitude, longitude').eq('is_active', true);
      const out: CityCoords = {};
      (data ?? []).forEach((c) => { if (c.latitude != null && c.longitude != null) out[c.name.toLowerCase()] = [c.latitude, c.longitude]; });
      return out;
    },
  });

  // House parties the current user has been accepted into → real address visible
  const { data: acceptedHouseParties } = useQuery({
    queryKey: ['accepted-house-parties', profile?.id],
    enabled: !!profile?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('event_attendees')
        .select('event_id')
        .eq('user_id', profile?.id ?? '')
        .or('status.eq.accepted,host_accepted.is.true');
      if (error) throw error;
      return new Set((data || []).map(r => r.event_id));
    },
  });

  // Fetch posts per venue
  const { data: venuePosts } = useQuery({
    queryKey: ['venue-posts-map'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('posts')
        .select(`id, venue_id, media_url, media_type, caption, created_at, author:profiles!posts_author_id_fkey(username, avatar_url)`)
        .not('venue_id', 'is', null)
        .order('created_at', { ascending: false });
      if (error) throw error;
      const postsByVenue: Record<string, typeof data> = {};
      data?.forEach(post => {
        if (post.venue_id) {
          if (!postsByVenue[post.venue_id]) postsByVenue[post.venue_id] = [];
          postsByVenue[post.venue_id].push(post);
        }
      });
      return postsByVenue;
    },
  });

  // Fetch active Moment X posts (24h fresh, with coordinates)
  const { data: momentXPosts } = useQuery({
    queryKey: ['moment-x-posts-map'],
    queryFn: async () => {
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const { data, error } = await supabase
        .from('posts')
        .select('id, latitude, longitude, caption, media_url, created_at, author_id, author:profiles!posts_author_id_fkey(id, username, display_name, avatar_url)')
        .eq('is_moment_x', true)
        .gte('created_at', since)
        .not('latitude', 'is', null)
        .not('longitude', 'is', null);
      if (error) throw error;
      return data || [];
    },
    refetchInterval: 60_000,
  });
  // Resolve city from search query (e.g. "aalen", "Aalen und so" → "Aalen")
  const searchCity = useMemo(() => {
    const q = normalizeSearchText(searchQuery);
    if (!q) return null;
    const knownCities = [
      ...Object.keys(cityCenters),
      ...(venues || []).map(v => v.city).filter(Boolean),
      ...(events || []).map(e => e.city).filter(Boolean),
    ];
    return knownCities.find(city => {
      const normalizedCity = normalizeSearchText(city);
      return normalizedCity.includes(q) || q.includes(normalizedCity);
    }) || null;
  }, [searchQuery, venues, events]);

  const searchLower = searchQuery.toLowerCase().trim();

  // If search resolves to a known city, that city overrides the selectedCity filter
  const effectiveCity = searchCity || selectedCity;

  // Fly to city when filter or search changes
  useEffect(() => {
    if (!mapRef.current) return;
    const cityKey = (searchCity || (selectedCity && selectedCity !== 'Alle' ? selectedCity : null));
    const dynamicCityMarkers = cityKey && !cityCenters[cityKey]
      ? [
          ...(venues || [])
            .filter(v => normalizeSearchText(v.city) === normalizeSearchText(cityKey))
            .map(v => [v.latitude, v.longitude] as [number, number]),
          ...(events || [])
            .filter(e => normalizeSearchText(e.city) === normalizeSearchText(cityKey) && e.latitude && e.longitude)
            .map(e => [e.latitude!, e.longitude!] as [number, number]),
        ]
      : [];
    const dynamicCenter = dynamicCityMarkers.length > 0
      ? dynamicCityMarkers.reduce<[number, number]>((acc, coord) => [acc[0] + coord[0], acc[1] + coord[1]], [0, 0]).map(sum => sum / dynamicCityMarkers.length) as [number, number]
      : null;
    const target = cityKey && cityCenters[cityKey]
      ? cityCenters[cityKey]
      : dynamicCenter
        ? { center: dynamicCenter, zoom: 13 }
        : { center: [48.7758, 9.1829] as [number, number], zoom: 13 };
    mapRef.current.flyTo({
      center: [target.center[1], target.center[0]],
      zoom: target.zoom,
      duration: 1500,
    });
  }, [selectedCity, searchCity, venues, events]);

  // Build heatmap GeoJSON from events
  // Events that satisfy the shared filter object (music/vibes/time/price/category)
  const matchingEvents = useMemo(
    () => (events || []).filter((e: any) => matchesEventFilters(e, filters)),
    [events, filters],
  );
  const matchingEventIds = useMemo(() => new Set(matchingEvents.map((e: any) => e.id)), [matchingEvents]);

  // Real heat: RSVPs + photos posted there + people nearby (live only, ≥3) — never the creator's estimate.
  const { data: heatSignals } = useEventHeat(matchingEvents.map((e: any) => e.id));
  const heatById = useMemo(() => {
    const out: Record<string, number> = {};
    (matchingEvents || []).forEach((e: any) => {
      out[e.id] = heatScore(heatSignals?.[e.id], heatPhase(e.starts_at, e.ends_at));
    });
    return out;
  }, [matchingEvents, heatSignals]);

  const heatmapData = useMemo(() => {
    const features = (matchingEvents || [])
      .map(event => {
        let coords: [number, number] | null = null;
        if (event.latitude && event.longitude) {
          coords = [event.latitude, event.longitude];
        } else {
          coords = getEventCoordinates(event.city, event.address, cityCoords);
        }
        if (!coords) return null;

        // Filter by city
        if (effectiveCity && effectiveCity !== 'Alle' && event.city?.toLowerCase() !== effectiveCity.toLowerCase()) return null;

        // Privacy: fuzz house parties unless user is accepted
        if (event.category === 'house_party' && !acceptedHouseParties?.has(event.id)) {
          const fuzzed = fuzzHouseParty(coords[0], coords[1], event.city, cityCoords);
          coords = fuzzed.coords;
        }

        if (!isInMapArea(coords[0], coords[1], searchArea)) return null;

        return {
          type: 'Feature' as const,
          properties: {
            intensity: 0.5 + (heatById[event.id] || 0),
            name: event.name,
            id: event.id,
          },
          geometry: {
            type: 'Point' as const,
            coordinates: [coords[1], coords[0]], // [lng, lat]
          },
        };
      })
      .filter(Boolean);

    return { type: 'FeatureCollection' as const, features };
  }, [matchingEvents, effectiveCity, acceptedHouseParties, searchArea, heatById, cityCoords]);

  // Build venue markers
  const venueMarkers = useMemo(() => {
    const base = filterVenues((venues || []) as any[], matchingEvents as any[], filters);
    const filtered = base.filter((v: any) => {
      if (effectiveCity && effectiveCity !== 'Alle' && v.city?.toLowerCase() !== effectiveCity.toLowerCase()) return false;
      if (activeCategories.length && !venueCategories.includes(v.category)) return false;
      if (searchLower && !searchCity && !v.name.toLowerCase().includes(searchLower) && !v.address.toLowerCase().includes(searchLower) && !v.category.toLowerCase().includes(searchLower) && !v.city?.toLowerCase().includes(searchLower)) return false;
      return isInMapArea(v.latitude, v.longitude, searchArea);
    });
    return filtered;
  }, [venues, matchingEvents, filters, effectiveCity, activeCategories, venueCategories, searchLower, searchCity, searchArea]);

  const matchingVenueIds = useMemo(() => new Set(venueMarkers.map((v: any) => v.id)), [venueMarkers]);

  // Posts stay linked to the filtered events/venues – never unrelated content.
  const filteredVenuePosts = useMemo(() => {
    if (!venuePosts) return venuePosts;
    if (!hasContentFilters(filters)) return venuePosts;
    const out: Record<string, any[]> = {};
    Object.entries(venuePosts).forEach(([venueId, list]) => {
      const kept = filterPosts((list || []) as any[], matchingEventIds, matchingVenueIds, filters);
      if (kept.length > 0) out[venueId] = kept;
    });
    return out;
  }, [venuePosts, filters, matchingEventIds, matchingVenueIds]);

  // Build event markers (for popup interaction)
  const eventMarkers = useMemo(() => {
    if (!showEvents) return [];
    return (matchingEvents || [])
      .map(event => {
        let coords: [number, number] | null = null;
        if (event.latitude && event.longitude) coords = [event.latitude, event.longitude];
        else coords = getEventCoordinates(event.city, event.address, cityCoords);
        if (!coords) return null;
        if (effectiveCity && effectiveCity !== 'Alle' && event.city?.toLowerCase() !== effectiveCity.toLowerCase()) return null;
        const isPrivateHouseParty = event.category === 'house_party' && !acceptedHouseParties?.has(event.id);
        let directionLabel: string | null = null;
        if (isPrivateHouseParty) {
          const fuzzed = fuzzHouseParty(coords[0], coords[1], event.city, cityCoords);
          coords = fuzzed.coords;
          directionLabel = fuzzed.label;
        }
        if (!isInMapArea(coords[0], coords[1], searchArea)) return null;
        if (searchLower && !searchCity && !event.name.toLowerCase().includes(searchLower) && !event.location_name.toLowerCase().includes(searchLower) && !(event.address || '').toLowerCase().includes(searchLower) && !event.city?.toLowerCase().includes(searchLower)) return null;
        return { ...event, coords, isPrivateHouseParty, directionLabel };
      })
      .filter(Boolean) as any[];
  }, [matchingEvents, effectiveCity, showEvents, searchLower, searchCity, acceptedHouseParties, searchArea, cityCoords]);

  const visibleMoments = (hasContentFilters(filters) ? [] : (momentXPosts || [])).filter(post =>
    post.latitude !== null && post.longitude !== null && isInMapArea(post.latitude, post.longitude, searchArea));

  const getCategoryCount = useCallback((category: string) => {
    const cityFilter = (city?: string | null) =>
      !selectedCity || selectedCity === 'Alle' || city?.toLowerCase() === selectedCity?.toLowerCase();
    if (category === 'event') return (events || []).filter(e => cityFilter(e.city)).length;
    return (venues || []).filter(v => v.category === category && cityFilter(v.city)).length;
  }, [events, venues, selectedCity]);

  const postCount = (venueId: string) => filteredVenuePosts?.[venueId]?.length || 0;

  return (
    <div data-testid="map-container" className="relative h-full w-full overflow-hidden bg-background">
      <VenueSheet venue={sheetVenue} open={!!sheetVenue} onOpenChange={(open) => !open && setSheetVenue(null)} />
      <Map
        ref={mapRef}
        initialViewState={{
          latitude: 48.7758,
          longitude: 9.1829,
          zoom: 13,
          pitch: 0,
        }}
        style={{ width: '100%', height: '100%' }}
        mapStyle={MAP_STYLE}
        mapboxAccessToken={MAPBOX_TOKEN}
        attributionControl={false}
        onMoveEnd={(event) => {
          setMapCenter([event.viewState.latitude, event.viewState.longitude]);
          if ('originalEvent' in event && event.originalEvent) setAreaDirty(true);
        }}
        onDragEnd={() => setAreaDirty(true)}
        onWheel={() => setAreaDirty(true)}
      >
        <NavigationControl position="top-right" showCompass={false} />

        {/* Heatmap Layer */}
        {showEvents && (
          <Source id="events-heatmap" type="geojson" data={heatmapData}>
            <Layer {...heatmapLayer} />
          </Source>
        )}

        {/* Venue Markers */}
        {venueMarkers.map(venue => {
          const count = postCount(venue.id);
          const color = categoryColors[venue.category] || categoryColors.other;
          const size = count > 0 ? Math.min(16 + count * 3, 32) : 14;
          return (
            <Marker
              key={venue.id}
              latitude={venue.latitude}
              longitude={venue.longitude}
              anchor="center"
              onClick={e => {
                e.originalEvent.stopPropagation();
                setPopupInfo(null);
                setSheetVenue(venue as SheetVenue);
              }}
            >
              <div
                data-testid="map-venue-marker"
                className="rounded-full border-2 border-white/80 cursor-pointer transition-transform hover:scale-125 flex items-center justify-center"
                style={{
                  width: size,
                  height: size,
                  backgroundColor: color,
                  boxShadow: count > 0 ? `0 0 ${count * 4}px ${color}` : '0 2px 6px rgba(0,0,0,0.4)',
                }}
              >
                {count > 0 && (
                  <span className="text-white font-bold" style={{ fontSize: Math.max(8, size / 3) }}>
                    {count}
                  </span>
                )}
              </div>
            </Marker>
          );
        })}

        {/* Event Markers */}
        {eventMarkers.map(event => {
          const size = heatMarkerSize(heatById[event.id] || 0);
          return (
            <Marker
              key={event.id}
              latitude={event.coords[0]}
              longitude={event.coords[1]}
              anchor="center"
              onClick={e => {
                e.originalEvent.stopPropagation();
                track('event_marker_opened', { eventId: event.id, eventType: event.category, surface: 'map' });
                setSelectedEventId(event.id);
                setPopupInfo({ type: 'event', data: event });
              }}

            >
              <Button variant="default" size="icon" data-testid="map-event-marker" aria-label={`Event ${event.name} auf der Karte auswählen`} aria-pressed={selectedEventId === event.id}
                style={{ width: size, height: size, boxShadow: size > 28 ? `0 0 ${size - 16}px hsl(var(--primary) / 0.55)` : undefined }}
                className={`rounded-full border-2 border-background shadow-lg transition-transform motion-reduce:transition-none ${selectedEventId === event.id ? 'scale-125 ring-4 ring-primary/30' : 'hover:scale-110'}`}>
                <Calendar className="h-3.5 w-3.5" />
              </Button>
            </Marker>
          );
        })}

        {/* Moment X Markers — pulsing neon-purple pins */}
        {visibleMoments.map(post => (
          <Marker
            key={`mx-${post.id}`}
            latitude={post.latitude!}
            longitude={post.longitude!}
            anchor="center"
            onClick={e => {
              e.originalEvent.stopPropagation();
              setPopupInfo({ type: 'moment-x', data: post });
            }}
          >
            <div data-testid="map-moment-x-marker" className="relative h-5 w-5 cursor-pointer">
              <span
                className="absolute inset-0 rounded-full animate-ping"
                style={{ backgroundColor: '#7F77DD', opacity: 0.55 }}
              />
              <span
                className="absolute inset-0 rounded-full border-2 border-white/90"
                style={{
                  background: 'radial-gradient(circle, #B5AEFF 0%, #7F77DD 70%)',
                  boxShadow: '0 0 14px #7F77DD, 0 0 28px rgba(127,119,221,0.6)',
                }}
              />
            </div>
          </Marker>
        ))}

        {/* Popup */}
        {popupInfo && (
          <Popup
            latitude={popupInfo.type === 'venue' ? popupInfo.data.latitude : popupInfo.type === 'moment-x' ? popupInfo.data.latitude : popupInfo.data.coords[0]}
            longitude={popupInfo.type === 'venue' ? popupInfo.data.longitude : popupInfo.type === 'moment-x' ? popupInfo.data.longitude : popupInfo.data.coords[1]}
            onClose={() => setPopupInfo(null)}
            closeOnClick={true}
            closeButton={true}
            maxWidth="280px"
            className="feyrn-popup"
          >
            <div className="p-1 min-w-[240px]">
              {popupInfo.type === 'venue' && (
                <>
                  <div className="flex items-center gap-2 mb-2 flex-wrap">
                    <span
                      className="text-white px-2 py-0.5 rounded-full text-xs"
                      style={{ backgroundColor: categoryColors[popupInfo.data.category] }}
                    >
                      {categoryLabels[popupInfo.data.category] || popupInfo.data.category}
                    </span>
                    {(popupInfo.data.price_tier || (popupInfo.data.time_slots && popupInfo.data.time_slots.length > 0)) && (
                      <>
                        {popupInfo.data.price_tier && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-primary/20 text-primary border border-primary/30">
                            {priceTierLabels[popupInfo.data.price_tier] || popupInfo.data.price_tier}
                          </span>
                        )}
                        {(popupInfo.data.time_slots || []).slice(0, 3).map((slot: string) => (
                          <span key={slot} className="text-[10px] px-1.5 py-0.5 rounded-full bg-foreground/5 text-muted-foreground">
                            {timeSlotLabels[slot] || slot}
                          </span>
                        ))}
                      </>
                    )}
                    {postCount(popupInfo.data.id) > 0 && (
                      <span className="text-xs font-bold text-purple-400 flex items-center gap-1">
                        <Image className="h-3 w-3" />
                        {postCount(popupInfo.data.id)} Posts
                      </span>
                    )}
                  </div>
                  <h3 className="font-bold mb-1 text-sm text-foreground">{popupInfo.data.name}</h3>
                  <p className="text-xs text-muted-foreground mb-2 flex items-center gap-1">
                    <MapPin className="h-3 w-3" />
                    {popupInfo.data.address}
                  </p>
                  {/* Post previews */}
                  {filteredVenuePosts?.[popupInfo.data.id] && filteredVenuePosts[popupInfo.data.id].length > 0 && (() => {
                    const posts = filteredVenuePosts[popupInfo.data.id];
                    const totalCount = posts.length;
                    const showPosts = posts.slice(0, 3);
                    const remaining = totalCount - 3;
                    return (
                      <div className="mb-2">
                        <p className="text-xs font-semibold mb-1">📸 Neueste Posts</p>
                        <div className="grid grid-cols-3 gap-1">
                          {showPosts.map((post: any, idx: number) => (
                            <div
                              key={post.id}
                              className="relative aspect-square rounded-lg overflow-hidden cursor-pointer"
                              onClick={() => navigate(`/feed?venue=${popupInfo.data.id}`)}
                            >
                              {isTextOnlyPost(post) ? (
                                <TextPostTile caption={post.caption} size="xs" />
                              ) : post.media_type === 'video' ? (
                                <video src={post.media_url} className="w-full h-full object-cover" muted />
                              ) : (
                                <img src={post.media_url} alt={post.caption || 'Post'} className="w-full h-full object-cover" />
                              )}
                              {idx === 2 && remaining > 0 && (
                                <div className="absolute top-1 right-1 bg-black/70 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                                  +{remaining}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                  {postCount(popupInfo.data.id) > 0 && (
                    <Button
                      size="sm"
                      className="w-full mt-1 text-xs"
                      variant="outline"
                      onClick={() => navigate(`/feed?venue=${popupInfo.data.id}`)}
                    >
                      Alle Posts ansehen
                    </Button>
                  )}
                </>
              )}

              {popupInfo.type === 'event' && (
                <>
                  <div className="flex items-center gap-2 mb-2">
                    <span
                      className="text-white px-2 py-0.5 rounded-full text-xs inline-block"
                      style={{ backgroundColor: categoryColors.event }}
                    >
                      🎉 Event
                    </span>
                    {(() => {
                      const status = getEventStatus(popupInfo.data.starts_at, popupInfo.data.ends_at);
                      return (
                        <span className={`text-white px-2 py-0.5 rounded-full text-xs inline-block ${status.color}`}>
                          {status.label}
                        </span>
                      );
                    })()}
                  </div>
                  <h3 className="font-bold mb-1 text-sm text-foreground">{popupInfo.data.name}</h3>
                  <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
                    <MapPin className="h-3 w-3" />
                    {popupInfo.data.isPrivateHouseParty
                      ? `🔒 Hausparty • ${popupInfo.data.directionLabel} von ${popupInfo.data.city} (genaue Adresse nach Zusage)`
                      : `${popupInfo.data.address}, ${popupInfo.data.city}`}
                  </p>
                  <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
                    <Calendar className="h-3 w-3" />
                    {format(new Date(popupInfo.data.starts_at), 'dd. MMM, HH:mm', { locale: de })} Uhr
                  </p>
                  {popupInfo.data.expected_attendees && (
                    <p className="text-xs text-muted-foreground mb-2 flex items-center gap-1">
                      <Users className="h-3 w-3" />
                      ~{popupInfo.data.expected_attendees} erwartet
                    </p>
                  )}
                  {(() => {
                    const creator = Array.isArray(popupInfo.data.creator) ? popupInfo.data.creator[0] : popupInfo.data.creator;
                    if (!creator?.username) return null;
                    return (
                      <Link to={`/profile/${creator.username}`} className="flex items-center gap-2 mb-2 no-underline">
                        <img
                          src={creator.avatar_url || ''}
                          alt={creator.display_name}
                          className="h-5 w-5 rounded-full object-cover border border-white/30"
                          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                        />
                        <span className="text-xs text-muted-foreground">
                          von <span className="font-medium text-foreground hover:underline">@{creator.username}</span>
                        </span>
                      </Link>
                    );
                  })()}
                  <Button
                    size="sm"
                    className="w-full mt-1 bg-gradient-neon text-white text-xs"
                    onClick={() => navigate(`/events/${popupInfo.data.id}`)}
                  >
                    Event ansehen
                  </Button>
                  <MapEventRsvp eventId={popupInfo.data.id} />
                  <EventSocialContext eventId={popupInfo.data.id} />

                </>
              )}

              {popupInfo.type === 'moment-x' && (
                <div data-testid="moment-x-popup">
                  <span
                    className="text-white px-2 py-0.5 rounded-full text-xs inline-block mb-2"
                    style={{ background: 'linear-gradient(135deg,#B5AEFF,#7F77DD)' }}
                  >
                    ⚡ Moment X
                  </span>
                  {popupInfo.data.author?.username && (
                    <Link
                      to={`/u/${popupInfo.data.author.username}`}
                      className="flex items-center gap-2 mb-2 no-underline"
                      onClick={() => setPopupInfo(null)}
                    >
                      <img
                        src={popupInfo.data.author.avatar_url || ''}
                        alt={popupInfo.data.author.display_name || popupInfo.data.author.username}
                        className="h-5 w-5 rounded-full object-cover border border-white/30"
                        onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                      />
                      <span className="text-xs text-muted-foreground">
                        von <span className="font-medium text-foreground hover:underline">@{popupInfo.data.author.username}</span>
                      </span>
                    </Link>
                  )}
                  {!isTextOnlyPost(popupInfo.data) && (
                    <img src={popupInfo.data.media_url} alt="" className="w-full h-32 object-cover rounded-lg mb-2" />
                  )}
                  <p data-testid="post-content" className="text-xs text-foreground mb-2">
                    {popupInfo.data.caption || 'Live Moment'}
                  </p>
                  <Button
                    size="sm"
                    className="w-full mt-1 bg-gradient-neon text-white text-xs"
                    onClick={() => { setPopupInfo(null); navigate(`/feed?post=${popupInfo.data.id}`); }}
                  >
                    Post ansehen
                  </Button>
                </div>
              )}
            </div>
          </Popup>
        )}
      </Map>

      {(areaDirty || searchArea) && (
        <div className="absolute left-3 right-12 top-3 z-10 flex flex-wrap justify-center gap-2">
          {areaDirty && <Button size="sm" onClick={searchThisArea} className="gap-2 shadow-lg"><MapPin className="h-4 w-4" />In diesem Bereich suchen</Button>}
          {searchArea && <Button size="sm" variant="secondary" onClick={() => { setSearchArea(null); setAreaDirty(false); }}>Bereich zurücksetzen</Button>}
        </div>
      )}

      {eventMarkers.length > 0 && (
        <div data-testid="map-event-cards" role="region" aria-label="Events auf der Karte" className="absolute bottom-3 left-0 right-0 z-10 flex gap-3 overflow-x-auto px-3 py-1 [scrollbar-width:none]">
          {eventMarkers.map(event => (
            <div key={event.id} ref={node => { cardRefs.current[event.id] = node; }} data-testid="map-event-card" data-selected={selectedEventId === event.id}
              className={`w-[min(300px,calc(100vw-48px))] shrink-0 rounded-lg border bg-card/95 p-3 shadow-lg backdrop-blur-xl transition-colors ${selectedEventId === event.id ? 'border-primary ring-1 ring-primary/40' : 'border-border'}`}>
              <Button variant="ghost" onClick={() => {
                setSelectedEventId(event.id);
                setPopupInfo(null);
                mapRef.current?.flyTo({ center: [event.coords[1], event.coords[0]], duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 700 });
              }} aria-label={`Event ${event.name} auf der Karte hervorheben`} aria-pressed={selectedEventId === event.id} className="h-auto w-full justify-start gap-3 p-0 text-left hover:bg-transparent">
                {event.cover_image_url ? <img src={event.cover_image_url} alt="" className="h-12 w-12 shrink-0 rounded-md object-cover" /> : <Calendar className="h-8 w-8 shrink-0 text-primary" />}
                <span className="min-w-0 whitespace-normal">
                  <span className="block truncate text-sm font-semibold text-foreground">{event.name}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">{format(new Date(event.starts_at), 'EEE, d. MMM · HH:mm', { locale: de })} Uhr</span>
                  <span className="mt-1 block text-xs text-muted-foreground">{event.isPrivateHouseParty ? `${event.directionLabel} von ${event.city}` : event.city} · ca. {approximateDistanceKm(mapCenter, event.coords).toFixed(1).replace('.', ',')} km vom Kartenzentrum</span>
                </span>
              </Button>
              <EventSocialContext eventId={event.id} />
              <Button variant="ghost" size="sm" className="mt-1 h-8 w-full text-primary" onClick={() => navigate(`/events/${event.id}`)}>Event ansehen</Button>
            </div>
          ))}
        </div>
      )}

      {!eventsLoading && !venuesLoading && !eventMarkers.length && !venueMarkers.length && !visibleMoments.length && (
        <div className="absolute inset-x-4 top-1/2 z-10 -translate-y-1/2 bg-background/90 px-4 py-5 text-center backdrop-blur-xl">
          <p className="font-semibold text-foreground">{searchArea ? 'Hier ist gerade nichts zu sehen' : 'Keine passenden Treffer'}</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <Button variant="outline" size="sm" onClick={() => { setSearchArea(null); setAreaDirty(false); setInternalCategory(null); onResetFilters?.(); }}>Suche zurücksetzen</Button>
            <Button size="sm" onClick={() => navigate('/events')}>Events entdecken</Button>
          </div>
        </div>
      )}

      {/* Legend - bottom left, compact, collapsible, glassmorphism */}
      <div className={`absolute left-3 z-10 max-w-[160px] ${eventMarkers.length ? 'bottom-48' : 'bottom-3'}`}>
        {legendCollapsed ? (
          <button
            onClick={() => setLegendCollapsed(false)}
            className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium text-foreground backdrop-blur-xl"
            style={{ background: 'rgba(0,0,0,0.6)' }}
          >
            <div className="flex gap-1">
              {Object.entries(categoryColors).filter(([k]) => k in categoryLabels).map(([key, color]) => (
                <div
                  key={key}
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: color, boxShadow: selectedCategory === key ? `0 0 6px ${color}` : 'none' }}
                />
              ))}
            </div>
            <span className="text-muted-foreground">Legende</span>
          </button>
        ) : (
          <div
            className="rounded-xl px-3 py-2.5 backdrop-blur-xl"
            style={{ background: 'rgba(0,0,0,0.6)' }}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-semibold text-foreground">
                {selectedCity && selectedCity !== 'Alle' ? selectedCity : 'Locations'}
              </span>
              <button
                onClick={() => setLegendCollapsed(true)}
                className="text-[10px] text-muted-foreground hover:text-foreground transition-colors"
              >
                ✕
              </button>
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              {Object.entries(categoryLabels).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setSelectedCategory(selectedCategory === key ? null : key)}
                  className="flex items-center gap-1.5 text-[11px] py-0.5 transition-all"
                >
                  <div
                    className={`h-2.5 w-2.5 rounded-full shrink-0 ${key === 'event' ? 'animate-pulse' : ''}`}
                    style={{
                      backgroundColor: categoryColors[key],
                      boxShadow: selectedCategory === key ? `0 0 8px ${categoryColors[key]}` : 'none',
                    }}
                  />
                  <span className={selectedCategory === key ? 'text-foreground font-medium' : 'text-muted-foreground'}>
                    {label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
