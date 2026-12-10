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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      banned_words: {
        Row: {
          created_at: string
          id: string
          word: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          word: string
        }
        Update: {
          created_at?: string
          id?: string
          word?: string
        }
        Relationships: []
      }
      comment_reports: {
        Row: {
          comment_id: string
          created_at: string
          details: string | null
          id: string
          reason: string
          reporter_id: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["report_status"]
        }
        ComputedFields: never
        Insert: {
          comment_id: string
          created_at?: string
          details?: string | null
          id?: string
          reason: string
          reporter_id?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["report_status"]
        }
        Update: {
          comment_id?: string
          created_at?: string
          details?: string | null
          id?: string
          reason?: string
          reporter_id?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["report_status"]
        }
        Relationships: [
          {
            foreignKeyName: "comment_reports_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
        ]
      }
      comment_strikes: {
        Row: {
          body: string
          created_at: string
          forgiven_at: string | null
          id: string
          matched_word: string
          movie_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          forgiven_at?: string | null
          id?: string
          matched_word: string
          movie_id?: string | null
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          forgiven_at?: string | null
          id?: string
          matched_word?: string
          movie_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      comments: {
        Row: {
          body: string
          created_at: string
          id: string
          moderated_at: string | null
          moderated_by: string | null
          moderation_note: string | null
          movie_id: string
          nickname: string
          report_count: number
          status: Database["public"]["Enums"]["comment_status"]
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          moderated_at?: string | null
          moderated_by?: string | null
          moderation_note?: string | null
          movie_id: string
          nickname: string
          report_count?: number
          status?: Database["public"]["Enums"]["comment_status"]
          user_id?: string | null
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          moderated_at?: string | null
          moderated_by?: string | null
          moderation_note?: string | null
          movie_id?: string
          nickname?: string
          report_count?: number
          status?: Database["public"]["Enums"]["comment_status"]
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "comments_movie_id_fkey"
            columns: ["movie_id"]
            isOneToOne: false
            referencedRelation: "movies"
            referencedColumns: ["id"]
          },
        ]
      }
      episodes: {
        Row: {
          created_at: string
          duration_minutes: number | null
          episode_number: number
          full_youtube_id: string | null
          id: string
          movie_id: string
          season: number
          subtitles_url: string | null
          telegram_file_id: string | null
          title: string | null
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_minutes?: number | null
          episode_number: number
          full_youtube_id?: string | null
          id?: string
          movie_id: string
          season?: number
          subtitles_url?: string | null
          telegram_file_id?: string | null
          title?: string | null
          video_url?: string | null
        }
        Update: {
          created_at?: string
          duration_minutes?: number | null
          episode_number?: number
          full_youtube_id?: string | null
          id?: string
          movie_id?: string
          season?: number
          subtitles_url?: string | null
          telegram_file_id?: string | null
          title?: string | null
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "episodes_movie_id_fkey"
            columns: ["movie_id"]
            isOneToOne: false
            referencedRelation: "movies"
            referencedColumns: ["id"]
          },
        ]
      }
      favorites: {
        Row: {
          created_at: string
          id: string
          movie_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          movie_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          movie_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favorites_movie_id_fkey"
            columns: ["movie_id"]
            isOneToOne: false
            referencedRelation: "movies"
            referencedColumns: ["id"]
          },
        ]
      }
      genres: {
        Row: {
          created_at: string
          id: string
          name: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          slug: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          slug?: string
        }
        Relationships: []
      }
      movies: {
        Row: {
          backdrop_url: string | null
          cast_list: string[]
          created_at: string
          description: string | null
          duration_minutes: number | null
          full_youtube_id: string | null
          genre: string[]
          id: string
          original_title: string | null
          poster_url: string | null
          rating: number | null
          subtitles_url: string | null
          telegram_file_id: string | null
          title: string
          trailer_url: string | null
          trailer_youtube_id: string | null
          type: string
          video_url: string | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          backdrop_url?: string | null
          cast_list?: string[]
          created_at?: string
          description?: string | null
          duration_minutes?: number | null
          full_youtube_id?: string | null
          genre?: string[]
          id?: string
          original_title?: string | null
          poster_url?: string | null
          rating?: number | null
          subtitles_url?: string | null
          telegram_file_id?: string | null
          title: string
          trailer_url?: string | null
          trailer_youtube_id?: string | null
          type?: string
          video_url?: string | null
          year?: number | null
        }
        Update: {
          backdrop_url?: string | null
          cast_list?: string[]
          created_at?: string
          description?: string | null
          duration_minutes?: number | null
          full_youtube_id?: string | null
          genre?: string[]
          id?: string
          original_title?: string | null
          poster_url?: string | null
          rating?: number | null
          subtitles_url?: string | null
          telegram_file_id?: string | null
          title?: string
          trailer_url?: string | null
          trailer_youtube_id?: string | null
          type?: string
          video_url?: string | null
          year?: number | null
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          read: boolean
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          read?: boolean
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          read?: boolean
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          id: string
          tag: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id: string
          tag?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          tag?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      telegram_admins: {
        Row: {
          chat_id: number
          created_at: string
          pending_file_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chat_id: number
          created_at?: string
          pending_file_id?: string | null
          user_id: string
        }
        Update: {
          chat_id?: number
          created_at?: string
          pending_file_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      telegram_episode_requests: {
        Row: {
          chat_id: number
          created_at: string
          episode_id: string
        }
        ComputedFields: never
        Insert: {
          chat_id: number
          created_at?: string
          episode_id: string
        }
        Update: {
          chat_id?: number
          created_at?: string
          episode_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "telegram_episode_requests_episode_id_fkey"
            columns: ["episode_id"]
            isOneToOne: false
            referencedRelation: "episodes"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_link_tokens: {
        Row: {
          created_at: string
          token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          token: string
          user_id: string
        }
        Update: {
          created_at?: string
          token?: string
          user_id?: string
        }
        Relationships: []
      }
      telegram_movie_requests: {
        Row: {
          chat_id: number
          created_at: string
          movie_id: string
        }
        ComputedFields: never
        Insert: {
          chat_id: number
          created_at?: string
          movie_id: string
        }
        Update: {
          chat_id?: number
          created_at?: string
          movie_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "telegram_movie_requests_movie_id_fkey"
            columns: ["movie_id"]
            isOneToOne: false
            referencedRelation: "movies"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_subscribers: {
        Row: {
          active: boolean
          chat_id: number
          created_at: string
          first_name: string | null
          id: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          chat_id: number
          created_at?: string
          first_name?: string | null
          id?: string
          username?: string | null
        }
        Update: {
          active?: boolean
          chat_id?: number
          created_at?: string
          first_name?: string | null
          id?: string
          username?: string | null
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
      watch_history: {
        Row: {
          completed: boolean
          created_at: string
          duration_seconds: number | null
          id: string
          movie_id: string
          position_seconds: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed?: boolean
          created_at?: string
          duration_seconds?: number | null
          id?: string
          movie_id: string
          position_seconds?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          completed?: boolean
          created_at?: string
          duration_seconds?: number | null
          id?: string
          movie_id?: string
          position_seconds?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "watch_history_movie_id_fkey"
            columns: ["movie_id"]
            isOneToOne: false
            referencedRelation: "movies"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      submit_moderated_comment: {
        Args: {
          p_body: string
          p_matched_word?: string
          p_movie_id: string
          p_nickname: string
          p_user_id: string
        }
        Returns: Json
      }
      unblock_comment_user: { Args: { p_user_id: string }; Returns: Json }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
      comment_status: "visible" | "pending" | "hidden"
      report_status: "open" | "reviewed" | "dismissed"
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
      app_role: ["admin", "moderator", "user"],
      comment_status: ["visible", "pending", "hidden"],
      report_status: ["open", "reviewed", "dismissed"],
    },
  },
} as const
