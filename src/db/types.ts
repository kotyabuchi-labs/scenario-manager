export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '14.18';
  };
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: {
          extensions?: Json;
          operationName?: string;
          query?: string;
          variables?: Json;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      discord_channel_template_shares: {
        Row: {
          created_at: string;
          share_id: string;
          template_id: string;
        };
        Insert: {
          created_at?: string;
          share_id: string;
          template_id: string;
        };
        Update: {
          created_at?: string;
          share_id?: string;
          template_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'discord_channel_template_shares_template_id_fkey';
            columns: ['template_id'];
            isOneToOne: true;
            referencedRelation: 'discord_channel_templates';
            referencedColumns: ['template_id'];
          },
        ];
      };
      discord_channel_templates: {
        Row: {
          channels: Json;
          created_at: string;
          name: string;
          owner_user_id: string;
          template_id: string;
          updated_at: string;
        };
        Insert: {
          channels: Json;
          created_at?: string;
          name: string;
          owner_user_id: string;
          template_id: string;
          updated_at?: string;
        };
        Update: {
          channels?: Json;
          created_at?: string;
          name?: string;
          owner_user_id?: string;
          template_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'discord_channel_templates_owner_user_id_fkey';
            columns: ['owner_user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['user_id'];
          },
        ];
      };
      discord_guilds: {
        Row: {
          configured_by_discord_id: string;
          created_at: string;
          guild_id: string;
          is_reminder_enabled: boolean;
          notify_channel_id: string | null;
          updated_at: string;
        };
        Insert: {
          configured_by_discord_id: string;
          created_at?: string;
          guild_id: string;
          is_reminder_enabled?: boolean;
          notify_channel_id?: string | null;
          updated_at?: string;
        };
        Update: {
          configured_by_discord_id?: string;
          created_at?: string;
          guild_id?: string;
          is_reminder_enabled?: boolean;
          notify_channel_id?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      discord_notification_log: {
        Row: {
          created_at: string;
          is_delivered: boolean;
          notification_key: string;
        };
        Insert: {
          created_at?: string;
          is_delivered: boolean;
          notification_key: string;
        };
        Update: {
          created_at?: string;
          is_delivered?: boolean;
          notification_key?: string;
        };
        Relationships: [];
      };
      feedback_comments: {
        Row: {
          comment_id: string;
          content: string;
          created_at: string;
          feedback_id: string;
          is_official: boolean;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          comment_id: string;
          content: string;
          created_at?: string;
          feedback_id: string;
          is_official?: boolean;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          comment_id?: string;
          content?: string;
          created_at?: string;
          feedback_id?: string;
          is_official?: boolean;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'feedback_comments_feedback_id_fkey';
            columns: ['feedback_id'];
            isOneToOne: false;
            referencedRelation: 'feedbacks';
            referencedColumns: ['feedback_id'];
          },
          {
            foreignKeyName: 'feedback_comments_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['user_id'];
          },
        ];
      };
      feedback_deletions: {
        Row: {
          author_id: string | null;
          category: Database['public']['Enums']['feedback_category'];
          deleted_at: string;
          deleted_by: string | null;
          deletion_id: string;
          description: string;
          feedback_id: string;
          posted_at: string;
          reason: string;
          title: string;
        };
        Insert: {
          author_id?: string | null;
          category: Database['public']['Enums']['feedback_category'];
          deleted_at?: string;
          deleted_by?: string | null;
          deletion_id?: string;
          description: string;
          feedback_id: string;
          posted_at: string;
          reason: string;
          title: string;
        };
        Update: {
          author_id?: string | null;
          category?: Database['public']['Enums']['feedback_category'];
          deleted_at?: string;
          deleted_by?: string | null;
          deletion_id?: string;
          description?: string;
          feedback_id?: string;
          posted_at?: string;
          reason?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'feedback_deletions_author_id_fkey';
            columns: ['author_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'feedback_deletions_deleted_by_fkey';
            columns: ['deleted_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['user_id'];
          },
        ];
      };
      feedback_elements: {
        Row: {
          feedback_id: string;
          has_image: boolean;
          height: number;
          kind: string;
          label: string | null;
          position_x: number;
          position_y: number;
          selector: string;
          width: number;
        };
        Insert: {
          feedback_id: string;
          has_image: boolean;
          height: number;
          kind: string;
          label?: string | null;
          position_x: number;
          position_y: number;
          selector: string;
          width: number;
        };
        Update: {
          feedback_id?: string;
          has_image?: boolean;
          height?: number;
          kind?: string;
          label?: string | null;
          position_x?: number;
          position_y?: number;
          selector?: string;
          width?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'feedback_elements_feedback_id_fkey';
            columns: ['feedback_id'];
            isOneToOne: true;
            referencedRelation: 'feedbacks';
            referencedColumns: ['feedback_id'];
          },
        ];
      };
      feedback_status_history: {
        Row: {
          changed_at: string;
          changed_by: string | null;
          feedback_id: string;
          status: Database['public']['Enums']['feedback_status'];
        };
        Insert: {
          changed_at?: string;
          changed_by?: string | null;
          feedback_id: string;
          status: Database['public']['Enums']['feedback_status'];
        };
        Update: {
          changed_at?: string;
          changed_by?: string | null;
          feedback_id?: string;
          status?: Database['public']['Enums']['feedback_status'];
        };
        Relationships: [
          {
            foreignKeyName: 'feedback_status_history_changed_by_fkey';
            columns: ['changed_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'feedback_status_history_feedback_id_fkey';
            columns: ['feedback_id'];
            isOneToOne: false;
            referencedRelation: 'feedbacks';
            referencedColumns: ['feedback_id'];
          },
        ];
      };
      feedback_votes: {
        Row: {
          created_at: string;
          feedback_id: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          feedback_id: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          feedback_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'feedback_votes_feedback_id_fkey';
            columns: ['feedback_id'];
            isOneToOne: false;
            referencedRelation: 'feedbacks';
            referencedColumns: ['feedback_id'];
          },
          {
            foreignKeyName: 'feedback_votes_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['user_id'];
          },
        ];
      };
      feedbacks: {
        Row: {
          admin_note: string | null;
          app_version: string | null;
          browser_info: string | null;
          category: Database['public']['Enums']['feedback_category'];
          comment_count: number;
          created_at: string;
          description: string;
          feedback_id: string;
          merged_into_id: string | null;
          page_url: string | null;
          priority: Database['public']['Enums']['feedback_priority'] | null;
          resolved_at: string | null;
          screenshot_url: string | null;
          status: Database['public']['Enums']['feedback_status'];
          title: string;
          updated_at: string;
          user_id: string;
          vote_count: number;
        };
        Insert: {
          admin_note?: string | null;
          app_version?: string | null;
          browser_info?: string | null;
          category?: Database['public']['Enums']['feedback_category'];
          comment_count?: number;
          created_at?: string;
          description: string;
          feedback_id: string;
          merged_into_id?: string | null;
          page_url?: string | null;
          priority?: Database['public']['Enums']['feedback_priority'] | null;
          resolved_at?: string | null;
          screenshot_url?: string | null;
          status?: Database['public']['Enums']['feedback_status'];
          title: string;
          updated_at?: string;
          user_id: string;
          vote_count?: number;
        };
        Update: {
          admin_note?: string | null;
          app_version?: string | null;
          browser_info?: string | null;
          category?: Database['public']['Enums']['feedback_category'];
          comment_count?: number;
          created_at?: string;
          description?: string;
          feedback_id?: string;
          merged_into_id?: string | null;
          page_url?: string | null;
          priority?: Database['public']['Enums']['feedback_priority'] | null;
          resolved_at?: string | null;
          screenshot_url?: string | null;
          status?: Database['public']['Enums']['feedback_status'];
          title?: string;
          updated_at?: string;
          user_id?: string;
          vote_count?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'feedbacks_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['user_id'];
          },
        ];
      };
      game_schedule_time_blocks: {
        Row: {
          block_order: number;
          created_at: string;
          created_by: string;
          end_at: string;
          game_schedule_time_block_id: string;
          session_id: string;
          start_at: string;
          updated_at: string;
        };
        Insert: {
          block_order: number;
          created_at?: string;
          created_by: string;
          end_at: string;
          game_schedule_time_block_id: string;
          session_id: string;
          start_at: string;
          updated_at?: string;
        };
        Update: {
          block_order?: number;
          created_at?: string;
          created_by?: string;
          end_at?: string;
          game_schedule_time_block_id?: string;
          session_id?: string;
          start_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'game_schedule_time_blocks_created_by_users_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'game_schedule_time_blocks_session_id_game_sessions_fkey';
            columns: ['session_id'];
            isOneToOne: false;
            referencedRelation: 'game_sessions';
            referencedColumns: ['game_session_id'];
          },
        ];
      };
      game_sessions: {
        Row: {
          cancel_reason: string | null;
          completed_at: string | null;
          completion_note: string | null;
          created_at: string;
          created_by_id: string;
          creator_removed_at: string | null;
          game_session_id: string;
          is_beginner_friendly: boolean;
          keeper_id: string | null;
          manager_ids: string[];
          max_participant_count: number;
          organizer_id: string;
          recap_body: string | null;
          recap_result: string | null;
          recruited_player_count: number | null;
          remaining_seat_count: number;
          rescheduled_at: string | null;
          scenario_id: string | null;
          schedule_date: string | null;
          schedule_confirmed_at: string | null;
          schedule_phase: Database['public']['Enums']['schedule_phase'];
          scheduled_at: string | null;
          session_description: string;
          session_memo: string | null;
          session_name: string;
          session_phase: Database['public']['Enums']['session_phase'];
          tools: string | null;
          updated_at: string;
          visibility: Database['public']['Enums']['session_visibility'];
        };
        Insert: {
          cancel_reason?: string | null;
          completed_at?: string | null;
          completion_note?: string | null;
          created_at?: string;
          created_by_id: string;
          creator_removed_at?: string | null;
          game_session_id: string;
          is_beginner_friendly?: boolean;
          keeper_id?: string | null;
          manager_ids?: string[];
          max_participant_count?: number;
          organizer_id?: never;
          recap_body?: string | null;
          recap_result?: string | null;
          recruited_player_count?: number | null;
          remaining_seat_count?: number;
          rescheduled_at?: string | null;
          scenario_id?: string | null;
          schedule_date?: string | null;
          schedule_confirmed_at?: string | null;
          schedule_phase?: Database['public']['Enums']['schedule_phase'];
          scheduled_at?: string | null;
          session_description?: string;
          session_memo?: string | null;
          session_name: string;
          session_phase?: Database['public']['Enums']['session_phase'];
          tools?: string | null;
          updated_at?: string;
          visibility?: Database['public']['Enums']['session_visibility'];
        };
        Update: {
          cancel_reason?: string | null;
          completed_at?: string | null;
          completion_note?: string | null;
          created_at?: string;
          created_by_id?: string;
          creator_removed_at?: string | null;
          game_session_id?: string;
          is_beginner_friendly?: boolean;
          keeper_id?: string | null;
          manager_ids?: string[];
          max_participant_count?: number;
          organizer_id?: never;
          recap_body?: string | null;
          recap_result?: string | null;
          recruited_player_count?: number | null;
          remaining_seat_count?: number;
          rescheduled_at?: string | null;
          scenario_id?: string | null;
          schedule_date?: string | null;
          schedule_confirmed_at?: string | null;
          schedule_phase?: Database['public']['Enums']['schedule_phase'];
          scheduled_at?: string | null;
          session_description?: string;
          session_memo?: string | null;
          session_name?: string;
          session_phase?: Database['public']['Enums']['session_phase'];
          tools?: string | null;
          updated_at?: string;
          visibility?: Database['public']['Enums']['session_visibility'];
        };
        Relationships: [
          {
            foreignKeyName: 'game_sessions_created_by_id_fkey';
            columns: ['created_by_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'game_sessions_keeper_id_users_user_id_fk';
            columns: ['keeper_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'game_sessions_organizer_id_fkey';
            columns: ['organizer_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'game_sessions_scenario_id_scenarios_scenario_id_fk';
            columns: ['scenario_id'];
            isOneToOne: false;
            referencedRelation: 'scenarios';
            referencedColumns: ['scenario_id'];
          },
        ];
      };
      notification_opt_outs: {
        Row: {
          channel: Database['public']['Enums']['notification_channel'];
          created_at: string;
          kind: Database['public']['Enums']['notification_opt_out_kind'];
          user_id: string;
        };
        Insert: {
          channel: Database['public']['Enums']['notification_channel'];
          created_at?: string;
          kind: Database['public']['Enums']['notification_opt_out_kind'];
          user_id: string;
        };
        Update: {
          channel?: Database['public']['Enums']['notification_channel'];
          created_at?: string;
          kind?: Database['public']['Enums']['notification_opt_out_kind'];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'notification_opt_outs_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['user_id'];
          },
        ];
      };
      notifications: {
        Row: {
          actor_id: string | null;
          comment_id: string | null;
          created_at: string;
          feedback_id: string | null;
          feedback_status:
            | Database['public']['Enums']['feedback_status']
            | null;
          is_read: boolean;
          left_session_link_id: string | null;
          left_session_name: string | null;
          notification_id: string;
          organizer_message: string | null;
          recipient_id: string;
          session_id: string | null;
          type: Database['public']['Enums']['notification_type'];
        };
        Insert: {
          actor_id?: string | null;
          comment_id?: string | null;
          created_at?: string;
          feedback_id?: string | null;
          feedback_status?:
            | Database['public']['Enums']['feedback_status']
            | null;
          is_read?: boolean;
          notification_id?: string;
          organizer_message?: string | null;
          recipient_id: string;
          session_id?: string | null;
          type: Database['public']['Enums']['notification_type'];
        };
        Update: {
          actor_id?: string | null;
          comment_id?: string | null;
          created_at?: string;
          feedback_id?: string | null;
          feedback_status?:
            | Database['public']['Enums']['feedback_status']
            | null;
          is_read?: boolean;
          notification_id?: string;
          organizer_message?: string | null;
          recipient_id?: string;
          session_id?: string | null;
          type?: Database['public']['Enums']['notification_type'];
        };
        Relationships: [
          {
            foreignKeyName: 'notifications_actor_id_fkey';
            columns: ['actor_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'notifications_comment_id_fkey';
            columns: ['comment_id'];
            isOneToOne: false;
            referencedRelation: 'feedback_comments';
            referencedColumns: ['comment_id'];
          },
          {
            foreignKeyName: 'notifications_feedback_id_fkey';
            columns: ['feedback_id'];
            isOneToOne: false;
            referencedRelation: 'feedbacks';
            referencedColumns: ['feedback_id'];
          },
          {
            foreignKeyName: 'notifications_recipient_id_fkey';
            columns: ['recipient_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'notifications_session_id_fkey';
            columns: ['session_id'];
            isOneToOne: false;
            referencedRelation: 'game_sessions';
            referencedColumns: ['game_session_id'];
          },
        ];
      };
      push_deliveries: {
        Row: {
          available_at: string;
          claimed_at: string | null;
          created_at: string;
          delivery_id: string;
          event_key: string;
          expires_at: string;
          notification_id: string | null;
          payload: Json | null;
          subscription_id: string | null;
          user_id: string;
        };
        Insert: {
          available_at?: string;
          claimed_at?: string | null;
          created_at?: string;
          delivery_id?: string;
          event_key: string;
          expires_at: string;
          notification_id?: string | null;
          payload?: Json | null;
          subscription_id?: string | null;
          user_id: string;
        };
        Update: {
          available_at?: string;
          claimed_at?: string | null;
          created_at?: string;
          delivery_id?: string;
          event_key?: string;
          expires_at?: string;
          notification_id?: string | null;
          payload?: Json | null;
          subscription_id?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'push_deliveries_notification_id_fkey';
            columns: ['notification_id'];
            isOneToOne: false;
            referencedRelation: 'notifications';
            referencedColumns: ['notification_id'];
          },
          {
            foreignKeyName: 'push_deliveries_subscription_id_fkey';
            columns: ['subscription_id'];
            isOneToOne: false;
            referencedRelation: 'push_subscriptions';
            referencedColumns: ['subscription_id'];
          },
          {
            foreignKeyName: 'push_deliveries_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['user_id'];
          },
        ];
      };
      push_subscriptions: {
        Row: {
          auth: string;
          created_at: string;
          endpoint: string;
          p256dh: string;
          subscription_id: string;
          user_id: string;
        };
        Insert: {
          auth: string;
          created_at?: string;
          endpoint: string;
          p256dh: string;
          subscription_id?: string;
          user_id: string;
        };
        Update: {
          auth?: string;
          created_at?: string;
          endpoint?: string;
          p256dh?: string;
          subscription_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'push_subscriptions_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['user_id'];
          },
        ];
      };
      scenario_systems: {
        Row: {
          color: string;
          created_at: string;
          name: string;
          system_id: string;
          updated_at: string;
        };
        Insert: {
          color?: string;
          created_at?: string;
          name: string;
          system_id: string;
          updated_at?: string;
        };
        Update: {
          color?: string;
          created_at?: string;
          name?: string;
          system_id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      scenario_tags: {
        Row: {
          scenario_id: string;
          tag_id: string;
        };
        Insert: {
          scenario_id: string;
          tag_id: string;
        };
        Update: {
          scenario_id?: string;
          tag_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'scenario_tags_scenario_id_scenarios_scenario_id_fk';
            columns: ['scenario_id'];
            isOneToOne: false;
            referencedRelation: 'scenarios';
            referencedColumns: ['scenario_id'];
          },
          {
            foreignKeyName: 'scenario_tags_tag_id_tags_tag_id_fk';
            columns: ['tag_id'];
            isOneToOne: false;
            referencedRelation: 'tags';
            referencedColumns: ['tag_id'];
          },
        ];
      };
      scenarios: {
        Row: {
          author: string | null;
          created_at: string;
          created_by_id: string | null;
          description: string | null;
          distribute_url: string | null;
          handout_type: Database['public']['Enums']['handout_type'];
          max_player: number | null;
          max_playtime: number | null;
          min_player: number | null;
          min_playtime: number | null;
          name: string;
          scenario_id: string;
          scenario_image_url: string | null;
          scenario_system_id: string;
          sort_playtime_asc: number | null;
          sort_playtime_desc: number | null;
          source_fetched_at: string | null;
          source_type:
            | Database['public']['Enums']['scenario_source_type']
            | null;
          source_url: string | null;
          updated_at: string;
        };
        Insert: {
          author?: string | null;
          created_at?: string;
          created_by_id?: string | null;
          description?: string | null;
          distribute_url?: string | null;
          handout_type?: Database['public']['Enums']['handout_type'];
          max_player?: number | null;
          max_playtime?: number | null;
          min_player?: number | null;
          min_playtime?: number | null;
          name: string;
          scenario_id: string;
          scenario_image_url?: string | null;
          scenario_system_id: string;
          sort_playtime_asc?: number | null;
          sort_playtime_desc?: number | null;
          source_fetched_at?: string | null;
          source_type?:
            | Database['public']['Enums']['scenario_source_type']
            | null;
          source_url?: string | null;
          updated_at?: string;
        };
        Update: {
          author?: string | null;
          created_at?: string;
          created_by_id?: string | null;
          description?: string | null;
          distribute_url?: string | null;
          handout_type?: Database['public']['Enums']['handout_type'];
          max_player?: number | null;
          max_playtime?: number | null;
          min_player?: number | null;
          min_playtime?: number | null;
          name?: string;
          scenario_id?: string;
          scenario_image_url?: string | null;
          scenario_system_id?: string;
          sort_playtime_asc?: number | null;
          sort_playtime_desc?: number | null;
          source_fetched_at?: string | null;
          source_type?:
            | Database['public']['Enums']['scenario_source_type']
            | null;
          source_url?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'scenarios_created_by_id_users_user_id_fk';
            columns: ['created_by_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'scenarios_scenario_system_id_scenario_systems_system_id_fk';
            columns: ['scenario_system_id'];
            isOneToOne: false;
            referencedRelation: 'scenario_systems';
            referencedColumns: ['system_id'];
          },
        ];
      };
      session_availability_time_blocks: {
        Row: {
          availability_time_block_id: string;
          created_at: string;
          end_at: string;
          session_id: string;
          start_at: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          availability_time_block_id: string;
          created_at?: string;
          end_at: string;
          session_id: string;
          start_at: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          availability_time_block_id?: string;
          created_at?: string;
          end_at?: string;
          session_id?: string;
          start_at?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'session_availability_time_blocks_session_id_game_sessions_fkey';
            columns: ['session_id'];
            isOneToOne: false;
            referencedRelation: 'game_sessions';
            referencedColumns: ['game_session_id'];
          },
          {
            foreignKeyName: 'session_availability_time_blocks_user_id_users_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['user_id'];
          },
        ];
      };
      session_channel_templates: {
        Row: {
          created_at: string;
          preset_id: string | null;
          session_id: string;
          template_id: string | null;
        };
        Insert: {
          created_at?: string;
          preset_id?: string | null;
          session_id: string;
          template_id?: string | null;
        };
        Update: {
          created_at?: string;
          preset_id?: string | null;
          session_id?: string;
          template_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'session_channel_templates_session_id_fkey';
            columns: ['session_id'];
            isOneToOne: true;
            referencedRelation: 'game_sessions';
            referencedColumns: ['game_session_id'];
          },
          {
            foreignKeyName: 'session_channel_templates_template_id_fkey';
            columns: ['template_id'];
            isOneToOne: false;
            referencedRelation: 'discord_channel_templates';
            referencedColumns: ['template_id'];
          },
        ];
      };
      session_discord_channels: {
        Row: {
          category_id: string | null;
          category_name: string | null;
          channels: Json;
          created_at: string;
          delete_after: string | null;
          deletion_failed_at: string | null;
          deletion_requested_at: string | null;
          guild_id: string;
          is_ready: boolean;
          last_synced_at: string | null;
          session_id: string;
          synced_members: Json;
          template_id: string;
          template_name: string | null;
          updated_at: string;
        };
        Insert: {
          category_id?: string | null;
          category_name?: string | null;
          channels?: Json;
          created_at?: string;
          delete_after?: string | null;
          deletion_failed_at?: string | null;
          deletion_requested_at?: string | null;
          guild_id: string;
          is_ready?: boolean;
          last_synced_at?: string | null;
          session_id: string;
          synced_members?: Json;
          template_id: string;
          template_name?: string | null;
          updated_at?: string;
        };
        Update: {
          category_id?: string | null;
          category_name?: string | null;
          channels?: Json;
          created_at?: string;
          delete_after?: string | null;
          deletion_failed_at?: string | null;
          deletion_requested_at?: string | null;
          guild_id?: string;
          is_ready?: boolean;
          last_synced_at?: string | null;
          session_id?: string;
          synced_members?: Json;
          template_id?: string;
          template_name?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'session_discord_channels_guild_id_fkey';
            columns: ['guild_id'];
            isOneToOne: false;
            referencedRelation: 'discord_guilds';
            referencedColumns: ['guild_id'];
          },
          {
            foreignKeyName: 'session_discord_channels_session_id_fkey';
            columns: ['session_id'];
            isOneToOne: true;
            referencedRelation: 'game_sessions';
            referencedColumns: ['game_session_id'];
          },
        ];
      };
      session_links: {
        Row: {
          created_at: string;
          label: string | null;
          link_id: string;
          link_type: Database['public']['Enums']['session_link_type'];
          session_id: string;
          updated_at: string;
          url: string;
        };
        Insert: {
          created_at?: string;
          label?: string | null;
          link_id: string;
          link_type?: Database['public']['Enums']['session_link_type'];
          session_id: string;
          updated_at?: string;
          url: string;
        };
        Update: {
          created_at?: string;
          label?: string | null;
          link_id?: string;
          link_type?: Database['public']['Enums']['session_link_type'];
          session_id?: string;
          updated_at?: string;
          url?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'session_links_session_id_game_sessions_game_session_id_fk';
            columns: ['session_id'];
            isOneToOne: false;
            referencedRelation: 'game_sessions';
            referencedColumns: ['game_session_id'];
          },
        ];
      };
      session_participants: {
        Row: {
          application_message: string | null;
          applied_at: string | null;
          approved_at: string | null;
          character_sheet_url: string | null;
          created_at: string;
          has_character_sheet: boolean;
          participant_status: Database['public']['Enums']['participant_status'];
          participant_type: Database['public']['Enums']['participant_type'];
          session_id: string;
          updated_at: string;
          user_id: string;
          withdrawal_reason: string | null;
        };
        Insert: {
          application_message?: string | null;
          applied_at?: string | null;
          approved_at?: string | null;
          character_sheet_url?: string | null;
          created_at?: string;
          has_character_sheet?: never;
          participant_status?: Database['public']['Enums']['participant_status'];
          participant_type?: Database['public']['Enums']['participant_type'];
          session_id: string;
          updated_at?: string;
          user_id: string;
          withdrawal_reason?: string | null;
        };
        Update: {
          application_message?: string | null;
          applied_at?: string | null;
          approved_at?: string | null;
          character_sheet_url?: string | null;
          created_at?: string;
          has_character_sheet?: never;
          participant_status?: Database['public']['Enums']['participant_status'];
          participant_type?: Database['public']['Enums']['participant_type'];
          session_id?: string;
          updated_at?: string;
          user_id?: string;
          withdrawal_reason?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'session_participants_session_id_game_sessions_game_session_id_f';
            columns: ['session_id'];
            isOneToOne: false;
            referencedRelation: 'game_sessions';
            referencedColumns: ['game_session_id'];
          },
          {
            foreignKeyName: 'session_participants_user_id_users_user_id_fk';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['user_id'];
          },
        ];
      };
      session_player_slots: {
        Row: {
          session_id: string;
          slot: number;
          user_id: string;
        };
        Insert: {
          session_id: string;
          slot: number;
          user_id: string;
        };
        Update: {
          session_id?: string;
          slot?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'session_player_slots_participant_fkey';
            columns: ['session_id', 'user_id'];
            isOneToOne: true;
            referencedRelation: 'session_participants';
            referencedColumns: ['session_id', 'user_id'];
          },
        ];
      };
      tags: {
        Row: {
          color: string | null;
          created_at: string;
          name: string;
          tag_id: string;
          updated_at: string;
        };
        Insert: {
          color?: string | null;
          created_at?: string;
          name: string;
          tag_id: string;
          updated_at?: string;
        };
        Update: {
          color?: string | null;
          created_at?: string;
          name?: string;
          tag_id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_follows: {
        Row: {
          created_at: string;
          followee_id: string;
          follower_id: string;
        };
        Insert: {
          created_at?: string;
          followee_id: string;
          follower_id: string;
        };
        Update: {
          created_at?: string;
          followee_id?: string;
          follower_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_follows_followee_id_fkey';
            columns: ['followee_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'user_follows_follower_id_fkey';
            columns: ['follower_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['user_id'];
          },
        ];
      };
      user_reviews: {
        Row: {
          created_at: string;
          open_comment: string | null;
          rating: number | null;
          scenario_id: string;
          session_id: string | null;
          spoiler_comment: string | null;
          updated_at: string;
          user_id: string;
          user_review_id: string;
        };
        Insert: {
          created_at?: string;
          open_comment?: string | null;
          rating?: number | null;
          scenario_id: string;
          session_id?: string | null;
          spoiler_comment?: string | null;
          updated_at?: string;
          user_id: string;
          user_review_id: string;
        };
        Update: {
          created_at?: string;
          open_comment?: string | null;
          rating?: number | null;
          scenario_id?: string;
          session_id?: string | null;
          spoiler_comment?: string | null;
          updated_at?: string;
          user_id?: string;
          user_review_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_reviews_scenario_id_scenarios_scenario_id_fk';
            columns: ['scenario_id'];
            isOneToOne: false;
            referencedRelation: 'scenarios';
            referencedColumns: ['scenario_id'];
          },
          {
            foreignKeyName: 'user_reviews_session_id_game_sessions_game_session_id_fk';
            columns: ['session_id'];
            isOneToOne: false;
            referencedRelation: 'game_sessions';
            referencedColumns: ['game_session_id'];
          },
          {
            foreignKeyName: 'user_reviews_user_id_users_user_id_fk';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['user_id'];
          },
        ];
      };
      user_scenario_preferences: {
        Row: {
          can_keeper: boolean;
          created_at: string;
          had_scenario: boolean;
          is_like: boolean;
          is_played: boolean;
          is_watched: boolean;
          scenario_id: string;
          session_id: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          can_keeper: boolean;
          created_at?: string;
          had_scenario: boolean;
          is_like: boolean;
          is_played: boolean;
          is_watched: boolean;
          scenario_id: string;
          session_id?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          can_keeper?: boolean;
          created_at?: string;
          had_scenario?: boolean;
          is_like?: boolean;
          is_played?: boolean;
          is_watched?: boolean;
          scenario_id?: string;
          session_id?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_scenario_preferences_scenario_id_scenarios_scenario_id_fk';
            columns: ['scenario_id'];
            isOneToOne: false;
            referencedRelation: 'scenarios';
            referencedColumns: ['scenario_id'];
          },
          {
            foreignKeyName: 'user_scenario_preferences_session_id_game_sessions_game_session';
            columns: ['session_id'];
            isOneToOne: false;
            referencedRelation: 'game_sessions';
            referencedColumns: ['game_session_id'];
          },
          {
            foreignKeyName: 'user_scenario_preferences_user_id_users_user_id_fk';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['user_id'];
          },
        ];
      };
      users: {
        Row: {
          auth_user_id: string | null;
          bio: string | null;
          created_at: string;
          discord_account_id: string | null;
          discord_dm_answered_at: string | null;
          discord_dm_enabled: boolean;
          favorite_scenarios: string | null;
          image: string | null;
          lastlogin_at: string | null;
          nickname: string;
          role: Database['public']['Enums']['role'];
          updated_at: string;
          user_id: string;
          user_name: string;
          withdrawal_id: string | null;
          withdrawn_at: string | null;
        };
        Insert: {
          auth_user_id?: string | null;
          bio?: string | null;
          created_at?: string;
          discord_account_id?: string | null;
          discord_dm_answered_at?: string | null;
          discord_dm_enabled?: boolean;
          favorite_scenarios?: string | null;
          image?: string | null;
          lastlogin_at?: string | null;
          nickname: string;
          role?: Database['public']['Enums']['role'];
          updated_at?: string;
          user_id: string;
          user_name: string;
          withdrawal_id?: string | null;
          withdrawn_at?: string | null;
        };
        Update: {
          auth_user_id?: string | null;
          bio?: string | null;
          created_at?: string;
          discord_account_id?: string | null;
          discord_dm_answered_at?: string | null;
          discord_dm_enabled?: boolean;
          favorite_scenarios?: string | null;
          image?: string | null;
          lastlogin_at?: string | null;
          nickname?: string;
          role?: Database['public']['Enums']['role'];
          updated_at?: string;
          user_id?: string;
          user_name?: string;
          withdrawal_id?: string | null;
          withdrawn_at?: string | null;
        };
        Relationships: [];
      };
      video_links: {
        Row: {
          created_at: string;
          created_by_id: string;
          scenario_id: string;
          session_id: string;
          spoiler: boolean;
          title: string;
          updated_at: string;
          video_link_id: string;
          video_url: string;
        };
        Insert: {
          created_at?: string;
          created_by_id: string;
          scenario_id: string;
          session_id: string;
          spoiler?: boolean;
          title: string;
          updated_at?: string;
          video_link_id: string;
          video_url: string;
        };
        Update: {
          created_at?: string;
          created_by_id?: string;
          scenario_id?: string;
          session_id?: string;
          spoiler?: boolean;
          title?: string;
          updated_at?: string;
          video_link_id?: string;
          video_url?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'video_links_created_by_id_users_user_id_fk';
            columns: ['created_by_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'video_links_scenario_id_scenarios_scenario_id_fk';
            columns: ['scenario_id'];
            isOneToOne: false;
            referencedRelation: 'scenarios';
            referencedColumns: ['scenario_id'];
          },
          {
            foreignKeyName: 'video_links_session_id_game_sessions_game_session_id_fk';
            columns: ['session_id'];
            isOneToOne: false;
            referencedRelation: 'game_sessions';
            referencedColumns: ['game_session_id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      add_session_participant: {
        Args: {
          p_participant_type: Database['public']['Enums']['participant_type'];
          p_session_id: string;
          p_user_id: string;
        };
        Returns: string;
      };
      adjust_session_remaining_seats: {
        Args: { p_delta: number; p_session_id: string };
        Returns: undefined;
      };
      answer_current_user_discord_dm: {
        Args: { p_enabled: boolean };
        Returns: boolean;
      };
      claim_push_delivery: {
        Args: never;
        Returns: {
          auth: string;
          delivery_id: string;
          endpoint: string;
          expires_at: string;
          notification_id: string;
          p256dh: string;
          payload: Json;
          subscription_id: string;
        }[];
      };
      count_channel_template_sessions: {
        Args: never;
        Returns: {
          session_count: number;
          template_id: string;
        }[];
      };
      count_feedbacks_by_category_and_status: {
        Args: never;
        Returns: {
          category: Database['public']['Enums']['feedback_category'];
          status: Database['public']['Enums']['feedback_status'];
          total: number;
        }[];
      };
      count_pending_push_deliveries: { Args: never; Returns: number };
      count_scenario_players: {
        Args: { p_scenario_ids: string[] };
        Returns: {
          played_count: number;
          scenario_id: string;
        }[];
      };
      create_feedback: {
        Args: {
          p_app_version?: string;
          p_browser_info?: string;
          p_category: Database['public']['Enums']['feedback_category'];
          p_description: string;
          p_element?: Json;
          p_feedback_id: string;
          p_page_url?: string;
          p_screenshot_url?: string;
          p_title: string;
        };
        Returns: undefined;
      };
      create_review: {
        Args: {
          p_mark_played: boolean;
          p_open_comment?: string;
          p_rating?: number;
          p_scenario_id: string;
          p_session_id?: string;
          p_spoiler_comment?: string;
          p_user_review_id: string;
        };
        Returns: undefined;
      };
      create_scenario: {
        Args: {
          p_author?: string;
          p_description?: string;
          p_distribute_url?: string;
          p_handout_type: Database['public']['Enums']['handout_type'];
          p_max_player?: number;
          p_max_playtime?: number;
          p_min_player?: number;
          p_min_playtime?: number;
          p_name: string;
          p_scenario_id: string;
          p_scenario_image_url?: string;
          p_scenario_system_id: string;
          p_tag_ids?: string[];
        };
        Returns: undefined;
      };
      create_session_transaction: {
        Args: {
          p_channel_template?: string;
          p_creator_participant_type: Database['public']['Enums']['participant_type'];
          p_game_session_id: string;
          p_initial_availability_time_blocks: Json;
          p_invited_members: Json;
          p_is_beginner_friendly: boolean;
          p_recruited_player_count: number;
          p_scenario_id: string;
          p_scheduled_at: string;
          p_session_description: string;
          p_session_name: string;
          p_tools: string;
          p_user_id: string;
          p_visibility: Database['public']['Enums']['session_visibility'];
        };
        Returns: {
          game_session_id: string;
          is_beginner_friendly: boolean;
          recruited_player_count: number;
          scenario_id: string;
          scheduled_at: string;
          session_name: string;
          session_phase: Database['public']['Enums']['session_phase'];
          tools: string;
          visibility: Database['public']['Enums']['session_visibility'];
        }[];
      };
      current_app_user_id: { Args: never; Returns: string };
      current_user_session_ids: { Args: never; Returns: string[] };
      delete_feedback_as_moderator: {
        Args: { p_feedback_id: string; p_reason: string };
        Returns: undefined;
      };
      delete_push_subscription: {
        Args: { p_subscription_id: string };
        Returns: undefined;
      };
      enqueue_push_reminders: {
        Args: { p_reminders: Json };
        Returns: undefined;
      };
      discard_current_unregistered_account: { Args: never; Returns: undefined };
      escape_like_pattern: { Args: { p_value: string }; Returns: string };
      find_withdrawal: {
        Args: { p_withdrawal_id: string };
        Returns: string;
      };
      get_current_user: {
        Args: never;
        Returns: {
          auth_user_id: string | null;
          bio: string | null;
          created_at: string;
          discord_account_id: string | null;
          discord_dm_answered_at: string | null;
          discord_dm_enabled: boolean;
          favorite_scenarios: string | null;
          image: string | null;
          lastlogin_at: string | null;
          nickname: string;
          role: Database['public']['Enums']['role'];
          updated_at: string;
          user_id: string;
          user_name: string;
          withdrawal_id: string | null;
          withdrawn_at: string | null;
        }[];
        SetofOptions: {
          from: '*';
          to: 'users';
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      get_feedback_moderation_info: {
        Args: { p_feedback_id: string };
        Returns: {
          admin_note: string;
          browser_info: string;
          page_url: string;
        }[];
      };
      get_session_channel_template: {
        Args: { p_session_id: string };
        Returns: {
          channel_count: number;
          created_guild_id: string;
          created_template_name: string;
          is_created: boolean;
          is_creating: boolean;
          is_deleting: boolean;
          is_deletion_failed: boolean;
          open_channel_id: string;
          owner_name: string;
          template: string;
          template_name: string;
          unlinked_user_ids: string[];
        }[];
      };
      get_session_invited_user_ids: {
        Args: { p_session_id: string };
        Returns: string[];
      };
      get_session_manager_notes: {
        Args: { p_session_id: string };
        Returns: {
          cancel_reason: string;
          completion_note: string;
          session_memo: string;
        }[];
      };
      get_session_participant_private_fields: {
        Args: { p_session_id: string };
        Returns: {
          application_message: string;
          character_sheet_url: string;
          user_id: string;
          withdrawal_reason: string;
        }[];
      };
      get_session_recap: {
        Args: { p_session_id: string };
        Returns: {
          recap_body: string;
          recap_result: string;
        }[];
      };
      get_shared_channel_template: {
        Args: { p_share_id: string };
        Returns: {
          channels: Json;
          name: string;
          owner_name: string;
        }[];
      };
      get_withdrawal_sessions: {
        Args: never;
        Returns: {
          confirmed_count: number;
          is_host: boolean;
          is_pending: boolean;
          participant_type: Database['public']['Enums']['participant_type'];
          pending_count: number;
          session_id: string;
          session_name: string;
          start_at: string;
          will_cancel: boolean;
        }[];
      };
      has_push_subscription: {
        Args: { p_subscription_id: string };
        Returns: boolean;
      };
      invite_to_session: {
        Args: { p_session_id: string; p_user_ids: string[] };
        Returns: number;
      };
      is_moderator: { Args: never; Returns: boolean };
      is_session_manager: { Args: { p_session_id: string }; Returns: boolean };
      is_session_master: { Args: { p_session_id: string }; Returns: boolean };
      left_session_link_id: {
        Args: { '': Database['public']['Tables']['notifications']['Row'] };
        Returns: {
          error: true;
        } & 'the function public.left_session_link_id with parameter or with a single unnamed json/jsonb parameter, but no matches were found in the schema cache';
      };
      left_session_name: {
        Args: { '': Database['public']['Tables']['notifications']['Row'] };
        Returns: {
          error: true;
        } & 'the function public.left_session_name with parameter or with a single unnamed json/jsonb parameter, but no matches were found in the schema cache';
      };
      normalize_search_text: { Args: { p_value: string }; Returns: string };
      push_kind_of: {
        Args: { p_type: Database['public']['Enums']['notification_type'] };
        Returns: Database['public']['Enums']['notification_opt_out_kind'];
      };
      record_current_user_login: { Args: never; Returns: undefined };
      register_current_user: {
        Args: {
          p_bio?: string;
          p_dm_enabled: boolean;
          p_favorite_scenarios?: string;
          p_image?: string;
          p_nickname: string;
          p_user_id: string;
          p_user_name: string;
        };
        Returns: undefined;
      };
      replace_availability_time_blocks: {
        Args: {
          p_last_saved_at?: string;
          p_session_id: string;
          p_time_blocks: Json;
          p_user_id: string;
        };
        Returns: {
          availability_time_block_id: string;
          created_at: string;
          end_at: string;
          session_id: string;
          start_at: string;
          updated_at: string;
          user_id: string;
        }[];
        SetofOptions: {
          from: '*';
          to: 'session_availability_time_blocks';
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      replace_confirmed_schedule_time_blocks: {
        Args: {
          p_actor_user_id: string;
          p_last_saved_at?: string;
          p_schedule_date: string;
          p_session_id: string;
          p_time_blocks: Json;
        };
        Returns: {
          block_order: number;
          created_at: string;
          created_by: string;
          end_at: string;
          game_schedule_time_block_id: string;
          session_id: string;
          start_at: string;
          updated_at: string;
        }[];
        SetofOptions: {
          from: '*';
          to: 'game_schedule_time_blocks';
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      reject_pending_applications: {
        Args: { p_reason: string; p_session_id: string };
        Returns: number;
      };
      remove_session_participant: {
        Args: { p_message: string; p_session_id: string; p_user_id: string };
        Returns: boolean;
      };
      request_character_sheets: {
        Args: { p_session_id: string };
        Returns: string;
      };
      request_session_channel_deletion: {
        Args: { p_session_id: string };
        Returns: undefined;
      };
      requested_session_id: { Args: never; Returns: string };
      reschedule_session: {
        Args: {
          p_kept_time_block_ids: string[];
          p_message: string;
          p_session_id: string;
        };
        Returns: undefined;
      };
      save_push_subscription: {
        Args: { p_auth: string; p_endpoint: string; p_p256dh: string };
        Returns: string;
      };
      save_session_player_slots: {
        Args: { p_base: Json; p_session_id: string; p_slots: Json };
        Returns: undefined;
      };
      search_scenarios: {
        Args: {
          p_author?: string;
          p_category?: string;
          p_name?: string;
          p_not_authors?: string[];
          p_not_categories?: string[];
          p_not_names?: string[];
          p_not_system_ids?: string[];
          p_not_tag_ids?: string[];
          p_player_max?: number;
          p_player_min?: number;
          p_playtime_max_minutes?: number;
          p_playtime_min_minutes?: number;
          p_system_ids?: string[];
          p_tag_ids?: string[];
        };
        Returns: {
          author: string | null;
          created_at: string;
          created_by_id: string | null;
          description: string | null;
          distribute_url: string | null;
          handout_type: Database['public']['Enums']['handout_type'];
          max_player: number | null;
          max_playtime: number | null;
          min_player: number | null;
          min_playtime: number | null;
          name: string;
          scenario_id: string;
          scenario_image_url: string | null;
          scenario_system_id: string;
          sort_playtime_asc: number | null;
          sort_playtime_desc: number | null;
          source_fetched_at: string | null;
          source_type:
            | Database['public']['Enums']['scenario_source_type']
            | null;
          source_url: string | null;
          updated_at: string;
        }[];
        SetofOptions: {
          from: '*';
          to: 'scenarios';
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      set_current_user_discord_dm: {
        Args: { p_enabled: boolean };
        Returns: undefined;
      };
      set_session_channel_template: {
        Args: { p_session_id: string; p_template: string };
        Returns: undefined;
      };
      share_channel_template: {
        Args: { p_template_id: string };
        Returns: string;
      };
      sync_current_user_discord_account: { Args: never; Returns: undefined };
      update_scenario: {
        Args: {
          p_author?: string;
          p_description?: string;
          p_distribute_url?: string;
          p_handout_type: Database['public']['Enums']['handout_type'];
          p_keeps_image?: boolean;
          p_max_player?: number;
          p_max_playtime?: number;
          p_min_player?: number;
          p_min_playtime?: number;
          p_name: string;
          p_scenario_id: string;
          p_scenario_image_url?: string;
          p_scenario_system_id: string;
          p_tag_ids?: string[];
        };
        Returns: string;
      };
      withdraw_current_user: {
        Args: { p_cancelled_session_ids: string[]; p_withdrawal_id: string };
        Returns: string;
      };
      write_session_channel_deletion: {
        Args: {
          p_category_id: string;
          p_session_id: string;
          p_user_id: string;
        };
        Returns: undefined;
      };
      write_session_channel_template: {
        Args: { p_session_id: string; p_template: string; p_user_id: string };
        Returns: undefined;
      };
    };
    Enums: {
      feedback_category: 'BUG' | 'FEATURE' | 'UI_UX' | 'OTHER';
      feedback_priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
      feedback_status:
        | 'NEW'
        | 'TRIAGED'
        | 'PLANNED'
        | 'IN_PROGRESS'
        | 'DONE'
        | 'WONT_FIX'
        | 'DUPLICATE';
      handout_type: 'NONE' | 'PUBLIC' | 'SECRET';
      notification_channel: 'DISCORD_DM' | 'WEB_PUSH';
      notification_opt_out_kind:
        | 'SESSION_DAY_BEFORE'
        | 'SESSION_HOUR_BEFORE'
        | 'SCHEDULE_NOT_SUBMITTED'
        | 'DATE_NOT_CONFIRMED'
        | 'PARTICIPATION'
        | 'SESSION_REQUEST'
        | 'DATE_DECISION'
        | 'SESSION_CHANGE'
        | 'VIDEO'
        | 'APPLICATION'
        | 'FEEDBACK';
      notification_type:
        | 'SESSION_INVITED'
        | 'APPLICATION_RECEIVED'
        | 'APPLICATION_APPROVED'
        | 'APPLICATION_REJECTED'
        | 'PARTICIPANT_ADDED'
        | 'PARTICIPANT_WITHDRAWN'
        | 'PARTICIPANT_REMOVED'
        | 'KEEPER_REPLACED'
        | 'SCHEDULE_REQUESTED_ON_APPROVAL'
        | 'SCHEDULE_REQUESTED_ON_RESCHEDULE'
        | 'DATE_CONFIRMED'
        | 'SCENARIO_DECIDED'
        | 'SESSION_CANCELLED'
        | 'CHARACTER_SHEET_REQUESTED'
        | 'VIDEO_REGISTERED'
        | 'FEEDBACK_STATUS_CHANGED'
        | 'FEEDBACK_COMMENT';
      participant_status: 'PENDING' | 'CONFIRMED' | 'WITHDRAWN';
      participant_type: 'KEEPER' | 'PLAYER' | 'SPECTATOR';
      role: 'MODERATOR' | 'MEMBER';
      scenario_source_type: 'manual' | 'booth' | 'talto';
      schedule_phase: 'ADJUSTING' | 'CONFIRMED';
      session_link_type: 'DISCORD' | 'CCFOLIA' | 'OTHER';
      session_phase:
        | 'RECRUITING'
        | 'PREPARATION'
        | 'IN_PROGRESS'
        | 'COMPLETED'
        | 'CANCELLED';
      session_visibility: 'PUBLIC' | 'FOLLOWERS_ONLY' | 'LINK_ONLY';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  'public'
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] &
        DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] &
        DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema['Enums']
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema['CompositeTypes']
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      feedback_category: ['BUG', 'FEATURE', 'UI_UX', 'OTHER'],
      feedback_priority: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
      feedback_status: [
        'NEW',
        'TRIAGED',
        'PLANNED',
        'IN_PROGRESS',
        'DONE',
        'WONT_FIX',
        'DUPLICATE',
      ],
      handout_type: ['NONE', 'PUBLIC', 'SECRET'],
      notification_channel: ['DISCORD_DM', 'WEB_PUSH'],
      notification_opt_out_kind: [
        'SESSION_DAY_BEFORE',
        'SESSION_HOUR_BEFORE',
        'SCHEDULE_NOT_SUBMITTED',
        'DATE_NOT_CONFIRMED',
        'PARTICIPATION',
        'SESSION_REQUEST',
        'DATE_DECISION',
        'SESSION_CHANGE',
        'VIDEO',
        'APPLICATION',
        'FEEDBACK',
      ],
      notification_type: [
        'SESSION_INVITED',
        'APPLICATION_RECEIVED',
        'APPLICATION_APPROVED',
        'APPLICATION_REJECTED',
        'PARTICIPANT_ADDED',
        'PARTICIPANT_WITHDRAWN',
        'PARTICIPANT_REMOVED',
        'KEEPER_REPLACED',
        'SCHEDULE_REQUESTED_ON_APPROVAL',
        'SCHEDULE_REQUESTED_ON_RESCHEDULE',
        'DATE_CONFIRMED',
        'SCENARIO_DECIDED',
        'SESSION_CANCELLED',
        'CHARACTER_SHEET_REQUESTED',
        'VIDEO_REGISTERED',
        'FEEDBACK_STATUS_CHANGED',
        'FEEDBACK_COMMENT',
      ],
      participant_status: ['PENDING', 'CONFIRMED', 'WITHDRAWN'],
      participant_type: ['KEEPER', 'PLAYER', 'SPECTATOR'],
      role: ['MODERATOR', 'MEMBER'],
      scenario_source_type: ['manual', 'booth', 'talto'],
      schedule_phase: ['ADJUSTING', 'CONFIRMED'],
      session_link_type: ['DISCORD', 'CCFOLIA', 'OTHER'],
      session_phase: [
        'RECRUITING',
        'PREPARATION',
        'IN_PROGRESS',
        'COMPLETED',
        'CANCELLED',
      ],
      session_visibility: ['PUBLIC', 'FOLLOWERS_ONLY', 'LINK_ONLY'],
    },
  },
} as const;
