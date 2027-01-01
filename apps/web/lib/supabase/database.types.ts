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
    PostgrestVersion: "14.5"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      address_lookups: {
        Row: {
          address: string | null
          community_id: string | null
          created_at: string
          filmed: boolean
          from_link: boolean
          id: string
          lat: number | null
          lng: number | null
          q: string
          source: string
          user_id: string | null
        }
        Insert: {
          address?: string | null
          community_id?: string | null
          created_at?: string
          filmed?: boolean
          from_link?: boolean
          id?: string
          lat?: number | null
          lng?: number | null
          q: string
          source: string
          user_id?: string | null
        }
        Update: {
          address?: string | null
          community_id?: string | null
          created_at?: string
          filmed?: boolean
          from_link?: boolean
          id?: string
          lat?: number | null
          lng?: number | null
          q?: string
          source?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "address_lookups_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_film_media: {
        Row: {
          bytes: number | null
          cf_video_id: string | null
          created_at: string
          duration_s: number | null
          film_id: string
          height: number | null
          id: string
          in_community: boolean
          kind: string
          lat: number | null
          lng: number | null
          poi_photo_id: string | null
          reason: string | null
          rights_confirmed_at: string
          status: string
          storage_path: string | null
          taken_at: string | null
          width: number | null
        }
        Insert: {
          bytes?: number | null
          cf_video_id?: string | null
          created_at?: string
          duration_s?: number | null
          film_id: string
          height?: number | null
          id?: string
          in_community?: boolean
          kind: string
          lat?: number | null
          lng?: number | null
          poi_photo_id?: string | null
          reason?: string | null
          rights_confirmed_at: string
          status?: string
          storage_path?: string | null
          taken_at?: string | null
          width?: number | null
        }
        Update: {
          bytes?: number | null
          cf_video_id?: string | null
          created_at?: string
          duration_s?: number | null
          film_id?: string
          height?: number | null
          id?: string
          in_community?: boolean
          kind?: string
          lat?: number | null
          lng?: number | null
          poi_photo_id?: string | null
          reason?: string | null
          rights_confirmed_at?: string
          status?: string
          storage_path?: string | null
          taken_at?: string | null
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "agent_film_media_film_id_fkey"
            columns: ["film_id"]
            isOneToOne: false
            referencedRelation: "agent_films"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_film_media_poi_photo_id_fkey"
            columns: ["poi_photo_id"]
            isOneToOne: false
            referencedRelation: "poi_photos"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_films: {
        Row: {
          active: boolean
          agent_id: string
          assembly_id: string | null
          community_id: string
          created_at: string
          id: string
          live_at: string | null
          portrait: boolean
          rejection_reason: string | null
          status: string
          submitted_at: string | null
          updated_at: string
          remake_requested_at: string | null
          show_name: boolean
          narration: string
        }
        Insert: {
          active?: boolean
          agent_id: string
          assembly_id?: string | null
          community_id: string
          created_at?: string
          id?: string
          live_at?: string | null
          portrait?: boolean
          rejection_reason?: string | null
          status?: string
          submitted_at?: string | null
          updated_at?: string
          remake_requested_at?: string | null
          show_name?: boolean
          narration?: string
        }
        Update: {
          active?: boolean
          agent_id?: string
          assembly_id?: string | null
          community_id?: string
          created_at?: string
          id?: string
          live_at?: string | null
          portrait?: boolean
          rejection_reason?: string | null
          status?: string
          submitted_at?: string | null
          updated_at?: string
          remake_requested_at?: string | null
          show_name?: boolean
          narration?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_films_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_films_assembly_id_fkey"
            columns: ["assembly_id"]
            isOneToOne: false
            referencedRelation: "tour_assemblies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_films_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_messages: {
        Row: {
          body: string
          by_link: boolean
          community_id: string | null
          created_at: string
          id: string
          listing_id: string | null
          media: Json
          question: string | null
          sender: string
          thread_id: string
        }
        Insert: {
          body: string
          by_link?: boolean
          community_id?: string | null
          created_at?: string
          id: string
          listing_id?: string | null
          media?: Json
          question?: string | null
          sender: string
          thread_id: string
        }
        Update: {
          body?: string
          by_link?: boolean
          community_id?: string | null
          created_at?: string
          id?: string
          listing_id?: string | null
          media?: Json
          question?: string | null
          sender?: string
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_messages_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_messages_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "agent_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_saved_picks: {
        Row: {
          agent_id: string
          city_ids: string[]
          community_ids: string[]
          created_at: string
          filters: Json
          id: string
          kind: string
          name: string
          reasons: Json
          updated_at: string
        }
        Insert: {
          agent_id: string
          city_ids?: string[]
          community_ids: string[]
          created_at?: string
          filters: Json
          id?: string
          kind?: string
          name: string
          reasons?: Json
          updated_at?: string
        }
        Update: {
          agent_id?: string
          city_ids?: string[]
          community_ids?: string[]
          created_at?: string
          filters?: Json
          id?: string
          kind?: string
          name?: string
          reasons?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_saved_picks_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_signups: {
        Row: {
          created_at: string
          email: string
          id: string
          place: string | null
          source: string | null
          wants: string
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          place?: string | null
          source?: string | null
          wants: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          place?: string | null
          source?: string | null
          wants?: string
        }
        Relationships: []
      }
      agent_threads: {
        Row: {
          agent_blocked_at: string | null
          agent_id: string
          agent_mailed_at: string | null
          agent_read_at: string | null
          buyer_blocked_at: string | null
          buyer_id: string | null
          buyer_mailed_at: string | null
          buyer_name: string | null
          buyer_read_at: string | null
          client_key: string | null
          created_at: string
          id: string
          joined_at: string | null
        }
        Insert: {
          agent_blocked_at?: string | null
          agent_id: string
          agent_mailed_at?: string | null
          agent_read_at?: string | null
          buyer_blocked_at?: string | null
          buyer_id?: string | null
          buyer_mailed_at?: string | null
          buyer_name?: string | null
          buyer_read_at?: string | null
          client_key?: string | null
          created_at?: string
          id?: string
          joined_at?: string | null
        }
        Update: {
          agent_blocked_at?: string | null
          agent_id?: string
          agent_mailed_at?: string | null
          agent_read_at?: string | null
          buyer_blocked_at?: string | null
          buyer_id?: string | null
          buyer_mailed_at?: string | null
          buyer_name?: string | null
          buyer_read_at?: string | null
          client_key?: string | null
          created_at?: string
          id?: string
          joined_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agent_threads_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
        ]
      }
      agents: {
        Row: {
          bio: string | null
          brokerage: string | null
          created_at: string
          email: string
          headshot_url: string | null
          id: string
          is_admin: boolean
          is_reviewer: boolean
          license_no: string | null
          name: string
          phone: string | null
          portrait_enabled: boolean
          slug: string
          super_admin: boolean
          updated_at: string
          user_id: string
          video_share_enabled: boolean
          watermark_off: boolean
          voice_id: string | null
          voice_created_at: string | null
        }
        Insert: {
          bio?: string | null
          brokerage?: string | null
          created_at?: string
          email: string
          headshot_url?: string | null
          id?: string
          is_admin?: boolean
          is_reviewer?: boolean
          license_no?: string | null
          name: string
          phone?: string | null
          portrait_enabled?: boolean
          slug: string
          super_admin?: boolean
          updated_at?: string
          user_id: string
          video_share_enabled?: boolean
          watermark_off?: boolean
          voice_id?: string | null
          voice_created_at?: string | null
        }
        Update: {
          bio?: string | null
          brokerage?: string | null
          created_at?: string
          email?: string
          headshot_url?: string | null
          id?: string
          is_admin?: boolean
          is_reviewer?: boolean
          license_no?: string | null
          name?: string
          phone?: string | null
          portrait_enabled?: boolean
          slug?: string
          super_admin?: boolean
          updated_at?: string
          user_id?: string
          video_share_enabled?: boolean
          watermark_off?: boolean
          voice_id?: string | null
          voice_created_at?: string | null
        }
        Relationships: []
      }
      ai_tour_videos: {
        Row: {
          aspect_ratio: string
          community_id: string
          cost_usd: number | null
          created_at: string
          duration_s: number
          error: string | null
          id: string
          input_photo_ids: string[]
          model: string
          poi_photo_id: string | null
          polling_url: string | null
          prompt: string
          provider_job_id: string | null
          status: string
          storage_path: string | null
          updated_at: string
        }
        Insert: {
          aspect_ratio?: string
          community_id: string
          cost_usd?: number | null
          created_at?: string
          duration_s?: number
          error?: string | null
          id?: string
          input_photo_ids?: string[]
          model: string
          poi_photo_id?: string | null
          polling_url?: string | null
          prompt: string
          provider_job_id?: string | null
          status?: string
          storage_path?: string | null
          updated_at?: string
        }
        Update: {
          aspect_ratio?: string
          community_id?: string
          cost_usd?: number | null
          created_at?: string
          duration_s?: number
          error?: string | null
          id?: string
          input_photo_ids?: string[]
          model?: string
          poi_photo_id?: string | null
          polling_url?: string | null
          prompt?: string
          provider_job_id?: string | null
          status?: string
          storage_path?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_tour_videos_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_tour_videos_poi_photo_id_fkey"
            columns: ["poi_photo_id"]
            isOneToOne: false
            referencedRelation: "poi_photos"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_usage_log: {
        Row: {
          agent_id: string
          created_at: string
          id: number
          kind: string
        }
        Insert: {
          agent_id: string
          created_at?: string
          id?: number
          kind: string
        }
        Update: {
          agent_id?: string
          created_at?: string
          id?: number
          kind?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_usage_log_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
        ]
      }
      app_feedback: {
        Row: {
          app_build: string | null
          app_version: string | null
          body: string
          city_id: string | null
          community_id: string | null
          created_at: string
          email: string | null
          emailed_at: string | null
          handled_at: string | null
          id: string
          install_id: string
          kind: string
          metro_area_id: string | null
          os: string | null
          screen: string
          screenshot_paths: string[]
          user_id: string | null
        }
        Insert: {
          app_build?: string | null
          app_version?: string | null
          body: string
          city_id?: string | null
          community_id?: string | null
          created_at?: string
          email?: string | null
          emailed_at?: string | null
          handled_at?: string | null
          id?: string
          install_id: string
          kind: string
          metro_area_id?: string | null
          os?: string | null
          screen: string
          screenshot_paths?: string[]
          user_id?: string | null
        }
        Update: {
          app_build?: string | null
          app_version?: string | null
          body?: string
          city_id?: string | null
          community_id?: string | null
          created_at?: string
          email?: string | null
          emailed_at?: string | null
          handled_at?: string | null
          id?: string
          install_id?: string
          kind?: string
          metro_area_id?: string | null
          os?: string | null
          screen?: string
          screenshot_paths?: string[]
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "app_feedback_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "app_feedback_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "app_feedback_metro_area_id_fkey"
            columns: ["metro_area_id"]
            isOneToOne: false
            referencedRelation: "metro_areas"
            referencedColumns: ["id"]
          },
        ]
      }
      app_release_status: {
        Row: {
          behind: Json
          build_label: string | null
          checked_at: string
          exact: boolean
          files_behind: number
          main_commit: string
          published_at: string
          runtime: string
          update_group: string
          update_message: string | null
        }
        Insert: {
          behind?: Json
          build_label?: string | null
          checked_at?: string
          exact: boolean
          files_behind: number
          main_commit: string
          published_at: string
          runtime: string
          update_group: string
          update_message?: string | null
        }
        Update: {
          behind?: Json
          build_label?: string | null
          checked_at?: string
          exact?: boolean
          files_behind?: number
          main_commit?: string
          published_at?: string
          runtime?: string
          update_group?: string
          update_message?: string | null
        }
        Relationships: []
      }
      area_metrics: {
        Row: {
          area_key: string
          area_kind: Database["public"]["Enums"]["area_kind"]
          area_name: string
          as_of: string
          created_at: string
          detail: Json | null
          estimated: boolean
          id: string
          metric: string
          source: string
          source_url: string | null
          state: string
          unit: string
          updated_at: string
          value: number
        }
        Insert: {
          area_key: string
          area_kind: Database["public"]["Enums"]["area_kind"]
          area_name: string
          as_of: string
          created_at?: string
          detail?: Json | null
          estimated?: boolean
          id?: string
          metric: string
          source: string
          source_url?: string | null
          state: string
          unit: string
          updated_at?: string
          value: number
        }
        Update: {
          area_key?: string
          area_kind?: Database["public"]["Enums"]["area_kind"]
          area_name?: string
          as_of?: string
          created_at?: string
          detail?: Json | null
          estimated?: boolean
          id?: string
          metric?: string
          source?: string
          source_url?: string | null
          state?: string
          unit?: string
          updated_at?: string
          value?: number
        }
        Relationships: []
      }
      basic_card_photos: {
        Row: {
          asked: number
          city_id: string | null
          community_id: string | null
          cover_at: string | null
          cover_by: string | null
          credit: string | null
          detail: Json
          id: string
          kind: string
          made_at: string
          metro_area_id: string | null
          miles: number | null
          name: string | null
          out_at: string | null
          out_by: string | null
          poi_photo_id: string | null
          position: number
          source: string
          storage_path: string | null
        }
        Insert: {
          asked: number
          city_id?: string | null
          community_id?: string | null
          cover_at?: string | null
          cover_by?: string | null
          credit?: string | null
          detail?: Json
          id?: string
          kind: string
          made_at?: string
          metro_area_id?: string | null
          miles?: number | null
          name?: string | null
          out_at?: string | null
          out_by?: string | null
          poi_photo_id?: string | null
          position: number
          source: string
          storage_path?: string | null
        }
        Update: {
          asked?: number
          city_id?: string | null
          community_id?: string | null
          cover_at?: string | null
          cover_by?: string | null
          credit?: string | null
          detail?: Json
          id?: string
          kind?: string
          made_at?: string
          metro_area_id?: string | null
          miles?: number | null
          name?: string | null
          out_at?: string | null
          out_by?: string | null
          poi_photo_id?: string | null
          position?: number
          source?: string
          storage_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "basic_card_photos_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "basic_card_photos_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "basic_card_photos_metro_area_id_fkey"
            columns: ["metro_area_id"]
            isOneToOne: false
            referencedRelation: "metro_areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "basic_card_photos_poi_photo_id_fkey"
            columns: ["poi_photo_id"]
            isOneToOne: false
            referencedRelation: "poi_photos"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_customers: {
        Row: {
          agent_id: string
          created_at: string
          stripe_customer_id: string
        }
        Insert: {
          agent_id: string
          created_at?: string
          stripe_customer_id: string
        }
        Update: {
          agent_id?: string
          created_at?: string
          stripe_customer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "billing_customers_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: true
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
        ]
      }
      buyer_tastes: {
        Row: {
          state: Json
          updated_at: string
          user_id: string
        }
        Insert: {
          state: Json
          updated_at?: string
          user_id: string
        }
        Update: {
          state?: Json
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      buyers: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          email: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      cities: {
        Row: {
          boundary: Json | null
          county: string | null
          cover_storage_path: string | null
          created_at: string
          description: string | null
          geo_unit_id: string | null
          highlights: Json
          id: string
          lat: number | null
          lng: number | null
          name: string
          page_data: Json | null
          profile: Json | null
          slug: string
          state: string
          status: string
          updated_at: string
          website: string | null
        }
        Insert: {
          boundary?: Json | null
          county?: string | null
          cover_storage_path?: string | null
          created_at?: string
          description?: string | null
          geo_unit_id?: string | null
          highlights?: Json
          id?: string
          lat?: number | null
          lng?: number | null
          name: string
          page_data?: Json | null
          profile?: Json | null
          slug: string
          state?: string
          status?: string
          updated_at?: string
          website?: string | null
        }
        Update: {
          boundary?: Json | null
          county?: string | null
          cover_storage_path?: string | null
          created_at?: string
          description?: string | null
          geo_unit_id?: string | null
          highlights?: Json
          id?: string
          lat?: number | null
          lng?: number | null
          name?: string
          page_data?: Json | null
          profile?: Json | null
          slug?: string
          state?: string
          status?: string
          updated_at?: string
          website?: string | null
        }
        Relationships: []
      }
      city_facts: {
        Row: {
          answer: string
          asked_by: string
          city_id: string
          dropped_at: string | null
          dropped_by: string | null
          found_at: string
          left_out: string | null
          line: string
          place: number
          plain_line: string | null
          plain_side: string | null
          plain_why: string | null
          side: string
          source: string
          tier: string | null
          tier_rank: number | null
          why: string
          worded_at: string | null
        }
        Insert: {
          answer: string
          asked_by: string
          city_id: string
          dropped_at?: string | null
          dropped_by?: string | null
          found_at: string
          left_out?: string | null
          line: string
          place: number
          plain_line?: string | null
          plain_side?: string | null
          plain_why?: string | null
          side: string
          source: string
          tier?: string | null
          tier_rank?: number | null
          why: string
          worded_at?: string | null
        }
        Update: {
          answer?: string
          asked_by?: string
          city_id?: string
          dropped_at?: string | null
          dropped_by?: string | null
          found_at?: string
          left_out?: string | null
          line?: string
          place?: number
          plain_line?: string | null
          plain_side?: string | null
          plain_why?: string | null
          side?: string
          source?: string
          tier?: string | null
          tier_rank?: number | null
          why?: string
          worded_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "city_facts_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
        ]
      }
      city_geo_units: {
        Row: {
          active_listings: number | null
          centroid_lat: number | null
          centroid_lng: number | null
          community_count: number
          hero_storage_path: string | null
          id: string
          level: string
          median_list_price: number | null
          median_sample_size: number | null
          name: string
          refreshed_at: string
          sample_community_names: string[] | null
          state: string
        }
        Insert: {
          active_listings?: number | null
          centroid_lat?: number | null
          centroid_lng?: number | null
          community_count: number
          hero_storage_path?: string | null
          id: string
          level?: string
          median_list_price?: number | null
          median_sample_size?: number | null
          name: string
          refreshed_at?: string
          sample_community_names?: string[] | null
          state: string
        }
        Update: {
          active_listings?: number | null
          centroid_lat?: number | null
          centroid_lng?: number | null
          community_count?: number
          hero_storage_path?: string | null
          id?: string
          level?: string
          median_list_price?: number | null
          median_sample_size?: number | null
          name?: string
          refreshed_at?: string
          sample_community_names?: string[] | null
          state?: string
        }
        Relationships: []
      }
      city_poi_photos: {
        Row: {
          city_id: string
          poi_photo_id: string
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
        }
        Insert: {
          city_id: string
          poi_photo_id: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Update: {
          city_id?: string
          poi_photo_id?: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "city_poi_photos_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "city_poi_photos_poi_photo_id_fkey"
            columns: ["poi_photo_id"]
            isOneToOne: false
            referencedRelation: "poi_photos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "city_poi_photos_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
        ]
      }
      city_pois: {
        Row: {
          ai_score: number | null
          city_id: string
          discovered_at: string
          distance_m: number | null
          intent_bucket: string
          poi_id: string
          reviewed_at: string | null
          status: string
        }
        Insert: {
          ai_score?: number | null
          city_id: string
          discovered_at?: string
          distance_m?: number | null
          intent_bucket: string
          poi_id: string
          reviewed_at?: string | null
          status?: string
        }
        Update: {
          ai_score?: number | null
          city_id?: string
          discovered_at?: string
          distance_m?: number | null
          intent_bucket?: string
          poi_id?: string
          reviewed_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "city_pois_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "city_pois_poi_id_fkey"
            columns: ["poi_id"]
            isOneToOne: false
            referencedRelation: "pois"
            referencedColumns: ["id"]
          },
        ]
      }
      city_home_facts: {
        Row: {
          city_id: string
          computed_at: string
          price: Json
          sales: number
          window_from: string
          window_to: string
        }
        Insert: {
          city_id: string
          computed_at?: string
          price: Json
          sales: number
          window_from: string
          window_to: string
        }
        Update: {
          city_id?: string
          computed_at?: string
          price?: Json
          sales?: number
          window_from?: string
          window_to?: string
        }
        Relationships: [
          {
            foreignKeyName: "city_home_facts_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: true
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
        ]
      }
      city_tour_assemblies: {
        Row: {
          audio_from: string | null
          bgm: Json | null
          body_stream_uid: string | null
          cf_stream_uid: string | null
          city_id: string
          created_at: string
          error: string | null
          id: string
          narration: Json | null
          ordered_clips: Json
          photos_dropped: Json
          picture_from: string | null
          run_id: string
          status: string
          updated_at: string
          video_url: string | null
        }
        Insert: {
          audio_from?: string | null
          bgm?: Json | null
          body_stream_uid?: string | null
          cf_stream_uid?: string | null
          city_id: string
          created_at?: string
          error?: string | null
          id?: string
          narration?: Json | null
          ordered_clips?: Json
          photos_dropped?: Json
          picture_from?: string | null
          run_id: string
          status?: string
          updated_at?: string
          video_url?: string | null
        }
        Update: {
          audio_from?: string | null
          bgm?: Json | null
          body_stream_uid?: string | null
          cf_stream_uid?: string | null
          city_id?: string
          created_at?: string
          error?: string | null
          id?: string
          narration?: Json | null
          ordered_clips?: Json
          photos_dropped?: Json
          picture_from?: string | null
          run_id?: string
          status?: string
          updated_at?: string
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "city_tour_assemblies_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "city_tour_assemblies_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "city_tour_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      city_tour_runs: {
        Row: {
          city_id: string
          created_at: string
          id: string
          status: string
          step_results: Json
          updated_at: string
        }
        Insert: {
          city_id: string
          created_at?: string
          id?: string
          status?: string
          step_results?: Json
          updated_at?: string
        }
        Update: {
          city_id?: string
          created_at?: string
          id?: string
          status?: string
          step_results?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "city_tour_runs_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
        ]
      }
      communities: {
        Row: {
          anchor_geom: unknown
          attributes: string[] | null
          avg_age: string | null
          avg_income: string | null
          boundary: Json | null
          boundary_geom: unknown
          boundary_source: string | null
          builder: string | null
          city: string | null
          county: string | null
          cover_storage_path: string | null
          cover_video_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          film_without_own_footage_at: string | null
          hero_image_url: string | null
          highlights: string[] | null
          hoa_fee_monthly: number | null
          homeowners_pct: string | null
          id: string
          interests: string[] | null
          kind: string
          lat: number | null
          lng: number | null
          median_home_value: string | null
          name: string
          narration_voice: string | null
          nearby: Json | null
          nextdoor_id: string | null
          nextdoor_slug: string | null
          nextdoor_url: string | null
          price_max: number | null
          price_min: number | null
          profile: Json | null
          property_types: string[] | null
          residents_count: string | null
          seeded_at: string | null
          slug: string
          source: string
          state: string
          status: string
          updated_at: string
          website: string | null
          year_built: number | null
          year_built_end: number | null
          zip: string | null
        }
        Insert: {
          anchor_geom?: unknown
          attributes?: string[] | null
          avg_age?: string | null
          avg_income?: string | null
          boundary?: Json | null
          boundary_geom?: unknown
          boundary_source?: string | null
          builder?: string | null
          city?: string | null
          county?: string | null
          cover_storage_path?: string | null
          cover_video_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          film_without_own_footage_at?: string | null
          hero_image_url?: string | null
          highlights?: string[] | null
          hoa_fee_monthly?: number | null
          homeowners_pct?: string | null
          id?: string
          interests?: string[] | null
          kind?: string
          lat?: number | null
          lng?: number | null
          median_home_value?: string | null
          name: string
          narration_voice?: string | null
          nearby?: Json | null
          nextdoor_id?: string | null
          nextdoor_slug?: string | null
          nextdoor_url?: string | null
          price_max?: number | null
          price_min?: number | null
          profile?: Json | null
          property_types?: string[] | null
          residents_count?: string | null
          seeded_at?: string | null
          slug: string
          source?: string
          state?: string
          status?: string
          updated_at?: string
          website?: string | null
          year_built?: number | null
          year_built_end?: number | null
          zip?: string | null
        }
        Update: {
          anchor_geom?: unknown
          attributes?: string[] | null
          avg_age?: string | null
          avg_income?: string | null
          boundary?: Json | null
          boundary_geom?: unknown
          boundary_source?: string | null
          builder?: string | null
          city?: string | null
          county?: string | null
          cover_storage_path?: string | null
          cover_video_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          film_without_own_footage_at?: string | null
          hero_image_url?: string | null
          highlights?: string[] | null
          hoa_fee_monthly?: number | null
          homeowners_pct?: string | null
          id?: string
          interests?: string[] | null
          kind?: string
          lat?: number | null
          lng?: number | null
          median_home_value?: string | null
          name?: string
          narration_voice?: string | null
          nearby?: Json | null
          nextdoor_id?: string | null
          nextdoor_slug?: string | null
          nextdoor_url?: string | null
          price_max?: number | null
          price_min?: number | null
          profile?: Json | null
          property_types?: string[] | null
          residents_count?: string | null
          seeded_at?: string | null
          slug?: string
          source?: string
          state?: string
          status?: string
          updated_at?: string
          website?: string | null
          year_built?: number | null
          year_built_end?: number | null
          zip?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "communities_cover_video_id_fkey"
            columns: ["cover_video_id"]
            isOneToOne: false
            referencedRelation: "community_videos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "communities_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
        ]
      }
      community_contribution_media: {
        Row: {
          bytes: number | null
          cf_video_id: string | null
          contribution_id: string
          created_at: string
          duration_s: number | null
          height: number | null
          id: string
          kind: string
          lat: number | null
          lng: number | null
          rights_confirmed_at: string
          status: string
          storage_path: string | null
          taken_at: string | null
          width: number | null
        }
        Insert: {
          bytes?: number | null
          cf_video_id?: string | null
          contribution_id: string
          created_at?: string
          duration_s?: number | null
          height?: number | null
          id?: string
          kind: string
          lat?: number | null
          lng?: number | null
          rights_confirmed_at: string
          status?: string
          storage_path?: string | null
          taken_at?: string | null
          width?: number | null
        }
        Update: {
          bytes?: number | null
          cf_video_id?: string | null
          contribution_id?: string
          created_at?: string
          duration_s?: number | null
          height?: number | null
          id?: string
          kind?: string
          lat?: number | null
          lng?: number | null
          rights_confirmed_at?: string
          status?: string
          storage_path?: string | null
          taken_at?: string | null
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "community_contribution_media_contribution_id_fkey"
            columns: ["contribution_id"]
            isOneToOne: false
            referencedRelation: "community_contributions"
            referencedColumns: ["id"]
          },
        ]
      }
      community_contributions: {
        Row: {
          city_id: string | null
          community_id: string | null
          created_at: string
          credit_name: string | null
          id: string
          q: string | null
          status: string
          user_id: string
        }
        Insert: {
          city_id?: string | null
          community_id?: string | null
          created_at?: string
          credit_name?: string | null
          id?: string
          q?: string | null
          status?: string
          user_id: string
        }
        Update: {
          city_id?: string | null
          community_id?: string | null
          created_at?: string
          credit_name?: string | null
          id?: string
          q?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_contributions_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_contributions_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
        ]
      }
      community_facts: {
        Row: {
          answer: string
          asked_by: string
          community_id: string
          found_at: string
          left_out: string | null
          line: string
          place: number
          plain_line: string | null
          plain_side: string | null
          plain_why: string | null
          section: string | null
          side: string
          source: string
          tier: string | null
          tier_rank: number | null
          why: string
          worded_at: string | null
        }
        Insert: {
          answer: string
          asked_by: string
          community_id: string
          found_at: string
          left_out?: string | null
          line: string
          place: number
          plain_line?: string | null
          plain_side?: string | null
          plain_why?: string | null
          section?: string | null
          side: string
          source: string
          tier?: string | null
          tier_rank?: number | null
          why: string
          worded_at?: string | null
        }
        Update: {
          answer?: string
          asked_by?: string
          community_id?: string
          found_at?: string
          left_out?: string | null
          line?: string
          place?: number
          plain_line?: string | null
          plain_side?: string | null
          plain_why?: string | null
          section?: string | null
          side?: string
          source?: string
          tier?: string | null
          tier_rank?: number | null
          why?: string
          worded_at?: string | null
        }
        Relationships: []
      }
      community_facts_dropped: {
        Row: {
          community_id: string
          dropped_at: string
          dropped_by: string | null
          line: string
          side: string
          source: string
          why: string
        }
        Insert: {
          community_id: string
          dropped_at?: string
          dropped_by?: string | null
          line: string
          side: string
          source: string
          why: string
        }
        Update: {
          community_id?: string
          dropped_at?: string
          dropped_by?: string | null
          line?: string
          side?: string
          source?: string
          why?: string
        }
        Relationships: []
      }
      community_home_facts: {
        Row: {
          active: number
          amenity_share: Json
          beds: Json | null
          built: Json | null
          community_id: string
          computed_at: string
          dues_monthly: Json | null
          feature_share: Json | null
          fmls_names: string[]
          kind_share: Json
          lot_acres: Json | null
          price: Json | null
          sales: number
          schools: Json | null
          search_amenities: string[]
          sqft: Json | null
          window_from: string
          window_to: string
        }
        Insert: {
          active?: number
          amenity_share: Json
          beds?: Json | null
          built?: Json | null
          community_id: string
          computed_at?: string
          dues_monthly?: Json | null
          feature_share?: Json | null
          fmls_names: string[]
          kind_share: Json
          lot_acres?: Json | null
          price?: Json | null
          sales: number
          schools?: Json | null
          search_amenities?: string[]
          sqft?: Json | null
          window_from: string
          window_to: string
        }
        Update: {
          active?: number
          amenity_share?: Json
          beds?: Json | null
          built?: Json | null
          community_id?: string
          computed_at?: string
          dues_monthly?: Json | null
          feature_share?: Json | null
          fmls_names?: string[]
          kind_share?: Json
          lot_acres?: Json | null
          price?: Json | null
          sales?: number
          schools?: Json | null
          search_amenities?: string[]
          sqft?: Json | null
          window_from?: string
          window_to?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_home_facts_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: true
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
        ]
      }
      community_likes: {
        Row: {
          community_id: string
          created_at: string
          device_id: string | null
          id: string
          user_id: string | null
        }
        Insert: {
          community_id: string
          created_at?: string
          device_id?: string | null
          id?: string
          user_id?: string | null
        }
        Update: {
          community_id?: string
          created_at?: string
          device_id?: string | null
          id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "community_likes_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
        ]
      }
      community_partnerships: {
        Row: {
          agent_id: string
          community_id: string
          created_at: string
          current_period_end: string | null
          hold_expires_at: string | null
          id: string
          last_event_at: string | null
          status: string
          stripe_checkout_id: string | null
          stripe_subscription_id: string | null
          updated_at: string
        }
        Insert: {
          agent_id: string
          community_id: string
          created_at?: string
          current_period_end?: string | null
          hold_expires_at?: string | null
          id?: string
          last_event_at?: string | null
          status?: string
          stripe_checkout_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
        }
        Update: {
          agent_id?: string
          community_id?: string
          created_at?: string
          current_period_end?: string | null
          hold_expires_at?: string | null
          id?: string
          last_event_at?: string | null
          status?: string
          stripe_checkout_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_partnerships_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_partnerships_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
        ]
      }
      community_page_data: {
        Row: {
          as_of: string
          community_id: string
          data: Json
          kind: string
        }
        Insert: {
          as_of?: string
          community_id: string
          data: Json
          kind: string
        }
        Update: {
          as_of?: string
          community_id?: string
          data?: Json
          kind?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_page_data_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
        ]
      }
      community_photo_sources: {
        Row: {
          community_id: string
          created_at: string
          enabled: boolean
          expanded_at: string | null
          id: string
          label: string | null
          last_ingested_at: string | null
          last_result: Json | null
          origin: string
          url: string
        }
        Insert: {
          community_id: string
          created_at?: string
          enabled?: boolean
          expanded_at?: string | null
          id?: string
          label?: string | null
          last_ingested_at?: string | null
          last_result?: Json | null
          origin: string
          url: string
        }
        Update: {
          community_id?: string
          created_at?: string
          enabled?: boolean
          expanded_at?: string | null
          id?: string
          label?: string | null
          last_ingested_at?: string | null
          last_result?: Json | null
          origin?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_photo_sources_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
        ]
      }
      community_photos: {
        Row: {
          alt_text: string | null
          category: string | null
          community_id: string
          created_at: string
          height: number | null
          id: string
          kind: string
          lat: number | null
          lng: number | null
          school_id: string | null
          sort_order: number
          status: string
          storage_path: string
          width: number | null
        }
        Insert: {
          alt_text?: string | null
          category?: string | null
          community_id: string
          created_at?: string
          height?: number | null
          id?: string
          kind?: string
          lat?: number | null
          lng?: number | null
          school_id?: string | null
          sort_order?: number
          status?: string
          storage_path: string
          width?: number | null
        }
        Update: {
          alt_text?: string | null
          category?: string | null
          community_id?: string
          created_at?: string
          height?: number | null
          id?: string
          kind?: string
          lat?: number | null
          lng?: number | null
          school_id?: string | null
          sort_order?: number
          status?: string
          storage_path?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "community_photos_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_photos_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      community_pick_events: {
        Row: {
          at: string
          detail: Json | null
          id: number
          kind: string
          pick_id: string
          place_id: string | null
        }
        Insert: {
          at?: string
          detail?: Json | null
          id?: never
          kind: string
          pick_id: string
          place_id?: string | null
        }
        Update: {
          at?: string
          detail?: Json | null
          id?: never
          kind?: string
          pick_id?: string
          place_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "community_pick_events_pick_id_fkey"
            columns: ["pick_id"]
            isOneToOne: false
            referencedRelation: "community_picks"
            referencedColumns: ["id"]
          },
        ]
      }
      community_pick_follows: {
        Row: {
          created_at: string
          email: string
          id: string
          mailed_at: string | null
          pick_id: string
          stopped_at: string | null
          token: string
          told: string[]
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          mailed_at?: string | null
          pick_id: string
          stopped_at?: string | null
          token?: string
          told?: string[]
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          mailed_at?: string | null
          pick_id?: string
          stopped_at?: string | null
          token?: string
          told?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "community_pick_follows_pick_id_fkey"
            columns: ["pick_id"]
            isOneToOne: false
            referencedRelation: "community_picks"
            referencedColumns: ["id"]
          },
        ]
      }
      community_pick_buyers: {
        Row: {
          opened_at: string
          pick_id: string
          user_id: string
        }
        Insert: {
          opened_at?: string
          pick_id: string
          user_id: string
        }
        Update: {
          opened_at?: string
          pick_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_pick_buyers_pick_id_fkey"
            columns: ["pick_id"]
            isOneToOne: false
            referencedRelation: "community_picks"
            referencedColumns: ["id"]
          },
        ]
      }
      community_pick_city_reactions: {
        Row: {
          city_id: string
          note: string | null
          pass_reason: string | null
          pick_id: string
          updated_at: string
          verdict: string | null
          watched_at: string | null
        }
        Insert: {
          city_id: string
          note?: string | null
          pass_reason?: string | null
          pick_id: string
          updated_at?: string
          verdict?: string | null
          watched_at?: string | null
        }
        Update: {
          city_id?: string
          note?: string | null
          pass_reason?: string | null
          pick_id?: string
          updated_at?: string
          verdict?: string | null
          watched_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "community_pick_city_reactions_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "city_geo_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_pick_city_reactions_pick_id_fkey"
            columns: ["pick_id"]
            isOneToOne: false
            referencedRelation: "community_picks"
            referencedColumns: ["id"]
          },
        ]
      }
      community_pick_reactions: {
        Row: {
          community_id: string
          note: string | null
          pass_reason: string | null
          opened_homes: string[]
          pick_id: string
          updated_at: string
          verdict: string | null
          watched_at: string | null
        }
        Insert: {
          community_id: string
          note?: string | null
          pass_reason?: string | null
          opened_homes?: string[]
          pick_id: string
          updated_at?: string
          verdict?: string | null
          watched_at?: string | null
        }
        Update: {
          community_id?: string
          note?: string | null
          pass_reason?: string | null
          opened_homes?: string[]
          pick_id?: string
          updated_at?: string
          verdict?: string | null
          watched_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "community_pick_reactions_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_pick_reactions_pick_id_fkey"
            columns: ["pick_id"]
            isOneToOne: false
            referencedRelation: "community_picks"
            referencedColumns: ["id"]
          },
        ]
      }
      community_picks: {
        Row: {
          agent_id: string
          agent_told: string[]
          answer_told_at: string | null
          answered_at: string | null
          answers_seen_at: string
          brief: Json | null
          city_ids: string[]
          client_name: string
          closed_at: string | null
          code: string
          community_ids: string[]
          created_at: string
          draft: boolean
          filters: Json
          homes_new: string[]
          homes_sent: string[]
          homes_skipped: string[]
          id: string
          kind: string
          lang: string
          note: string | null
          opened_at: string | null
          sent_at: string
          title: string
          updated_at: string
          watch_new: boolean
          reasons: Json
          saved_id: string | null
          thread_id: string | null
          browser: string | null
          buyer_id: string | null
          claimed_at: string | null
          from_id: string | null
          more_browsers: string[]
          self_made: boolean
          shared: boolean
          unnamed: boolean
        }
        Insert: {
          agent_id: string
          agent_told?: string[]
          answer_told_at?: string | null
          answered_at?: string | null
          answers_seen_at?: string
          brief?: Json | null
          city_ids?: string[]
          client_name: string
          closed_at?: string | null
          code: string
          community_ids: string[]
          created_at?: string
          draft?: boolean
          filters: Json
          homes_new?: string[]
          homes_sent?: string[]
          homes_skipped?: string[]
          id?: string
          kind?: string
          lang?: string
          note?: string | null
          opened_at?: string | null
          sent_at?: string
          title: string
          updated_at?: string
          watch_new?: boolean
          reasons?: Json
          saved_id?: string | null
          thread_id?: string | null
          browser?: string | null
          buyer_id?: string | null
          claimed_at?: string | null
          from_id?: string | null
          more_browsers?: string[]
          self_made?: boolean
          shared?: boolean
          unnamed?: boolean
        }
        Update: {
          agent_id?: string
          agent_told?: string[]
          answer_told_at?: string | null
          answered_at?: string | null
          answers_seen_at?: string
          brief?: Json | null
          city_ids?: string[]
          client_name?: string
          closed_at?: string | null
          code?: string
          community_ids?: string[]
          created_at?: string
          draft?: boolean
          filters?: Json
          homes_new?: string[]
          homes_sent?: string[]
          homes_skipped?: string[]
          id?: string
          kind?: string
          lang?: string
          note?: string | null
          opened_at?: string | null
          sent_at?: string
          title?: string
          updated_at?: string
          watch_new?: boolean
          reasons?: Json
          saved_id?: string | null
          thread_id?: string | null
          browser?: string | null
          buyer_id?: string | null
          claimed_at?: string | null
          from_id?: string | null
          more_browsers?: string[]
          self_made?: boolean
          shared?: boolean
          unnamed?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "community_picks_from_id_fkey"
            columns: ["from_id"]
            isOneToOne: false
            referencedRelation: "community_picks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_picks_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "agent_threads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_picks_saved_id_fkey"
            columns: ["saved_id"]
            isOneToOne: false
            referencedRelation: "agent_saved_picks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_picks_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
        ]
      }
      community_poi_photos: {
        Row: {
          community_id: string
          poi_photo_id: string
          reviewed_at: string | null
          status: string
        }
        Insert: {
          community_id: string
          poi_photo_id: string
          reviewed_at?: string | null
          status?: string
        }
        Update: {
          community_id?: string
          poi_photo_id?: string
          reviewed_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_poi_photos_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_poi_photos_poi_photo_id_fkey"
            columns: ["poi_photo_id"]
            isOneToOne: false
            referencedRelation: "poi_photos"
            referencedColumns: ["id"]
          },
        ]
      }
      community_pois: {
        Row: {
          ai_score: number | null
          community_id: string
          discovered_at: string
          distance_m: number | null
          intent_bucket: string
          poi_id: string
          reviewed_at: string | null
          status: string
        }
        Insert: {
          ai_score?: number | null
          community_id: string
          discovered_at?: string
          distance_m?: number | null
          intent_bucket: string
          poi_id: string
          reviewed_at?: string | null
          status?: string
        }
        Update: {
          ai_score?: number | null
          community_id?: string
          discovered_at?: string
          distance_m?: number | null
          intent_bucket?: string
          poi_id?: string
          reviewed_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_pois_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_pois_poi_id_fkey"
            columns: ["poi_id"]
            isOneToOne: false
            referencedRelation: "pois"
            referencedColumns: ["id"]
          },
        ]
      }
      community_requests: {
        Row: {
          community_id: string | null
          created_at: string
          id: number
          install_id: string
          lat: number | null
          lng: number | null
          notified_at: string | null
          pin_near: string | null
          place_kind: string | null
          place_name: string | null
          q: string
          user_id: string | null
        }
        Insert: {
          community_id?: string | null
          created_at?: string
          id?: never
          install_id: string
          lat?: number | null
          lng?: number | null
          notified_at?: string | null
          pin_near?: string | null
          place_kind?: string | null
          place_name?: string | null
          q: string
          user_id?: string | null
        }
        Update: {
          community_id?: string | null
          created_at?: string
          id?: never
          install_id?: string
          lat?: number | null
          lng?: number | null
          notified_at?: string | null
          pin_near?: string | null
          place_kind?: string | null
          place_name?: string | null
          q?: string
          user_id?: string | null
        }
        Relationships: []
      }
      community_reviews: {
        Row: {
          body: string
          city_id: string | null
          community_id: string | null
          created_at: string
          dimensions: Json
          id: string
          metro_area_id: string | null
          rating: number
          reviewed_at: string | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          body: string
          city_id?: string | null
          community_id?: string | null
          created_at?: string
          dimensions?: Json
          id?: string
          metro_area_id?: string | null
          rating: number
          reviewed_at?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string
          city_id?: string | null
          community_id?: string | null
          created_at?: string
          dimensions?: Json
          id?: string
          metro_area_id?: string | null
          rating?: number
          reviewed_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_reviews_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_reviews_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_reviews_metro_area_id_fkey"
            columns: ["metro_area_id"]
            isOneToOne: false
            referencedRelation: "metro_areas"
            referencedColumns: ["id"]
          },
        ]
      }
      community_tour_runs: {
        Row: {
          community_id: string
          created_at: string
          id: string
          status: string
          step_results: Json
          updated_at: string
        }
        Insert: {
          community_id: string
          created_at?: string
          id?: string
          status?: string
          step_results?: Json
          updated_at?: string
        }
        Update: {
          community_id?: string
          created_at?: string
          id?: string
          status?: string
          step_results?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_tour_runs_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
        ]
      }
      community_video_extra_links: {
        Row: {
          community_id: string
          created_at: string
          video_id: string
        }
        Insert: {
          community_id: string
          created_at?: string
          video_id: string
        }
        Update: {
          community_id?: string
          created_at?: string
          video_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_video_extra_links_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_video_extra_links_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "community_videos"
            referencedColumns: ["id"]
          },
        ]
      }
      community_videos: {
        Row: {
          address: string | null
          approved_at: string | null
          approved_by: string | null
          bucket: string | null
          category: string | null
          category_needs_review: boolean
          cf_video_id: string
          community_id: string
          created_at: string
          description: string | null
          duration_sec: number | null
          id: string
          intent_bucket: string | null
          is_primary: boolean
          kind: string | null
          lat: number | null
          lng: number | null
          school_id: string | null
          status: string
          title: string | null
          uploaded_by: string | null
          visibility: string
        }
        Insert: {
          address?: string | null
          approved_at?: string | null
          approved_by?: string | null
          bucket?: string | null
          category?: string | null
          category_needs_review?: boolean
          cf_video_id: string
          community_id: string
          created_at?: string
          description?: string | null
          duration_sec?: number | null
          id?: string
          intent_bucket?: string | null
          is_primary?: boolean
          kind?: string | null
          lat?: number | null
          lng?: number | null
          school_id?: string | null
          status?: string
          title?: string | null
          uploaded_by?: string | null
          visibility?: string
        }
        Update: {
          address?: string | null
          approved_at?: string | null
          approved_by?: string | null
          bucket?: string | null
          category?: string | null
          category_needs_review?: boolean
          cf_video_id?: string
          community_id?: string
          created_at?: string
          description?: string | null
          duration_sec?: number | null
          id?: string
          intent_bucket?: string | null
          is_primary?: boolean
          kind?: string | null
          lat?: number | null
          lng?: number | null
          school_id?: string | null
          status?: string
          title?: string | null
          uploaded_by?: string | null
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_videos_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_videos_school_fk"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_videos_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
        ]
      }
      content_stamps: {
        Row: {
          basis: string
          id: number
          level: string
          made_at: string
          model: string | null
          place_id: string
          run_id: string | null
          track: string
          version: number
          was: number | null
        }
        Insert: {
          basis?: string
          id?: never
          level: string
          made_at?: string
          model?: string | null
          place_id: string
          run_id?: string | null
          track: string
          version: number
          was?: number | null
        }
        Update: {
          basis?: string
          id?: never
          level?: string
          made_at?: string
          model?: string | null
          place_id?: string
          run_id?: string | null
          track?: string
          version?: number
          was?: number | null
        }
        Relationships: []
      }
      events: {
        Row: {
          card_id: string | null
          card_type: string | null
          community_id: string | null
          created_at: string
          event_type: string
          geo_country: string | null
          geo_state: string | null
          id: number
          listing_id: string | null
          meta: Json | null
          session_id: string | null
          source: string | null
        }
        Insert: {
          card_id?: string | null
          card_type?: string | null
          community_id?: string | null
          created_at?: string
          event_type: string
          geo_country?: string | null
          geo_state?: string | null
          id?: number
          listing_id?: string | null
          meta?: Json | null
          session_id?: string | null
          source?: string | null
        }
        Update: {
          card_id?: string | null
          card_type?: string | null
          community_id?: string | null
          created_at?: string
          event_type?: string
          geo_country?: string | null
          geo_state?: string | null
          id?: number
          listing_id?: string | null
          meta?: Json | null
          session_id?: string | null
          source?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "events_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      film_board_marks: {
        Row: {
          board_id: string
          created_at: string
          id: number
          marked_by: string | null
          note: string | null
          photo_id: string
          position: number
          reason: string
        }
        Insert: {
          board_id: string
          created_at?: string
          id?: never
          marked_by?: string | null
          note?: string | null
          photo_id: string
          position: number
          reason: string
        }
        Update: {
          board_id?: string
          created_at?: string
          id?: never
          marked_by?: string | null
          note?: string | null
          photo_id?: string
          position?: number
          reason?: string
        }
        Relationships: []
      }
      film_boards: {
        Row: {
          assembly_id: string | null
          city_id: string | null
          community_id: string | null
          created_at: string
          error: string | null
          held_at: string | null
          held_by: string | null
          id: string
          kind: string
          metro_area_id: string | null
          note: string | null
          passed_at: string | null
          passed_by: string | null
          photo_ids: string[]
          run_id: string
          shown_at: string | null
          shown_by: string | null
          state: string
          updated_at: string
          version: number
        }
        Insert: {
          assembly_id?: string | null
          city_id?: string | null
          community_id?: string | null
          created_at?: string
          error?: string | null
          held_at?: string | null
          held_by?: string | null
          id?: string
          kind: string
          metro_area_id?: string | null
          note?: string | null
          passed_at?: string | null
          passed_by?: string | null
          photo_ids: string[]
          run_id: string
          shown_at?: string | null
          shown_by?: string | null
          state?: string
          updated_at?: string
          version?: number
        }
        Update: {
          assembly_id?: string | null
          city_id?: string | null
          community_id?: string | null
          created_at?: string
          error?: string | null
          held_at?: string | null
          held_by?: string | null
          id?: string
          kind?: string
          metro_area_id?: string | null
          note?: string | null
          passed_at?: string | null
          passed_by?: string | null
          photo_ids?: string[]
          run_id?: string
          shown_at?: string | null
          shown_by?: string | null
          state?: string
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      film_targets: {
        Row: {
          city: string
          city_id: string | null
          community_id: string | null
          counted_at: string | null
          county: string
          created_at: string
          form: string | null
          fmls_key: string
          id: string
          kind: string
          lat: number | null
          lng: number | null
          name: string
          overall_rank: number | null
          phase: number
          rank: number
          row_id: string | null
          sales_per_year: number
          share: number | null
          volume_per_year: number
        }
        Insert: {
          city: string
          city_id?: string | null
          community_id?: string | null
          counted_at?: string | null
          county?: string
          created_at?: string
          form?: string | null
          fmls_key: string
          id?: string
          kind: string
          lat?: number | null
          lng?: number | null
          name: string
          overall_rank?: number | null
          phase: number
          rank: number
          row_id?: string | null
          sales_per_year: number
          share?: number | null
          volume_per_year: number
        }
        Update: {
          city?: string
          city_id?: string | null
          community_id?: string | null
          counted_at?: string | null
          county?: string
          created_at?: string
          form?: string | null
          fmls_key?: string
          id?: string
          kind?: string
          lat?: number | null
          lng?: number | null
          name?: string
          overall_rank?: number | null
          phase?: number
          rank?: number
          row_id?: string | null
          sales_per_year?: number
          share?: number | null
          volume_per_year?: number
        }
        Relationships: [
          {
            foreignKeyName: "film_targets_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "film_targets_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "film_targets_row_id_fkey"
            columns: ["row_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
        ]
      }
      generated_videos: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          aspect_ratio: string | null
          cf_stream_uid: string | null
          community_id: string | null
          created_at: string
          duration_s: number | null
          error: string | null
          generator: string | null
          id: string
          input_photo_ids: string[] | null
          intent_bucket: string | null
          listing_id: string | null
          narrative: Json | null
          reviewed_at: string | null
          scope: string
          scope_id: string | null
          status: string
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          aspect_ratio?: string | null
          cf_stream_uid?: string | null
          community_id?: string | null
          created_at?: string
          duration_s?: number | null
          error?: string | null
          generator?: string | null
          id?: string
          input_photo_ids?: string[] | null
          intent_bucket?: string | null
          listing_id?: string | null
          narrative?: Json | null
          reviewed_at?: string | null
          scope: string
          scope_id?: string | null
          status?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          aspect_ratio?: string | null
          cf_stream_uid?: string | null
          community_id?: string | null
          created_at?: string
          duration_s?: number | null
          error?: string | null
          generator?: string | null
          id?: string
          input_photo_ids?: string[] | null
          intent_bucket?: string | null
          listing_id?: string | null
          narrative?: Json | null
          reviewed_at?: string | null
          scope?: string
          scope_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "generated_videos_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "generated_videos_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      home_prices: {
        Row: {
          base: string | null
          computed_at: string
          first_month: string
          name: string
          place: string
          prices: number[]
          sales: number[] | null
          source: string
        }
        Insert: {
          base?: string | null
          computed_at?: string
          first_month: string
          name: string
          place: string
          prices: number[]
          sales?: number[] | null
          source: string
        }
        Update: {
          base?: string | null
          computed_at?: string
          first_month?: string
          name?: string
          place?: string
          prices?: number[]
          sales?: number[] | null
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "home_prices_base_fkey"
            columns: ["base"]
            isOneToOne: false
            referencedRelation: "home_price_lines"
            referencedColumns: ["place"]
          },
          {
            foreignKeyName: "home_prices_base_fkey"
            columns: ["base"]
            isOneToOne: false
            referencedRelation: "home_prices"
            referencedColumns: ["place"]
          },
        ]
      }
      k12_attendance_zones: {
        Row: {
          county: string | null
          created_at: string | null
          effective_year: number | null
          geometry: unknown
          id: string
          level: string
          school_id: string
          source: string | null
        }
        Insert: {
          county?: string | null
          created_at?: string | null
          effective_year?: number | null
          geometry: unknown
          id?: string
          level: string
          school_id: string
          source?: string | null
        }
        Update: {
          county?: string | null
          created_at?: string | null
          effective_year?: number | null
          geometry?: unknown
          id?: string
          level?: string
          school_id?: string
          source?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "k12_attendance_zones_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "k12_schools"
            referencedColumns: ["id"]
          },
        ]
      }
      k12_school_photos: {
        Row: {
          ai_score: number | null
          ai_tags: Json | null
          applicable_buckets: string[]
          attribution: string | null
          content_hash: string | null
          created_at: string | null
          height: number | null
          id: string
          is_primary: boolean
          order_idx: number | null
          school_id: string
          scraped_at: string | null
          source: string
          source_url: string | null
          status: string
          storage_path: string
          width: number | null
        }
        Insert: {
          ai_score?: number | null
          ai_tags?: Json | null
          applicable_buckets?: string[]
          attribution?: string | null
          content_hash?: string | null
          created_at?: string | null
          height?: number | null
          id?: string
          is_primary?: boolean
          order_idx?: number | null
          school_id: string
          scraped_at?: string | null
          source: string
          source_url?: string | null
          status?: string
          storage_path: string
          width?: number | null
        }
        Update: {
          ai_score?: number | null
          ai_tags?: Json | null
          applicable_buckets?: string[]
          attribution?: string | null
          content_hash?: string | null
          created_at?: string | null
          height?: number | null
          id?: string
          is_primary?: boolean
          order_idx?: number | null
          school_id?: string
          scraped_at?: string | null
          source?: string
          source_url?: string | null
          status?: string
          storage_path?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "k12_school_photos_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "k12_schools"
            referencedColumns: ["id"]
          },
        ]
      }
      k12_schools: {
        Row: {
          address: string | null
          awards: Json | null
          city: string | null
          colors: string[] | null
          county: string | null
          created_at: string | null
          district: string | null
          enrollment: number | null
          geom: unknown
          grade_range: string | null
          gs_rating: number | null
          gs_school_id: string | null
          id: string
          lat: number | null
          level: string | null
          lng: number | null
          mascot: string | null
          name: string
          nces_id: string | null
          niche_id: string | null
          parent_rating: number | null
          phone: string | null
          raw: Json | null
          review_count: number | null
          school_type: string | null
          scraped_at: string | null
          source: string
          source_url: string | null
          state: string | null
          student_teacher_ratio: number | null
          test_scores: Json | null
          updated_at: string | null
          website: string | null
          zip: string | null
        }
        Insert: {
          address?: string | null
          awards?: Json | null
          city?: string | null
          colors?: string[] | null
          county?: string | null
          created_at?: string | null
          district?: string | null
          enrollment?: number | null
          geom?: unknown
          grade_range?: string | null
          gs_rating?: number | null
          gs_school_id?: string | null
          id?: string
          lat?: number | null
          level?: string | null
          lng?: number | null
          mascot?: string | null
          name: string
          nces_id?: string | null
          niche_id?: string | null
          parent_rating?: number | null
          phone?: string | null
          raw?: Json | null
          review_count?: number | null
          school_type?: string | null
          scraped_at?: string | null
          source: string
          source_url?: string | null
          state?: string | null
          student_teacher_ratio?: number | null
          test_scores?: Json | null
          updated_at?: string | null
          website?: string | null
          zip?: string | null
        }
        Update: {
          address?: string | null
          awards?: Json | null
          city?: string | null
          colors?: string[] | null
          county?: string | null
          created_at?: string | null
          district?: string | null
          enrollment?: number | null
          geom?: unknown
          grade_range?: string | null
          gs_rating?: number | null
          gs_school_id?: string | null
          id?: string
          lat?: number | null
          level?: string | null
          lng?: number | null
          mascot?: string | null
          name?: string
          nces_id?: string | null
          niche_id?: string | null
          parent_rating?: number | null
          phone?: string | null
          raw?: Json | null
          review_count?: number | null
          school_type?: string | null
          scraped_at?: string | null
          source?: string
          source_url?: string | null
          state?: string | null
          student_teacher_ratio?: number | null
          test_scores?: Json | null
          updated_at?: string | null
          website?: string | null
          zip?: string | null
        }
        Relationships: []
      }
      host_alerts: {
        Row: {
          closed_at: string | null
          closed_email_at: string | null
          detail: string
          host: string
          id: number
          key: string
          opened_at: string
          opened_email_at: string | null
          title: string
        }
        Insert: {
          closed_at?: string | null
          closed_email_at?: string | null
          detail?: string
          host: string
          id?: never
          key: string
          opened_at?: string
          opened_email_at?: string | null
          title: string
        }
        Update: {
          closed_at?: string | null
          closed_email_at?: string | null
          detail?: string
          host?: string
          id?: never
          key?: string
          opened_at?: string
          opened_email_at?: string | null
          title?: string
        }
        Relationships: []
      }
      host_commands: {
        Row: {
          action: string
          args: Json | null
          done_at: string | null
          host: string
          id: number
          message: string | null
          ok: boolean | null
          requested_at: string
          requested_by: string | null
          started_at: string | null
          target: string
        }
        Insert: {
          action: string
          args?: Json | null
          done_at?: string | null
          host: string
          id?: never
          message?: string | null
          ok?: boolean | null
          requested_at?: string
          requested_by?: string | null
          started_at?: string | null
          target: string
        }
        Update: {
          action?: string
          args?: Json | null
          done_at?: string | null
          host?: string
          id?: never
          message?: string | null
          ok?: boolean | null
          requested_at?: string
          requested_by?: string | null
          started_at?: string | null
          target?: string
        }
        Relationships: []
      }
      host_samples: {
        Row: {
          agents_total: number
          agents_up: number
          at: string
          cpu_pct: number | null
          disk_pct: number | null
          host: string
          id: number
          load_per_core: number | null
          mem_pct: number
        }
        Insert: {
          agents_total: number
          agents_up: number
          at?: string
          cpu_pct?: number | null
          disk_pct?: number | null
          host: string
          id?: never
          load_per_core?: number | null
          mem_pct: number
        }
        Update: {
          agents_total?: number
          agents_up?: number
          at?: string
          cpu_pct?: number | null
          disk_pct?: number | null
          host?: string
          id?: never
          load_per_core?: number | null
          mem_pct?: number
        }
        Relationships: []
      }
      host_status: {
        Row: {
          host: string
          payload: Json
          reported_at: string
        }
        Insert: {
          host: string
          payload: Json
          reported_at?: string
        }
        Update: {
          host?: string
          payload?: Json
          reported_at?: string
        }
        Relationships: []
      }
      leads: {
        Row: {
          agent_id: string
          community_id: string | null
          created_at: string
          email: string | null
          followed_up_at: string | null
          id: string
          listing_id: string | null
          message: string | null
          name: string
          notified_at: string | null
          phone: string | null
          source: string | null
        }
        Insert: {
          agent_id: string
          community_id?: string | null
          created_at?: string
          email?: string | null
          followed_up_at?: string | null
          id?: string
          listing_id?: string | null
          message?: string | null
          name: string
          notified_at?: string | null
          phone?: string | null
          source?: string | null
        }
        Update: {
          agent_id?: string
          community_id?: string | null
          created_at?: string
          email?: string | null
          followed_up_at?: string | null
          id?: string
          listing_id?: string | null
          message?: string | null
          name?: string
          notified_at?: string | null
          phone?: string | null
          source?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leads_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      link_clicks: {
        Row: {
          created_at: string
          id: number
          source: string | null
        }
        Insert: {
          created_at?: string
          id?: never
          source?: string | null
        }
        Update: {
          created_at?: string
          id?: never
          source?: string | null
        }
        Relationships: []
      }
      listing_insights: {
        Row: {
          basis: Json
          decisiveness: number
          detail: string
          generated_at: string
          headline: string
          id: string
          kind: string
          listing_id: string
          model: string | null
          reviewed_at: string | null
          status: string
          theme: string
          verify: string | null
        }
        Insert: {
          basis?: Json
          decisiveness?: number
          detail: string
          generated_at?: string
          headline: string
          id?: string
          kind: string
          listing_id: string
          model?: string | null
          reviewed_at?: string | null
          status?: string
          theme: string
          verify?: string | null
        }
        Update: {
          basis?: Json
          decisiveness?: number
          detail?: string
          generated_at?: string
          headline?: string
          id?: string
          kind?: string
          listing_id?: string
          model?: string | null
          reviewed_at?: string | null
          status?: string
          theme?: string
          verify?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "listing_insights_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_likes: {
        Row: {
          created_at: string
          device_id: string | null
          id: string
          listing_id: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          device_id?: string | null
          id?: string
          listing_id: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          device_id?: string | null
          id?: string
          listing_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "listing_likes_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_photo_clips: {
        Row: {
          ai_generated: boolean
          cost_usd: number | null
          created_at: string
          duration_s: number | null
          engine: string
          error: string | null
          id: string
          listing_photo_id: string
          move: string | null
          pair_photo_id: string | null
          pair_role: string | null
          polling_url: string | null
          prompt: string | null
          provider_job_id: string | null
          render_key: string | null
          status: string
          storage_path: string | null
          surface: string
          updated_at: string
        }
        Insert: {
          ai_generated?: boolean
          cost_usd?: number | null
          created_at?: string
          duration_s?: number | null
          engine: string
          error?: string | null
          id?: string
          listing_photo_id: string
          move?: string | null
          pair_photo_id?: string | null
          pair_role?: string | null
          polling_url?: string | null
          prompt?: string | null
          provider_job_id?: string | null
          render_key?: string | null
          status?: string
          storage_path?: string | null
          surface: string
          updated_at?: string
        }
        Update: {
          ai_generated?: boolean
          cost_usd?: number | null
          created_at?: string
          duration_s?: number | null
          engine?: string
          error?: string | null
          id?: string
          listing_photo_id?: string
          move?: string | null
          pair_photo_id?: string | null
          pair_role?: string | null
          polling_url?: string | null
          prompt?: string | null
          provider_job_id?: string | null
          render_key?: string | null
          status?: string
          storage_path?: string | null
          surface?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_photo_clips_listing_photo_id_fkey"
            columns: ["listing_photo_id"]
            isOneToOne: false
            referencedRelation: "listing_photos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listing_photo_clips_pair_photo_id_fkey"
            columns: ["pair_photo_id"]
            isOneToOne: false
            referencedRelation: "listing_photos"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_photos: {
        Row: {
          ai_model: string | null
          ai_score: number | null
          ai_tags: Json | null
          alt_text: string | null
          created_at: string
          enhanced_at: string | null
          enhanced_error: string | null
          enhanced_meta: Json | null
          enhanced_path: string | null
          enhanced_preset: string | null
          enhanced_status: string
          height: number | null
          hero_pick: boolean
          id: string
          listing_id: string
          rejection_reason: string | null
          review_status: string
          sort_order: number
          status: string
          storage_path: string
          tagged_at: string | null
          used_clip_index: number | null
          used_in_video_at: string | null
          width: number | null
        }
        Insert: {
          ai_model?: string | null
          ai_score?: number | null
          ai_tags?: Json | null
          alt_text?: string | null
          created_at?: string
          enhanced_at?: string | null
          enhanced_error?: string | null
          enhanced_meta?: Json | null
          enhanced_path?: string | null
          enhanced_preset?: string | null
          enhanced_status?: string
          height?: number | null
          hero_pick?: boolean
          id?: string
          listing_id: string
          rejection_reason?: string | null
          review_status?: string
          sort_order?: number
          status?: string
          storage_path: string
          tagged_at?: string | null
          used_clip_index?: number | null
          used_in_video_at?: string | null
          width?: number | null
        }
        Update: {
          ai_model?: string | null
          ai_score?: number | null
          ai_tags?: Json | null
          alt_text?: string | null
          created_at?: string
          enhanced_at?: string | null
          enhanced_error?: string | null
          enhanced_meta?: Json | null
          enhanced_path?: string | null
          enhanced_preset?: string | null
          enhanced_status?: string
          height?: number | null
          hero_pick?: boolean
          id?: string
          listing_id?: string
          rejection_reason?: string | null
          review_status?: string
          sort_order?: number
          status?: string
          storage_path?: string
          tagged_at?: string | null
          used_clip_index?: number | null
          used_in_video_at?: string | null
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "listing_photos_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_poi_photos: {
        Row: {
          listing_id: string
          poi_photo_id: string
          reviewed_at: string | null
          status: string
        }
        Insert: {
          listing_id: string
          poi_photo_id: string
          reviewed_at?: string | null
          status?: string
        }
        Update: {
          listing_id?: string
          poi_photo_id?: string
          reviewed_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_poi_photos_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listing_poi_photos_poi_photo_id_fkey"
            columns: ["poi_photo_id"]
            isOneToOne: false
            referencedRelation: "poi_photos"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_pois: {
        Row: {
          ai_score: number | null
          discovered_at: string
          distance_m: number | null
          intent_bucket: string
          listing_id: string
          poi_id: string
          reviewed_at: string | null
          status: string
        }
        Insert: {
          ai_score?: number | null
          discovered_at?: string
          distance_m?: number | null
          intent_bucket: string
          listing_id: string
          poi_id: string
          reviewed_at?: string | null
          status?: string
        }
        Update: {
          ai_score?: number | null
          discovered_at?: string
          distance_m?: number | null
          intent_bucket?: string
          listing_id?: string
          poi_id?: string
          reviewed_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_pois_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listing_pois_poi_id_fkey"
            columns: ["poi_id"]
            isOneToOne: false
            referencedRelation: "pois"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_tour_assemblies: {
        Row: {
          bgm: Json | null
          cf_stream_uid: string | null
          created_at: string
          error: string | null
          id: string
          listing_id: string
          ordered_clips: Json
          photos_dropped: Json
          run_id: string
          status: string
          surface: string
          updated_at: string
          video_row_id: string | null
          video_url: string | null
        }
        Insert: {
          bgm?: Json | null
          cf_stream_uid?: string | null
          created_at?: string
          error?: string | null
          id?: string
          listing_id: string
          ordered_clips?: Json
          photos_dropped?: Json
          run_id: string
          status?: string
          surface: string
          updated_at?: string
          video_row_id?: string | null
          video_url?: string | null
        }
        Update: {
          bgm?: Json | null
          cf_stream_uid?: string | null
          created_at?: string
          error?: string | null
          id?: string
          listing_id?: string
          ordered_clips?: Json
          photos_dropped?: Json
          run_id?: string
          status?: string
          surface?: string
          updated_at?: string
          video_row_id?: string | null
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "listing_tour_assemblies_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listing_tour_assemblies_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "listing_tour_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listing_tour_assemblies_video_row_id_fkey"
            columns: ["video_row_id"]
            isOneToOne: false
            referencedRelation: "listing_videos"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_tour_runs: {
        Row: {
          created_at: string
          id: string
          listing_id: string
          status: string
          step_results: Json
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          listing_id: string
          status?: string
          step_results?: Json
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          listing_id?: string
          status?: string
          step_results?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_tour_runs_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_videos: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          cf_video_id: string | null
          cf_video_id_landscape: string | null
          cf_video_id_square: string | null
          created_at: string
          duration_sec: number | null
          external_url: string | null
          id: string
          kind: string
          listing_id: string
          sort_order: number
          status: string
          title: string | null
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          cf_video_id?: string | null
          cf_video_id_landscape?: string | null
          cf_video_id_square?: string | null
          created_at?: string
          duration_sec?: number | null
          external_url?: string | null
          id?: string
          kind: string
          listing_id: string
          sort_order?: number
          status?: string
          title?: string | null
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          cf_video_id?: string | null
          cf_video_id_landscape?: string | null
          cf_video_id_square?: string | null
          created_at?: string
          duration_sec?: number | null
          external_url?: string | null
          id?: string
          kind?: string
          listing_id?: string
          sort_order?: number
          status?: string
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "listing_videos_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listings: {
        Row: {
          address: string
          agent_id: string | null
          ai_style: Json | null
          baths: number | null
          bgm_path: string | null
          beds: number | null
          city: string
          community_distance_m: number | null
          community_id: string | null
          community_match: string | null
          cover_url: string | null
          created_at: string
          description: string[]
          external_agent_name: string | null
          external_agent_phone: string | null
          external_office: string | null
          fmls_synced_at: string | null
          hoa: string | null
          home_details: Json | null
          id: string
          lat: number | null
          lng: number | null
          lot_size: string | null
          map_cached_at: string | null
          map_url: string | null
          mls_number: string | null
          neighborhood: string | null
          price: number | null
          published_at: string | null
          shares: number
          remote_photos: Json | null
          slug: string
          source: string | null
          source_id: string | null
          sqft: number | null
          state: string
          status: string
          style: string | null
          updated_at: string
          views: number
          year_built: number | null
          zip: string | null
        }
        Insert: {
          address: string
          agent_id?: string | null
          ai_style?: Json | null
          baths?: number | null
          bgm_path?: string | null
          beds?: number | null
          city: string
          community_distance_m?: number | null
          community_id?: string | null
          community_match?: string | null
          cover_url?: string | null
          created_at?: string
          description?: string[]
          external_agent_name?: string | null
          external_agent_phone?: string | null
          external_office?: string | null
          fmls_synced_at?: string | null
          hoa?: string | null
          home_details?: Json | null
          id?: string
          lat?: number | null
          lng?: number | null
          lot_size?: string | null
          map_cached_at?: string | null
          map_url?: string | null
          mls_number?: string | null
          neighborhood?: string | null
          price?: number | null
          published_at?: string | null
          shares?: number
          remote_photos?: Json | null
          slug: string
          source?: string | null
          source_id?: string | null
          sqft?: number | null
          state?: string
          status?: string
          style?: string | null
          updated_at?: string
          views?: number
          year_built?: number | null
          zip?: string | null
        }
        Update: {
          address?: string
          agent_id?: string | null
          ai_style?: Json | null
          baths?: number | null
          bgm_path?: string | null
          beds?: number | null
          city?: string
          community_distance_m?: number | null
          community_id?: string | null
          community_match?: string | null
          cover_url?: string | null
          created_at?: string
          description?: string[]
          external_agent_name?: string | null
          external_agent_phone?: string | null
          external_office?: string | null
          fmls_synced_at?: string | null
          hoa?: string | null
          home_details?: Json | null
          id?: string
          lat?: number | null
          lng?: number | null
          lot_size?: string | null
          map_cached_at?: string | null
          map_url?: string | null
          mls_number?: string | null
          neighborhood?: string | null
          price?: number | null
          published_at?: string | null
          shares?: number
          remote_photos?: Json | null
          slug?: string
          source?: string | null
          source_id?: string | null
          sqft?: number | null
          state?: string
          status?: string
          style?: string | null
          updated_at?: string
          views?: number
          year_built?: number | null
          zip?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "listings_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listings_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
        ]
      }
      metro_areas: {
        Row: {
          boundary: Json | null
          cbsa_code: string | null
          census_name: string | null
          core_city: string | null
          counties: string[]
          county: string | null
          cover_storage_path: string | null
          created_at: string
          description: string | null
          highlights: Json
          id: string
          lat: number | null
          lng: number | null
          name: string
          page_data: Json | null
          population: number | null
          population_rank: number | null
          profile: Json | null
          slug: string
          state: string
          states: string[]
          status: string
          updated_at: string
          website: string | null
        }
        Insert: {
          boundary?: Json | null
          cbsa_code?: string | null
          census_name?: string | null
          core_city?: string | null
          counties?: string[]
          county?: string | null
          cover_storage_path?: string | null
          created_at?: string
          description?: string | null
          highlights?: Json
          id?: string
          lat?: number | null
          lng?: number | null
          name: string
          page_data?: Json | null
          population?: number | null
          population_rank?: number | null
          profile?: Json | null
          slug: string
          state: string
          states?: string[]
          status?: string
          updated_at?: string
          website?: string | null
        }
        Update: {
          boundary?: Json | null
          cbsa_code?: string | null
          census_name?: string | null
          core_city?: string | null
          counties?: string[]
          county?: string | null
          cover_storage_path?: string | null
          created_at?: string
          description?: string | null
          highlights?: Json
          id?: string
          lat?: number | null
          lng?: number | null
          name?: string
          page_data?: Json | null
          population?: number | null
          population_rank?: number | null
          profile?: Json | null
          slug?: string
          state?: string
          states?: string[]
          status?: string
          updated_at?: string
          website?: string | null
        }
        Relationships: []
      }
      metro_area_facts: {
        Row: {
          answer: string
          asked_by: string
          dropped_at: string | null
          dropped_by: string | null
          found_at: string
          left_out: string | null
          line: string
          metro_area_id: string
          place: number
          plain_line: string | null
          plain_side: string | null
          plain_why: string | null
          side: string
          source: string
          tier: string | null
          tier_rank: number | null
          topic: string | null
          why: string
          worded_at: string | null
        }
        Insert: {
          answer: string
          asked_by: string
          dropped_at?: string | null
          dropped_by?: string | null
          found_at: string
          left_out?: string | null
          line: string
          metro_area_id: string
          place: number
          plain_line?: string | null
          plain_side?: string | null
          plain_why?: string | null
          side: string
          source: string
          tier?: string | null
          tier_rank?: number | null
          topic?: string | null
          why: string
          worded_at?: string | null
        }
        Update: {
          answer?: string
          asked_by?: string
          dropped_at?: string | null
          dropped_by?: string | null
          found_at?: string
          left_out?: string | null
          line?: string
          metro_area_id?: string
          place?: number
          plain_line?: string | null
          plain_side?: string | null
          plain_why?: string | null
          side?: string
          source?: string
          tier?: string | null
          tier_rank?: number | null
          topic?: string | null
          why?: string
          worded_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "metro_area_facts_metro_area_id_fkey"
            columns: ["metro_area_id"]
            isOneToOne: false
            referencedRelation: "metro_areas"
            referencedColumns: ["id"]
          },
        ]
      }
      metro_area_poi_photos: {
        Row: {
          metro_area_id: string
          poi_photo_id: string
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
        }
        Insert: {
          metro_area_id: string
          poi_photo_id: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Update: {
          metro_area_id?: string
          poi_photo_id?: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "metro_area_poi_photos_metro_area_id_fkey"
            columns: ["metro_area_id"]
            isOneToOne: false
            referencedRelation: "metro_areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "metro_area_poi_photos_poi_photo_id_fkey"
            columns: ["poi_photo_id"]
            isOneToOne: false
            referencedRelation: "poi_photos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "metro_area_poi_photos_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
        ]
      }
      metro_area_pois: {
        Row: {
          ai_score: number | null
          metro_area_id: string
          discovered_at: string
          distance_m: number | null
          intent_bucket: string
          poi_id: string
          reviewed_at: string | null
          status: string
        }
        Insert: {
          ai_score?: number | null
          metro_area_id: string
          discovered_at?: string
          distance_m?: number | null
          intent_bucket: string
          poi_id: string
          reviewed_at?: string | null
          status?: string
        }
        Update: {
          ai_score?: number | null
          metro_area_id?: string
          discovered_at?: string
          distance_m?: number | null
          intent_bucket?: string
          poi_id?: string
          reviewed_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "metro_area_pois_metro_area_id_fkey"
            columns: ["metro_area_id"]
            isOneToOne: false
            referencedRelation: "metro_areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "metro_area_pois_poi_id_fkey"
            columns: ["poi_id"]
            isOneToOne: false
            referencedRelation: "pois"
            referencedColumns: ["id"]
          },
        ]
      }
      metro_area_tour_assemblies: {
        Row: {
          audio_from: string | null
          bgm: Json | null
          body_stream_uid: string | null
          cf_stream_uid: string | null
          metro_area_id: string
          created_at: string
          error: string | null
          id: string
          narration: Json | null
          ordered_clips: Json
          photos_dropped: Json
          picture_from: string | null
          run_id: string
          status: string
          updated_at: string
          video_url: string | null
        }
        Insert: {
          audio_from?: string | null
          bgm?: Json | null
          body_stream_uid?: string | null
          cf_stream_uid?: string | null
          metro_area_id: string
          created_at?: string
          error?: string | null
          id?: string
          narration?: Json | null
          ordered_clips?: Json
          photos_dropped?: Json
          picture_from?: string | null
          run_id: string
          status?: string
          updated_at?: string
          video_url?: string | null
        }
        Update: {
          audio_from?: string | null
          bgm?: Json | null
          body_stream_uid?: string | null
          cf_stream_uid?: string | null
          metro_area_id?: string
          created_at?: string
          error?: string | null
          id?: string
          narration?: Json | null
          ordered_clips?: Json
          photos_dropped?: Json
          picture_from?: string | null
          run_id?: string
          status?: string
          updated_at?: string
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "metro_area_tour_assemblies_metro_area_id_fkey"
            columns: ["metro_area_id"]
            isOneToOne: false
            referencedRelation: "metro_areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "metro_area_tour_assemblies_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "metro_area_tour_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      metro_area_tour_runs: {
        Row: {
          metro_area_id: string
          created_at: string
          id: string
          status: string
          step_results: Json
          updated_at: string
        }
        Insert: {
          metro_area_id: string
          created_at?: string
          id?: string
          status?: string
          step_results?: Json
          updated_at?: string
        }
        Update: {
          metro_area_id?: string
          created_at?: string
          id?: string
          status?: string
          step_results?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "metro_area_tour_runs_metro_area_id_fkey"
            columns: ["metro_area_id"]
            isOneToOne: false
            referencedRelation: "metro_areas"
            referencedColumns: ["id"]
          },
        ]
      }
      mls_listings: {
        Row: {
          bathrooms_total_integer: number | null
          bedrooms_total: number | null
          city: string | null
          days_on_market: number | null
          id: string
          internet_entire_listing_display_yn: boolean | null
          latitude: number | null
          list_agent_full_name: string | null
          list_agent_mls_id: string | null
          list_office_name: string | null
          list_price: number | null
          listing_key: string
          living_area: number | null
          longitude: number | null
          lot_size_acres: number | null
          mirrored_at: string
          modification_timestamp: string | null
          our_listing_id: string | null
          postal_code: string | null
          property_sub_type: string | null
          property_type: string | null
          public_remarks: string | null
          source_system: string
          standard_status: string | null
          state_or_province: string | null
          street_name: string | null
          street_number: string | null
          street_suffix: string | null
          year_built: number | null
        }
        Insert: {
          bathrooms_total_integer?: number | null
          bedrooms_total?: number | null
          city?: string | null
          days_on_market?: number | null
          id?: string
          internet_entire_listing_display_yn?: boolean | null
          latitude?: number | null
          list_agent_full_name?: string | null
          list_agent_mls_id?: string | null
          list_office_name?: string | null
          list_price?: number | null
          listing_key: string
          living_area?: number | null
          longitude?: number | null
          lot_size_acres?: number | null
          mirrored_at?: string
          modification_timestamp?: string | null
          our_listing_id?: string | null
          postal_code?: string | null
          property_sub_type?: string | null
          property_type?: string | null
          public_remarks?: string | null
          source_system: string
          standard_status?: string | null
          state_or_province?: string | null
          street_name?: string | null
          street_number?: string | null
          street_suffix?: string | null
          year_built?: number | null
        }
        Update: {
          bathrooms_total_integer?: number | null
          bedrooms_total?: number | null
          city?: string | null
          days_on_market?: number | null
          id?: string
          internet_entire_listing_display_yn?: boolean | null
          latitude?: number | null
          list_agent_full_name?: string | null
          list_agent_mls_id?: string | null
          list_office_name?: string | null
          list_price?: number | null
          listing_key?: string
          living_area?: number | null
          longitude?: number | null
          lot_size_acres?: number | null
          mirrored_at?: string
          modification_timestamp?: string | null
          our_listing_id?: string | null
          postal_code?: string | null
          property_sub_type?: string | null
          property_type?: string | null
          public_remarks?: string | null
          source_system?: string
          standard_status?: string | null
          state_or_province?: string | null
          street_name?: string | null
          street_number?: string | null
          street_suffix?: string | null
          year_built?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "mls_listings_our_listing_id_fkey"
            columns: ["our_listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      mls_media: {
        Row: {
          display_order: number | null
          id: string
          listing_key: string
          media_category: string | null
          media_key: string
          media_url: string
          mirrored_at: string
          modification_timestamp: string | null
          short_description: string | null
          source_system: string
        }
        Insert: {
          display_order?: number | null
          id?: string
          listing_key: string
          media_category?: string | null
          media_key: string
          media_url: string
          mirrored_at?: string
          modification_timestamp?: string | null
          short_description?: string | null
          source_system: string
        }
        Update: {
          display_order?: number | null
          id?: string
          listing_key?: string
          media_category?: string | null
          media_key?: string
          media_url?: string
          mirrored_at?: string
          modification_timestamp?: string | null
          short_description?: string | null
          source_system?: string
        }
        Relationships: []
      }
      mls_members: {
        Row: {
          id: string
          member_email: string | null
          member_full_name: string | null
          member_key: string
          member_mls_id: string | null
          member_office_key: string | null
          mirrored_at: string
          modification_timestamp: string | null
          source_system: string
        }
        Insert: {
          id?: string
          member_email?: string | null
          member_full_name?: string | null
          member_key: string
          member_mls_id?: string | null
          member_office_key?: string | null
          mirrored_at?: string
          modification_timestamp?: string | null
          source_system: string
        }
        Update: {
          id?: string
          member_email?: string | null
          member_full_name?: string | null
          member_key?: string
          member_mls_id?: string | null
          member_office_key?: string | null
          mirrored_at?: string
          modification_timestamp?: string | null
          source_system?: string
        }
        Relationships: []
      }
      mls_offices: {
        Row: {
          id: string
          mirrored_at: string
          modification_timestamp: string | null
          office_key: string
          office_mls_id: string | null
          office_name: string | null
          office_phone: string | null
          source_system: string
        }
        Insert: {
          id?: string
          mirrored_at?: string
          modification_timestamp?: string | null
          office_key: string
          office_mls_id?: string | null
          office_name?: string | null
          office_phone?: string | null
          source_system: string
        }
        Update: {
          id?: string
          mirrored_at?: string
          modification_timestamp?: string | null
          office_key?: string
          office_mls_id?: string | null
          office_name?: string | null
          office_phone?: string | null
          source_system?: string
        }
        Relationships: []
      }
      mls_sync_state: {
        Row: {
          last_modification_timestamp: string | null
          source_system: string
          updated_at: string
        }
        Insert: {
          last_modification_timestamp?: string | null
          source_system: string
          updated_at?: string
        }
        Update: {
          last_modification_timestamp?: string | null
          source_system?: string
          updated_at?: string
        }
        Relationships: []
      }
      mobile_events: {
        Row: {
          at: string
          card_id: string | null
          card_type: string | null
          device_id: string | null
          id: number
          install_id: string
          listing_id: string | null
          payload: Json
          person_id: string
          received_at: string
          seq: number
          type: string
          user_id: string | null
          verdict: string | null
        }
        Insert: {
          at: string
          card_id?: never
          card_type?: never
          device_id?: string | null
          id?: never
          install_id: string
          listing_id?: string | null
          payload: Json
          person_id?: never
          received_at?: string
          seq: number
          type: string
          user_id?: string | null
          verdict?: never
        }
        Update: {
          at?: string
          card_id?: never
          card_type?: never
          device_id?: string | null
          id?: never
          install_id?: string
          listing_id?: string | null
          payload?: Json
          person_id?: never
          received_at?: string
          seq?: number
          type?: string
          user_id?: string | null
          verdict?: never
        }
        Relationships: []
      }
      photo_clip_files: {
        Row: {
          engine: string
          made_at: string
          photo_id: string
          render_key: string
          storage_path: string
        }
        Insert: {
          engine: string
          made_at?: string
          photo_id: string
          render_key: string
          storage_path: string
        }
        Update: {
          engine?: string
          made_at?: string
          photo_id?: string
          render_key?: string
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "photo_clip_files_photo_id_fkey"
            columns: ["photo_id"]
            isOneToOne: false
            referencedRelation: "poi_photos"
            referencedColumns: ["id"]
          },
        ]
      }
      photo_clips: {
        Row: {
          ai_generated: boolean
          cost_usd: number | null
          created_at: string
          duration_s: number | null
          engine: string
          error: string | null
          id: string
          move: string | null
          photo_id: string
          polling_url: string | null
          prompt: string | null
          provider_job_id: string | null
          recut_on_ready: boolean
          render_key: string | null
          status: string
          storage_path: string | null
          updated_at: string
        }
        Insert: {
          ai_generated?: boolean
          cost_usd?: number | null
          created_at?: string
          duration_s?: number | null
          engine: string
          error?: string | null
          id?: string
          move?: string | null
          photo_id: string
          polling_url?: string | null
          prompt?: string | null
          provider_job_id?: string | null
          recut_on_ready?: boolean
          render_key?: string | null
          status?: string
          storage_path?: string | null
          updated_at?: string
        }
        Update: {
          ai_generated?: boolean
          cost_usd?: number | null
          created_at?: string
          duration_s?: number | null
          engine?: string
          error?: string | null
          id?: string
          move?: string | null
          photo_id?: string
          polling_url?: string | null
          prompt?: string | null
          provider_job_id?: string | null
          recut_on_ready?: boolean
          render_key?: string | null
          status?: string
          storage_path?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "photo_clips_photo_id_fkey"
            columns: ["photo_id"]
            isOneToOne: false
            referencedRelation: "poi_photos"
            referencedColumns: ["id"]
          },
        ]
      }
      place_links: {
        Row: {
          found_at: string
          kind: string
          links: Json
          place: string
        }
        Insert: {
          found_at?: string
          kind: string
          links: Json
          place: string
        }
        Update: {
          found_at?: string
          kind?: string
          links?: Json
          place?: string
        }
        Relationships: []
      }
      poi_photos: {
        Row: {
          ai_model: string | null
          ai_score: number | null
          ai_tags: Json | null
          applicable_buckets: string[]
          attribution: Json | null
          bytes: number | null
          content_hash: string | null
          created_at: string
          curated_at: string | null
          curator_tags: Json | null
          curator_version: number | null
          dhash: string | null
          enhanced_at: string | null
          enhanced_error: string | null
          enhanced_meta: Json | null
          enhanced_path: string | null
          enhanced_preset: string | null
          enhanced_status: string
          footage: Json | null
          google_photo_name: string | null
          height_px: number | null
          id: string
          outpaint_error: string | null
          outpaint_meta: Json | null
          outpaint_status: string
          outpainted_at: string | null
          outpainted_path: string | null
          poi_id: string
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          source: string
          status: string
          storage_path: string
          subject_box: Json | null
          subject_box_at: string | null
          subject_box_by: string | null
          subject_box_kind: string | null
          subject_box_model: string | null
          subject_box_source: string | null
          tagged_at: string | null
          width_px: number | null
        }
        Insert: {
          ai_model?: string | null
          ai_score?: number | null
          ai_tags?: Json | null
          applicable_buckets?: string[]
          attribution?: Json | null
          bytes?: number | null
          content_hash?: string | null
          created_at?: string
          curated_at?: string | null
          curator_tags?: Json | null
          curator_version?: number | null
          dhash?: string | null
          enhanced_at?: string | null
          enhanced_error?: string | null
          enhanced_meta?: Json | null
          enhanced_path?: string | null
          enhanced_preset?: string | null
          enhanced_status?: string
          footage?: Json | null
          google_photo_name?: string | null
          height_px?: number | null
          id?: string
          outpaint_error?: string | null
          outpaint_meta?: Json | null
          outpaint_status?: string
          outpainted_at?: string | null
          outpainted_path?: string | null
          poi_id: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source: string
          status?: string
          storage_path: string
          subject_box?: Json | null
          subject_box_at?: string | null
          subject_box_by?: string | null
          subject_box_kind?: string | null
          subject_box_model?: string | null
          subject_box_source?: string | null
          tagged_at?: string | null
          width_px?: number | null
        }
        Update: {
          ai_model?: string | null
          ai_score?: number | null
          ai_tags?: Json | null
          applicable_buckets?: string[]
          attribution?: Json | null
          bytes?: number | null
          content_hash?: string | null
          created_at?: string
          curated_at?: string | null
          curator_tags?: Json | null
          curator_version?: number | null
          dhash?: string | null
          enhanced_at?: string | null
          enhanced_error?: string | null
          enhanced_meta?: Json | null
          enhanced_path?: string | null
          enhanced_preset?: string | null
          enhanced_status?: string
          footage?: Json | null
          google_photo_name?: string | null
          height_px?: number | null
          id?: string
          outpaint_error?: string | null
          outpaint_meta?: Json | null
          outpaint_status?: string
          outpainted_at?: string | null
          outpainted_path?: string | null
          poi_id?: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source?: string
          status?: string
          storage_path?: string
          subject_box?: Json | null
          subject_box_at?: string | null
          subject_box_by?: string | null
          subject_box_kind?: string | null
          subject_box_model?: string | null
          subject_box_source?: string | null
          tagged_at?: string | null
          width_px?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "poi_photos_poi_id_fkey"
            columns: ["poi_id"]
            isOneToOne: false
            referencedRelation: "pois"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "poi_photos_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "poi_photos_subject_box_by_fkey"
            columns: ["subject_box_by"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
        ]
      }
      pois: {
        Row: {
          ai_model: string | null
          ai_summary: string | null
          ai_tags: Json | null
          business_status: string | null
          discovered_at: string
          display_name: string
          formatted_address: string | null
          google_place_id: string
          id: string
          location: unknown
          note: string | null
          primary_type: string | null
          rating: number | null
          raw_place: Json | null
          refreshed_at: string
          tagged_at: string | null
          types: string[] | null
          user_ratings_total: number | null
        }
        Insert: {
          ai_model?: string | null
          ai_summary?: string | null
          ai_tags?: Json | null
          business_status?: string | null
          discovered_at?: string
          display_name: string
          formatted_address?: string | null
          google_place_id: string
          id?: string
          location?: unknown
          note?: string | null
          primary_type?: string | null
          rating?: number | null
          raw_place?: Json | null
          refreshed_at?: string
          tagged_at?: string | null
          types?: string[] | null
          user_ratings_total?: number | null
        }
        Update: {
          ai_model?: string | null
          ai_summary?: string | null
          ai_tags?: Json | null
          business_status?: string | null
          discovered_at?: string
          display_name?: string
          formatted_address?: string | null
          google_place_id?: string
          id?: string
          location?: unknown
          note?: string | null
          primary_type?: string | null
          rating?: number | null
          raw_place?: Json | null
          refreshed_at?: string
          tagged_at?: string | null
          types?: string[] | null
          user_ratings_total?: number | null
        }
        Relationships: []
      }
      push_devices: {
        Row: {
          created_at: string
          environment: string
          id: string
          platform: string
          token: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          environment: string
          id?: string
          platform?: string
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          environment?: string
          id?: string
          platform?: string
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      push_pick_told: {
        Row: {
          pick_id: string
          pushed_at: string | null
          told: string[]
          user_id: string
        }
        Insert: {
          pick_id: string
          pushed_at?: string | null
          told?: string[]
          user_id: string
        }
        Update: {
          pick_id?: string
          pushed_at?: string | null
          told?: string[]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_pick_told_pick_id_fkey"
            columns: ["pick_id"]
            isOneToOne: false
            referencedRelation: "community_picks"
            referencedColumns: ["id"]
          },
        ]
      }
      render_jobs: {
        Row: {
          attempts: number
          created_at: string
          engine: string | null
          error: string | null
          id: string
          listing_id: string
          orientations: string[] | null
          run_id: string | null
          status: string
          step: string
          updated_at: string
          video_row_id: string | null
        }
        Insert: {
          attempts?: number
          created_at?: string
          engine?: string | null
          error?: string | null
          id?: string
          listing_id: string
          orientations?: string[] | null
          run_id?: string | null
          status?: string
          step?: string
          updated_at?: string
          video_row_id?: string | null
        }
        Update: {
          attempts?: number
          created_at?: string
          engine?: string | null
          error?: string | null
          id?: string
          listing_id?: string
          orientations?: string[] | null
          run_id?: string | null
          status?: string
          step?: string
          updated_at?: string
          video_row_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "render_jobs_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "render_jobs_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "listing_tour_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "render_jobs_video_row_id_fkey"
            columns: ["video_row_id"]
            isOneToOne: false
            referencedRelation: "listing_videos"
            referencedColumns: ["id"]
          },
        ]
      }
      request_timings: {
        Row: {
          at: string
          id: number
          method: string
          ms: number
          route: string
          status: number
        }
        Insert: {
          at?: string
          id?: never
          method: string
          ms: number
          route: string
          status: number
        }
        Update: {
          at?: string
          id?: never
          method?: string
          ms?: number
          route?: string
          status?: number
        }
        Relationships: []
      }
      research_responses: {
        Row: {
          answers: Json
          contact: string | null
          created_at: string
          duration_ms: number | null
          id: string
          lang: string
          study: string
          user_agent: string | null
        }
        Insert: {
          answers: Json
          contact?: string | null
          created_at?: string
          duration_ms?: number | null
          id?: string
          lang?: string
          study: string
          user_agent?: string | null
        }
        Update: {
          answers?: Json
          contact?: string | null
          created_at?: string
          duration_ms?: number | null
          id?: string
          lang?: string
          study?: string
          user_agent?: string | null
        }
        Relationships: []
      }
      saved_communities: {
        Row: {
          community_id: string
          created_at: string
          device_id: string
          user_id: string | null
        }
        Insert: {
          community_id: string
          created_at?: string
          device_id: string
          user_id?: string | null
        }
        Update: {
          community_id?: string
          created_at?: string
          device_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "saved_communities_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_listings: {
        Row: {
          created_at: string
          device_id: string
          listing_id: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          device_id: string
          listing_id: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          device_id?: string
          listing_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "saved_listings_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      schools: {
        Row: {
          community_id: string
          grades: string | null
          id: string
          name: string
          rating: number | null
          recorded_at: string
          recorded_by: string
          source_url: string
        }
        Insert: {
          community_id: string
          grades?: string | null
          id?: string
          name: string
          rating?: number | null
          recorded_at?: string
          recorded_by: string
          source_url: string
        }
        Update: {
          community_id?: string
          grades?: string | null
          id?: string
          name?: string
          rating?: number | null
          recorded_at?: string
          recorded_by?: string
          source_url?: string
        }
        Relationships: [
          {
            foreignKeyName: "schools_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schools_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
        ]
      }
      search_log: {
        Row: {
          cities: number
          communities: number
          created_at: string
          id: number
          listings: number
          place_kind: string | null
          q: string
          schools: number
        }
        Insert: {
          cities?: number
          communities?: number
          created_at?: string
          id?: never
          listings?: number
          place_kind?: string | null
          q: string
          schools?: number
        }
        Update: {
          cities?: number
          communities?: number
          created_at?: string
          id?: never
          listings?: number
          place_kind?: string | null
          q?: string
          schools?: number
        }
        Relationships: []
      }
      share_cuts: {
        Row: {
          agent_id: string | null
          card: string
          details: Json | null
          error: string | null
          film_uid: string
          id: string
          ready_at: string | null
          requested_at: string
          status: string
          url: string | null
        }
        Insert: {
          agent_id?: string | null
          card: string
          details?: Json | null
          error?: string | null
          film_uid: string
          id?: string
          ready_at?: string | null
          requested_at?: string
          status?: string
          url?: string | null
        }
        Update: {
          agent_id?: string | null
          card?: string
          details?: Json | null
          error?: string | null
          film_uid?: string
          id?: string
          ready_at?: string | null
          requested_at?: string
          status?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "share_cuts_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
        ]
      }
      subject_box_reviews: {
        Row: {
          agent_id: string | null
          box_after: Json | null
          box_before: Json | null
          created_at: string
          id: string
          kind_before: string | null
          photo_id: string
          reason: string | null
          source_before: string | null
          verdict: string
        }
        Insert: {
          agent_id?: string | null
          box_after?: Json | null
          box_before?: Json | null
          created_at?: string
          id?: string
          kind_before?: string | null
          photo_id: string
          reason?: string | null
          source_before?: string | null
          verdict: string
        }
        Update: {
          agent_id?: string | null
          box_after?: Json | null
          box_before?: Json | null
          created_at?: string
          id?: string
          kind_before?: string | null
          photo_id?: string
          reason?: string | null
          source_before?: string | null
          verdict?: string
        }
        Relationships: [
          {
            foreignKeyName: "subject_box_reviews_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subject_box_reviews_photo_id_fkey"
            columns: ["photo_id"]
            isOneToOne: false
            referencedRelation: "poi_photos"
            referencedColumns: ["id"]
          },
        ]
      }
      cloud_costs: {
        Row: {
          budget: string
          cost_mtd: number
          currency: string
          id: number
          period_start: string
          published_at: string
        }
        Insert: {
          budget: string
          cost_mtd: number
          currency?: string
          id?: never
          period_start: string
          published_at: string
        }
        Update: {
          budget?: string
          cost_mtd?: number
          currency?: string
          id?: never
          period_start?: string
          published_at?: string
        }
        Relationships: []
      }
      spend_daily: {
        Row: {
          calls: number
          day: string
          failed: number
          item: string
          provider: string
          unpriced: number
          updated_at: string
          usd: number
        }
        Insert: {
          calls?: number
          day: string
          failed?: number
          item: string
          provider: string
          unpriced?: number
          updated_at?: string
          usd?: number
        }
        Update: {
          calls?: number
          day?: string
          failed?: number
          item?: string
          provider?: string
          unpriced?: number
          updated_at?: string
          usd?: number
        }
        Relationships: []
      }
      site_checks: {
        Row: {
          at: string
          db_ms: number | null
          error: string | null
          feed_ms: number | null
          id: number
          ok: boolean | null
          request_id: number | null
          status: number | null
          total_ms: number | null
        }
        Insert: {
          at?: string
          db_ms?: number | null
          error?: string | null
          feed_ms?: number | null
          id?: never
          ok?: boolean | null
          request_id?: number | null
          status?: number | null
          total_ms?: number | null
        }
        Update: {
          at?: string
          db_ms?: number | null
          error?: string | null
          feed_ms?: number | null
          id?: never
          ok?: boolean | null
          request_id?: number | null
          status?: number | null
          total_ms?: number | null
        }
        Relationships: []
      }
      site_coverage: {
        Row: {
          areas: number
          cities: number
          facts: number
          id: boolean
          made_at: string
          map: string
          neighborhoods: number
          tours: number
        }
        Insert: {
          areas: number
          cities: number
          facts: number
          id?: boolean
          made_at?: string
          map: string
          neighborhoods: number
          tours: number
        }
        Update: {
          areas?: number
          cities?: number
          facts?: number
          id?: boolean
          made_at?: string
          map?: string
          neighborhoods?: number
          tours?: number
        }
        Relationships: []
      }
      site_views: {
        Row: {
          at: string
          id: number
          path: string
          phone: boolean
          referrer: string | null
          source: string | null
          visit: string | null
        }
        Insert: {
          at?: string
          id?: never
          path: string
          phone?: boolean
          referrer?: string | null
          source?: string | null
          visit?: string | null
        }
        Update: {
          at?: string
          id?: never
          path?: string
          phone?: boolean
          referrer?: string | null
          source?: string | null
          visit?: string | null
        }
        Relationships: []
      }
      spatial_ref_sys: {
        Row: {
          auth_name: string | null
          auth_srid: number | null
          proj4text: string | null
          srid: number
          srtext: string | null
        }
        Insert: {
          auth_name?: string | null
          auth_srid?: number | null
          proj4text?: string | null
          srid: number
          srtext?: string | null
        }
        Update: {
          auth_name?: string | null
          auth_srid?: number | null
          proj4text?: string | null
          srid?: number
          srtext?: string | null
        }
        Relationships: []
      }
      tour_assemblies: {
        Row: {
          audio_from: string | null
          bgm: Json | null
          body_stream_uid: string | null
          cf_stream_uid: string | null
          community_id: string
          created_at: string
          error: string | null
          id: string
          narration: Json | null
          narration_voice: string | null
          ordered_clips: Json
          photos_dropped: Json
          picture_from: string | null
          portrait: boolean
          run_id: string
          status: string
          updated_at: string
          video_url: string | null
          agent_film_id: string | null
        }
        Insert: {
          audio_from?: string | null
          bgm?: Json | null
          body_stream_uid?: string | null
          cf_stream_uid?: string | null
          community_id: string
          created_at?: string
          error?: string | null
          id?: string
          narration?: Json | null
          narration_voice?: string | null
          ordered_clips?: Json
          photos_dropped?: Json
          picture_from?: string | null
          portrait?: boolean
          run_id: string
          status?: string
          updated_at?: string
          video_url?: string | null
          agent_film_id?: string | null
        }
        Update: {
          audio_from?: string | null
          bgm?: Json | null
          body_stream_uid?: string | null
          cf_stream_uid?: string | null
          community_id?: string
          created_at?: string
          error?: string | null
          id?: string
          narration?: Json | null
          narration_voice?: string | null
          ordered_clips?: Json
          photos_dropped?: Json
          picture_from?: string | null
          portrait?: boolean
          run_id?: string
          status?: string
          updated_at?: string
          video_url?: string | null
          agent_film_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tour_assemblies_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tour_assemblies_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "community_tour_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      translations: {
        Row: {
          created_at: string
          kind: string
          lang: string
          model: string
          source: string
          source_sha: string
          value: Json
        }
        Insert: {
          created_at?: string
          kind: string
          lang: string
          model: string
          source: string
          source_sha: string
          value: Json
        }
        Update: {
          created_at?: string
          kind?: string
          lang?: string
          model?: string
          source?: string
          source_sha?: string
          value?: Json
        }
        Relationships: []
      }
    }
    Views: {
      basic_card_places: {
        Row: {
          also: string | null
          city: string | null
          county: string | null
          lat: number | null
          letters: string | null
          level: string | null
          lng: number | null
          made_at: string | null
          name: string | null
          place_id: string | null
          size: number | null
          slug: string | null
          state: string | null
          zip: string | null
        }
        Relationships: []
      }
      city_cuts_in_use: {
        Row: {
          body_stream_uid: string | null
          cf_stream_uid: string | null
          city_id: string | null
          cues: Json | null
          geo_unit_id: string | null
          ordered_clips: Json | null
        }
        Relationships: []
      }
      community_cut_shots: {
        Row: {
          cues: Json | null
          id: string | null
          ordered_clips: Json | null
        }
        Relationships: []
      }
      community_cuts_in_use: {
        Row: {
          agent_film_id: string | null
          body_stream_uid: string | null
          cf_stream_uid: string | null
          community_id: string | null
          created_at: string | null
          id: string | null
          portrait: boolean | null
        }
        Relationships: []
      }
      community_like_counts: {
        Row: {
          community_id: string | null
          like_count: number | null
        }
        Relationships: [
          {
            foreignKeyName: "community_likes_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
        ]
      }
      community_own_places: {
        Row: {
          cf_stream_uid: string | null
          community_id: string | null
          id: string | null
          names: string[] | null
        }
        Relationships: []
      }
      community_video_membership: {
        Row: {
          community_id: string | null
          link_kind: string | null
          video_id: string | null
        }
        Relationships: []
      }
      geography_columns: {
        Row: {
          coord_dimension: number | null
          f_geography_column: unknown
          f_table_catalog: unknown
          f_table_name: unknown
          f_table_schema: unknown
          srid: number | null
          type: string | null
        }
        Relationships: []
      }
      geometry_columns: {
        Row: {
          coord_dimension: number | null
          f_geometry_column: unknown
          f_table_catalog: string | null
          f_table_name: unknown
          f_table_schema: unknown
          srid: number | null
          type: string | null
        }
        Insert: {
          coord_dimension?: number | null
          f_geometry_column?: unknown
          f_table_catalog?: string | null
          f_table_name?: unknown
          f_table_schema?: unknown
          srid?: number | null
          type?: string | null
        }
        Update: {
          coord_dimension?: number | null
          f_geometry_column?: unknown
          f_table_catalog?: string | null
          f_table_name?: unknown
          f_table_schema?: unknown
          srid?: number | null
          type?: string | null
        }
        Relationships: []
      }
      home_price_lines: {
        Row: {
          base_first_month: string | null
          base_name: string | null
          base_prices: number[] | null
          first_month: string | null
          name: string | null
          place: string | null
          prices: number[] | null
          sales: number[] | null
          source: string | null
        }
        Relationships: []
      }
      listing_like_counts: {
        Row: {
          like_count: number | null
          listing_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "listing_likes_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      mobile_installs: {
        Row: {
          events: number | null
          first_at: string | null
          install_id: string | null
          last_at: string | null
          signed_in: boolean | null
        }
        Relationships: []
      }
      saved_community_counts: {
        Row: {
          community_id: string | null
          save_count: number | null
        }
        Relationships: [
          {
            foreignKeyName: "saved_communities_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_listing_counts: {
        Row: {
          listing_id: string | null
          save_count: number | null
        }
        Relationships: [
          {
            foreignKeyName: "saved_listings_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      simulator_installs: {
        Row: {
          install_id: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      _postgis_deprecate: {
        Args: { newname: string; oldname: string; version: string }
        Returns: undefined
      }
      _postgis_index_extent: {
        Args: { col: string; tbl: unknown }
        Returns: unknown
      }
      _postgis_pgsql_version: { Args: never; Returns: string }
      _postgis_scripts_pgsql_version: { Args: never; Returns: string }
      _postgis_selectivity: {
        Args: { att_name: string; geom: unknown; mode?: string; tbl: unknown }
        Returns: number
      }
      _postgis_stats: {
        Args: { ""?: string; att_name: string; tbl: unknown }
        Returns: string
      }
      _st_3dintersects: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_contains: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_containsproperly: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_coveredby:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      _st_covers:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      _st_crosses: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_dwithin: {
        Args: {
          geog1: unknown
          geog2: unknown
          tolerance: number
          use_spheroid?: boolean
        }
        Returns: boolean
      }
      _st_equals: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      _st_intersects: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_linecrossingdirection: {
        Args: { line1: unknown; line2: unknown }
        Returns: number
      }
      _st_longestline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      _st_maxdistance: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      _st_orderingequals: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_overlaps: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_sortablehash: { Args: { geom: unknown }; Returns: number }
      _st_touches: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_voronoi: {
        Args: {
          clip?: unknown
          g1: unknown
          return_polygons?: boolean
          tolerance?: number
        }
        Returns: unknown
      }
      _st_within: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      addauth: { Args: { "": string }; Returns: boolean }
      addgeometrycolumn:
        | {
            Args: {
              catalog_name: string
              column_name: string
              new_dim: number
              new_srid_in: number
              new_type: string
              schema_name: string
              table_name: string
              use_typmod?: boolean
            }
            Returns: string
          }
        | {
            Args: {
              column_name: string
              new_dim: number
              new_srid: number
              new_type: string
              schema_name: string
              table_name: string
              use_typmod?: boolean
            }
            Returns: string
          }
        | {
            Args: {
              column_name: string
              new_dim: number
              new_srid: number
              new_type: string
              table_name: string
              use_typmod?: boolean
            }
            Returns: string
          }
      agent_is_public: { Args: { p_agent_id: string }; Returns: boolean }
      claim_partner_seat: {
        Args: {
          p_agent_id: string
          p_community_id: string
          p_hold_until: string
          p_seats: number
        }
        Returns: {
          partnership_id: string | null
          reason: string
        }[]
      }
      claim_community: {
        Args: { p_community_id: string }
        Returns: {
          anchor_geom: unknown
          attributes: string[] | null
          avg_age: string | null
          avg_income: string | null
          boundary: Json | null
          boundary_geom: unknown
          boundary_source: string | null
          builder: string | null
          city: string | null
          county: string | null
          cover_storage_path: string | null
          cover_video_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          hero_image_url: string | null
          highlights: string[] | null
          hoa_fee_monthly: number | null
          homeowners_pct: string | null
          id: string
          interests: string[] | null
          kind: string
          lat: number | null
          lng: number | null
          median_home_value: string | null
          name: string
          narration_voice: string | null
          nearby: Json | null
          nextdoor_id: string | null
          nextdoor_slug: string | null
          nextdoor_url: string | null
          price_max: number | null
          price_min: number | null
          property_types: string[] | null
          residents_count: string | null
          seeded_at: string | null
          slug: string
          source: string
          state: string
          status: string
          updated_at: string
          website: string | null
          year_built: number | null
          year_built_end: number | null
          zip: string | null
        }
        SetofOptions: {
          from: "*"
          to: "communities"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      communities_in_area: {
        Args: { p_lat: number; p_lng: number; p_radius_m: number }
        Returns: {
          city: string
          distance_m: number
          id: string
          name: string
          overlap: number
          slug: string
          state: string
        }[]
      }
      community_name_candidates: {
        Args: { p_limit?: number; p_q: string }
        Returns: {
          city: string
          id: string
          lat: number
          lng: number
          name: string
        }[]
      }
      disablelongtransactions: { Args: never; Returns: string }
      dropgeometrycolumn:
        | {
            Args: {
              catalog_name: string
              column_name: string
              schema_name: string
              table_name: string
            }
            Returns: string
          }
        | {
            Args: {
              column_name: string
              schema_name: string
              table_name: string
            }
            Returns: string
          }
        | { Args: { column_name: string; table_name: string }; Returns: string }
      dropgeometrytable:
        | {
            Args: {
              catalog_name: string
              schema_name: string
              table_name: string
            }
            Returns: string
          }
        | { Args: { schema_name: string; table_name: string }; Returns: string }
        | { Args: { table_name: string }; Returns: string }
      enablelongtransactions: { Args: never; Returns: string }
      equals: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      geometry: { Args: { "": string }; Returns: unknown }
      geometry_above: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_below: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_cmp: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      geometry_contained_3d: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_contains: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_contains_3d: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_distance_box: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      geometry_distance_centroid: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      geometry_eq: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_ge: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_gt: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_le: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_left: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_lt: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overabove: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overbelow: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overlaps: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overlaps_3d: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overleft: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overright: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_right: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_same: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_same_3d: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_within: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geomfromewkt: { Args: { "": string }; Returns: unknown }
      get_k12_nearest_schools: {
        Args: { p_lat: number; p_lng: number; p_max_km?: number }
        Returns: {
          distance_km: number
          district: string
          enrollment: number
          grade_range: string
          in_zone: boolean
          level: string
          name: string
          school_id: string
          test_scores: Json
        }[]
      }
      get_k12_school_pipeline: {
        Args: { p_lat: number; p_lng: number }
        Returns: {
          distance_km: number
          gs_rating: number
          in_zone: boolean
          level: string
          name: string
          school_id: string
        }[]
      }
      gettransactionid: { Args: never; Returns: unknown }
      longtransactionsenabled: { Args: never; Returns: boolean }
      match_community: {
        Args: { p_lat: number; p_lng: number }
        Returns: {
          city: string
          community_id: string
          distance_m: number
          kind: string
          match: string
          name: string
          slug: string
          state: string
        }[]
      }
      populate_geometry_columns:
        | { Args: { tbl_oid: unknown; use_typmod?: boolean }; Returns: number }
        | { Args: { use_typmod?: boolean }; Returns: string }
      pois_near: {
        Args: { p_lat: number; p_lng: number; p_radius_m: number }
        Returns: {
          id: string
          google_place_id: string
          raw_place: Json | null
          note: string | null
        }[]
      }
      postgis_constraint_dims: {
        Args: { geomcolumn: string; geomschema: string; geomtable: string }
        Returns: number
      }
      postgis_constraint_srid: {
        Args: { geomcolumn: string; geomschema: string; geomtable: string }
        Returns: number
      }
      postgis_constraint_type: {
        Args: { geomcolumn: string; geomschema: string; geomtable: string }
        Returns: string
      }
      postgis_extensions_upgrade: { Args: never; Returns: string }
      postgis_full_version: { Args: never; Returns: string }
      postgis_geos_version: { Args: never; Returns: string }
      postgis_lib_build_date: { Args: never; Returns: string }
      postgis_lib_revision: { Args: never; Returns: string }
      postgis_lib_version: { Args: never; Returns: string }
      postgis_libjson_version: { Args: never; Returns: string }
      postgis_liblwgeom_version: { Args: never; Returns: string }
      postgis_libprotobuf_version: { Args: never; Returns: string }
      postgis_libxml_version: { Args: never; Returns: string }
      postgis_proj_version: { Args: never; Returns: string }
      postgis_scripts_build_date: { Args: never; Returns: string }
      postgis_scripts_installed: { Args: never; Returns: string }
      postgis_scripts_released: { Args: never; Returns: string }
      postgis_svn_version: { Args: never; Returns: string }
      postgis_type_name: {
        Args: {
          coord_dimension: number
          geomname: string
          use_new_name?: boolean
        }
        Returns: string
      }
      postgis_version: { Args: never; Returns: string }
      postgis_wagyu_version: { Args: never; Returns: string }
      phone_timings: {
        Args: { p_hours: number }
        Returns: {
          failed: number
          p50: number
          p95: number
          phones: number
          route: string
          slowest: number
          waits: number
          what: string
        }[]
      }
      request_timing_buckets: {
        Args: { p_hours: number; p_minutes: number }
        Returns: {
          bucket: string
          failed: number
          p50: number
          p95: number
          requests: number
        }[]
      }
      request_timing_routes: {
        Args: { p_hours: number }
        Returns: {
          failed: number
          method: string
          p50: number
          p95: number
          requests: number
          route: string
          slowest: number
        }[]
      }
      site_check: { Args: never; Returns: undefined }
      site_check_buckets: {
        Args: { p_hours: number; p_minutes: number }
        Returns: {
          bucket: string
          db_p50: number
          db_p95: number
          expected: number
          feed_p50: number
          feed_p95: number
          total_p50: number
          total_p95: number
          up: number
        }[]
      }
      st_3dclosestpoint: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_3ddistance: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_3dintersects: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_3dlongestline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_3dmakebox: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_3dmaxdistance: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_3dshortestline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_addpoint: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_angle:
        | { Args: { line1: unknown; line2: unknown }; Returns: number }
        | {
            Args: { pt1: unknown; pt2: unknown; pt3: unknown; pt4?: unknown }
            Returns: number
          }
      st_area:
        | { Args: { geog: unknown; use_spheroid?: boolean }; Returns: number }
        | { Args: { "": string }; Returns: number }
      st_asencodedpolyline: {
        Args: { geom: unknown; nprecision?: number }
        Returns: string
      }
      st_asewkt: { Args: { "": string }; Returns: string }
      st_asgeojson:
        | {
            Args: { geog: unknown; maxdecimaldigits?: number; options?: number }
            Returns: string
          }
        | {
            Args: { geom: unknown; maxdecimaldigits?: number; options?: number }
            Returns: string
          }
        | {
            Args: {
              geom_column?: string
              maxdecimaldigits?: number
              pretty_bool?: boolean
              r: Record<string, unknown>
            }
            Returns: string
          }
        | { Args: { "": string }; Returns: string }
      st_asgml:
        | {
            Args: {
              geog: unknown
              id?: string
              maxdecimaldigits?: number
              nprefix?: string
              options?: number
            }
            Returns: string
          }
        | {
            Args: { geom: unknown; maxdecimaldigits?: number; options?: number }
            Returns: string
          }
        | { Args: { "": string }; Returns: string }
        | {
            Args: {
              geog: unknown
              id?: string
              maxdecimaldigits?: number
              nprefix?: string
              options?: number
              version: number
            }
            Returns: string
          }
        | {
            Args: {
              geom: unknown
              id?: string
              maxdecimaldigits?: number
              nprefix?: string
              options?: number
              version: number
            }
            Returns: string
          }
      st_askml:
        | {
            Args: { geog: unknown; maxdecimaldigits?: number; nprefix?: string }
            Returns: string
          }
        | {
            Args: { geom: unknown; maxdecimaldigits?: number; nprefix?: string }
            Returns: string
          }
        | { Args: { "": string }; Returns: string }
      st_aslatlontext: {
        Args: { geom: unknown; tmpl?: string }
        Returns: string
      }
      st_asmarc21: { Args: { format?: string; geom: unknown }; Returns: string }
      st_asmvtgeom: {
        Args: {
          bounds: unknown
          buffer?: number
          clip_geom?: boolean
          extent?: number
          geom: unknown
        }
        Returns: unknown
      }
      st_assvg:
        | {
            Args: { geog: unknown; maxdecimaldigits?: number; rel?: number }
            Returns: string
          }
        | {
            Args: { geom: unknown; maxdecimaldigits?: number; rel?: number }
            Returns: string
          }
        | { Args: { "": string }; Returns: string }
      st_astext: { Args: { "": string }; Returns: string }
      st_astwkb:
        | {
            Args: {
              geom: unknown
              prec?: number
              prec_m?: number
              prec_z?: number
              with_boxes?: boolean
              with_sizes?: boolean
            }
            Returns: string
          }
        | {
            Args: {
              geom: unknown[]
              ids: number[]
              prec?: number
              prec_m?: number
              prec_z?: number
              with_boxes?: boolean
              with_sizes?: boolean
            }
            Returns: string
          }
      st_asx3d: {
        Args: { geom: unknown; maxdecimaldigits?: number; options?: number }
        Returns: string
      }
      st_azimuth:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: number }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: number }
      st_boundingdiagonal: {
        Args: { fits?: boolean; geom: unknown }
        Returns: unknown
      }
      st_buffer:
        | {
            Args: { geom: unknown; options?: string; radius: number }
            Returns: unknown
          }
        | {
            Args: { geom: unknown; quadsegs: number; radius: number }
            Returns: unknown
          }
      st_centroid: { Args: { "": string }; Returns: unknown }
      st_clipbybox2d: {
        Args: { box: unknown; geom: unknown }
        Returns: unknown
      }
      st_closestpoint: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_collect: { Args: { geom1: unknown; geom2: unknown }; Returns: unknown }
      st_concavehull: {
        Args: {
          param_allow_holes?: boolean
          param_geom: unknown
          param_pctconvex: number
        }
        Returns: unknown
      }
      st_contains: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_containsproperly: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_coorddim: { Args: { geometry: unknown }; Returns: number }
      st_coveredby:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_covers:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_crosses: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_curvetoline: {
        Args: { flags?: number; geom: unknown; tol?: number; toltype?: number }
        Returns: unknown
      }
      st_delaunaytriangles: {
        Args: { flags?: number; g1: unknown; tolerance?: number }
        Returns: unknown
      }
      st_difference: {
        Args: { geom1: unknown; geom2: unknown; gridsize?: number }
        Returns: unknown
      }
      st_disjoint: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_distance:
        | {
            Args: { geog1: unknown; geog2: unknown; use_spheroid?: boolean }
            Returns: number
          }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: number }
      st_distancesphere:
        | { Args: { geom1: unknown; geom2: unknown }; Returns: number }
        | {
            Args: { geom1: unknown; geom2: unknown; radius: number }
            Returns: number
          }
      st_distancespheroid: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_dwithin: {
        Args: {
          geog1: unknown
          geog2: unknown
          tolerance: number
          use_spheroid?: boolean
        }
        Returns: boolean
      }
      st_equals: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_expand:
        | { Args: { box: unknown; dx: number; dy: number }; Returns: unknown }
        | {
            Args: { box: unknown; dx: number; dy: number; dz?: number }
            Returns: unknown
          }
        | {
            Args: {
              dm?: number
              dx: number
              dy: number
              dz?: number
              geom: unknown
            }
            Returns: unknown
          }
      st_force3d: { Args: { geom: unknown; zvalue?: number }; Returns: unknown }
      st_force3dm: {
        Args: { geom: unknown; mvalue?: number }
        Returns: unknown
      }
      st_force3dz: {
        Args: { geom: unknown; zvalue?: number }
        Returns: unknown
      }
      st_force4d: {
        Args: { geom: unknown; mvalue?: number; zvalue?: number }
        Returns: unknown
      }
      st_generatepoints:
        | { Args: { area: unknown; npoints: number }; Returns: unknown }
        | {
            Args: { area: unknown; npoints: number; seed: number }
            Returns: unknown
          }
      st_geogfromtext: { Args: { "": string }; Returns: unknown }
      st_geographyfromtext: { Args: { "": string }; Returns: unknown }
      st_geohash:
        | { Args: { geog: unknown; maxchars?: number }; Returns: string }
        | { Args: { geom: unknown; maxchars?: number }; Returns: string }
      st_geomcollfromtext: { Args: { "": string }; Returns: unknown }
      st_geometricmedian: {
        Args: {
          fail_if_not_converged?: boolean
          g: unknown
          max_iter?: number
          tolerance?: number
        }
        Returns: unknown
      }
      st_geometryfromtext: { Args: { "": string }; Returns: unknown }
      st_geomfromewkt: { Args: { "": string }; Returns: unknown }
      st_geomfromgeojson:
        | { Args: { "": Json }; Returns: unknown }
        | { Args: { "": Json }; Returns: unknown }
        | { Args: { "": string }; Returns: unknown }
      st_geomfromgml: { Args: { "": string }; Returns: unknown }
      st_geomfromkml: { Args: { "": string }; Returns: unknown }
      st_geomfrommarc21: { Args: { marc21xml: string }; Returns: unknown }
      st_geomfromtext: { Args: { "": string }; Returns: unknown }
      st_gmltosql: { Args: { "": string }; Returns: unknown }
      st_hasarc: { Args: { geometry: unknown }; Returns: boolean }
      st_hausdorffdistance: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_hexagon: {
        Args: { cell_i: number; cell_j: number; origin?: unknown; size: number }
        Returns: unknown
      }
      st_hexagongrid: {
        Args: { bounds: unknown; size: number }
        Returns: Record<string, unknown>[]
      }
      st_interpolatepoint: {
        Args: { line: unknown; point: unknown }
        Returns: number
      }
      st_intersection: {
        Args: { geom1: unknown; geom2: unknown; gridsize?: number }
        Returns: unknown
      }
      st_intersects:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_isvaliddetail: {
        Args: { flags?: number; geom: unknown }
        Returns: Database["public"]["CompositeTypes"]["valid_detail"]
        SetofOptions: {
          from: "*"
          to: "valid_detail"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      st_length:
        | { Args: { geog: unknown; use_spheroid?: boolean }; Returns: number }
        | { Args: { "": string }; Returns: number }
      st_letters: { Args: { font?: Json; letters: string }; Returns: unknown }
      st_linecrossingdirection: {
        Args: { line1: unknown; line2: unknown }
        Returns: number
      }
      st_linefromencodedpolyline: {
        Args: { nprecision?: number; txtin: string }
        Returns: unknown
      }
      st_linefromtext: { Args: { "": string }; Returns: unknown }
      st_linelocatepoint: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_linetocurve: { Args: { geometry: unknown }; Returns: unknown }
      st_locatealong: {
        Args: { geometry: unknown; leftrightoffset?: number; measure: number }
        Returns: unknown
      }
      st_locatebetween: {
        Args: {
          frommeasure: number
          geometry: unknown
          leftrightoffset?: number
          tomeasure: number
        }
        Returns: unknown
      }
      st_locatebetweenelevations: {
        Args: { fromelevation: number; geometry: unknown; toelevation: number }
        Returns: unknown
      }
      st_longestline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_makebox2d: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_makeline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_makevalid: {
        Args: { geom: unknown; params: string }
        Returns: unknown
      }
      st_maxdistance: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_minimumboundingcircle: {
        Args: { inputgeom: unknown; segs_per_quarter?: number }
        Returns: unknown
      }
      st_mlinefromtext: { Args: { "": string }; Returns: unknown }
      st_mpointfromtext: { Args: { "": string }; Returns: unknown }
      st_mpolyfromtext: { Args: { "": string }; Returns: unknown }
      st_multilinestringfromtext: { Args: { "": string }; Returns: unknown }
      st_multipointfromtext: { Args: { "": string }; Returns: unknown }
      st_multipolygonfromtext: { Args: { "": string }; Returns: unknown }
      st_node: { Args: { g: unknown }; Returns: unknown }
      st_normalize: { Args: { geom: unknown }; Returns: unknown }
      st_offsetcurve: {
        Args: { distance: number; line: unknown; params?: string }
        Returns: unknown
      }
      st_orderingequals: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_overlaps: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_perimeter: {
        Args: { geog: unknown; use_spheroid?: boolean }
        Returns: number
      }
      st_pointfromtext: { Args: { "": string }; Returns: unknown }
      st_pointm: {
        Args: {
          mcoordinate: number
          srid?: number
          xcoordinate: number
          ycoordinate: number
        }
        Returns: unknown
      }
      st_pointz: {
        Args: {
          srid?: number
          xcoordinate: number
          ycoordinate: number
          zcoordinate: number
        }
        Returns: unknown
      }
      st_pointzm: {
        Args: {
          mcoordinate: number
          srid?: number
          xcoordinate: number
          ycoordinate: number
          zcoordinate: number
        }
        Returns: unknown
      }
      st_polyfromtext: { Args: { "": string }; Returns: unknown }
      st_polygonfromtext: { Args: { "": string }; Returns: unknown }
      st_project: {
        Args: { azimuth: number; distance: number; geog: unknown }
        Returns: unknown
      }
      st_quantizecoordinates: {
        Args: {
          g: unknown
          prec_m?: number
          prec_x: number
          prec_y?: number
          prec_z?: number
        }
        Returns: unknown
      }
      st_reduceprecision: {
        Args: { geom: unknown; gridsize: number }
        Returns: unknown
      }
      st_relate: { Args: { geom1: unknown; geom2: unknown }; Returns: string }
      st_removerepeatedpoints: {
        Args: { geom: unknown; tolerance?: number }
        Returns: unknown
      }
      st_segmentize: {
        Args: { geog: unknown; max_segment_length: number }
        Returns: unknown
      }
      st_setsrid:
        | { Args: { geog: unknown; srid: number }; Returns: unknown }
        | { Args: { geom: unknown; srid: number }; Returns: unknown }
      st_sharedpaths: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_shortestline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_simplifypolygonhull: {
        Args: { geom: unknown; is_outer?: boolean; vertex_fraction: number }
        Returns: unknown
      }
      st_split: { Args: { geom1: unknown; geom2: unknown }; Returns: unknown }
      st_square: {
        Args: { cell_i: number; cell_j: number; origin?: unknown; size: number }
        Returns: unknown
      }
      st_squaregrid: {
        Args: { bounds: unknown; size: number }
        Returns: Record<string, unknown>[]
      }
      st_srid:
        | { Args: { geog: unknown }; Returns: number }
        | { Args: { geom: unknown }; Returns: number }
      st_subdivide: {
        Args: { geom: unknown; gridsize?: number; maxvertices?: number }
        Returns: unknown[]
      }
      st_swapordinates: {
        Args: { geom: unknown; ords: unknown }
        Returns: unknown
      }
      st_symdifference: {
        Args: { geom1: unknown; geom2: unknown; gridsize?: number }
        Returns: unknown
      }
      st_symmetricdifference: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_tileenvelope: {
        Args: {
          bounds?: unknown
          margin?: number
          x: number
          y: number
          zoom: number
        }
        Returns: unknown
      }
      st_touches: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_transform:
        | {
            Args: { from_proj: string; geom: unknown; to_proj: string }
            Returns: unknown
          }
        | {
            Args: { from_proj: string; geom: unknown; to_srid: number }
            Returns: unknown
          }
        | { Args: { geom: unknown; to_proj: string }; Returns: unknown }
      st_triangulatepolygon: { Args: { g1: unknown }; Returns: unknown }
      st_union:
        | { Args: { geom1: unknown; geom2: unknown }; Returns: unknown }
        | {
            Args: { geom1: unknown; geom2: unknown; gridsize: number }
            Returns: unknown
          }
      st_voronoilines: {
        Args: { extend_to?: unknown; g1: unknown; tolerance?: number }
        Returns: unknown
      }
      st_voronoipolygons: {
        Args: { extend_to?: unknown; g1: unknown; tolerance?: number }
        Returns: unknown
      }
      st_within: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_wkbtosql: { Args: { wkb: string }; Returns: unknown }
      st_wkttosql: { Args: { "": string }; Returns: unknown }
      st_wrapx: {
        Args: { geom: unknown; move: number; wrap: number }
        Returns: unknown
      }
      unlockrows: { Args: { "": string }; Returns: number }
      updategeometrysrid: {
        Args: {
          catalogn_name: string
          column_name: string
          new_srid_in: number
          schema_name: string
          table_name: string
        }
        Returns: string
      }
    }
    Enums: {
      area_kind: "county" | "city" | "school_district" | "utility_territory"
    }
    CompositeTypes: {
      geometry_dump: {
        path: number[] | null
        geom: unknown
      }
      valid_detail: {
        valid: boolean | null
        reason: string | null
        location: unknown
      }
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      area_kind: ["county", "city", "school_district", "utility_territory"],
    },
  },
} as const
