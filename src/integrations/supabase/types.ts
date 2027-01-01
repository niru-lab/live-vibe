export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      ad_dismissals: {
        Row: {
          ad_id: string
          created_at: string
          profile_id: string
          venue_id: string
        }
        ComputedFields: never
        Insert: {
          ad_id: string
          created_at?: string
          profile_id: string
          venue_id: string
        }
        Update: {
          ad_id?: string
          created_at?: string
          profile_id?: string
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ad_dismissals_ad_id_fkey"
            columns: ["ad_id"]
            isOneToOne: false
            referencedRelation: "venue_ads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_dismissals_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_dismissals_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_dismissals_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      ad_impressions: {
        Row: {
          ad_id: string
          clicks: number
          day: string
          profile_id: string
          shown: number
        }
        ComputedFields: never
        Insert: {
          ad_id: string
          clicks?: number
          day?: string
          profile_id: string
          shown?: number
        }
        Update: {
          ad_id?: string
          clicks?: number
          day?: string
          profile_id?: string
          shown?: number
        }
        Relationships: [
          {
            foreignKeyName: "ad_impressions_ad_id_fkey"
            columns: ["ad_id"]
            isOneToOne: false
            referencedRelation: "venue_ads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_impressions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_impressions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ad_interest_signals: {
        Row: {
          day: string
          id: number
          kind: string
          profile_id: string
          term: string | null
          venue_id: string | null
        }
        ComputedFields: never
        Insert: {
          day?: string
          id?: never
          kind: string
          profile_id: string
          term?: string | null
          venue_id?: string | null
        }
        Update: {
          day?: string
          id?: never
          kind?: string
          profile_id?: string
          term?: string | null
          venue_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ad_interest_signals_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_interest_signals_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_interest_signals_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_events: {
        Row: {
          created_at: string
          event_id: string | null
          event_name: string
          id: string
          offer_id: string | null
          post_id: string | null
          surface: string | null
          venue_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id?: string | null
          event_name: string
          id?: string
          offer_id?: string | null
          post_id?: string | null
          surface?: string | null
          venue_id?: string | null
        }
        Update: {
          created_at?: string
          event_id?: string | null
          event_name?: string
          id?: string
          offer_id?: string | null
          post_id?: string | null
          surface?: string | null
          venue_id?: string | null
        }
        Relationships: []
      }
      beta_signups: {
        Row: {
          consent_at: string
          created_at: string
          email: string
          first_name: string
          id: string
          invited_at: string | null
          last_name: string
          platform: string
          source: string | null
          welcome_sent_at: string | null
        }
        ComputedFields: never
        Insert: {
          consent_at?: string
          created_at?: string
          email: string
          first_name: string
          id?: string
          invited_at?: string | null
          last_name: string
          platform: string
          source?: string | null
          welcome_sent_at?: string | null
        }
        Update: {
          consent_at?: string
          created_at?: string
          email?: string
          first_name?: string
          id?: string
          invited_at?: string | null
          last_name?: string
          platform?: string
          source?: string | null
          welcome_sent_at?: string | null
        }
        Relationships: []
      }
      blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
          id?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "blocks_blocked_id_fkey"
            columns: ["blocked_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blocks_blocked_id_fkey"
            columns: ["blocked_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blocks_blocker_id_fkey"
            columns: ["blocker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blocks_blocker_id_fkey"
            columns: ["blocker_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      card_answers: {
        Row: {
          answer_text: string
          batch_id: string
          card_id: string
          created_at: string
          id: string
          responder_id: string
          updated_at: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          answer_text: string
          batch_id: string
          card_id: string
          created_at?: string
          id?: string
          responder_id: string
          updated_at?: string
          visibility?: string
        }
        Update: {
          answer_text?: string
          batch_id?: string
          card_id?: string
          created_at?: string
          id?: string
          responder_id?: string
          updated_at?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_answers_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "card_send_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_answers_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "card_pool"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_answers_responder_id_fkey"
            columns: ["responder_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_answers_responder_id_fkey"
            columns: ["responder_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      card_interactions: {
        Row: {
          action: string
          batch_id: string | null
          created_at: string
          id: string
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          batch_id?: string | null
          created_at?: string
          id?: string
          profile_id: string
        }
        Update: {
          action?: string
          batch_id?: string | null
          created_at?: string
          id?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_interactions_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "card_send_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_interactions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_interactions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      card_pool: {
        Row: {
          category: string
          created_at: string
          id: string
          is_active: boolean
          min_age_for_flirty: number | null
          prompt: string
          sort_priority: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          id?: string
          is_active?: boolean
          min_age_for_flirty?: number | null
          prompt: string
          sort_priority?: number | null
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          is_active?: boolean
          min_age_for_flirty?: number | null
          prompt?: string
          sort_priority?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      card_reports: {
        Row: {
          created_at: string
          details: string | null
          id: string
          reason: string
          reported_batch_id: string
          reporter_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: string | null
          id?: string
          reason: string
          reported_batch_id: string
          reporter_id: string
        }
        Update: {
          created_at?: string
          details?: string | null
          id?: string
          reason?: string
          reported_batch_id?: string
          reporter_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_reports_reported_batch_id_fkey"
            columns: ["reported_batch_id"]
            isOneToOne: false
            referencedRelation: "card_send_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      card_send_batches: {
        Row: {
          created_at: string
          event_id: string | null
          id: string
          message: string | null
          recipient_id: string
          responded_at: string | null
          sender_id: string
          sent_at: string
          status: string
          updated_at: string
          venue_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id?: string | null
          id?: string
          message?: string | null
          recipient_id: string
          responded_at?: string | null
          sender_id: string
          sent_at?: string
          status?: string
          updated_at?: string
          venue_id?: string | null
        }
        Update: {
          created_at?: string
          event_id?: string | null
          id?: string
          message?: string | null
          recipient_id?: string
          responded_at?: string | null
          sender_id?: string
          sent_at?: string
          status?: string
          updated_at?: string
          venue_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "card_send_batches_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_send_batches_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_send_batches_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_send_batches_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_send_batches_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_send_batches_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      card_send_items: {
        Row: {
          batch_id: string
          card_id: string
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          card_id: string
          created_at?: string
          id?: string
        }
        Update: {
          batch_id?: string
          card_id?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_send_items_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "card_send_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_send_items_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "card_pool"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_requests: {
        Row: {
          created_at: string
          id: string
          recipient_id: string
          sender_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          recipient_id: string
          sender_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          recipient_id?: string
          sender_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      cities: {
        Row: {
          country_code: string
          created_at: string
          id: string
          is_active: boolean
          latitude: number
          longitude: number
          name: string
          timezone: string
        }
        ComputedFields: never
        Insert: {
          country_code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          latitude: number
          longitude: number
          name: string
          timezone?: string
        }
        Update: {
          country_code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          latitude?: number
          longitude?: number
          name?: string
          timezone?: string
        }
        Relationships: []
      }
      comments: {
        Row: {
          content: string
          created_at: string
          id: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          post_id: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      deal_nearby_nudges: {
        Row: {
          created_at: string
          night: string
          offer_id: string | null
          profile_id: string
          venue_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          night: string
          offer_id?: string | null
          profile_id: string
          venue_id: string
        }
        Update: {
          created_at?: string
          night?: string
          offer_id?: string | null
          profile_id?: string
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "deal_nearby_nudges_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "venue_offers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deal_nearby_nudges_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deal_nearby_nudges_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deal_nearby_nudges_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      deal_scans: {
        Row: {
          activation_id: string | null
          created_at: string
          id: string
          method: string
          offer_id: string | null
          result: string
          scanned_by: string | null
          scanner_user_id: string | null
          venue_id: string
        }
        ComputedFields: never
        Insert: {
          activation_id?: string | null
          created_at?: string
          id?: string
          method?: string
          offer_id?: string | null
          result: string
          scanned_by?: string | null
          scanner_user_id?: string | null
          venue_id: string
        }
        Update: {
          activation_id?: string | null
          created_at?: string
          id?: string
          method?: string
          offer_id?: string | null
          result?: string
          scanned_by?: string | null
          scanner_user_id?: string | null
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "deal_scans_activation_id_fkey"
            columns: ["activation_id"]
            isOneToOne: false
            referencedRelation: "offer_activations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deal_scans_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "venue_offers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deal_scans_scanned_by_fkey"
            columns: ["scanned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deal_scans_scanned_by_fkey"
            columns: ["scanned_by"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deal_scans_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      direct_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          is_read: boolean
          recipient_id: string
          responded_at: string | null
          sender_id: string
          status: Database["public"]["Enums"]["dm_status"]
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          is_read?: boolean
          recipient_id: string
          responded_at?: string | null
          sender_id: string
          status?: Database["public"]["Enums"]["dm_status"]
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          is_read?: boolean
          recipient_id?: string
          responded_at?: string | null
          sender_id?: string
          status?: Database["public"]["Enums"]["dm_status"]
        }
        Relationships: []
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      event_attendees: {
        Row: {
          created_at: string
          event_id: string
          host_accepted: boolean | null
          host_message: string | null
          host_responded_at: string | null
          id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          host_accepted?: boolean | null
          host_message?: string | null
          host_responded_at?: string | null
          id?: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          host_accepted?: boolean | null
          host_message?: string | null
          host_responded_at?: string | null
          id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_attendees_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_attendees_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_attendees_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      event_invites: {
        Row: {
          created_at: string
          event_id: string
          id: string
          invited_by: string | null
          invited_user_id: string
          responded_at: string | null
          status: Database["public"]["Enums"]["invite_status"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          invited_by?: string | null
          invited_user_id: string
          responded_at?: string | null
          status?: Database["public"]["Enums"]["invite_status"]
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          invited_by?: string | null
          invited_user_id?: string
          responded_at?: string | null
          status?: Database["public"]["Enums"]["invite_status"]
        }
        Relationships: [
          {
            foreignKeyName: "event_invites_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_invites_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_invites_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_invites_invited_user_id_fkey"
            columns: ["invited_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_invites_invited_user_id_fkey"
            columns: ["invited_user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      event_messages: {
        Row: {
          content: string
          created_at: string
          event_id: string
          id: string
          includes_address: boolean | null
          is_read: boolean | null
          recipient_id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          event_id: string
          id?: string
          includes_address?: boolean | null
          is_read?: boolean | null
          recipient_id: string
          sender_id: string
        }
        Update: {
          content?: string
          created_at?: string
          event_id?: string
          id?: string
          includes_address?: boolean | null
          is_read?: boolean | null
          recipient_id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_messages_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_messages_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_messages_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      event_participants: {
        Row: {
          created_at: string
          event_id: string
          id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          status: string
          user_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      event_presence: {
        Row: {
          event_id: string
          has_rsvp: boolean
          last_seen: string
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          has_rsvp?: boolean
          last_seen?: string
          profile_id: string
        }
        Update: {
          event_id?: string
          has_rsvp?: boolean
          last_seen?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_presence_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_presence_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_presence_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      event_private_locations: {
        Row: {
          address: string
          event_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address: string
          event_id: string
          updated_at?: string
        }
        Update: {
          address?: string
          event_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_private_locations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          address: string
          category: Database["public"]["Enums"]["event_category"]
          city: string
          cover_image_url: string | null
          created_at: string
          creator_id: string
          deleted_at: string | null
          description: string | null
          dos_and_donts: string | null
          dresscode: string | null
          ends_at: string | null
          entry_price: number | null
          expected_attendees: number | null
          id: string
          is_active: boolean
          is_free: boolean
          latitude: number | null
          location_name: string
          longitude: number | null
          min_age: number | null
          music_genres: string[]
          name: string
          starts_at: string
          status: string
          updated_at: string
          venue_id: string | null
          visibility: Database["public"]["Enums"]["visibility_level"]
        }
        ComputedFields: never
        Insert: {
          address: string
          category?: Database["public"]["Enums"]["event_category"]
          city: string
          cover_image_url?: string | null
          created_at?: string
          creator_id: string
          deleted_at?: string | null
          description?: string | null
          dos_and_donts?: string | null
          dresscode?: string | null
          ends_at?: string | null
          entry_price?: number | null
          expected_attendees?: number | null
          id?: string
          is_active?: boolean
          is_free?: boolean
          latitude?: number | null
          location_name: string
          longitude?: number | null
          min_age?: number | null
          music_genres?: string[]
          name: string
          starts_at: string
          status?: string
          updated_at?: string
          venue_id?: string | null
          visibility?: Database["public"]["Enums"]["visibility_level"]
        }
        Update: {
          address?: string
          category?: Database["public"]["Enums"]["event_category"]
          city?: string
          cover_image_url?: string | null
          created_at?: string
          creator_id?: string
          deleted_at?: string | null
          description?: string | null
          dos_and_donts?: string | null
          dresscode?: string | null
          ends_at?: string | null
          entry_price?: number | null
          expected_attendees?: number | null
          id?: string
          is_active?: boolean
          is_free?: boolean
          latitude?: number | null
          location_name?: string
          longitude?: number | null
          min_age?: number | null
          music_genres?: string[]
          name?: string
          starts_at?: string
          status?: string
          updated_at?: string
          venue_id?: string | null
          visibility?: Database["public"]["Enums"]["visibility_level"]
        }
        Relationships: [
          {
            foreignKeyName: "events_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      follows: {
        Row: {
          created_at: string
          follower_id: string
          following_id: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          follower_id: string
          following_id: string
          id?: string
        }
        Update: {
          created_at?: string
          follower_id?: string
          following_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "follows_follower_id_fkey"
            columns: ["follower_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follows_follower_id_fkey"
            columns: ["follower_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follows_following_id_fkey"
            columns: ["following_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follows_following_id_fkey"
            columns: ["following_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      hotspot_cells: {
        Row: {
          cell_id: string
          center_lat: number | null
          center_lng: number | null
          city_id: string
          engagement_score: number
          id: string
          post_count: number
          updated_at: string
          window_end: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          cell_id: string
          center_lat?: number | null
          center_lng?: number | null
          city_id: string
          engagement_score?: number
          id?: string
          post_count?: number
          updated_at?: string
          window_end: string
          window_start: string
        }
        Update: {
          cell_id?: string
          center_lat?: number | null
          center_lng?: number | null
          city_id?: string
          engagement_score?: number
          id?: string
          post_count?: number
          updated_at?: string
          window_end?: string
          window_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "hotspot_cells_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
        ]
      }
      likes: {
        Row: {
          created_at: string
          id: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      message_reads: {
        Row: {
          id: string
          message_id: string
          read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          message_id: string
          read_at?: string
          user_id: string
        }
        Update: {
          id?: string
          message_id?: string
          read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_reads_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "event_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_reads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_reads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      native_auth_handoffs: {
        Row: {
          challenge: string
          created_at: string
          refresh_token: string
        }
        ComputedFields: never
        Insert: {
          challenge: string
          created_at?: string
          refresh_token: string
        }
        Update: {
          challenge?: string
          created_at?: string
          refresh_token?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          actor_id: string | null
          body: string | null
          created_at: string
          id: string
          is_read: boolean
          recipient_id: string
          ref_id: string | null
          ref_type: string | null
          title: string
          type: Database["public"]["Enums"]["notification_type"]
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          body?: string | null
          created_at?: string
          id?: string
          is_read?: boolean
          recipient_id: string
          ref_id?: string | null
          ref_type?: string | null
          title: string
          type: Database["public"]["Enums"]["notification_type"]
        }
        Update: {
          actor_id?: string | null
          body?: string | null
          created_at?: string
          id?: string
          is_read?: boolean
          recipient_id?: string
          ref_id?: string | null
          ref_type?: string | null
          title?: string
          type?: Database["public"]["Enums"]["notification_type"]
        }
        Relationships: [
          {
            foreignKeyName: "notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      offer_activations: {
        Row: {
          activated_at: string
          claim_token: string
          expiry_reminded_at: string | null
          id: string
          offer_id: string
          profile_id: string
          redeemed_at: string | null
          redeemed_by: string | null
          short_code: string
          status: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string
          claim_token: string
          expiry_reminded_at?: string | null
          id?: string
          offer_id: string
          profile_id: string
          redeemed_at?: string | null
          redeemed_by?: string | null
          short_code: string
          status?: string
        }
        Update: {
          activated_at?: string
          claim_token?: string
          expiry_reminded_at?: string | null
          id?: string
          offer_id?: string
          profile_id?: string
          redeemed_at?: string | null
          redeemed_by?: string | null
          short_code?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "offer_activations_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "venue_offers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offer_activations_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offer_activations_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offer_activations_redeemed_by_fkey"
            columns: ["redeemed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offer_activations_redeemed_by_fkey"
            columns: ["redeemed_by"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      outbox_events: {
        Row: {
          attempts: number
          created_at: string
          error_message: string | null
          event_type: string
          id: string
          max_attempts: number
          payload: NonNullable<Json>
          processed_at: string | null
          status: Database["public"]["Enums"]["outbox_status"]
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          error_message?: string | null
          event_type: string
          id?: string
          max_attempts?: number
          payload?: NonNullable<Json>
          processed_at?: string | null
          status?: Database["public"]["Enums"]["outbox_status"]
        }
        Update: {
          attempts?: number
          created_at?: string
          error_message?: string | null
          event_type?: string
          id?: string
          max_attempts?: number
          payload?: NonNullable<Json>
          processed_at?: string | null
          status?: Database["public"]["Enums"]["outbox_status"]
        }
        Relationships: []
      }
      point_ledger: {
        Row: {
          created_at: string
          delta: number
          id: string
          profile_id: string
          reason: string
          ref_id: string | null
          ref_type: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delta: number
          id?: string
          profile_id: string
          reason: string
          ref_id?: string | null
          ref_type?: string | null
        }
        Update: {
          created_at?: string
          delta?: number
          id?: string
          profile_id?: string
          reason?: string
          ref_id?: string | null
          ref_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "point_ledger_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "point_ledger_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      post_media: {
        Row: {
          created_at: string
          height: number | null
          id: string
          media_type: string
          media_url: string
          post_id: string
          sort_order: number
          width: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          height?: number | null
          id?: string
          media_type?: string
          media_url: string
          post_id: string
          sort_order?: number
          width?: number | null
        }
        Update: {
          created_at?: string
          height?: number | null
          id?: string
          media_type?: string
          media_url?: string
          post_id?: string
          sort_order?: number
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "post_media_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          author_id: string
          caption: string | null
          city: string | null
          city_id: string | null
          comments_count: number
          created_at: string
          crowd_level: number | null
          deleted_at: string | null
          event_id: string | null
          expires_at: string | null
          id: string
          is_moment_x: boolean
          latitude: number | null
          likes_count: number
          location_id: string | null
          location_name: string | null
          longitude: number | null
          media_type: string
          media_url: string
          mood: number | null
          music_artist: string | null
          music_fit: boolean | null
          music_title: string | null
          music_url: string | null
          on_site_verified: boolean
          post_type: Database["public"]["Enums"]["post_type"]
          posted_as_venue_id: string | null
          venue_id: string | null
        }
        ComputedFields: never
        Insert: {
          author_id: string
          caption?: string | null
          city?: string | null
          city_id?: string | null
          comments_count?: number
          created_at?: string
          crowd_level?: number | null
          deleted_at?: string | null
          event_id?: string | null
          expires_at?: string | null
          id?: string
          is_moment_x?: boolean
          latitude?: number | null
          likes_count?: number
          location_id?: string | null
          location_name?: string | null
          longitude?: number | null
          media_type?: string
          media_url: string
          mood?: number | null
          music_artist?: string | null
          music_fit?: boolean | null
          music_title?: string | null
          music_url?: string | null
          on_site_verified?: boolean
          post_type?: Database["public"]["Enums"]["post_type"]
          posted_as_venue_id?: string | null
          venue_id?: string | null
        }
        Update: {
          author_id?: string
          caption?: string | null
          city?: string | null
          city_id?: string | null
          comments_count?: number
          created_at?: string
          crowd_level?: number | null
          deleted_at?: string | null
          event_id?: string | null
          expires_at?: string | null
          id?: string
          is_moment_x?: boolean
          latitude?: number | null
          likes_count?: number
          location_id?: string | null
          location_name?: string | null
          longitude?: number | null
          media_type?: string
          media_url?: string
          mood?: number | null
          music_artist?: string | null
          music_fit?: boolean | null
          music_title?: string | null
          music_url?: string | null
          on_site_verified?: boolean
          post_type?: Database["public"]["Enums"]["post_type"]
          posted_as_venue_id?: string | null
          venue_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_posted_as_venue_id_fkey"
            columns: ["posted_as_venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      privacy_settings: {
        Row: {
          created_at: string
          discover_visible: boolean
          dm_policy: Database["public"]["Enums"]["dm_policy"]
          hide_event_attendance: boolean
          id: string
          location_enabled: boolean
          online_status_visible: boolean
          profile_id: string
          profile_visibility: Database["public"]["Enums"]["visibility_level"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          discover_visible?: boolean
          dm_policy?: Database["public"]["Enums"]["dm_policy"]
          hide_event_attendance?: boolean
          id?: string
          location_enabled?: boolean
          online_status_visible?: boolean
          profile_id: string
          profile_visibility?: Database["public"]["Enums"]["visibility_level"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          discover_visible?: boolean
          dm_policy?: Database["public"]["Enums"]["dm_policy"]
          hide_event_attendance?: boolean
          id?: string
          location_enabled?: boolean
          online_status_visible?: boolean
          profile_id?: string
          profile_visibility?: Database["public"]["Enums"]["visibility_level"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "privacy_settings_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "privacy_settings_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_subscriptions: {
        Row: {
          created_at: string
          subscriber_id: string
          target_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          subscriber_id: string
          target_id: string
        }
        Update: {
          created_at?: string
          subscriber_id?: string
          target_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_subscriptions_subscriber_id_fkey"
            columns: ["subscriber_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_subscriptions_subscriber_id_fkey"
            columns: ["subscriber_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_subscriptions_target_id_fkey"
            columns: ["target_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_subscriptions_target_id_fkey"
            columns: ["target_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          address: string | null
          age: number | null
          app_tour_completed_at: string | null
          avatar_url: string | null
          bio: string | null
          birthdate: string | null
          cities: string[]
          city: string | null
          closes_at: string | null
          created_at: string
          display_name: string
          favorite_artist: string | null
          favorite_drink: string | null
          id: string
          is_verified: boolean
          music_genres: string[] | null
          onboarding_complete: boolean | null
          onboarding_step: number
          opens_at: string | null
          party_vibe_score: number | null
          perfect_evening: string | null
          persona_color: string | null
          persona_text: string | null
          price_segment: string | null
          profile_type: Database["public"]["Enums"]["profile_type"]
          role: string | null
          show_attendance: boolean
          show_badge_in_bio: boolean
          show_sc_in_bio: boolean
          social_cloud_points: number
          spot_types: string[] | null
          updated_at: string
          user_id: string
          username: string
          venue_description: string | null
          venue_name: string | null
          venue_type: string | null
          vibes: string[] | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          age?: number | null
          app_tour_completed_at?: string | null
          avatar_url?: string | null
          bio?: string | null
          birthdate?: string | null
          cities?: string[]
          city?: string | null
          closes_at?: string | null
          created_at?: string
          display_name: string
          favorite_artist?: string | null
          favorite_drink?: string | null
          id?: string
          is_verified?: boolean
          music_genres?: string[] | null
          onboarding_complete?: boolean | null
          onboarding_step?: number
          opens_at?: string | null
          party_vibe_score?: number | null
          perfect_evening?: string | null
          persona_color?: string | null
          persona_text?: string | null
          price_segment?: string | null
          profile_type?: Database["public"]["Enums"]["profile_type"]
          role?: string | null
          show_attendance?: boolean
          show_badge_in_bio?: boolean
          show_sc_in_bio?: boolean
          social_cloud_points?: number
          spot_types?: string[] | null
          updated_at?: string
          user_id: string
          username: string
          venue_description?: string | null
          venue_name?: string | null
          venue_type?: string | null
          vibes?: string[] | null
        }
        Update: {
          address?: string | null
          age?: number | null
          app_tour_completed_at?: string | null
          avatar_url?: string | null
          bio?: string | null
          birthdate?: string | null
          cities?: string[]
          city?: string | null
          closes_at?: string | null
          created_at?: string
          display_name?: string
          favorite_artist?: string | null
          favorite_drink?: string | null
          id?: string
          is_verified?: boolean
          music_genres?: string[] | null
          onboarding_complete?: boolean | null
          onboarding_step?: number
          opens_at?: string | null
          party_vibe_score?: number | null
          perfect_evening?: string | null
          persona_color?: string | null
          persona_text?: string | null
          price_segment?: string | null
          profile_type?: Database["public"]["Enums"]["profile_type"]
          role?: string | null
          show_attendance?: boolean
          show_badge_in_bio?: boolean
          show_sc_in_bio?: boolean
          social_cloud_points?: number
          spot_types?: string[] | null
          updated_at?: string
          user_id?: string
          username?: string
          venue_description?: string | null
          venue_name?: string | null
          venue_type?: string | null
          vibes?: string[] | null
        }
        Relationships: []
      }
      push_preferences: {
        Row: {
          enabled: boolean
          event_enabled: boolean
          event_reminders: boolean
          friends_going: boolean
          id: string
          lifecycle_enabled: boolean
          messages: boolean
          profile_id: string
          quiet_hours_end: number
          quiet_hours_start: number
          social_enabled: boolean
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          event_enabled?: boolean
          event_reminders?: boolean
          friends_going?: boolean
          id?: string
          lifecycle_enabled?: boolean
          messages?: boolean
          profile_id: string
          quiet_hours_end?: number
          quiet_hours_start?: number
          social_enabled?: boolean
          timezone?: string
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          event_enabled?: boolean
          event_reminders?: boolean
          friends_going?: boolean
          id?: string
          lifecycle_enabled?: boolean
          messages?: boolean
          profile_id?: string
          quiet_hours_end?: number
          quiet_hours_start?: number
          social_enabled?: boolean
          timezone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_preferences_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_preferences_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      push_sends: {
        Row: {
          body: string | null
          category: string
          created_at: string
          dedupe_key: string
          id: string
          profile_id: string
          status: string
          title: string
          trigger_key: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          category: string
          created_at?: string
          dedupe_key: string
          id?: string
          profile_id: string
          status?: string
          title: string
          trigger_key: string
          url?: string | null
        }
        Update: {
          body?: string | null
          category?: string
          created_at?: string
          dedupe_key?: string
          id?: string
          profile_id?: string
          status?: string
          title?: string
          trigger_key?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "push_sends_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_sends_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      push_tokens: {
        Row: {
          created_at: string
          id: string
          last_seen: string
          platform: string
          profile_id: string
          token: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_seen?: string
          platform: string
          profile_id: string
          token: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          last_seen?: string
          platform?: string
          profile_id?: string
          token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_tokens_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_tokens_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_shares: {
        Row: {
          channel: string
          context: string | null
          created_at: string
          id: string
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          channel?: string
          context?: string | null
          created_at?: string
          id?: string
          profile_id: string
        }
        Update: {
          channel?: string
          context?: string | null
          created_at?: string
          id?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "referral_shares_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referral_shares_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      referrals: {
        Row: {
          created_at: string
          id: string
          referred_profile_id: string
          referrer_profile_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          referred_profile_id: string
          referrer_profile_id: string
        }
        Update: {
          created_at?: string
          id?: string
          referred_profile_id?: string
          referrer_profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "referrals_referred_profile_id_fkey"
            columns: ["referred_profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_referred_profile_id_fkey"
            columns: ["referred_profile_id"]
            isOneToOne: true
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_referrer_profile_id_fkey"
            columns: ["referrer_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_referrer_profile_id_fkey"
            columns: ["referrer_profile_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          created_at: string
          id: string
          note: string | null
          reason: Database["public"]["Enums"]["report_reason"]
          reporter_id: string
          reviewed_at: string | null
          status: Database["public"]["Enums"]["report_status"]
          target_id: string
          target_type: Database["public"]["Enums"]["report_target"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          note?: string | null
          reason: Database["public"]["Enums"]["report_reason"]
          reporter_id: string
          reviewed_at?: string | null
          status?: Database["public"]["Enums"]["report_status"]
          target_id: string
          target_type: Database["public"]["Enums"]["report_target"]
        }
        Update: {
          created_at?: string
          id?: string
          note?: string | null
          reason?: Database["public"]["Enums"]["report_reason"]
          reporter_id?: string
          reviewed_at?: string | null
          status?: Database["public"]["Enums"]["report_status"]
          target_id?: string
          target_type?: Database["public"]["Enums"]["report_target"]
        }
        Relationships: [
          {
            foreignKeyName: "reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      review_invitations: {
        Row: {
          created_at: string
          digest_sent_at: string | null
          expires_at: string
          id: string
          night: string
          profile_id: string
          proof_type: string
          reminded_at: string | null
          status: string
          venue_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          digest_sent_at?: string | null
          expires_at?: string
          id?: string
          night: string
          profile_id: string
          proof_type: string
          reminded_at?: string | null
          status?: string
          venue_id: string
        }
        Update: {
          created_at?: string
          digest_sent_at?: string | null
          expires_at?: string
          id?: string
          night?: string
          profile_id?: string
          proof_type?: string
          reminded_at?: string | null
          status?: string
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "review_invitations_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "review_invitations_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "review_invitations_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      room_members: {
        Row: {
          id: string
          joined_at: string
          role: string
          room_id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          joined_at?: string
          role?: string
          room_id: string
          status?: string
          user_id: string
        }
        Update: {
          id?: string
          joined_at?: string
          role?: string
          room_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "room_members_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "room_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "room_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      room_posts: {
        Row: {
          author_id: string
          content: string
          created_at: string
          id: string
          room_id: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          content: string
          created_at?: string
          id?: string
          room_id: string
        }
        Update: {
          author_id?: string
          content?: string
          created_at?: string
          id?: string
          room_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "room_posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "room_posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "room_posts_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      room_recurring_events: {
        Row: {
          address: string | null
          created_at: string
          day_of_month: number | null
          day_of_week: number | null
          id: string
          is_active: boolean
          location_name: string | null
          recurrence: string
          room_id: string
          time_of_day: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          day_of_month?: number | null
          day_of_week?: number | null
          id?: string
          is_active?: boolean
          location_name?: string | null
          recurrence?: string
          room_id: string
          time_of_day?: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          created_at?: string
          day_of_month?: number | null
          day_of_week?: number | null
          id?: string
          is_active?: boolean
          location_name?: string | null
          recurrence?: string
          room_id?: string
          time_of_day?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "room_recurring_events_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      rooms: {
        Row: {
          activity: string | null
          address: string | null
          category: string
          chat_policy: string
          city: string | null
          cover_image_url: string | null
          created_at: string
          description: string | null
          hoster_id: string
          id: string
          is_active: boolean
          latitude: number | null
          location_name: string | null
          longitude: number | null
          name: string
          requires_approval: boolean
          updated_at: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          activity?: string | null
          address?: string | null
          category?: string
          chat_policy?: string
          city?: string | null
          cover_image_url?: string | null
          created_at?: string
          description?: string | null
          hoster_id: string
          id?: string
          is_active?: boolean
          latitude?: number | null
          location_name?: string | null
          longitude?: number | null
          name: string
          requires_approval?: boolean
          updated_at?: string
          visibility?: string
        }
        Update: {
          activity?: string | null
          address?: string | null
          category?: string
          chat_policy?: string
          city?: string | null
          cover_image_url?: string | null
          created_at?: string
          description?: string | null
          hoster_id?: string
          id?: string
          is_active?: boolean
          latitude?: number | null
          location_name?: string | null
          longitude?: number | null
          name?: string
          requires_approval?: boolean
          updated_at?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "rooms_hoster_id_fkey"
            columns: ["hoster_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rooms_hoster_id_fkey"
            columns: ["hoster_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      stamp_card_members: {
        Row: {
          card_id: string
          created_at: string
          id: string
          last_stamp_at: string | null
          last_stamp_night: string | null
          muted: boolean
          profile_id: string
          qr_token: string
          short_code: string
          stamps: number
        }
        ComputedFields: never
        Insert: {
          card_id: string
          created_at?: string
          id?: string
          last_stamp_at?: string | null
          last_stamp_night?: string | null
          muted?: boolean
          profile_id: string
          qr_token: string
          short_code: string
          stamps?: number
        }
        Update: {
          card_id?: string
          created_at?: string
          id?: string
          last_stamp_at?: string | null
          last_stamp_night?: string | null
          muted?: boolean
          profile_id?: string
          qr_token?: string
          short_code?: string
          stamps?: number
        }
        Relationships: [
          {
            foreignKeyName: "stamp_card_members_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "venue_stamp_cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stamp_card_members_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stamp_card_members_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      stamp_card_private: {
        Row: {
          card_id: string
          counter_token: string
          last_message_on: string | null
          message_days: number[]
          message_frequency: string
          message_text: string | null
          message_time: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          card_id: string
          counter_token: string
          last_message_on?: string | null
          message_days?: number[]
          message_frequency?: string
          message_text?: string | null
          message_time?: string
          updated_at?: string
        }
        Update: {
          card_id?: string
          counter_token?: string
          last_message_on?: string | null
          message_days?: number[]
          message_frequency?: string
          message_text?: string | null
          message_time?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stamp_card_private_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: true
            referencedRelation: "venue_stamp_cards"
            referencedColumns: ["id"]
          },
        ]
      }
      stamp_card_rewards: {
        Row: {
          earned_at: string
          id: string
          member_id: string
          qr_token: string
          redeemed_at: string | null
          redeemed_by: string | null
          reward: string
          short_code: string
          status: string
        }
        ComputedFields: never
        Insert: {
          earned_at?: string
          id?: string
          member_id: string
          qr_token: string
          redeemed_at?: string | null
          redeemed_by?: string | null
          reward: string
          short_code: string
          status?: string
        }
        Update: {
          earned_at?: string
          id?: string
          member_id?: string
          qr_token?: string
          redeemed_at?: string | null
          redeemed_by?: string | null
          reward?: string
          short_code?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "stamp_card_rewards_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "stamp_card_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stamp_card_rewards_redeemed_by_fkey"
            columns: ["redeemed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stamp_card_rewards_redeemed_by_fkey"
            columns: ["redeemed_by"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      stamp_scans: {
        Row: {
          card_id: string | null
          created_at: string
          id: string
          member_id: string | null
          method: string
          result: string
          scanned_by: string | null
          scanner_user_id: string | null
          venue_id: string | null
        }
        ComputedFields: never
        Insert: {
          card_id?: string | null
          created_at?: string
          id?: string
          member_id?: string | null
          method?: string
          result: string
          scanned_by?: string | null
          scanner_user_id?: string | null
          venue_id?: string | null
        }
        Update: {
          card_id?: string | null
          created_at?: string
          id?: string
          member_id?: string | null
          method?: string
          result?: string
          scanned_by?: string | null
          scanner_user_id?: string | null
          venue_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stamp_scans_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "venue_stamp_cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stamp_scans_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "stamp_card_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stamp_scans_scanned_by_fkey"
            columns: ["scanned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stamp_scans_scanned_by_fkey"
            columns: ["scanned_by"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stamp_scans_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          cancel_at_period_end: boolean
          created_at: string
          current_period_end: string | null
          current_period_start: string | null
          environment: string
          id: string
          price_id: string
          product_id: string
          status: string
          stripe_customer_id: string
          stripe_subscription_id: string
          updated_at: string
          user_id: string
          venue_id: string | null
        }
        ComputedFields: never
        Insert: {
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          environment?: string
          id?: string
          price_id: string
          product_id: string
          status?: string
          stripe_customer_id: string
          stripe_subscription_id: string
          updated_at?: string
          user_id: string
          venue_id?: string | null
        }
        Update: {
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          environment?: string
          id?: string
          price_id?: string
          product_id?: string
          status?: string
          stripe_customer_id?: string
          stripe_subscription_id?: string
          updated_at?: string
          user_id?: string
          venue_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      timeline_items: {
        Row: {
          created_at: string
          id: string
          post_id: string
          score: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          post_id: string
          score?: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          post_id?: string
          score?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "timeline_items_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timeline_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timeline_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_card_assignments: {
        Row: {
          assigned_at: string
          assignment_version: string
          card_id: string
          created_at: string
          id: string
          position: number
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string
          assignment_version?: string
          card_id: string
          created_at?: string
          id?: string
          position: number
          profile_id: string
        }
        Update: {
          assigned_at?: string
          assignment_version?: string
          card_id?: string
          created_at?: string
          id?: string
          position?: number
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_card_assignments_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "card_pool"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_card_assignments_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_card_assignments_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_card_sets: {
        Row: {
          assigned_at: string
          assignment_version: string
          created_at: string
          id: string
          profile_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string
          assignment_version?: string
          created_at?: string
          id?: string
          profile_id: string
          updated_at?: string
        }
        Update: {
          assigned_at?: string
          assignment_version?: string
          created_at?: string
          id?: string
          profile_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_card_sets_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_card_sets_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_consents: {
        Row: {
          consent_type: string
          created_at: string
          granted: boolean
          id: string
          user_id: string
          version: string
        }
        ComputedFields: never
        Insert: {
          consent_type: string
          created_at?: string
          granted: boolean
          id?: string
          user_id: string
          version?: string
        }
        Update: {
          consent_type?: string
          created_at?: string
          granted?: boolean
          id?: string
          user_id?: string
          version?: string
        }
        Relationships: []
      }
      user_points: {
        Row: {
          id: string
          level: number
          points: number
          profile_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          level?: number
          points?: number
          profile_id: string
          updated_at?: string
        }
        Update: {
          id?: string
          level?: number
          points?: number
          profile_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_points_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_points_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_preferences: {
        Row: {
          budget_range: string | null
          frequency: string | null
          genres: string[]
          preferred_days: string[]
          updated_at: string
          user_id: string
          venue_types: string[]
        }
        ComputedFields: never
        Insert: {
          budget_range?: string | null
          frequency?: string | null
          genres?: string[]
          preferred_days?: string[]
          updated_at?: string
          user_id: string
          venue_types?: string[]
        }
        Update: {
          budget_range?: string | null
          frequency?: string | null
          genres?: string[]
          preferred_days?: string[]
          updated_at?: string
          user_id?: string
          venue_types?: string[]
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      venue_ads: {
        Row: {
          age_groups: string[]
          body: string | null
          created_at: string
          created_by: string
          drinks: string[]
          ends_at: string | null
          event_id: string | null
          genres: string[]
          id: string
          is_alcohol: boolean
          reach: string
          starts_at: string
          status: string
          target_cities: string[]
          target_city: string | null
          title: string
          updated_at: string
          venue_id: string
          venue_types: string[]
        }
        ComputedFields: never
        Insert: {
          age_groups?: string[]
          body?: string | null
          created_at?: string
          created_by?: string
          drinks?: string[]
          ends_at?: string | null
          event_id?: string | null
          genres?: string[]
          id?: string
          is_alcohol?: boolean
          reach?: string
          starts_at?: string
          status?: string
          target_cities?: string[]
          target_city?: string | null
          title: string
          updated_at?: string
          venue_id: string
          venue_types?: string[]
        }
        Update: {
          age_groups?: string[]
          body?: string | null
          created_at?: string
          created_by?: string
          drinks?: string[]
          ends_at?: string | null
          event_id?: string | null
          genres?: string[]
          id?: string
          is_alcohol?: boolean
          reach?: string
          starts_at?: string
          status?: string
          target_cities?: string[]
          target_city?: string | null
          title?: string
          updated_at?: string
          venue_id?: string
          venue_types?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "venue_ads_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_ads_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_agreements: {
        Row: {
          accepted_at: string
          agreement_version: string
          id: string
          user_id: string
          venue_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string
          agreement_version: string
          id?: string
          user_id: string
          venue_id: string
        }
        Update: {
          accepted_at?: string
          agreement_version?: string
          id?: string
          user_id?: string
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_agreements_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_business: {
        Row: {
          started_at: string
          started_by: string
          venue_id: string
        }
        ComputedFields: never
        Insert: {
          started_at?: string
          started_by: string
          venue_id: string
        }
        Update: {
          started_at?: string
          started_by?: string
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_business_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: true
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_members: {
        Row: {
          created_at: string
          role: string
          user_id: string
          venue_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          role?: string
          user_id: string
          venue_id: string
        }
        Update: {
          created_at?: string
          role?: string
          user_id?: string
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_members_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_offers: {
        Row: {
          auto_nearby: boolean
          category: string
          conditions: string | null
          created_at: string
          description: string | null
          display_text: string | null
          ends_at: string
          event_id: string | null
          id: string
          image_url: string | null
          max_activations: number | null
          min_age: number | null
          offer_type: string
          redemption_instruction: string | null
          starts_at: string
          status: string
          title: string
          updated_at: string
          venue_id: string
        }
        ComputedFields: never
        Insert: {
          auto_nearby?: boolean
          category?: string
          conditions?: string | null
          created_at?: string
          description?: string | null
          display_text?: string | null
          ends_at: string
          event_id?: string | null
          id?: string
          image_url?: string | null
          max_activations?: number | null
          min_age?: number | null
          offer_type: string
          redemption_instruction?: string | null
          starts_at?: string
          status?: string
          title: string
          updated_at?: string
          venue_id: string
        }
        Update: {
          auto_nearby?: boolean
          category?: string
          conditions?: string | null
          created_at?: string
          description?: string | null
          display_text?: string | null
          ends_at?: string
          event_id?: string | null
          id?: string
          image_url?: string | null
          max_activations?: number | null
          min_age?: number | null
          offer_type?: string
          redemption_instruction?: string | null
          starts_at?: string
          status?: string
          title?: string
          updated_at?: string
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_offers_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_offers_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_reviews: {
        Row: {
          comment: string | null
          comment_hidden: boolean
          created_at: string
          id: string
          invitation_id: string
          night: string
          points_awarded: number
          profile_id: string
          proof_type: string
          rating_drinks: number
          rating_music: number
          rating_overall: number
          rating_service: number
          rating_wait: number
          removed_reason: string | null
          replied_by: string | null
          reply_at: string | null
          reply_text: string | null
          status: string
          venue_id: string
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          comment_hidden?: boolean
          created_at?: string
          id?: string
          invitation_id: string
          night: string
          points_awarded?: number
          profile_id: string
          proof_type: string
          rating_drinks: number
          rating_music: number
          rating_overall: number
          rating_service: number
          rating_wait: number
          removed_reason?: string | null
          replied_by?: string | null
          reply_at?: string | null
          reply_text?: string | null
          status?: string
          venue_id: string
        }
        Update: {
          comment?: string | null
          comment_hidden?: boolean
          created_at?: string
          id?: string
          invitation_id?: string
          night?: string
          points_awarded?: number
          profile_id?: string
          proof_type?: string
          rating_drinks?: number
          rating_music?: number
          rating_overall?: number
          rating_service?: number
          rating_wait?: number
          removed_reason?: string | null
          replied_by?: string | null
          reply_at?: string | null
          reply_text?: string | null
          status?: string
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_reviews_invitation_id_fkey"
            columns: ["invitation_id"]
            isOneToOne: true
            referencedRelation: "review_invitations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_reviews_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_reviews_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_reviews_replied_by_fkey"
            columns: ["replied_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_reviews_replied_by_fkey"
            columns: ["replied_by"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_reviews_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_staff: {
        Row: {
          added_by: string | null
          created_at: string
          user_id: string
          venue_id: string
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          created_at?: string
          user_id: string
          venue_id: string
        }
        Update: {
          added_by?: string | null
          created_at?: string
          user_id?: string
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_staff_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_staff_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_staff_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_staff_invites: {
        Row: {
          code: string
          created_at: string
          created_by: string
          expires_at: string
          used_at: string | null
          used_by: string | null
          venue_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          created_by: string
          expires_at?: string
          used_at?: string | null
          used_by?: string | null
          venue_id: string
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string
          expires_at?: string
          used_at?: string | null
          used_by?: string | null
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_staff_invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_staff_invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_staff_invites_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_stamp_cards: {
        Row: {
          category: string
          created_at: string
          created_by: string | null
          ends_at: string | null
          id: string
          max_members: number | null
          min_age: number | null
          reward: string
          stamps_required: number
          status: string
          updated_at: string
          venue_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          max_members?: number | null
          min_age?: number | null
          reward: string
          stamps_required: number
          status?: string
          updated_at?: string
          venue_id: string
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          max_members?: number | null
          min_age?: number | null
          reward?: string
          stamps_required?: number
          status?: string
          updated_at?: string
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_stamp_cards_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_stamp_cards_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_stamp_cards_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_waitlist: {
        Row: {
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      venues: {
        Row: {
          address: string | null
          address_city: string | null
          address_skipped: boolean | null
          address_street: string | null
          address_zip: string | null
          capacity: number | null
          category: string
          city: string | null
          contact_name: string | null
          created_at: string
          day_pattern: string | null
          description: string | null
          id: string
          image_url: string | null
          imprint_url: string | null
          is_verified: boolean
          latitude: number | null
          logo_url: string | null
          longitude: number | null
          name: string
          offerings: string[] | null
          opening_hours: Json | null
          owner_profile_id: string | null
          phone: string | null
          price_tier: string | null
          register_number: string | null
          time_slots: string[] | null
          updated_at: string
          venue_type: string | null
          verification_status: string
          verification_tier: number | null
          verified_at: string | null
          website: string | null
          whatsapp_ok: boolean | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          address_city?: string | null
          address_skipped?: boolean | null
          address_street?: string | null
          address_zip?: string | null
          capacity?: number | null
          category: string
          city?: string | null
          contact_name?: string | null
          created_at?: string
          day_pattern?: string | null
          description?: string | null
          id?: string
          image_url?: string | null
          imprint_url?: string | null
          is_verified?: boolean
          latitude?: number | null
          logo_url?: string | null
          longitude?: number | null
          name: string
          offerings?: string[] | null
          opening_hours?: Json | null
          owner_profile_id?: string | null
          phone?: string | null
          price_tier?: string | null
          register_number?: string | null
          time_slots?: string[] | null
          updated_at?: string
          venue_type?: string | null
          verification_status?: string
          verification_tier?: number | null
          verified_at?: string | null
          website?: string | null
          whatsapp_ok?: boolean | null
        }
        Update: {
          address?: string | null
          address_city?: string | null
          address_skipped?: boolean | null
          address_street?: string | null
          address_zip?: string | null
          capacity?: number | null
          category?: string
          city?: string | null
          contact_name?: string | null
          created_at?: string
          day_pattern?: string | null
          description?: string | null
          id?: string
          image_url?: string | null
          imprint_url?: string | null
          is_verified?: boolean
          latitude?: number | null
          logo_url?: string | null
          longitude?: number | null
          name?: string
          offerings?: string[] | null
          opening_hours?: Json | null
          owner_profile_id?: string | null
          phone?: string | null
          price_tier?: string | null
          register_number?: string | null
          time_slots?: string[] | null
          updated_at?: string
          venue_type?: string | null
          verification_status?: string
          verification_tier?: number | null
          verified_at?: string | null
          website?: string | null
          whatsapp_ok?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "venues_owner_profile_id_fkey"
            columns: ["owner_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venues_owner_profile_id_fkey"
            columns: ["owner_profile_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      public_profiles: {
        Row: {
          avatar_url: string | null
          city: string | null
          display_name: string | null
          id: string | null
          username: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          city?: string | null
          display_name?: string | null
          id?: string | null
          username?: string | null
        }
        Update: {
          avatar_url?: string | null
          city?: string | null
          display_name?: string | null
          id?: string | null
          username?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      accept_staff_invite: {
        Args: { _code: string }
        Returns: {
          venue_id: string
          venue_name: string
        }[]
      }
      activate_stamp_card: { Args: { _card_id: string }; Returns: string }
      ad_age_group: { Args: { _age: number }; Returns: string }
      ad_candidates: {
        Args: { _profile_id: string }
        Returns: {
          ad_id: string
          parts: Json
          personalized: boolean
          score: number
          venue_id: string
        }[]
      }
      ad_decay: { Args: { _day: string }; Returns: number }
      ad_marketing_consent: { Args: { _user_id: string }; Returns: boolean }
      ad_signal_allowed: { Args: { _profile_id: string }; Returns: boolean }
      add_points: {
        Args: {
          p_delta: number
          p_profile_id: string
          p_reason: string
          p_ref_id?: string
          p_ref_type?: string
        }
        Returns: undefined
      }
      admin_get_post: {
        Args: { _post_id: string }
        Returns: {
          author_id: string
          caption: string
          deleted_at: string
          id: string
          media_url: string
        }[]
      }
      admin_hide_post: {
        Args: { _post_id: string; _report_id?: string }
        Returns: undefined
      }
      admin_moderate_review: {
        Args: { _action: string; _reason?: string; _review_id: string }
        Returns: undefined
      }
      admin_remove_review: {
        Args: { _reason: string; _review_id: string }
        Returns: undefined
      }
      admin_resolve_report: {
        Args: {
          _report_id: string
          _status: Database["public"]["Enums"]["report_status"]
        }
        Returns: undefined
      }
      admin_reviews_by_ids: {
        Args: { _ids: string[] }
        Returns: {
          author_username: string
          comment: string
          comment_hidden: boolean
          created_at: string
          guest_reports: number
          rating_overall: number
          reply_text: string
          review_id: string
          status: string
          venue_id: string
          venue_name: string
          venue_reports: number
        }[]
      }
      admin_set_venue_status: {
        Args: { _status: string; _venue_id: string }
        Returns: undefined
      }
      admin_venue_contacts: {
        Args: { _ids: string[] }
        Returns: {
          contact_name: string
          phone: string
          register_number: string
          venue_id: string
          whatsapp_ok: boolean
        }[]
      }
      answer_card: {
        Args: {
          _answer_text: string
          _batch_id: string
          _card_id: string
          _visibility?: string
        }
        Returns: string
      }
      apply_stamp: { Args: { _member_id: string }; Returns: string }
      archive_old_events: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      assign_user_cards: {
        Args: { _assignment_version?: string }
        Returns: string
      }
      award_night_bonus: {
        Args: { _night: string; _pid: string; _ref: string }
        Returns: number
      }
      award_review_points: {
        Args: {
          _delta: number
          _profile_id: string
          _reason: string
          _ref: string
        }
        Returns: undefined
      }
      award_social_cloud: {
        Args: { _reason: string; _ref_id?: string; _ref_type?: string }
        Returns: number
      }
      award_social_cloud_once: {
        Args: { _reason: string; _ref_id?: string; _ref_type?: string }
        Returns: number
      }
      bell_author_allowed: {
        Args: { _profile_id: string; _venue_id?: string }
        Returns: boolean
      }
      bell_recipients_for_offer: {
        Args: { _offer_id: string }
        Returns: {
          display_text: string
          offer_title: string
          subscriber_id: string
          venue_id: string
          venue_name: string
        }[]
      }
      bell_recipients_for_post: {
        Args: { _post_id: string }
        Returns: {
          author_id: string
          author_name: string
          is_story: boolean
          is_venue: boolean
          subscriber_id: string
        }[]
      }
      business_audience_dimension: {
        Args: {
          _city_people: string[]
          _dimension: string
          _people: string[]
          _with_city: boolean
        }
        Returns: Json
      }
      business_dashboard_counts: {
        Args: { _from: string; _to: string; _venue_id: string }
        Returns: Json
      }
      business_persona_city_people: {
        Args: { _city: string }
        Returns: {
          age_years: number
          genres: string[]
          id: string
        }[]
      }
      business_persona_dimension: {
        Args: { _dimension: string; _people: string[] }
        Returns: Json
      }
      business_profile_analytics_eligible: {
        Args: { _profile_id: string }
        Returns: boolean
      }
      calculate_level: { Args: { pts: number }; Returns: number }
      can_review_venue: {
        Args: { _profile_id: string; _venue_id: string }
        Returns: boolean
      }
      can_scan_venue: { Args: { _venue_id: string }; Returns: boolean }
      can_scan_venue_as: {
        Args: { _profile_id: string; _venue_id: string }
        Returns: boolean
      }
      can_see_event_private: { Args: { _event_id: string }; Returns: boolean }
      can_see_user: {
        Args: { target_id: string; viewer_id: string }
        Returns: boolean
      }
      can_send_dm: {
        Args: { recipient_id: string; sender_id: string }
        Returns: boolean
      }
      can_view_event_age: { Args: { _min_age: number }; Returns: boolean }
      can_view_profile: {
        Args: { target_id: string; viewer_id: string }
        Returns: boolean
      }
      canonical_city: { Args: { _name: string }; Returns: string }
      chat_request_status: { Args: { _a: string; _b: string }; Returns: string }
      check_nearby_deals: {
        Args: { _lat: number; _lng: number }
        Returns: {
          display_text: string
          distance_m: number
          offer_id: string
          title: string
          venue_id: string
          venue_name: string
        }[]
      }
      claim_deal: {
        Args: { _offer_id: string }
        Returns: {
          activation_id: string
          claim_token: string
          short_code: string
          status: string
        }[]
      }
      claim_native_auth_handoff: {
        Args: { _verifier: string }
        Returns: string
      }
      create_native_auth_handoff: {
        Args: { _challenge: string; _refresh_token: string }
        Returns: undefined
      }
      create_notification: {
        Args: {
          _actor: string
          _body?: string
          _recipient: string
          _ref_id?: string
          _ref_type?: string
          _title: string
          _type: Database["public"]["Enums"]["notification_type"]
        }
        Returns: undefined
      }
      create_staff_invite: {
        Args: { _venue_id: string }
        Returns: {
          code: string
          expires_at: string
        }[]
      }
      current_profile_id: { Args: Record<PropertyKey, never>; Returns: string }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      delete_expired_posts: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      dismiss_ad: { Args: { _ad_id: string }; Returns: undefined }
      dm_allowed: {
        Args: { _recipient: string; _sender: string }
        Returns: boolean
      }
      email_queue_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      event_heat: {
        Args: { _event_ids: string[] }
        Returns: {
          event_id: string
          going_count: number
          nearby_count: number
          nearby_going_count: number
          nearby_walkin_count: number
          onsite_post_count: number
          post_count: number
        }[]
      }
      event_private_address: { Args: { _event_id: string }; Returns: string }
      event_visible_attendees: {
        Args: { _event_id: string }
        Returns: string[]
      }
      feed_ads: {
        Args: { _limit?: number }
        Returns: {
          ad_id: string
          body: string
          event_id: string
          title: string
          venue_city: string
          venue_id: string
          venue_logo: string
          venue_name: string
        }[]
      }
      feed_for_you: {
        Args: { _before?: string; _city?: string; _limit?: number }
        Returns: {
          author_id: string
          caption: string | null
          city: string | null
          city_id: string | null
          comments_count: number
          created_at: string
          crowd_level: number | null
          deleted_at: string | null
          event_id: string | null
          expires_at: string | null
          id: string
          is_moment_x: boolean
          latitude: number | null
          likes_count: number
          location_id: string | null
          location_name: string | null
          longitude: number | null
          media_type: string
          media_url: string
          mood: number | null
          music_artist: string | null
          music_fit: boolean | null
          music_title: string | null
          music_url: string | null
          on_site_verified: boolean
          post_type: Database["public"]["Enums"]["post_type"]
          posted_as_venue_id: string | null
          venue_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "posts"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      feed_live_deals: {
        Args: Record<PropertyKey, never>
        Returns: {
          auto_nearby: boolean
          category: string
          conditions: string | null
          created_at: string
          description: string | null
          display_text: string | null
          ends_at: string
          event_id: string | null
          id: string
          image_url: string | null
          max_activations: number | null
          min_age: number | null
          offer_type: string
          redemption_instruction: string | null
          starts_at: string
          status: string
          title: string
          updated_at: string
          venue_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "venue_offers"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      geo_distance_m: {
        Args: { _lat1: number; _lat2: number; _lng1: number; _lng2: number }
        Returns: number
      }
      get_user_room_ids: { Args: { _profile_id: string }; Returns: string[] }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_blocked: {
        Args: { checker_id: string; target_id: string }
        Returns: boolean
      }
      is_event_owner: {
        Args: { _event_id: string; _profile_id: string }
        Returns: boolean
      }
      is_room_approved_member: {
        Args: { _room_id: string; _user_id: string }
        Returns: boolean
      }
      is_room_member: {
        Args: { _room_id: string; _user_id: string }
        Returns: boolean
      }
      is_venue_member: { Args: { _venue_id: string }; Returns: boolean }
      is_venue_owner: { Args: { _venue_id: string }; Returns: boolean }
      join_beta: {
        Args: {
          _consent: boolean
          _email: string
          _first_name: string
          _last_name: string
          _platform: string
          _source?: string
        }
        Returns: string
      }
      kick_process_outbox: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      list_venue_staff: {
        Args: { _venue_id: string }
        Returns: {
          avatar_url: string
          created_at: string
          display_name: string
          profile_id: string
          user_id: string
          username: string
        }[]
      }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      my_deal_wallet: {
        Args: Record<PropertyKey, never>
        Returns: {
          activated_at: string
          activation_id: string
          category: string
          claim_token: string
          conditions: string
          display_text: string
          ends_at: string
          image_url: string
          offer_id: string
          offer_type: string
          redeemed_at: string
          redemption_instruction: string
          short_code: string
          starts_at: string
          status: string
          title: string
          venue_id: string
          venue_image_url: string
          venue_name: string
        }[]
      }
      my_location_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          decided: boolean
          enabled: boolean
        }[]
      }
      my_open_reviews: {
        Args: Record<PropertyKey, never>
        Returns: {
          expires_at: string
          invitation_id: string
          night: string
          proof_type: string
          venue_id: string
          venue_image_url: string
          venue_name: string
        }[]
      }
      my_scan_venues: {
        Args: Record<PropertyKey, never>
        Returns: {
          is_staff_only: boolean
          venue_id: string
          venue_name: string
        }[]
      }
      my_stamp_cards: {
        Args: Record<PropertyKey, never>
        Returns: {
          card_ended: boolean
          card_id: string
          card_status: string
          category: string
          ends_at: string
          last_stamp_at: string
          member_id: string
          muted: boolean
          qr_token: string
          reward: string
          reward_earned_at: string
          reward_id: string
          reward_qr_token: string
          reward_short_code: string
          reward_text: string
          reward_valid_until: string
          rewards_redeemed: number
          short_code: string
          stamped_tonight: boolean
          stamps: number
          stamps_required: number
          venue_id: string
          venue_image_url: string
          venue_name: string
        }[]
      }
      nearest_city: {
        Args: { _lat: number; _lng: number; _max_km?: number }
        Returns: string
      }
      new_counter_token: { Args: Record<PropertyKey, never>; Returns: string }
      nightlife_night: { Args: { _ts: string }; Returns: string }
      offer_activation_count: { Args: { _offer_id: string }; Returns: number }
      offers_remaining: {
        Args: { _offer_ids: string[] }
        Returns: {
          offer_id: string
          remaining: number
          taken: number
        }[]
      }
      on_site_problem: {
        Args: {
          _accuracy: number
          _lat: number
          _lng: number
          _pid: string
          _venue_id: string
        }
        Returns: string
      }
      open_review_invitation: {
        Args: {
          _at: string
          _profile_id: string
          _proof: string
          _venue_id: string
        }
        Returns: undefined
      }
      owner_stamp_card_settings: {
        Args: { _venue_id: string }
        Returns: {
          card_id: string
          counter_token: string
          ends_at: string
          max_members: number
          members: number
          message_days: number[]
          message_frequency: string
          message_text: string
          message_time: string
          venue_has_location: boolean
        }[]
      }
      pause_venue_ads_over_limit: {
        Args: { _venue_id: string }
        Returns: number
      }
      ping_event_presence: {
        Args: { _lat: number; _lng: number }
        Returns: number
      }
      purge_user_data: { Args: { _user_id: string }; Returns: undefined }
      queue_deal_expiry_reminders: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      queue_stamp_card_messages: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      random_code: { Args: { _len: number }; Returns: string }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      record_ad_click: { Args: { _ad_id: string }; Returns: undefined }
      record_ad_impression: { Args: { _ad_id: string }; Returns: undefined }
      record_ad_interest: { Args: { _venue_id: string }; Returns: undefined }
      record_ad_search: { Args: { _term: string }; Returns: undefined }
      redeem_deal: {
        Args: { _code: string; _venue_id: string }
        Returns: {
          category: string
          display_text: string
          guest_avatar_url: string
          guest_display_name: string
          guest_username: string
          offer_id: string
          offer_title: string
          offer_type: string
          redeemed_at: string
          result: string
        }[]
      }
      redeem_deal_by_hold: {
        Args: {
          _accuracy?: number
          _activation_id: string
          _lat: number
          _lng: number
        }
        Returns: {
          display_text: string
          offer_title: string
          redeemed_at: string
          result: string
          venue_name: string
        }[]
      }
      redeem_stamp_reward_by_hold: {
        Args: {
          _accuracy?: number
          _lat: number
          _lng: number
          _reward_id: string
        }
        Returns: {
          redeemed_at: string
          result: string
          reward: string
          venue_name: string
        }[]
      }
      remove_venue_staff: {
        Args: { _user_id: string; _venue_id: string }
        Returns: undefined
      }
      reply_to_review: {
        Args: { _review_id: string; _text: string }
        Returns: undefined
      }
      report_card_batch: {
        Args: { _batch_id: string; _details?: string; _reason: string }
        Returns: undefined
      }
      resolve_post_city: {
        Args: {
          _author_id: string
          _event_id: string
          _lat: number
          _lng: number
          _posted_as_venue_id: string
          _venue_id: string
        }
        Returns: string
      }
      respond_card_batch: {
        Args: { _accept: boolean; _batch_id: string }
        Returns: string
      }
      review_report_counts_as_guest: {
        Args: { _reporter: string; _venue_id: string }
        Returns: boolean
      }
      rotate_stamp_counter_token: {
        Args: { _card_id: string }
        Returns: string
      }
      save_stamp_card: {
        Args: {
          _category: string
          _reward: string
          _stamps_required: number
          _venue_id: string
        }
        Returns: string
      }
      scan_stamp_code: {
        Args: { _code: string; _venue_id: string }
        Returns: {
          at: string
          guest_avatar_url: string
          guest_display_name: string
          guest_username: string
          open_rewards: number
          result: string
          reward: string
          stamps: number
          stamps_required: number
        }[]
      }
      send_card_batch: {
        Args: {
          _card_ids: string[]
          _event_id?: string
          _message?: string
          _recipient_id: string
          _venue_id?: string
        }
        Returns: string
      }
      send_review_digests: { Args: Record<PropertyKey, never>; Returns: number }
      set_account_type: { Args: { _type: string }; Returns: undefined }
      set_event_private_address: {
        Args: { _address: string; _event_id: string }
        Returns: undefined
      }
      set_location_enabled: {
        Args: { _enabled: boolean; _source?: string }
        Returns: boolean
      }
      set_stamp_card_messages: {
        Args: {
          _card_id: string
          _days: number[]
          _frequency: string
          _text: string
          _time: string
        }
        Returns: undefined
      }
      set_stamp_card_muted: {
        Args: { _member_id: string; _muted: boolean }
        Returns: undefined
      }
      set_stamp_card_options: {
        Args: { _card_id: string; _ends_at: string; _max_members: number }
        Returns: undefined
      }
      set_stamp_card_status: {
        Args: { _card_id: string; _status: string }
        Returns: undefined
      }
      skip_venue_review: { Args: { _invitation_id: string }; Returns: number }
      stamp_by_counter: {
        Args: { _accuracy?: number; _lat: number; _lng: number; _token: string }
        Returns: {
          card_id: string
          open_rewards: number
          result: string
          reward: string
          stamps: number
          stamps_required: number
          venue_id: string
          venue_name: string
        }[]
      }
      stamp_reward_valid_until: {
        Args: { _card_ends_at: string }
        Returns: string
      }
      start_venue_business: { Args: { _venue_id: string }; Returns: undefined }
      submit_venue_review: {
        Args: {
          _comment?: string
          _drinks: number
          _invitation_id: string
          _music: number
          _overall: number
          _service: number
          _wait: number
        }
        Returns: {
          night_bonus: number
          points: number
          review_id: string
        }[]
      }
      top_inviters: {
        Args: { _limit?: number }
        Returns: {
          avatar_url: string
          display_name: string
          joined_count: number
          profile_id: string
          username: string
        }[]
      }
      venue_ad_report: { Args: { _venue_id: string }; Returns: Json }
      venue_analytics_overview: {
        Args: { _since?: string }
        Returns: {
          event_views: number
          going: number
          interested: number
          linked_creators: number
          linked_posts: number
          map_opens: number
          offer_activations: number
          offer_impressions: number
          post_comments: number
          post_likes: number
          requests: number
          shares: number
          total_events: number
          upcoming_events: number
          venue_follows: number
          venue_profile_views: number
        }[]
      }
      venue_business_audience: {
        Args: { _range: string; _segment: string; _venue_id: string }
        Returns: Json
      }
      venue_business_dashboard: {
        Args: { _range: string; _venue_id: string }
        Returns: Json
      }
      venue_business_live: { Args: { _venue_id: string }; Returns: Json }
      venue_business_persona: {
        Args: {
          _age_max: number
          _age_min: number
          _genre: string
          _mode: string
          _venue_id: string
        }
        Returns: Json
      }
      venue_business_plan: { Args: { _venue_id: string }; Returns: string }
      venue_content_performance: {
        Args: { _limit?: number; _offset?: number; _since?: string }
        Returns: {
          comments: number
          created_at: string
          event_id: string
          event_name: string
          likes: number
          media_type: string
          media_url: string
          post_id: string
          venue_id: string
          views: number
        }[]
      }
      venue_event_performance: {
        Args: { _limit?: number; _offset?: number; _since?: string }
        Returns: {
          city: string
          comments: number
          ends_at: string
          event_id: string
          going: number
          interested: number
          likes: number
          name: string
          offer_activations: number
          posts: number
          requests: number
          shares: number
          starts_at: string
          views: number
        }[]
      }
      venue_offer_stats: {
        Args: { _venue_id: string }
        Returns: {
          activations: number
          ends_at: string
          event_id: string
          failed_scans: number
          max_activations: number
          offer_id: string
          redemptions: number
          starts_at: string
          status: string
          title: string
        }[]
      }
      venue_rating_summary: {
        Args: { _venue_id: string }
        Returns: {
          avg_drinks: number
          avg_music: number
          avg_overall: number
          avg_service: number
          avg_wait: number
          dist_1: number
          dist_2: number
          dist_3: number
          dist_4: number
          dist_5: number
          review_count: number
        }[]
      }
      venue_reviews_list: {
        Args: { _before?: string; _limit?: number; _venue_id: string }
        Returns: {
          author_avatar_url: string
          author_display_name: string
          author_profile_id: string
          author_username: string
          can_reply: boolean
          comment: string
          comment_hidden: boolean
          created_at: string
          night: string
          proof_type: string
          rating_drinks: number
          rating_music: number
          rating_overall: number
          rating_service: number
          rating_wait: number
          reply_at: string
          reply_text: string
          review_id: string
        }[]
      }
      venue_stamp_card_stats: {
        Args: { _venue_id: string }
        Returns: {
          members: number
          recent: Json
          rewards_earned: number
          rewards_redeemed: number
          stamps_7d: number
          stamps_total: number
        }[]
      }
      verify_post_location: {
        Args: { _lat: number; _lng: number; _post_id: string }
        Returns: boolean
      }
      viewer_age: { Args: Record<PropertyKey, never>; Returns: number }
    }
    Enums: {
      app_role: "guest" | "venue_owner" | "admin"
      dm_policy: "everyone" | "followers" | "nobody"
      dm_status: "pending" | "accepted" | "declined"
      event_category:
        | "club"
        | "house_party"
        | "bar"
        | "festival"
        | "concert"
        | "other"
        | "sport"
      invite_status: "invited" | "interested" | "accepted" | "declined"
      notification_type:
        | "like"
        | "comment"
        | "follow"
        | "event_invite"
        | "event_message"
        | "mention"
        | "level_up"
        | "moment_x_trending"
        | "message_request"
        | "event_join_request"
        | "event_created_by_followed_user"
        | "event_accepted"
        | "event_declined"
        | "bell_post"
        | "bell_deal"
        | "review_request"
        | "review_reply"
        | "deal_nearby"
        | "deal_expiring"
        | "stamp_message"
      outbox_status: "pending" | "processing" | "done" | "failed"
      post_type: "normal" | "moment_x"
      profile_type: "user" | "club" | "organizer" | "eventer"
      report_reason:
        | "spam"
        | "harassment"
        | "nudity"
        | "violence"
        | "illegal"
        | "other"
        | "fake"
        | "personal_data"
      report_status: "pending" | "reviewed" | "actioned" | "dismissed"
      report_target:
        | "post"
        | "profile"
        | "room"
        | "event"
        | "message"
        | "comment"
        | "review"
      visibility_level: "public" | "followers" | "private"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["guest", "venue_owner", "admin"],
      dm_policy: ["everyone", "followers", "nobody"],
      dm_status: ["pending", "accepted", "declined"],
      event_category: [
        "club",
        "house_party",
        "bar",
        "festival",
        "concert",
        "other",
        "sport",
      ],
      invite_status: ["invited", "interested", "accepted", "declined"],
      notification_type: [
        "like",
        "comment",
        "follow",
        "event_invite",
        "event_message",
        "mention",
        "level_up",
        "moment_x_trending",
        "message_request",
        "event_join_request",
        "event_created_by_followed_user",
        "event_accepted",
        "event_declined",
        "bell_post",
        "bell_deal",
        "review_request",
        "review_reply",
        "deal_nearby",
        "deal_expiring",
        "stamp_message",
      ],
      outbox_status: ["pending", "processing", "done", "failed"],
      post_type: ["normal", "moment_x"],
      profile_type: ["user", "club", "organizer", "eventer"],
      report_reason: [
        "spam",
        "harassment",
        "nudity",
        "violence",
        "illegal",
        "other",
        "fake",
        "personal_data",
      ],
      report_status: ["pending", "reviewed", "actioned", "dismissed"],
      report_target: [
        "post",
        "profile",
        "room",
        "event",
        "message",
        "comment",
        "review",
      ],
      visibility_level: ["public", "followers", "private"],
    },
  },
} as const
