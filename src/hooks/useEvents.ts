import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useProfile } from './useProfile';
import type { Tables, TablesInsert } from '@/integrations/supabase/types';
import { VENUE_PUBLIC_COLUMNS } from '@/lib/venueColumns';
import { notEndedFilter } from '@/lib/eventCard';

export type Event = Tables<'events'>;
export type EventWithCreator = Event & {
  creator: Tables<'profiles'> | null;
};

interface EventFilters {
  city?: string;
  category?: string;
  startDate?: Date;
  endDate?: Date;
}

export const useEvents = (filters?: EventFilters) => {
  return useQuery({
    queryKey: ['events', filters],
    queryFn: async () => {
      let query = supabase
        .from('events')
        .select(`
          *,
          creator:profiles!events_creator_id_fkey(*)
        `)
        .eq('is_active', true)
        .eq('status', 'published')
        // Running events stay visible until they end (not only until they start) – e.g. 20:00–03:00.
        .or(notEndedFilter())
        .order('starts_at', { ascending: true });

      if (filters?.city) {
        query = query.ilike('city', `%${filters.city}%`);
      }

      if (filters?.category) {
        query = query.eq('category', filters.category as 'club' | 'house_party' | 'bar' | 'festival' | 'concert' | 'other');
      }

      if (filters?.startDate) {
        query = query.gte('starts_at', filters.startDate.toISOString());
      }

      if (filters?.endDate) {
        query = query.lte('starts_at', filters.endDate.toISOString());
      }

      const { data, error } = await query;
      
      if (error) throw error;
      return data as EventWithCreator[];
    },
  });
};

export const useEventById = (eventId: string | undefined) => {
  return useQuery({
    queryKey: ['event', eventId],
    queryFn: async () => {
      if (!eventId) return null;
      
      const { data, error } = await supabase
        .from('events')
        .select(`
          *,
          creator:profiles!events_creator_id_fkey(*)
        `)
        .eq('id', eventId)
        .maybeSingle();
      
      if (error) throw error;
      return data as EventWithCreator | null;
    },
    enabled: !!eventId,
  });
};

export const useCreateEvent = () => {
  const queryClient = useQueryClient();
  const { data: profile } = useProfile();

  return useMutation({
    mutationFn: async (eventData: Omit<TablesInsert<'events'>, 'creator_id'>) => {
      if (!profile) throw new Error('Not authenticated');
      
      const { data, error } = await supabase
        .from('events')
        .insert({
          ...eventData,
          creator_id: profile.id,
        })
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['events'] });
      queryClient.invalidateQueries({ queryKey: ['venue-activation'] });
    },
  });
};

export const useMyEvents = () => {
  const { data: profile } = useProfile();

  return useQuery({
    queryKey: ['my-events', profile?.id],
    queryFn: async () => {
      if (!profile) return [];
      
      const { data, error } = await supabase
        .from('events')
        .select('*')
        .eq('creator_id', profile.id)
        .order('starts_at', { ascending: true });
      
      if (error) throw error;
      return data as Event[];
    },
    enabled: !!profile,
  });
};

export const useDeleteEvent = () => {
  const queryClient = useQueryClient();
  const { data: profile } = useProfile();

  return useMutation({
    mutationFn: async (eventId: string) => {
      if (!profile) throw new Error('Not authenticated');
      
      const { error } = await supabase
        .from('events')
        .delete()
        .eq('id', eventId)
        .eq('creator_id', profile.id);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['events'] });
      queryClient.invalidateQueries({ queryKey: ['my-events'] });
    },
  });
};

// Get venues from database
export const useVenues = (city?: string) => {
  return useQuery({
    queryKey: ['venues', city],
    queryFn: async () => {
      let query = supabase
        .from('venues')
        .select(VENUE_PUBLIC_COLUMNS)
        .order('name');

      if (city) {
        query = query.ilike('city', `%${city}%`);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });
};

// Get posts tagged to a specific venue/event
export const useTaggedPosts = (venueId?: string, eventId?: string) => {
  return useQuery({
    queryKey: ['tagged-posts', venueId, eventId],
    queryFn: async () => {
      let query = supabase
        .from('posts')
        .select(`
          *,
          author:profiles!posts_author_id_fkey(*)
        `)
        .order('created_at', { ascending: false });

      if (venueId) {
        query = query.eq('venue_id', venueId);
      }
      if (eventId) {
        query = query.eq('event_id', eventId);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
    enabled: !!(venueId || eventId),
  });
};
