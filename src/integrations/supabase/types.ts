export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      _rb_message_reactions_contato_20261007001008: {
        Row: {
          contact_id_original: string
          reaction_id: string
        }
        Insert: {
          contact_id_original: string
          reaction_id: string
        }
        Update: {
          contact_id_original?: string
          reaction_id?: string
        }
        Relationships: []
      }
      _rb_message_reactions_one_per_agent_20261107121000: {
        Row: {
          contact_id: string | null
          created_at: string
          emoji: string
          id: string
          message_id: string
          user_id: string | null
        }
        Insert: {
          contact_id?: string | null
          created_at: string
          emoji: string
          id: string
          message_id: string
          user_id?: string | null
        }
        Update: {
          contact_id?: string | null
          created_at?: string
          emoji?: string
          id?: string
          message_id?: string
          user_id?: string | null
        }
        Relationships: []
      }
      _zapp_fn_before: {
        Row: {
          h: string | null
          k: string | null
        }
        Insert: {
          h?: string | null
          k?: string | null
        }
        Update: {
          h?: string | null
          k?: string | null
        }
        Relationships: []
      }
      _zapp_mig133_log: {
        Row: {
          applied_at: string
          detail: string | null
          n_statements: number | null
          status: string
          version: string
        }
        Insert: {
          applied_at?: string
          detail?: string | null
          n_statements?: number | null
          status: string
          version: string
        }
        Update: {
          applied_at?: string
          detail?: string | null
          n_statements?: number | null
          status?: string
          version?: string
        }
        Relationships: []
      }
      acesso_papeis: {
        Row: {
          ativo: boolean
          atualizado_em: string
          colaborador_id: string
          desde: string | null
          id: string
          origem_evento_id: string | null
          papel: string
          sistema: string
          valido_ate: string | null
        }
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          colaborador_id: string
          desde?: string | null
          id?: string
          origem_evento_id?: string | null
          papel: string
          sistema: string
          valido_ate?: string | null
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          colaborador_id?: string
          desde?: string | null
          id?: string
          origem_evento_id?: string | null
          papel?: string
          sistema?: string
          valido_ate?: string | null
        }
        Relationships: []
      }
      acesso_usuario: {
        Row: {
          ativo: boolean
          atualizado_em: string
          auth_user_id: string | null
          cargo_id: string | null
          chefe_id: string | null
          colaborador_id: string
          departamento_id: string | null
          dp_atualizado_em: string | null
          email: string
          situacao: string | null
          valido_ate: string | null
        }
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          auth_user_id?: string | null
          cargo_id?: string | null
          chefe_id?: string | null
          colaborador_id: string
          departamento_id?: string | null
          dp_atualizado_em?: string | null
          email: string
          situacao?: string | null
          valido_ate?: string | null
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          auth_user_id?: string | null
          cargo_id?: string | null
          chefe_id?: string | null
          colaborador_id?: string
          departamento_id?: string | null
          dp_atualizado_em?: string | null
          email?: string
          situacao?: string | null
          valido_ate?: string | null
        }
        Relationships: []
      }
      agent_achievements: {
        Row: {
          achievement_description: string | null
          achievement_name: string
          achievement_type: string
          earned_at: string
          id: string
          profile_id: string
          xp_earned: number
        }
        Insert: {
          achievement_description?: string | null
          achievement_name: string
          achievement_type: string
          earned_at?: string
          id?: string
          profile_id: string
          xp_earned?: number
        }
        Update: {
          achievement_description?: string | null
          achievement_name?: string
          achievement_type?: string
          earned_at?: string
          id?: string
          profile_id?: string
          xp_earned?: number
        }
        Relationships: [
          {
            foreignKeyName: "agent_achievements_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_achievements_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_mini_game_xp_daily: {
        Row: {
          created_at: string
          dia: string
          game_id: string
          partidas: number
          profile_id: string
          updated_at: string
          xp_total: number
        }
        Insert: {
          created_at?: string
          dia?: string
          game_id: string
          partidas?: number
          profile_id: string
          updated_at?: string
          xp_total?: number
        }
        Update: {
          created_at?: string
          dia?: string
          game_id?: string
          partidas?: number
          profile_id?: string
          updated_at?: string
          xp_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "agent_mini_game_xp_daily_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_mini_game_xp_daily_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_presence: {
        Row: {
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      agent_skills: {
        Row: {
          created_at: string | null
          id: string
          profile_id: string
          skill_level: number | null
          skill_name: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          profile_id: string
          skill_level?: number | null
          skill_name: string
        }
        Update: {
          created_at?: string | null
          id?: string
          profile_id?: string
          skill_level?: number | null
          skill_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_skills_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_skills_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_stats: {
        Row: {
          achievements_count: number
          avg_response_time_seconds: number | null
          best_streak: number
          conversations_resolved: number
          created_at: string
          current_streak: number
          customer_satisfaction_score: number | null
          id: string
          last_active_date: string | null
          level: number
          messages_received: number
          messages_sent: number
          profile_id: string
          updated_at: string
          xp: number
        }
        Insert: {
          achievements_count?: number
          avg_response_time_seconds?: number | null
          best_streak?: number
          conversations_resolved?: number
          created_at?: string
          current_streak?: number
          customer_satisfaction_score?: number | null
          id?: string
          last_active_date?: string | null
          level?: number
          messages_received?: number
          messages_sent?: number
          profile_id: string
          updated_at?: string
          xp?: number
        }
        Update: {
          achievements_count?: number
          avg_response_time_seconds?: number | null
          best_streak?: number
          conversations_resolved?: number
          created_at?: string
          current_streak?: number
          customer_satisfaction_score?: number | null
          id?: string
          last_active_date?: string | null
          level?: number
          messages_received?: number
          messages_sent?: number
          profile_id?: string
          updated_at?: string
          xp?: number
        }
        Relationships: [
          {
            foreignKeyName: "agent_stats_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_stats_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_visibility_grants: {
        Row: {
          agent_id: string
          can_see_agent_id: string
          created_at: string
          granted_by: string | null
          id: string
        }
        Insert: {
          agent_id: string
          can_see_agent_id: string
          created_at?: string
          granted_by?: string | null
          id?: string
        }
        Update: {
          agent_id?: string
          can_see_agent_id?: string
          created_at?: string
          granted_by?: string | null
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_visibility_grants_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_visibility_grants_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_visibility_grants_can_see_agent_id_fkey"
            columns: ["can_see_agent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_visibility_grants_can_see_agent_id_fkey"
            columns: ["can_see_agent_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_visibility_grants_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_visibility_grants_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_alert_thresholds: {
        Row: {
          alvo_id: string
          escopo: string
          habilitado: boolean
          limiar: number
          min_samples: number
          sinal: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          alvo_id?: string
          escopo: string
          habilitado?: boolean
          limiar: number
          min_samples?: number
          sinal: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          alvo_id?: string
          escopo?: string
          habilitado?: boolean
          limiar?: number
          min_samples?: number
          sinal?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_alert_thresholds_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_alert_thresholds_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_budget_reservations: {
        Row: {
          actual_tokens: number | null
          created_at: string
          expires_at: string
          function_name: string
          id: string
          idempotency_key: string
          reserved_tokens: number
          status: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          actual_tokens?: number | null
          created_at?: string
          expires_at: string
          function_name: string
          id?: string
          idempotency_key: string
          reserved_tokens: number
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          actual_tokens?: number | null
          created_at?: string
          expires_at?: string
          function_name?: string
          id?: string
          idempotency_key?: string
          reserved_tokens?: number
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      ai_capability_blocks: {
        Row: {
          bloqueado_em: string
          bloqueado_por: string | null
          incident_id: string | null
          liberado_em: string | null
          liberado_por: string | null
          modality: string
          motivo: string | null
          pause_reason: string
          purpose: string
          status: string
        }
        Insert: {
          bloqueado_em?: string
          bloqueado_por?: string | null
          incident_id?: string | null
          liberado_em?: string | null
          liberado_por?: string | null
          modality: string
          motivo?: string | null
          pause_reason?: string
          purpose: string
          status?: string
        }
        Update: {
          bloqueado_em?: string
          bloqueado_por?: string | null
          incident_id?: string | null
          liberado_em?: string | null
          liberado_por?: string | null
          modality?: string
          motivo?: string | null
          pause_reason?: string
          purpose?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_capability_blocks_bloqueado_por_fkey"
            columns: ["bloqueado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_capability_blocks_bloqueado_por_fkey"
            columns: ["bloqueado_por"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_capability_blocks_incident_id_fkey"
            columns: ["incident_id"]
            isOneToOne: false
            referencedRelation: "ai_usage_incidents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_capability_blocks_liberado_por_fkey"
            columns: ["liberado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_capability_blocks_liberado_por_fkey"
            columns: ["liberado_por"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_conversation_tags: {
        Row: {
          confidence: number | null
          contact_id: string
          created_at: string | null
          id: string
          source: string | null
          tag_name: string
        }
        Insert: {
          confidence?: number | null
          contact_id: string
          created_at?: string | null
          id?: string
          source?: string | null
          tag_name: string
        }
        Update: {
          confidence?: number | null
          contact_id?: string
          created_at?: string | null
          id?: string
          source?: string | null
          tag_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_conversation_tags_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_jobs: {
        Row: {
          attempt_count: number
          available_at: string
          created_at: string
          effect_started_at: string | null
          expires_at: string | null
          finished_at: string | null
          function_name: string
          heartbeat_at: string | null
          id: string
          idempotency_key: string
          kind: string
          last_error_code: string | null
          lease_expires_at: string | null
          lease_token: string | null
          locked_at: string | null
          locked_by: string | null
          max_attempts: number
          payload: Json
          priority: number
          result: Json | null
          started_at: string | null
          status: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          attempt_count?: number
          available_at?: string
          created_at?: string
          effect_started_at?: string | null
          expires_at?: string | null
          finished_at?: string | null
          function_name: string
          heartbeat_at?: string | null
          id?: string
          idempotency_key: string
          kind: string
          last_error_code?: string | null
          lease_expires_at?: string | null
          lease_token?: string | null
          locked_at?: string | null
          locked_by?: string | null
          max_attempts?: number
          payload?: Json
          priority?: number
          result?: Json | null
          started_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          attempt_count?: number
          available_at?: string
          created_at?: string
          effect_started_at?: string | null
          expires_at?: string | null
          finished_at?: string | null
          function_name?: string
          heartbeat_at?: string | null
          id?: string
          idempotency_key?: string
          kind?: string
          last_error_code?: string | null
          lease_expires_at?: string | null
          lease_token?: string | null
          locked_at?: string | null
          locked_by?: string | null
          max_attempts?: number
          payload?: Json
          priority?: number
          result?: Json | null
          started_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      ai_model_prices: {
        Row: {
          created_at: string
          currency: string
          id: string
          model: string
          notes: string | null
          provider_id: string | null
          source: string
          unit: string
          unit_price: number
          valid_from: string
          valid_to: string | null
        }
        Insert: {
          created_at?: string
          currency?: string
          id?: string
          model: string
          notes?: string | null
          provider_id?: string | null
          source?: string
          unit: string
          unit_price: number
          valid_from: string
          valid_to?: string | null
        }
        Update: {
          created_at?: string
          currency?: string
          id?: string
          model?: string
          notes?: string | null
          provider_id?: string | null
          source?: string
          unit?: string
          unit_price?: number
          valid_from?: string
          valid_to?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_model_prices_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "ai_providers"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_providers: {
        Row: {
          api_endpoint: string | null
          api_key_secret_name: string | null
          config: Json | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_active: boolean
          is_default: boolean
          model: string | null
          name: string
          provider_type: Database["public"]["Enums"]["ai_provider_type"]
          system_prompt: string | null
          updated_at: string
          use_for: string[]
        }
        Insert: {
          api_endpoint?: string | null
          api_key_secret_name?: string | null
          config?: Json | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          model?: string | null
          name: string
          provider_type?: Database["public"]["Enums"]["ai_provider_type"]
          system_prompt?: string | null
          updated_at?: string
          use_for?: string[]
        }
        Update: {
          api_endpoint?: string | null
          api_key_secret_name?: string | null
          config?: Json | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          model?: string | null
          name?: string
          provider_type?: Database["public"]["Enums"]["ai_provider_type"]
          system_prompt?: string | null
          updated_at?: string
          use_for?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "ai_providers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_providers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_suggestion_outcomes: {
        Row: {
          capability: string
          contact_id: string | null
          created_at: string
          created_by: string
          discard_reason: string | null
          event: string
          id: string
          latency_ms: number | null
          request_id: string
          suggestion_count: number | null
          suggestion_index: number | null
          suggestion_type: string | null
        }
        Insert: {
          capability?: string
          contact_id?: string | null
          created_at?: string
          created_by?: string
          discard_reason?: string | null
          event: string
          id?: string
          latency_ms?: number | null
          request_id: string
          suggestion_count?: number | null
          suggestion_index?: number | null
          suggestion_type?: string | null
        }
        Update: {
          capability?: string
          contact_id?: string | null
          created_at?: string
          created_by?: string
          discard_reason?: string | null
          event?: string
          id?: string
          latency_ms?: number | null
          request_id?: string
          suggestion_count?: number | null
          suggestion_index?: number | null
          suggestion_type?: string | null
        }
        Relationships: []
      }
      ai_usage_incidents: {
        Row: {
          alvo_id: string
          created_at: string
          detalhe: Json
          escopo: string
          id: string
          janela: string
          limiar: number
          modality: string | null
          ocorrencias: number
          purpose: string | null
          reconhecido_em: string | null
          reconhecido_por: string | null
          resolvido_em: string | null
          samples: number
          severidade: string
          sinal: string
          status: string
          ultima_deteccao: string
          valor: number
        }
        Insert: {
          alvo_id: string
          created_at?: string
          detalhe?: Json
          escopo: string
          id?: string
          janela: string
          limiar: number
          modality?: string | null
          ocorrencias?: number
          purpose?: string | null
          reconhecido_em?: string | null
          reconhecido_por?: string | null
          resolvido_em?: string | null
          samples?: number
          severidade?: string
          sinal: string
          status?: string
          ultima_deteccao?: string
          valor: number
        }
        Update: {
          alvo_id?: string
          created_at?: string
          detalhe?: Json
          escopo?: string
          id?: string
          janela?: string
          limiar?: number
          modality?: string | null
          ocorrencias?: number
          purpose?: string | null
          reconhecido_em?: string | null
          reconhecido_por?: string | null
          resolvido_em?: string | null
          samples?: number
          severidade?: string
          sinal?: string
          status?: string
          ultima_deteccao?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "ai_usage_incidents_reconhecido_por_fkey"
            columns: ["reconhecido_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_usage_incidents_reconhecido_por_fkey"
            columns: ["reconhecido_por"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_usage_logs: {
        Row: {
          attempt: number | null
          created_at: string
          duration_ms: number | null
          error_message: string | null
          function_name: string
          id: string
          input_tokens: number | null
          job_id: string | null
          metadata: Json | null
          model: string | null
          output_tokens: number | null
          profile_id: string | null
          request_id: string | null
          status: string
          total_tokens: number | null
          user_id: string | null
        }
        Insert: {
          attempt?: number | null
          created_at?: string
          duration_ms?: number | null
          error_message?: string | null
          function_name: string
          id?: string
          input_tokens?: number | null
          job_id?: string | null
          metadata?: Json | null
          model?: string | null
          output_tokens?: number | null
          profile_id?: string | null
          request_id?: string | null
          status?: string
          total_tokens?: number | null
          user_id?: string | null
        }
        Update: {
          attempt?: number | null
          created_at?: string
          duration_ms?: number | null
          error_message?: string | null
          function_name?: string
          id?: string
          input_tokens?: number | null
          job_id?: string | null
          metadata?: Json | null
          model?: string | null
          output_tokens?: number | null
          profile_id?: string | null
          request_id?: string | null
          status?: string
          total_tokens?: number | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_usage_logs_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_usage_logs_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_usage_outbox: {
        Row: {
          created_at: string
          id: string
          motivo: string
          payload: Json
          processed_at: string | null
          tentativas: number
        }
        Insert: {
          created_at?: string
          id?: string
          motivo: string
          payload: Json
          processed_at?: string | null
          tentativas?: number
        }
        Update: {
          created_at?: string
          id?: string
          motivo?: string
          payload?: Json
          processed_at?: string | null
          tentativas?: number
        }
        Relationships: []
      }
      allowed_countries: {
        Row: {
          added_by: string | null
          country_code: string
          country_name: string
          created_at: string
          id: string
        }
        Insert: {
          added_by?: string | null
          country_code: string
          country_name: string
          created_at?: string
          id?: string
        }
        Update: {
          added_by?: string | null
          country_code?: string
          country_name?: string
          created_at?: string
          id?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          key: string
          updated_at: string
          value: string
        }
        Insert: {
          key: string
          updated_at?: string
          value: string
        }
        Update: {
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      assistant_profiles: {
        Row: {
          ajuda: string
          atividade: string
          created_at: string
          foco: string
          tom: string
          updated_at: string
          user_id: string
        }
        Insert: {
          ajuda?: string
          atividade?: string
          created_at?: string
          foco?: string
          tom?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          ajuda?: string
          atividade?: string
          created_at?: string
          foco?: string
          tom?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      audio_meme_favorites: {
        Row: {
          created_at: string
          id: string
          meme_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          meme_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          meme_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "audio_meme_favorites_meme_id_fkey"
            columns: ["meme_id"]
            isOneToOne: false
            referencedRelation: "audio_memes"
            referencedColumns: ["id"]
          },
        ]
      }
      audio_memes: {
        Row: {
          archived_at: string | null
          archived_by: string | null
          audio_url: string
          category: string
          created_at: string
          duration_seconds: number | null
          id: string
          is_favorite: boolean
          name: string
          uploaded_by: string | null
          use_count: number
        }
        Insert: {
          archived_at?: string | null
          archived_by?: string | null
          audio_url: string
          category?: string
          created_at?: string
          duration_seconds?: number | null
          id?: string
          is_favorite?: boolean
          name: string
          uploaded_by?: string | null
          use_count?: number
        }
        Update: {
          archived_at?: string | null
          archived_by?: string | null
          audio_url?: string
          category?: string
          created_at?: string
          duration_seconds?: number | null
          id?: string
          is_favorite?: boolean
          name?: string
          uploaded_by?: string | null
          use_count?: number
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          created_at: string
          dedupe_key: string | null
          details: Json | null
          entity_id: string | null
          entity_type: string | null
          id: string
          ip_address: string | null
          user_agent: string | null
          user_id: string | null
        }
        Insert: {
          action: string
          created_at?: string
          dedupe_key?: string | null
          details?: Json | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          ip_address?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          dedupe_key?: string | null
          details?: Json | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          ip_address?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      auto_close_config: {
        Row: {
          close_message: string | null
          created_at: string
          id: string
          inactivity_hours: number
          is_enabled: boolean
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          close_message?: string | null
          created_at?: string
          id?: string
          inactivity_hours?: number
          is_enabled?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          close_message?: string | null
          created_at?: string
          id?: string
          inactivity_hours?: number
          is_enabled?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "auto_close_config_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "auto_close_config_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      automation_executions: {
        Row: {
          actions_applied: Json
          actions_planned: Json
          actions_skipped: Json
          automation_id: string
          contact_id: string | null
          created_at: string
          error: string | null
          event_key: string
          id: string
          matched_keyword: string | null
          trigger_type: string
        }
        Insert: {
          actions_applied?: Json
          actions_planned?: Json
          actions_skipped?: Json
          automation_id: string
          contact_id?: string | null
          created_at?: string
          error?: string | null
          event_key: string
          id?: string
          matched_keyword?: string | null
          trigger_type: string
        }
        Update: {
          actions_applied?: Json
          actions_planned?: Json
          actions_skipped?: Json
          automation_id?: string
          contact_id?: string | null
          created_at?: string
          error?: string | null
          event_key?: string
          id?: string
          matched_keyword?: string | null
          trigger_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "automation_executions_automation_id_fkey"
            columns: ["automation_id"]
            isOneToOne: false
            referencedRelation: "automations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_executions_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      automations: {
        Row: {
          actions: Json
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_active: boolean
          last_triggered_at: string | null
          name: string
          trigger_config: Json
          trigger_count: number
          trigger_type: string
          updated_at: string
        }
        Insert: {
          actions?: Json
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          last_triggered_at?: string | null
          name: string
          trigger_config?: Json
          trigger_count?: number
          trigger_type?: string
          updated_at?: string
        }
        Update: {
          actions?: Json
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          last_triggered_at?: string | null
          name?: string
          trigger_config?: Json
          trigger_count?: number
          trigger_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "automations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      away_message_log: {
        Row: {
          contact_id: string
          id: string
          sent_at: string
          whatsapp_connection_id: string
        }
        Insert: {
          contact_id: string
          id?: string
          sent_at?: string
          whatsapp_connection_id: string
        }
        Update: {
          contact_id?: string
          id?: string
          sent_at?: string
          whatsapp_connection_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "away_message_log_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "away_message_log_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "away_message_log_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_agent"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "away_message_log_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "away_message_log_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      away_messages: {
        Row: {
          content: string | null
          created_at: string
          id: string
          is_enabled: boolean | null
          updated_at: string
          whatsapp_connection_id: string
        }
        Insert: {
          content?: string | null
          created_at?: string
          id?: string
          is_enabled?: boolean | null
          updated_at?: string
          whatsapp_connection_id: string
        }
        Update: {
          content?: string | null
          created_at?: string
          id?: string
          is_enabled?: boolean | null
          updated_at?: string
          whatsapp_connection_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "away_messages_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: true
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "away_messages_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: true
            referencedRelation: "whatsapp_connections_agent"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "away_messages_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: true
            referencedRelation: "whatsapp_connections_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "away_messages_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: true
            referencedRelation: "whatsapp_connections_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      blocked_countries: {
        Row: {
          blocked_by: string | null
          country_code: string
          country_name: string
          created_at: string
          id: string
          reason: string | null
        }
        Insert: {
          blocked_by?: string | null
          country_code: string
          country_name: string
          created_at?: string
          id?: string
          reason?: string | null
        }
        Update: {
          blocked_by?: string | null
          country_code?: string
          country_name?: string
          created_at?: string
          id?: string
          reason?: string | null
        }
        Relationships: []
      }
      blocked_ips: {
        Row: {
          blocked_at: string
          blocked_by: string | null
          created_at: string
          expires_at: string | null
          id: string
          ip_address: string
          is_permanent: boolean | null
          last_attempt_at: string | null
          reason: string
          request_count: number | null
        }
        Insert: {
          blocked_at?: string
          blocked_by?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          ip_address: string
          is_permanent?: boolean | null
          last_attempt_at?: string | null
          reason: string
          request_count?: number | null
        }
        Update: {
          blocked_at?: string
          blocked_by?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          ip_address?: string
          is_permanent?: boolean | null
          last_attempt_at?: string | null
          reason?: string
          request_count?: number | null
        }
        Relationships: []
      }
      business_hours: {
        Row: {
          close_time: string | null
          created_at: string
          day_of_week: number
          id: string
          is_open: boolean | null
          open_time: string | null
          updated_at: string
          whatsapp_connection_id: string
        }
        Insert: {
          close_time?: string | null
          created_at?: string
          day_of_week: number
          id?: string
          is_open?: boolean | null
          open_time?: string | null
          updated_at?: string
          whatsapp_connection_id: string
        }
        Update: {
          close_time?: string | null
          created_at?: string
          day_of_week?: number
          id?: string
          is_open?: boolean | null
          open_time?: string | null
          updated_at?: string
          whatsapp_connection_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_hours_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_hours_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_agent"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_hours_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_hours_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      calls: {
        Row: {
          agent_id: string | null
          agent_notes: string | null
          answered_at: string | null
          answered_by: string | null
          channel: string | null
          contact_id: string | null
          created_at: string
          direction: string
          duration_seconds: number | null
          end_reason: string | null
          ended_at: string | null
          id: string
          notes: string | null
          peer_name: string | null
          peer_number: string | null
          provider_call_id: string | null
          provider_event_id: string | null
          recording_status: string
          recording_url: string | null
          started_at: string
          status: string
          talk_seconds: number | null
          whatsapp_connection_id: string | null
        }
        Insert: {
          agent_id?: string | null
          agent_notes?: string | null
          answered_at?: string | null
          answered_by?: string | null
          channel?: string | null
          contact_id?: string | null
          created_at?: string
          direction: string
          duration_seconds?: number | null
          end_reason?: string | null
          ended_at?: string | null
          id?: string
          notes?: string | null
          peer_name?: string | null
          peer_number?: string | null
          provider_call_id?: string | null
          provider_event_id?: string | null
          recording_status?: string
          recording_url?: string | null
          started_at?: string
          status?: string
          talk_seconds?: number | null
          whatsapp_connection_id?: string | null
        }
        Update: {
          agent_id?: string | null
          agent_notes?: string | null
          answered_at?: string | null
          answered_by?: string | null
          channel?: string | null
          contact_id?: string | null
          created_at?: string
          direction?: string
          duration_seconds?: number | null
          end_reason?: string | null
          ended_at?: string | null
          id?: string
          notes?: string | null
          peer_name?: string | null
          peer_number?: string | null
          provider_call_id?: string | null
          provider_event_id?: string | null
          recording_status?: string
          recording_url?: string | null
          started_at?: string
          status?: string
          talk_seconds?: number | null
          whatsapp_connection_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "calls_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calls_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calls_answered_by_fkey"
            columns: ["answered_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calls_answered_by_fkey"
            columns: ["answered_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calls_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calls_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calls_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_agent"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calls_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calls_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_ab_variants: {
        Row: {
          campaign_id: string
          created_at: string
          delivered_count: number | null
          id: string
          is_winner: boolean | null
          media_url: string | null
          message_content: string
          read_count: number | null
          response_count: number | null
          send_count: number | null
          variant_name: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          delivered_count?: number | null
          id?: string
          is_winner?: boolean | null
          media_url?: string | null
          message_content: string
          read_count?: number | null
          response_count?: number | null
          send_count?: number | null
          variant_name?: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          delivered_count?: number | null
          id?: string
          is_winner?: boolean | null
          media_url?: string | null
          message_content?: string
          read_count?: number | null
          response_count?: number | null
          send_count?: number | null
          variant_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_ab_variants_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_contacts: {
        Row: {
          campaign_id: string
          contact_id: string
          created_at: string
          error_message: string | null
          external_id: string | null
          id: string
          sent_at: string | null
          status: string
        }
        Insert: {
          campaign_id: string
          contact_id: string
          created_at?: string
          error_message?: string | null
          external_id?: string | null
          id?: string
          sent_at?: string | null
          status?: string
        }
        Update: {
          campaign_id?: string
          contact_id?: string
          created_at?: string
          error_message?: string | null
          external_id?: string | null
          id?: string
          sent_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_contacts_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_contacts_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      campaigns: {
        Row: {
          completed_at: string | null
          created_at: string
          created_by: string | null
          delivered_count: number
          description: string | null
          failed_count: number
          id: string
          media_url: string | null
          message_content: string
          message_type: string
          name: string
          read_count: number
          scheduled_at: string | null
          send_interval_seconds: number | null
          sent_count: number
          started_at: string | null
          status: string
          target_filter: Json | null
          target_type: string
          total_contacts: number
          updated_at: string
          whatsapp_connection_id: string | null
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          delivered_count?: number
          description?: string | null
          failed_count?: number
          id?: string
          media_url?: string | null
          message_content: string
          message_type?: string
          name: string
          read_count?: number
          scheduled_at?: string | null
          send_interval_seconds?: number | null
          sent_count?: number
          started_at?: string | null
          status?: string
          target_filter?: Json | null
          target_type?: string
          total_contacts?: number
          updated_at?: string
          whatsapp_connection_id?: string | null
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          delivered_count?: number
          description?: string | null
          failed_count?: number
          id?: string
          media_url?: string | null
          message_content?: string
          message_type?: string
          name?: string
          read_count?: number
          scheduled_at?: string | null
          send_interval_seconds?: number | null
          sent_count?: number
          started_at?: string | null
          status?: string
          target_filter?: Json | null
          target_type?: string
          total_contacts?: number
          updated_at?: string
          whatsapp_connection_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campaigns_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaigns_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaigns_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaigns_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_agent"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaigns_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaigns_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      catalog_favorites: {
        Row: {
          created_at: string
          id: string
          primary_image_url: string | null
          product_id: string
          product_name: string
          product_sku: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          primary_image_url?: string | null
          product_id: string
          product_name: string
          product_sku?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          primary_image_url?: string | null
          product_id?: string
          product_name?: string
          product_sku?: string | null
          user_id?: string
        }
        Relationships: []
      }
      catalog_rate_limit_hits: {
        Row: {
          action: string
          hit_at: string
          id: number
          user_id: string
        }
        Insert: {
          action: string
          hit_at?: string
          id?: number
          user_id: string
        }
        Update: {
          action?: string
          hit_at?: string
          id?: number
          user_id?: string
        }
        Relationships: []
      }
      catalog_rate_limits: {
        Row: {
          action: string
          count: number
          user_id: string
          window_start: string
        }
        Insert: {
          action: string
          count: number
          user_id: string
          window_start?: string
        }
        Update: {
          action?: string
          count?: number
          user_id?: string
          window_start?: string
        }
        Relationships: []
      }
      catalog_send_events: {
        Row: {
          agent_id: string | null
          contact_id: string | null
          created_at: string
          id: string
          images_count: number | null
          message_ids: Json | null
          message_length: number | null
          product_id: string
          product_name: string
          product_sku: string | null
          status: string | null
          template: string | null
          variant_label: string | null
        }
        Insert: {
          agent_id?: string | null
          contact_id?: string | null
          created_at?: string
          id?: string
          images_count?: number | null
          message_ids?: Json | null
          message_length?: number | null
          product_id: string
          product_name: string
          product_sku?: string | null
          status?: string | null
          template?: string | null
          variant_label?: string | null
        }
        Update: {
          agent_id?: string | null
          contact_id?: string | null
          created_at?: string
          id?: string
          images_count?: number | null
          message_ids?: Json | null
          message_length?: number | null
          product_id?: string
          product_name?: string
          product_sku?: string | null
          status?: string | null
          template?: string | null
          variant_label?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "catalog_send_events_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "catalog_send_events_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "catalog_send_events_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      channel_connections: {
        Row: {
          channel_type: Database["public"]["Enums"]["channel_type"]
          config: Json | null
          created_at: string
          created_by: string | null
          credentials: Json | null
          external_account_id: string | null
          external_page_id: string | null
          id: string
          is_active: boolean | null
          name: string
          status: string
          updated_at: string
          webhook_url: string | null
          whatsapp_connection_id: string | null
        }
        Insert: {
          channel_type: Database["public"]["Enums"]["channel_type"]
          config?: Json | null
          created_at?: string
          created_by?: string | null
          credentials?: Json | null
          external_account_id?: string | null
          external_page_id?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          status?: string
          updated_at?: string
          webhook_url?: string | null
          whatsapp_connection_id?: string | null
        }
        Update: {
          channel_type?: Database["public"]["Enums"]["channel_type"]
          config?: Json | null
          created_at?: string
          created_by?: string | null
          credentials?: Json | null
          external_account_id?: string | null
          external_page_id?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          status?: string
          updated_at?: string
          webhook_url?: string | null
          whatsapp_connection_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "channel_connections_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "channel_connections_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "channel_connections_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "channel_connections_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_agent"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "channel_connections_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "channel_connections_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      channel_routing_rules: {
        Row: {
          channel_connection_id: string | null
          channel_type: Database["public"]["Enums"]["channel_type"]
          conditions: Json | null
          created_at: string
          id: string
          is_active: boolean | null
          priority: number | null
          queue_id: string | null
        }
        Insert: {
          channel_connection_id?: string | null
          channel_type: Database["public"]["Enums"]["channel_type"]
          conditions?: Json | null
          created_at?: string
          id?: string
          is_active?: boolean | null
          priority?: number | null
          queue_id?: string | null
        }
        Update: {
          channel_connection_id?: string | null
          channel_type?: Database["public"]["Enums"]["channel_type"]
          conditions?: Json | null
          created_at?: string
          id?: string
          is_active?: boolean | null
          priority?: number | null
          queue_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "channel_routing_rules_channel_connection_id_fkey"
            columns: ["channel_connection_id"]
            isOneToOne: false
            referencedRelation: "channel_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "channel_routing_rules_channel_connection_id_fkey"
            columns: ["channel_connection_id"]
            isOneToOne: false
            referencedRelation: "channel_connections_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "channel_routing_rules_queue_id_fkey"
            columns: ["queue_id"]
            isOneToOne: false
            referencedRelation: "queues"
            referencedColumns: ["id"]
          },
        ]
      }
      chatbot_executions: {
        Row: {
          completed_at: string | null
          contact_id: string
          created_at: string
          current_node_id: string | null
          error_message: string | null
          flow_id: string
          id: string
          resume_at: string | null
          started_at: string
          status: string
          steps: number
          variables: Json | null
          warnings: Json
          whatsapp_connection_id: string | null
        }
        Insert: {
          completed_at?: string | null
          contact_id: string
          created_at?: string
          current_node_id?: string | null
          error_message?: string | null
          flow_id: string
          id?: string
          resume_at?: string | null
          started_at?: string
          status?: string
          steps?: number
          variables?: Json | null
          warnings?: Json
          whatsapp_connection_id?: string | null
        }
        Update: {
          completed_at?: string | null
          contact_id?: string
          created_at?: string
          current_node_id?: string | null
          error_message?: string | null
          flow_id?: string
          id?: string
          resume_at?: string | null
          started_at?: string
          status?: string
          steps?: number
          variables?: Json | null
          warnings?: Json
          whatsapp_connection_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chatbot_executions_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chatbot_executions_flow_id_fkey"
            columns: ["flow_id"]
            isOneToOne: false
            referencedRelation: "chatbot_flows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chatbot_executions_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chatbot_executions_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_agent"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chatbot_executions_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chatbot_executions_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      chatbot_flows: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          edges: Json
          execution_count: number | null
          id: string
          is_active: boolean | null
          last_executed_at: string | null
          name: string
          nodes: Json
          trigger_type: string
          trigger_value: string | null
          updated_at: string
          variables: Json | null
          whatsapp_connection_id: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          edges?: Json
          execution_count?: number | null
          id?: string
          is_active?: boolean | null
          last_executed_at?: string | null
          name: string
          nodes?: Json
          trigger_type?: string
          trigger_value?: string | null
          updated_at?: string
          variables?: Json | null
          whatsapp_connection_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          edges?: Json
          execution_count?: number | null
          id?: string
          is_active?: boolean | null
          last_executed_at?: string | null
          name?: string
          nodes?: Json
          trigger_type?: string
          trigger_value?: string | null
          updated_at?: string
          variables?: Json | null
          whatsapp_connection_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chatbot_flows_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chatbot_flows_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chatbot_flows_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chatbot_flows_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_agent"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chatbot_flows_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chatbot_flows_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      city_whitelist: {
        Row: {
          city_key: string | null
          city_name: string
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
        }
        Insert: {
          city_key?: string | null
          city_name: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
        }
        Update: {
          city_key?: string | null
          city_name?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
        }
        Relationships: []
      }
      client_wallet_rules: {
        Row: {
          agent_id: string
          created_at: string
          id: string
          is_active: boolean | null
          name: string
          priority: number | null
          whatsapp_connection_id: string | null
        }
        Insert: {
          agent_id: string
          created_at?: string
          id?: string
          is_active?: boolean | null
          name: string
          priority?: number | null
          whatsapp_connection_id?: string | null
        }
        Update: {
          agent_id?: string
          created_at?: string
          id?: string
          is_active?: boolean | null
          name?: string
          priority?: number | null
          whatsapp_connection_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_wallet_rules_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_wallet_rules_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_wallet_rules_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_wallet_rules_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_agent"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_wallet_rules_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_wallet_rules_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      cliente_respondeu_endpoints: {
        Row: {
          ativo: boolean
          created_at: string
          id: string
          segredo_vault_nome: string
          sistema: string
          updated_at: string
          url: string
        }
        Insert: {
          ativo?: boolean
          created_at?: string
          id?: string
          segredo_vault_nome: string
          sistema: string
          updated_at?: string
          url: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          id?: string
          segredo_vault_nome?: string
          sistema?: string
          updated_at?: string
          url?: string
        }
        Relationships: []
      }
      cliente_respondeu_outbox: {
        Row: {
          canal: string
          created_at: string
          entregue_em: string | null
          esgotado_em: string | null
          gifts_orcamento_id: string | null
          id: string
          recebido_em: string
          singu_contato_id: string | null
          singu_empresa_id: string | null
          sistema: string
          status: string
          tentativas: number
          ultimo_erro: string | null
          ultimo_http_status: number | null
          zapp_conexao_id: string | null
          zapp_conversa_id: string
          zapp_mensagem_id: string
        }
        Insert: {
          canal: string
          created_at?: string
          entregue_em?: string | null
          esgotado_em?: string | null
          gifts_orcamento_id?: string | null
          id?: string
          recebido_em: string
          singu_contato_id?: string | null
          singu_empresa_id?: string | null
          sistema: string
          status?: string
          tentativas?: number
          ultimo_erro?: string | null
          ultimo_http_status?: number | null
          zapp_conexao_id?: string | null
          zapp_conversa_id: string
          zapp_mensagem_id: string
        }
        Update: {
          canal?: string
          created_at?: string
          entregue_em?: string | null
          esgotado_em?: string | null
          gifts_orcamento_id?: string | null
          id?: string
          recebido_em?: string
          singu_contato_id?: string | null
          singu_empresa_id?: string | null
          sistema?: string
          status?: string
          tentativas?: number
          ultimo_erro?: string | null
          ultimo_http_status?: number | null
          zapp_conexao_id?: string | null
          zapp_conversa_id?: string
          zapp_mensagem_id?: string
        }
        Relationships: []
      }
      connection_alert_preferences: {
        Row: {
          alert_on_degraded: boolean
          alert_on_disconnected: boolean
          created_at: string
          email_enabled: boolean
          id: string
          push_enabled: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          alert_on_degraded?: boolean
          alert_on_disconnected?: boolean
          created_at?: string
          email_enabled?: boolean
          id?: string
          push_enabled?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          alert_on_degraded?: boolean
          alert_on_disconnected?: boolean
          created_at?: string
          email_enabled?: boolean
          id?: string
          push_enabled?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      connection_health_logs: {
        Row: {
          checked_at: string
          connection_id: string
          error_message: string | null
          id: string
          instance_id: string
          response_time_ms: number | null
          status: string
        }
        Insert: {
          checked_at?: string
          connection_id: string
          error_message?: string | null
          id?: string
          instance_id: string
          response_time_ms?: number | null
          status?: string
        }
        Update: {
          checked_at?: string
          connection_id?: string
          error_message?: string | null
          id?: string
          instance_id?: string
          response_time_ms?: number | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "connection_health_logs_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "connection_health_logs_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_agent"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "connection_health_logs_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "connection_health_logs_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_block_audit: {
        Row: {
          blocked_at_from: string | null
          blocked_at_to: string | null
          contact_id: string
          id: string
          operation: string
          performed_at: string
          performed_by: string | null
          performed_by_db_role: string
          performed_by_profile: string | null
        }
        Insert: {
          blocked_at_from?: string | null
          blocked_at_to?: string | null
          contact_id: string
          id?: string
          operation: string
          performed_at?: string
          performed_by?: string | null
          performed_by_db_role?: string
          performed_by_profile?: string | null
        }
        Update: {
          blocked_at_from?: string | null
          blocked_at_to?: string | null
          contact_id?: string
          id?: string
          operation?: string
          performed_at?: string
          performed_by?: string | null
          performed_by_db_role?: string
          performed_by_profile?: string | null
        }
        Relationships: []
      }
      contact_consent_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          contact_id: string
          from_status: string | null
          id: string
          note: string | null
          source: string
          to_status: string
        }
        Insert: {
          changed_at?: string
          changed_by?: string | null
          contact_id: string
          from_status?: string | null
          id?: string
          note?: string | null
          source?: string
          to_status: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          contact_id?: string
          from_status?: string | null
          id?: string
          note?: string | null
          source?: string
          to_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "contact_consent_history_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_custom_fields: {
        Row: {
          contact_id: string
          created_at: string
          field_name: string
          field_type: string
          field_value: string | null
          id: string
          updated_at: string
        }
        Insert: {
          contact_id: string
          created_at?: string
          field_name: string
          field_type?: string
          field_value?: string | null
          id?: string
          updated_at?: string
        }
        Update: {
          contact_id?: string
          created_at?: string
          field_name?: string
          field_type?: string
          field_value?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contact_custom_fields_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_deletion_audit: {
        Row: {
          contact_id: string
          deleted_at_from: string | null
          deleted_at_to: string | null
          id: number
          operation: string
          performed_at: string
          performed_by: string | null
          performed_by_db_role: string
          performed_by_profile: string | null
        }
        Insert: {
          contact_id: string
          deleted_at_from?: string | null
          deleted_at_to?: string | null
          id?: never
          operation: string
          performed_at?: string
          performed_by?: string | null
          performed_by_db_role?: string
          performed_by_profile?: string | null
        }
        Update: {
          contact_id?: string
          deleted_at_from?: string | null
          deleted_at_to?: string | null
          id?: never
          operation?: string
          performed_at?: string
          performed_by?: string | null
          performed_by_db_role?: string
          performed_by_profile?: string | null
        }
        Relationships: []
      }
      contact_identity_map: {
        Row: {
          first_seen: string
          jid: string
          last_seen: string
          lid: string
          source: string | null
        }
        Insert: {
          first_seen?: string
          jid: string
          last_seen?: string
          lid: string
          source?: string | null
        }
        Update: {
          first_seen?: string
          jid?: string
          last_seen?: string
          lid?: string
          source?: string | null
        }
        Relationships: []
      }
      contact_notes: {
        Row: {
          author_id: string
          category: string
          contact_id: string
          content: string
          created_at: string
          deleted_at: string | null
          deleted_by: string | null
          due_date: string | null
          id: string
          is_done: boolean
          is_pinned: boolean
          promise_condition: string | null
          promise_owner_id: string | null
          promise_status: string
          updated_at: string
        }
        Insert: {
          author_id: string
          category?: string
          contact_id: string
          content: string
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          due_date?: string | null
          id?: string
          is_done?: boolean
          is_pinned?: boolean
          promise_condition?: string | null
          promise_owner_id?: string | null
          promise_status?: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          category?: string
          contact_id?: string
          content?: string
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          due_date?: string | null
          id?: string
          is_done?: boolean
          is_pinned?: boolean
          promise_condition?: string | null
          promise_owner_id?: string | null
          promise_status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contact_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_notes_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_notes_promise_owner_id_fkey"
            columns: ["promise_owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_notes_promise_owner_id_fkey"
            columns: ["promise_owner_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_protection_policy: {
        Row: {
          bloquear_copia: boolean
          bloquear_impressao: boolean
          created_at: string
          id: string
          limite_fichas_hora: number
          marca_dagua: boolean
          mascarar_contato: boolean
          scope_role: Database["public"]["Enums"]["app_role"] | null
          updated_at: string
        }
        Insert: {
          bloquear_copia?: boolean
          bloquear_impressao?: boolean
          created_at?: string
          id?: string
          limite_fichas_hora?: number
          marca_dagua?: boolean
          mascarar_contato?: boolean
          scope_role?: Database["public"]["Enums"]["app_role"] | null
          updated_at?: string
        }
        Update: {
          bloquear_copia?: boolean
          bloquear_impressao?: boolean
          created_at?: string
          id?: string
          limite_fichas_hora?: number
          marca_dagua?: boolean
          mascarar_contato?: boolean
          scope_role?: Database["public"]["Enums"]["app_role"] | null
          updated_at?: string
        }
        Relationships: []
      }
      contacts: {
        Row: {
          address: string | null
          address_number: string | null
          ai_priority: string | null
          ai_projection_analysis_id: string | null
          ai_projection_updated_at: string | null
          ai_sentiment: string | null
          anonymized_at: string | null
          assigned_to: string | null
          avatar_fetch_attempted_at: string | null
          avatar_url: string | null
          blocked_at: string | null
          blocked_by: string | null
          channel_connection_id: string | null
          channel_type: string | null
          city: string | null
          company: string | null
          consent_status: string | null
          contact_type: string | null
          conversation_status: string
          conversation_status_changed_at: string | null
          created_at: string
          deleted_at: string | null
          email: string | null
          group_category: string | null
          id: string
          is_lid_legacy: boolean
          job_title: string | null
          last_seen_at: string | null
          latitude: number | null
          lead_origin: string | null
          lead_score: number | null
          longitude: number | null
          name: string
          neighborhood: string | null
          nickname: string | null
          notes: string | null
          phone: string
          phone_search_digits: string | null
          postal_code: string | null
          presence_status: string | null
          presence_updated_at: string | null
          queue_id: string | null
          risk_score: number | null
          state: string | null
          surname: string | null
          tags: string[] | null
          updated_at: string
          whatsapp_connection_id: string | null
          zapp_ultimo_sinal_em: string | null
        }
        Insert: {
          address?: string | null
          address_number?: string | null
          ai_priority?: string | null
          ai_projection_analysis_id?: string | null
          ai_projection_updated_at?: string | null
          ai_sentiment?: string | null
          anonymized_at?: string | null
          assigned_to?: string | null
          avatar_fetch_attempted_at?: string | null
          avatar_url?: string | null
          blocked_at?: string | null
          blocked_by?: string | null
          channel_connection_id?: string | null
          channel_type?: string | null
          city?: string | null
          company?: string | null
          consent_status?: string | null
          contact_type?: string | null
          conversation_status?: string
          conversation_status_changed_at?: string | null
          created_at?: string
          deleted_at?: string | null
          email?: string | null
          group_category?: string | null
          id?: string
          is_lid_legacy?: boolean
          job_title?: string | null
          last_seen_at?: string | null
          latitude?: number | null
          lead_origin?: string | null
          lead_score?: number | null
          longitude?: number | null
          name: string
          neighborhood?: string | null
          nickname?: string | null
          notes?: string | null
          phone: string
          phone_search_digits?: string | null
          postal_code?: string | null
          presence_status?: string | null
          presence_updated_at?: string | null
          queue_id?: string | null
          risk_score?: number | null
          state?: string | null
          surname?: string | null
          tags?: string[] | null
          updated_at?: string
          whatsapp_connection_id?: string | null
          zapp_ultimo_sinal_em?: string | null
        }
        Update: {
          address?: string | null
          address_number?: string | null
          ai_priority?: string | null
          ai_projection_analysis_id?: string | null
          ai_projection_updated_at?: string | null
          ai_sentiment?: string | null
          anonymized_at?: string | null
          assigned_to?: string | null
          avatar_fetch_attempted_at?: string | null
          avatar_url?: string | null
          blocked_at?: string | null
          blocked_by?: string | null
          channel_connection_id?: string | null
          channel_type?: string | null
          city?: string | null
          company?: string | null
          consent_status?: string | null
          contact_type?: string | null
          conversation_status?: string
          conversation_status_changed_at?: string | null
          created_at?: string
          deleted_at?: string | null
          email?: string | null
          group_category?: string | null
          id?: string
          is_lid_legacy?: boolean
          job_title?: string | null
          last_seen_at?: string | null
          latitude?: number | null
          lead_origin?: string | null
          lead_score?: number | null
          longitude?: number | null
          name?: string
          neighborhood?: string | null
          nickname?: string | null
          notes?: string | null
          phone?: string
          phone_search_digits?: string | null
          postal_code?: string | null
          presence_status?: string | null
          presence_updated_at?: string | null
          queue_id?: string | null
          risk_score?: number | null
          state?: string | null
          surname?: string | null
          tags?: string[] | null
          updated_at?: string
          whatsapp_connection_id?: string | null
          zapp_ultimo_sinal_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contacts_ai_projection_analysis_id_fkey"
            columns: ["ai_projection_analysis_id"]
            isOneToOne: false
            referencedRelation: "conversation_analyses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contacts_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contacts_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contacts_channel_connection_id_fkey"
            columns: ["channel_connection_id"]
            isOneToOne: false
            referencedRelation: "channel_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contacts_channel_connection_id_fkey"
            columns: ["channel_connection_id"]
            isOneToOne: false
            referencedRelation: "channel_connections_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contacts_queue_id_fkey"
            columns: ["queue_id"]
            isOneToOne: false
            referencedRelation: "queues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contacts_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contacts_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_agent"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contacts_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contacts_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_analyses: {
        Row: {
          agent_performance: Json | null
          analysis_version: number
          analyzed_at: string
          analyzed_by: string | null
          churn_risk: string | null
          contact_id: string
          coverage: Json | null
          created_at: string
          customer_satisfaction: number | null
          department: string | null
          id: string
          key_points: string[] | null
          message_count: number | null
          model: string | null
          next_steps: string[] | null
          period_days: number | null
          relationship_type: string | null
          request_key: string | null
          sales_opportunity: string | null
          sentiment: string | null
          sentiment_score: number | null
          status: string
          summary: string
          topics: string[] | null
          urgency: string | null
        }
        Insert: {
          agent_performance?: Json | null
          analysis_version?: number
          analyzed_at?: string
          analyzed_by?: string | null
          churn_risk?: string | null
          contact_id: string
          coverage?: Json | null
          created_at?: string
          customer_satisfaction?: number | null
          department?: string | null
          id?: string
          key_points?: string[] | null
          message_count?: number | null
          model?: string | null
          next_steps?: string[] | null
          period_days?: number | null
          relationship_type?: string | null
          request_key?: string | null
          sales_opportunity?: string | null
          sentiment?: string | null
          sentiment_score?: number | null
          status?: string
          summary: string
          topics?: string[] | null
          urgency?: string | null
        }
        Update: {
          agent_performance?: Json | null
          analysis_version?: number
          analyzed_at?: string
          analyzed_by?: string | null
          churn_risk?: string | null
          contact_id?: string
          coverage?: Json | null
          created_at?: string
          customer_satisfaction?: number | null
          department?: string | null
          id?: string
          key_points?: string[] | null
          message_count?: number | null
          model?: string | null
          next_steps?: string[] | null
          period_days?: number | null
          relationship_type?: string | null
          request_key?: string | null
          sales_opportunity?: string | null
          sentiment?: string | null
          sentiment_score?: number | null
          status?: string
          summary?: string
          topics?: string[] | null
          urgency?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conversation_analyses_analyzed_by_fkey"
            columns: ["analyzed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_analyses_analyzed_by_fkey"
            columns: ["analyzed_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_analyses_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_closures: {
        Row: {
          classification: string | null
          client_request_id: string | null
          close_reason: string
          closed_by: string | null
          contact_id: string
          created_at: string
          id: string
          notes: string | null
          outcome: string | null
        }
        Insert: {
          classification?: string | null
          client_request_id?: string | null
          close_reason: string
          closed_by?: string | null
          contact_id: string
          created_at?: string
          id?: string
          notes?: string | null
          outcome?: string | null
        }
        Update: {
          classification?: string | null
          client_request_id?: string | null
          close_reason?: string
          closed_by?: string | null
          contact_id?: string
          created_at?: string
          id?: string
          notes?: string | null
          outcome?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conversation_closures_closed_by_fkey"
            columns: ["closed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_closures_closed_by_fkey"
            columns: ["closed_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_closures_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_events: {
        Row: {
          closure_id: string | null
          contact_id: string
          created_at: string
          event_type: string
          from_agent_id: string | null
          from_queue_id: string | null
          id: string
          metadata: Json | null
          performed_by: string | null
          to_agent_id: string | null
          to_queue_id: string | null
        }
        Insert: {
          closure_id?: string | null
          contact_id: string
          created_at?: string
          event_type: string
          from_agent_id?: string | null
          from_queue_id?: string | null
          id?: string
          metadata?: Json | null
          performed_by?: string | null
          to_agent_id?: string | null
          to_queue_id?: string | null
        }
        Update: {
          closure_id?: string | null
          contact_id?: string
          created_at?: string
          event_type?: string
          from_agent_id?: string | null
          from_queue_id?: string | null
          id?: string
          metadata?: Json | null
          performed_by?: string | null
          to_agent_id?: string | null
          to_queue_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conversation_events_closure_id_fkey"
            columns: ["closure_id"]
            isOneToOne: false
            referencedRelation: "conversation_closures"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_events_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_events_from_agent_id_fkey"
            columns: ["from_agent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_events_from_agent_id_fkey"
            columns: ["from_agent_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_events_from_queue_id_fkey"
            columns: ["from_queue_id"]
            isOneToOne: false
            referencedRelation: "queues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_events_performed_by_fkey"
            columns: ["performed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_events_performed_by_fkey"
            columns: ["performed_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_events_to_agent_id_fkey"
            columns: ["to_agent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_events_to_agent_id_fkey"
            columns: ["to_agent_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_events_to_queue_id_fkey"
            columns: ["to_queue_id"]
            isOneToOne: false
            referencedRelation: "queues"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_memory: {
        Row: {
          commercial_summary: string | null
          contact_id: string
          created_at: string
          cumulative_summary: string | null
          facts: Json | null
          id: string
          objections_handled: Json | null
          pending_items: Json | null
          promises_made: Json | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          commercial_summary?: string | null
          contact_id: string
          created_at?: string
          cumulative_summary?: string | null
          facts?: Json | null
          id?: string
          objections_handled?: Json | null
          pending_items?: Json | null
          promises_made?: Json | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          commercial_summary?: string | null
          contact_id?: string
          created_at?: string
          cumulative_summary?: string | null
          facts?: Json | null
          id?: string
          objections_handled?: Json | null
          pending_items?: Json | null
          promises_made?: Json | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conversation_memory_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: true
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_memory_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_memory_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_ownership: {
        Row: {
          contact_id: string
          held_until: string
          owner_kind: string
          owner_user_id: string | null
          updated_at: string
          whatsapp_connection_id: string
        }
        Insert: {
          contact_id: string
          held_until: string
          owner_kind: string
          owner_user_id?: string | null
          updated_at?: string
          whatsapp_connection_id: string
        }
        Update: {
          contact_id?: string
          held_until?: string
          owner_kind?: string
          owner_user_id?: string | null
          updated_at?: string
          whatsapp_connection_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_ownership_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_ownership_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_ownership_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_sla: {
        Row: {
          contact_id: string | null
          created_at: string
          first_message_at: string
          first_response_at: string | null
          first_response_breached: boolean | null
          id: string
          resolution_breached: boolean | null
          resolved_at: string | null
          sla_configuration_id: string | null
          updated_at: string
        }
        Insert: {
          contact_id?: string | null
          created_at?: string
          first_message_at?: string
          first_response_at?: string | null
          first_response_breached?: boolean | null
          id?: string
          resolution_breached?: boolean | null
          resolved_at?: string | null
          sla_configuration_id?: string | null
          updated_at?: string
        }
        Update: {
          contact_id?: string | null
          created_at?: string
          first_message_at?: string
          first_response_at?: string | null
          first_response_breached?: boolean | null
          id?: string
          resolution_breached?: boolean | null
          resolved_at?: string | null
          sla_configuration_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_sla_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_sla_sla_configuration_id_fkey"
            columns: ["sla_configuration_id"]
            isOneToOne: false
            referencedRelation: "sla_configurations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_snoozes: {
        Row: {
          contact_id: string
          created_at: string
          id: string
          reason: string | null
          snooze_until: string
          snoozed_by: string
        }
        Insert: {
          contact_id: string
          created_at?: string
          id?: string
          reason?: string | null
          snooze_until: string
          snoozed_by: string
        }
        Update: {
          contact_id?: string
          created_at?: string
          id?: string
          reason?: string | null
          snooze_until?: string
          snoozed_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_snoozes_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_snoozes_snoozed_by_fkey"
            columns: ["snoozed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_snoozes_snoozed_by_fkey"
            columns: ["snoozed_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_tasks: {
        Row: {
          assigned_to: string | null
          client_task_id: string | null
          completed_at: string | null
          contact_id: string | null
          created_at: string
          created_by: string
          description: string | null
          due_date: string | null
          id: string
          message_id: string | null
          migrated_from_reminder_id: string | null
          notified_at: string | null
          position: number
          priority: string
          remind_at: string | null
          started_at: string | null
          status: string
          status_changed_at: string
          title: string
          updated_at: string
          waiting_reason: string | null
        }
        Insert: {
          assigned_to?: string | null
          client_task_id?: string | null
          completed_at?: string | null
          contact_id?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          due_date?: string | null
          id?: string
          message_id?: string | null
          migrated_from_reminder_id?: string | null
          notified_at?: string | null
          position?: number
          priority?: string
          remind_at?: string | null
          started_at?: string | null
          status?: string
          status_changed_at?: string
          title: string
          updated_at?: string
          waiting_reason?: string | null
        }
        Update: {
          assigned_to?: string | null
          client_task_id?: string | null
          completed_at?: string | null
          contact_id?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          due_date?: string | null
          id?: string
          message_id?: string | null
          migrated_from_reminder_id?: string | null
          notified_at?: string | null
          position?: number
          priority?: string
          remind_at?: string | null
          started_at?: string | null
          status?: string
          status_changed_at?: string
          title?: string
          updated_at?: string
          waiting_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conversation_tasks_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_tasks_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_tasks_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_tasks_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_tasks_migrated_from_reminder_id_fkey"
            columns: ["migrated_from_reminder_id"]
            isOneToOne: false
            referencedRelation: "reminders"
            referencedColumns: ["id"]
          },
        ]
      }
      copilot_conversation_scores: {
        Row: {
          conversation_id: string
          score: number
          scored_by: string
          updated_at: string
        }
        Insert: {
          conversation_id: string
          score: number
          scored_by: string
          updated_at?: string
        }
        Update: {
          conversation_id?: string
          score?: number
          scored_by?: string
          updated_at?: string
        }
        Relationships: []
      }
      copilot_feedback: {
        Row: {
          contact_id: string
          conversation_id: string
          created_at: string
          created_by: string | null
          edit_level: string | null
          feedback_type: string
          id: string
          rating: string | null
          reason: string | null
          sent_text: string | null
          suggestion_id: string | null
          suggestion_text: string | null
        }
        Insert: {
          contact_id: string
          conversation_id: string
          created_at?: string
          created_by?: string | null
          edit_level?: string | null
          feedback_type: string
          id?: string
          rating?: string | null
          reason?: string | null
          sent_text?: string | null
          suggestion_id?: string | null
          suggestion_text?: string | null
        }
        Update: {
          contact_id?: string
          conversation_id?: string
          created_at?: string
          created_by?: string | null
          edit_level?: string | null
          feedback_type?: string
          id?: string
          rating?: string | null
          reason?: string | null
          sent_text?: string | null
          suggestion_id?: string | null
          suggestion_text?: string | null
        }
        Relationships: []
      }
      copilot_help_requests: {
        Row: {
          contact_id: string
          conversation_id: string
          created_at: string
          id: string
          resolved_at: string | null
          resolved_by: string | null
          seller_id: string
        }
        Insert: {
          contact_id: string
          conversation_id: string
          created_at?: string
          id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          seller_id: string
        }
        Update: {
          contact_id?: string
          conversation_id?: string
          created_at?: string
          id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          seller_id?: string
        }
        Relationships: []
      }
      copilot_insights: {
        Row: {
          content: string
          created_at: string
          data: Json | null
          dismissed_at: string | null
          id: string
          insight_type: string
          latency_ms: number | null
          model_version: string | null
          profile_id: string
          session_id: string
          shown_at: string | null
          source: string
          state_version: number
          tier: number
          used_at: string | null
        }
        Insert: {
          content: string
          created_at?: string
          data?: Json | null
          dismissed_at?: string | null
          id?: string
          insight_type: string
          latency_ms?: number | null
          model_version?: string | null
          profile_id: string
          session_id: string
          shown_at?: string | null
          source?: string
          state_version?: number
          tier?: number
          used_at?: string | null
        }
        Update: {
          content?: string
          created_at?: string
          data?: Json | null
          dismissed_at?: string | null
          id?: string
          insight_type?: string
          latency_ms?: number | null
          model_version?: string | null
          profile_id?: string
          session_id?: string
          shown_at?: string | null
          source?: string
          state_version?: number
          tier?: number
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "copilot_insights_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "copilot_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      copilot_learning_moments: {
        Row: {
          conversation_id: string
          created_at: string
          id: string
          message_id: string
          notes: string | null
          tag: string
          tagged_by: string
        }
        Insert: {
          conversation_id: string
          created_at?: string
          id?: string
          message_id: string
          notes?: string | null
          tag: string
          tagged_by: string
        }
        Update: {
          conversation_id?: string
          created_at?: string
          id?: string
          message_id?: string
          notes?: string | null
          tag?: string
          tagged_by?: string
        }
        Relationships: []
      }
      copilot_objection_catalog: {
        Row: {
          conversation_id: string
          created_at: string
          id: string
          objection_type: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          submitted_by: string
          treatment_text: string
        }
        Insert: {
          conversation_id: string
          created_at?: string
          id?: string
          objection_type: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_by: string
          treatment_text: string
        }
        Update: {
          conversation_id?: string
          created_at?: string
          id?: string
          objection_type?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_by?: string
          treatment_text?: string
        }
        Relationships: []
      }
      copilot_outcomes: {
        Row: {
          contact_id: string
          conversation_id: string
          created_at: string
          deal_value: number | null
          id: string
          outcome: string
          segment: string | null
          seller_id: string
        }
        Insert: {
          contact_id: string
          conversation_id: string
          created_at?: string
          deal_value?: number | null
          id?: string
          outcome: string
          segment?: string | null
          seller_id: string
        }
        Update: {
          contact_id?: string
          conversation_id?: string
          created_at?: string
          deal_value?: number | null
          id?: string
          outcome?: string
          segment?: string | null
          seller_id?: string
        }
        Relationships: []
      }
      copilot_retention_aggregates: {
        Row: {
          agg_date: string
          avg_temperature: number | null
          brinde_complete: number
          created_at: string
          id: string
          insights_gen: number
          profile_id: string
          sessions_opened: number
          ticks_processed: number
          updated_at: string
        }
        Insert: {
          agg_date: string
          avg_temperature?: number | null
          brinde_complete?: number
          created_at?: string
          id?: string
          insights_gen?: number
          profile_id: string
          sessions_opened?: number
          ticks_processed?: number
          updated_at?: string
        }
        Update: {
          agg_date?: string
          avg_temperature?: number | null
          brinde_complete?: number
          created_at?: string
          id?: string
          insights_gen?: number
          profile_id?: string
          sessions_opened?: number
          ticks_processed?: number
          updated_at?: string
        }
        Relationships: []
      }
      copilot_seller_settings: {
        Row: {
          opted_in: boolean
          seller_id: string
          updated_at: string
        }
        Insert: {
          opted_in?: boolean
          seller_id: string
          updated_at?: string
        }
        Update: {
          opted_in?: boolean
          seller_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      copilot_sessions: {
        Row: {
          brinde_budget: string | null
          brinde_deadline: string | null
          brinde_delivery: string | null
          brinde_evidence: Json
          brinde_intention: string | null
          brinde_meter: number
          brinde_quantity: number | null
          brinde_responsible: string | null
          brinde_state: Json
          closed_at: string | null
          comm_style: string | null
          contact_id: string
          conversation_id: string
          created_at: string
          decision_role: string | null
          id: string
          intent: string | null
          last_contact_message_at: string | null
          last_processed_message_at: string | null
          last_tick_at: string | null
          occasion: string | null
          profile_id: string
          sale_stage: string
          sentiment: string | null
          stakeholders: Json
          started_at: string
          state_version: number
          temperature: number
          updated_at: string
        }
        Insert: {
          brinde_budget?: string | null
          brinde_deadline?: string | null
          brinde_delivery?: string | null
          brinde_evidence?: Json
          brinde_intention?: string | null
          brinde_meter?: number
          brinde_quantity?: number | null
          brinde_responsible?: string | null
          brinde_state?: Json
          closed_at?: string | null
          comm_style?: string | null
          contact_id: string
          conversation_id: string
          created_at?: string
          decision_role?: string | null
          id?: string
          intent?: string | null
          last_contact_message_at?: string | null
          last_processed_message_at?: string | null
          last_tick_at?: string | null
          occasion?: string | null
          profile_id: string
          sale_stage?: string
          sentiment?: string | null
          stakeholders?: Json
          started_at?: string
          state_version?: number
          temperature?: number
          updated_at?: string
        }
        Update: {
          brinde_budget?: string | null
          brinde_deadline?: string | null
          brinde_delivery?: string | null
          brinde_evidence?: Json
          brinde_intention?: string | null
          brinde_meter?: number
          brinde_quantity?: number | null
          brinde_responsible?: string | null
          brinde_state?: Json
          closed_at?: string | null
          comm_style?: string | null
          contact_id?: string
          conversation_id?: string
          created_at?: string
          decision_role?: string | null
          id?: string
          intent?: string | null
          last_contact_message_at?: string | null
          last_processed_message_at?: string | null
          last_tick_at?: string | null
          occasion?: string | null
          profile_id?: string
          sale_stage?: string
          sentiment?: string | null
          stakeholders?: Json
          started_at?: string
          state_version?: number
          temperature?: number
          updated_at?: string
        }
        Relationships: []
      }
      copilot_usage: {
        Row: {
          conversation_id: string
          created_at: string
          endpoint: string
          estimated_cost_usd: number
          id: string
          seller_id: string
          tokens: number
        }
        Insert: {
          conversation_id: string
          created_at?: string
          endpoint: string
          estimated_cost_usd: number
          id?: string
          seller_id: string
          tokens: number
        }
        Update: {
          conversation_id?: string
          created_at?: string
          endpoint?: string
          estimated_cost_usd?: number
          id?: string
          seller_id?: string
          tokens?: number
        }
        Relationships: []
      }
      crisis_room_alerts: {
        Row: {
          acknowledged_at: string | null
          acknowledged_by: string | null
          created_at: string
          id: string
          is_active: boolean | null
          message: string
          metric_name: string
          metric_value: number | null
          severity: string
          threshold: number | null
        }
        Insert: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          created_at?: string
          id?: string
          is_active?: boolean | null
          message: string
          metric_name: string
          metric_value?: number | null
          severity?: string
          threshold?: number | null
        }
        Update: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          created_at?: string
          id?: string
          is_active?: boolean | null
          message?: string
          metric_name?: string
          metric_value?: number | null
          severity?: string
          threshold?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "crisis_room_alerts_acknowledged_by_fkey"
            columns: ["acknowledged_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crisis_room_alerts_acknowledged_by_fkey"
            columns: ["acknowledged_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_contact_links: {
        Row: {
          external_company_id: string | null
          external_contact_id: string
          id: string
          link_source: string
          linked_at: string
          linked_by: string | null
          normalized_phone: string | null
          verified_at: string | null
          zapp_contact_id: string
        }
        Insert: {
          external_company_id?: string | null
          external_contact_id: string
          id?: string
          link_source?: string
          linked_at?: string
          linked_by?: string | null
          normalized_phone?: string | null
          verified_at?: string | null
          zapp_contact_id: string
        }
        Update: {
          external_company_id?: string | null
          external_contact_id?: string
          id?: string
          link_source?: string
          linked_at?: string
          linked_by?: string | null
          normalized_phone?: string | null
          verified_at?: string | null
          zapp_contact_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_contact_links_linked_by_fkey"
            columns: ["linked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_contact_links_linked_by_fkey"
            columns: ["linked_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_contact_links_zapp_contact_id_fkey"
            columns: ["zapp_contact_id"]
            isOneToOne: true
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_sync_outbox: {
        Row: {
          attempt_count: number
          available_at: string
          cadastro_waits: number
          closure_id: string | null
          completed_at: string | null
          contact_id: string | null
          created_at: string
          external_company_id: string | null
          external_contact_id: string | null
          external_interaction_id: string | null
          id: string
          idempotency_key: string
          last_error_code: string | null
          lease_token: string | null
          locked_at: string | null
          locked_by: string | null
          max_attempts: number
          normalized_phone: string | null
          payload: Json
          status: string
          updated_at: string
        }
        Insert: {
          attempt_count?: number
          available_at?: string
          cadastro_waits?: number
          closure_id?: string | null
          completed_at?: string | null
          contact_id?: string | null
          created_at?: string
          external_company_id?: string | null
          external_contact_id?: string | null
          external_interaction_id?: string | null
          id?: string
          idempotency_key: string
          last_error_code?: string | null
          lease_token?: string | null
          locked_at?: string | null
          locked_by?: string | null
          max_attempts?: number
          normalized_phone?: string | null
          payload?: Json
          status?: string
          updated_at?: string
        }
        Update: {
          attempt_count?: number
          available_at?: string
          cadastro_waits?: number
          closure_id?: string | null
          completed_at?: string | null
          contact_id?: string | null
          created_at?: string
          external_company_id?: string | null
          external_contact_id?: string | null
          external_interaction_id?: string | null
          id?: string
          idempotency_key?: string
          last_error_code?: string | null
          lease_token?: string | null
          locked_at?: string | null
          locked_by?: string | null
          max_attempts?: number
          normalized_phone?: string | null
          payload?: Json
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_sync_outbox_closure_id_fkey"
            columns: ["closure_id"]
            isOneToOne: true
            referencedRelation: "conversation_closures"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_sync_outbox_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      csat_auto_config: {
        Row: {
          created_at: string | null
          delay_minutes: number | null
          id: string
          is_enabled: boolean | null
          message_template: string | null
          updated_at: string | null
          updated_by: string | null
          whatsapp_connection_id: string | null
        }
        Insert: {
          created_at?: string | null
          delay_minutes?: number | null
          id?: string
          is_enabled?: boolean | null
          message_template?: string | null
          updated_at?: string | null
          updated_by?: string | null
          whatsapp_connection_id?: string | null
        }
        Update: {
          created_at?: string | null
          delay_minutes?: number | null
          id?: string
          is_enabled?: boolean | null
          message_template?: string | null
          updated_at?: string | null
          updated_by?: string | null
          whatsapp_connection_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "csat_auto_config_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csat_auto_config_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csat_auto_config_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csat_auto_config_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_agent"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csat_auto_config_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csat_auto_config_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      csat_surveys: {
        Row: {
          agent_id: string | null
          contact_id: string
          conversation_id: string | null
          conversation_resolved_at: string | null
          created_at: string
          feedback: string | null
          id: string
          message_text: string | null
          rating: number | null
          responded_at: string | null
          send_at: string
          status: string
        }
        Insert: {
          agent_id?: string | null
          contact_id: string
          conversation_id?: string | null
          conversation_resolved_at?: string | null
          created_at?: string
          feedback?: string | null
          id?: string
          message_text?: string | null
          rating?: number | null
          responded_at?: string | null
          send_at?: string
          status?: string
        }
        Update: {
          agent_id?: string | null
          contact_id?: string
          conversation_id?: string | null
          conversation_resolved_at?: string | null
          created_at?: string
          feedback?: string | null
          id?: string
          message_text?: string | null
          rating?: number | null
          responded_at?: string | null
          send_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "csat_surveys_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csat_surveys_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "csat_surveys_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_emojis: {
        Row: {
          archived_at: string | null
          archived_by: string | null
          category: string | null
          created_at: string | null
          id: string
          image_url: string
          is_favorite: boolean | null
          name: string
          updated_at: string | null
          uploaded_by: string | null
          use_count: number | null
        }
        Insert: {
          archived_at?: string | null
          archived_by?: string | null
          category?: string | null
          created_at?: string | null
          id?: string
          image_url: string
          is_favorite?: boolean | null
          name: string
          updated_at?: string | null
          uploaded_by?: string | null
          use_count?: number | null
        }
        Update: {
          archived_at?: string | null
          archived_by?: string | null
          category?: string | null
          created_at?: string | null
          id?: string
          image_url?: string
          is_favorite?: boolean | null
          name?: string
          updated_at?: string | null
          uploaded_by?: string | null
          use_count?: number | null
        }
        Relationships: []
      }
      deal_activities: {
        Row: {
          activity_type: string
          created_at: string | null
          deal_id: string
          description: string | null
          id: string
          performed_by: string | null
        }
        Insert: {
          activity_type: string
          created_at?: string | null
          deal_id: string
          description?: string | null
          id?: string
          performed_by?: string | null
        }
        Update: {
          activity_type?: string
          created_at?: string | null
          deal_id?: string
          description?: string | null
          id?: string
          performed_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "deal_activities_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "sales_deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deal_activities_performed_by_fkey"
            columns: ["performed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deal_activities_performed_by_fkey"
            columns: ["performed_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      department_audit_logs: {
        Row: {
          action: string
          created_at: string
          department_id: string
          details: Json
          id: string
          profile_id: string | null
          profile_name: string | null
        }
        Insert: {
          action: string
          created_at?: string
          department_id: string
          details?: Json
          id?: string
          profile_id?: string | null
          profile_name?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          department_id?: string
          details?: Json
          id?: string
          profile_id?: string | null
          profile_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "department_audit_logs_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "department_audit_logs_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "department_audit_logs_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      department_invitations: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          department_id: string
          email: string
          expires_at: string
          id: string
          max_uses: number
          role: string
          status: string
          use_count: number
          used_at: string | null
          used_by: string | null
        }
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          department_id: string
          email?: string
          expires_at: string
          id?: string
          max_uses?: number
          role?: string
          status?: string
          use_count?: number
          used_at?: string | null
          used_by?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          department_id?: string
          email?: string
          expires_at?: string
          id?: string
          max_uses?: number
          role?: string
          status?: string
          use_count?: number
          used_at?: string | null
          used_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "department_invitations_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "department_invitations_used_by_fkey"
            columns: ["used_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "department_invitations_used_by_fkey"
            columns: ["used_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      department_invites: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          department_id: string
          expires_at: string
          id: string
        }
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          department_id: string
          expires_at: string
          id?: string
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          department_id?: string
          expires_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "department_invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "department_invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "department_invites_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
        ]
      }
      departments: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          updated_at: string
          whatsapp_api_key_vault_id: string | null
          whatsapp_instance_id: string | null
          whatsapp_mode: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
          whatsapp_api_key_vault_id?: string | null
          whatsapp_instance_id?: string | null
          whatsapp_mode?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
          whatsapp_api_key_vault_id?: string | null
          whatsapp_instance_id?: string | null
          whatsapp_mode?: string
        }
        Relationships: []
      }
      edge_rate_limits: {
        Row: {
          hits: number
          key: string
          updated_at: string
          window_start: string
        }
        Insert: {
          hits?: number
          key: string
          updated_at?: string
          window_start?: string
        }
        Update: {
          hits?: number
          key?: string
          updated_at?: string
          window_start?: string
        }
        Relationships: []
      }
      email_attachments: {
        Row: {
          created_at: string
          email_message_id: string
          filename: string | null
          gmail_attachment_id: string
          id: string
          mime_type: string | null
          size_bytes: number | null
        }
        Insert: {
          created_at?: string
          email_message_id: string
          filename?: string | null
          gmail_attachment_id: string
          id?: string
          mime_type?: string | null
          size_bytes?: number | null
        }
        Update: {
          created_at?: string
          email_message_id?: string
          filename?: string | null
          gmail_attachment_id?: string
          id?: string
          mime_type?: string | null
          size_bytes?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "email_attachments_email_message_id_fkey"
            columns: ["email_message_id"]
            isOneToOne: false
            referencedRelation: "email_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      email_labels: {
        Row: {
          color: string | null
          created_at: string
          gmail_account_id: string
          gmail_label_id: string
          id: string
          label_type: string
          message_count: number
          name: string
          unread_count: number
        }
        Insert: {
          color?: string | null
          created_at?: string
          gmail_account_id: string
          gmail_label_id: string
          id?: string
          label_type?: string
          message_count?: number
          name: string
          unread_count?: number
        }
        Update: {
          color?: string | null
          created_at?: string
          gmail_account_id?: string
          gmail_label_id?: string
          id?: string
          label_type?: string
          message_count?: number
          name?: string
          unread_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "email_labels_gmail_account_id_fkey"
            columns: ["gmail_account_id"]
            isOneToOne: false
            referencedRelation: "gmail_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_labels_gmail_account_id_fkey"
            columns: ["gmail_account_id"]
            isOneToOne: false
            referencedRelation: "gmail_accounts_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      email_messages: {
        Row: {
          bcc_addresses: string[]
          body_html: string
          body_text: string
          cc_addresses: string[]
          created_at: string
          direction: string
          from_address: string
          from_name: string | null
          gmail_account_id: string
          gmail_message_id: string
          has_attachments: boolean
          id: string
          in_reply_to: string | null
          internal_date: string
          is_read: boolean
          is_starred: boolean
          label_ids: string[]
          message_id_header: string | null
          references_header: string | null
          reply_to_address: string | null
          snippet: string
          subject: string
          thread_id: string
          to_addresses: string[]
        }
        Insert: {
          bcc_addresses?: string[]
          body_html?: string
          body_text?: string
          cc_addresses?: string[]
          created_at?: string
          direction?: string
          from_address?: string
          from_name?: string | null
          gmail_account_id: string
          gmail_message_id: string
          has_attachments?: boolean
          id?: string
          in_reply_to?: string | null
          internal_date?: string
          is_read?: boolean
          is_starred?: boolean
          label_ids?: string[]
          message_id_header?: string | null
          references_header?: string | null
          reply_to_address?: string | null
          snippet?: string
          subject?: string
          thread_id: string
          to_addresses?: string[]
        }
        Update: {
          bcc_addresses?: string[]
          body_html?: string
          body_text?: string
          cc_addresses?: string[]
          created_at?: string
          direction?: string
          from_address?: string
          from_name?: string | null
          gmail_account_id?: string
          gmail_message_id?: string
          has_attachments?: boolean
          id?: string
          in_reply_to?: string | null
          internal_date?: string
          is_read?: boolean
          is_starred?: boolean
          label_ids?: string[]
          message_id_header?: string | null
          references_header?: string | null
          reply_to_address?: string | null
          snippet?: string
          subject?: string
          thread_id?: string
          to_addresses?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "email_messages_gmail_account_id_fkey"
            columns: ["gmail_account_id"]
            isOneToOne: false
            referencedRelation: "gmail_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_messages_gmail_account_id_fkey"
            columns: ["gmail_account_id"]
            isOneToOne: false
            referencedRelation: "gmail_accounts_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "email_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      email_signatures: {
        Row: {
          created_at: string
          html: string
          id: string
          is_default: boolean
          name: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          html?: string
          id?: string
          is_default?: boolean
          name: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          html?: string
          id?: string
          is_default?: boolean
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      email_threads: {
        Row: {
          assigned_to: string | null
          contact_id: string | null
          created_at: string
          gmail_account_id: string
          gmail_thread_id: string
          id: string
          is_important: boolean
          is_starred: boolean
          is_unread: boolean
          label_ids: string[]
          last_from_address: string | null
          last_from_name: string | null
          last_message_at: string
          message_count: number
          priority: string
          snippet: string
          status: string
          subject: string
          tags: string[]
          updated_at: string
        }
        Insert: {
          assigned_to?: string | null
          contact_id?: string | null
          created_at?: string
          gmail_account_id: string
          gmail_thread_id: string
          id?: string
          is_important?: boolean
          is_starred?: boolean
          is_unread?: boolean
          label_ids?: string[]
          last_from_address?: string | null
          last_from_name?: string | null
          last_message_at?: string
          message_count?: number
          priority?: string
          snippet?: string
          status?: string
          subject?: string
          tags?: string[]
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          contact_id?: string | null
          created_at?: string
          gmail_account_id?: string
          gmail_thread_id?: string
          id?: string
          is_important?: boolean
          is_starred?: boolean
          is_unread?: boolean
          label_ids?: string[]
          last_from_address?: string | null
          last_from_name?: string | null
          last_message_at?: string
          message_count?: number
          priority?: string
          snippet?: string
          status?: string
          subject?: string
          tags?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_threads_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_threads_gmail_account_id_fkey"
            columns: ["gmail_account_id"]
            isOneToOne: false
            referencedRelation: "gmail_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_threads_gmail_account_id_fkey"
            columns: ["gmail_account_id"]
            isOneToOne: false
            referencedRelation: "gmail_accounts_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      entity_versions: {
        Row: {
          change_summary: string | null
          changed_by: string | null
          created_at: string
          data: Json
          entity_id: string
          entity_type: string
          id: string
          version_number: number
        }
        Insert: {
          change_summary?: string | null
          changed_by?: string | null
          created_at?: string
          data?: Json
          entity_id: string
          entity_type: string
          id?: string
          version_number: number
        }
        Update: {
          change_summary?: string | null
          changed_by?: string | null
          created_at?: string
          data?: Json
          entity_id?: string
          entity_type?: string
          id?: string
          version_number?: number
        }
        Relationships: []
      }
      evento_destinos: {
        Row: {
          ativo: boolean
          criado_em: string
          max_tentativas: number
          nome: string
          nome_chave: string
          segredo_env: string
          tipos: string[]
          url: string | null
        }
        Insert: {
          ativo?: boolean
          criado_em?: string
          max_tentativas?: number
          nome: string
          nome_chave?: string
          segredo_env: string
          tipos?: string[]
          url?: string | null
        }
        Update: {
          ativo?: boolean
          criado_em?: string
          max_tentativas?: number
          nome?: string
          nome_chave?: string
          segredo_env?: string
          tipos?: string[]
          url?: string | null
        }
        Relationships: []
      }
      evento_inbox: {
        Row: {
          dados: Json
          evento_id: string
          ids: Json
          ocorrido_em: string | null
          origem: string | null
          processado_em: string | null
          recebido_em: string
          tipo: string
        }
        Insert: {
          dados?: Json
          evento_id: string
          ids?: Json
          ocorrido_em?: string | null
          origem?: string | null
          processado_em?: string | null
          recebido_em?: string
          tipo: string
        }
        Update: {
          dados?: Json
          evento_id?: string
          ids?: Json
          ocorrido_em?: string | null
          origem?: string | null
          processado_em?: string | null
          recebido_em?: string
          tipo?: string
        }
        Relationships: []
      }
      evento_publicacao_falha: {
        Row: {
          chave_negocio: string | null
          criado_em: string
          dados: Json | null
          evento_id: string | null
          id: number
          ids: Json | null
          motivo: string
          origem: string | null
          republicado_em: string | null
          tipo: string
          versao: number | null
        }
        Insert: {
          chave_negocio?: string | null
          criado_em?: string
          dados?: Json | null
          evento_id?: string | null
          id?: number
          ids?: Json | null
          motivo: string
          origem?: string | null
          republicado_em?: string | null
          tipo: string
          versao?: number | null
        }
        Update: {
          chave_negocio?: string | null
          criado_em?: string
          dados?: Json | null
          evento_id?: string | null
          id?: number
          ids?: Json | null
          motivo?: string
          origem?: string | null
          republicado_em?: string | null
          tipo?: string
          versao?: number | null
        }
        Relationships: []
      }
      external_channel_routing: {
        Row: {
          audience: string
          created_at: string
          enabled: boolean
          id: string
          instance_id: string
          project: string
          updated_at: string
        }
        Insert: {
          audience: string
          created_at?: string
          enabled?: boolean
          id?: string
          instance_id: string
          project: string
          updated_at?: string
        }
        Update: {
          audience?: string
          created_at?: string
          enabled?: boolean
          id?: string
          instance_id?: string
          project?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "external_channel_routing_project_fk"
            columns: ["project"]
            isOneToOne: false
            referencedRelation: "external_projects"
            referencedColumns: ["slug"]
          },
        ]
      }
      external_collaborators: {
        Row: {
          active: boolean
          created_at: string
          email: string
          full_name: string | null
          id: string
          instance_id: string | null
          phone_e164: string | null
          project: string
          updated_at: string
          wa_jid: string | null
        }
        Insert: {
          active?: boolean
          created_at?: string
          email: string
          full_name?: string | null
          id?: string
          instance_id?: string | null
          phone_e164?: string | null
          project: string
          updated_at?: string
          wa_jid?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          instance_id?: string | null
          phone_e164?: string | null
          project?: string
          updated_at?: string
          wa_jid?: string | null
        }
        Relationships: []
      }
      external_groups: {
        Row: {
          active: boolean
          created_at: string
          display_name: string
          group_key: string
          id: string
          instance_id: string | null
          project: string
          updated_at: string
          wa_jid: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          display_name: string
          group_key: string
          id?: string
          instance_id?: string | null
          project: string
          updated_at?: string
          wa_jid: string
        }
        Update: {
          active?: boolean
          created_at?: string
          display_name?: string
          group_key?: string
          id?: string
          instance_id?: string | null
          project?: string
          updated_at?: string
          wa_jid?: string
        }
        Relationships: [
          {
            foreignKeyName: "external_groups_project_fk"
            columns: ["project"]
            isOneToOne: false
            referencedRelation: "external_projects"
            referencedColumns: ["slug"]
          },
        ]
      }
      external_message_log: {
        Row: {
          audience: string
          channel: string
          completed_at: string | null
          created_at: string
          error_code: string | null
          id: string
          instance_id: string | null
          metadata: Json | null
          project: string
          provider_message_id: string | null
          recipient_ref: string
          request_id: string
          status: string
        }
        Insert: {
          audience: string
          channel?: string
          completed_at?: string | null
          created_at?: string
          error_code?: string | null
          id?: string
          instance_id?: string | null
          metadata?: Json | null
          project: string
          provider_message_id?: string | null
          recipient_ref: string
          request_id: string
          status: string
        }
        Update: {
          audience?: string
          channel?: string
          completed_at?: string | null
          created_at?: string
          error_code?: string | null
          id?: string
          instance_id?: string | null
          metadata?: Json | null
          project?: string
          provider_message_id?: string | null
          recipient_ref?: string
          request_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "external_message_log_project_fk"
            columns: ["project"]
            isOneToOne: false
            referencedRelation: "external_projects"
            referencedColumns: ["slug"]
          },
        ]
      }
      external_project_keys: {
        Row: {
          active: boolean
          api_key_hash: string
          created_at: string
          note: string | null
          project: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          api_key_hash: string
          created_at?: string
          note?: string | null
          project: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          api_key_hash?: string
          created_at?: string
          note?: string | null
          project?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "external_project_keys_project_fkey"
            columns: ["project"]
            isOneToOne: true
            referencedRelation: "external_projects"
            referencedColumns: ["slug"]
          },
        ]
      }
      external_projects: {
        Row: {
          ativo: boolean
          created_at: string
          nome: string
          slug: string
          updated_at: string
        }
        Insert: {
          ativo?: boolean
          created_at?: string
          nome: string
          slug: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          nome?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      favorite_contacts: {
        Row: {
          contact_id: string
          created_at: string
          id: string
          user_id: string
        }
        Insert: {
          contact_id: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          contact_id?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favorite_contacts_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      feature_flags: {
        Row: {
          allowed_roles: string[]
          allowed_user_ids: string[]
          blocked_user_ids: string[]
          description: string | null
          enabled: boolean
          expires_at: string | null
          key: string
          metadata: Json
          rollout_percentage: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          allowed_roles?: string[]
          allowed_user_ids?: string[]
          blocked_user_ids?: string[]
          description?: string | null
          enabled?: boolean
          expires_at?: string | null
          key: string
          metadata?: Json
          rollout_percentage?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          allowed_roles?: string[]
          allowed_user_ids?: string[]
          blocked_user_ids?: string[]
          description?: string | null
          enabled?: boolean
          expires_at?: string | null
          key?: string
          metadata?: Json
          rollout_percentage?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      followup_executions: {
        Row: {
          completed_at: string | null
          contact_id: string
          created_at: string | null
          current_step: number | null
          id: string
          next_step_at: string | null
          sequence_id: string
          started_at: string | null
          status: string
        }
        Insert: {
          completed_at?: string | null
          contact_id: string
          created_at?: string | null
          current_step?: number | null
          id?: string
          next_step_at?: string | null
          sequence_id: string
          started_at?: string | null
          status?: string
        }
        Update: {
          completed_at?: string | null
          contact_id?: string
          created_at?: string | null
          current_step?: number | null
          id?: string
          next_step_at?: string | null
          sequence_id?: string
          started_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "followup_executions_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_executions_sequence_id_fkey"
            columns: ["sequence_id"]
            isOneToOne: false
            referencedRelation: "followup_sequences"
            referencedColumns: ["id"]
          },
        ]
      }
      followup_sequences: {
        Row: {
          created_at: string | null
          created_by: string | null
          id: string
          is_active: boolean | null
          name: string
          trigger_event: string
          updated_at: string | null
          whatsapp_connection_id: string | null
        }
        Insert: {
          created_at?: string | null
          created_by?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          trigger_event?: string
          updated_at?: string | null
          whatsapp_connection_id?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          trigger_event?: string
          updated_at?: string | null
          whatsapp_connection_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "followup_sequences_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_sequences_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_sequences_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_sequences_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_agent"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_sequences_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_sequences_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      followup_steps: {
        Row: {
          created_at: string | null
          delay_hours: number
          id: string
          is_active: boolean | null
          message_template: string
          message_type: string
          sequence_id: string
          step_order: number
        }
        Insert: {
          created_at?: string | null
          delay_hours?: number
          id?: string
          is_active?: boolean | null
          message_template: string
          message_type?: string
          sequence_id: string
          step_order?: number
        }
        Update: {
          created_at?: string | null
          delay_hours?: number
          id?: string
          is_active?: boolean | null
          message_template?: string
          message_type?: string
          sequence_id?: string
          step_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "followup_steps_sequence_id_fkey"
            columns: ["sequence_id"]
            isOneToOne: false
            referencedRelation: "followup_sequences"
            referencedColumns: ["id"]
          },
        ]
      }
      geo_blocking_settings: {
        Row: {
          city_whitelist_enabled: boolean
          created_at: string
          id: string
          mode: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          city_whitelist_enabled?: boolean
          created_at?: string
          id?: string
          mode?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          city_whitelist_enabled?: boolean
          created_at?: string
          id?: string
          mode?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      global_settings: {
        Row: {
          created_at: string
          description: string | null
          id: string
          key: string
          updated_at: string
          updated_by: string | null
          value: string | null
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          key: string
          updated_at?: string
          updated_by?: string | null
          value?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: string | null
        }
        Relationships: []
      }
      gmail_accounts: {
        Row: {
          access_token_encrypted: string | null
          created_at: string
          email_address: string
          error_count: number
          history_id: string | null
          id: string
          is_active: boolean
          last_error: string | null
          last_sync_at: string | null
          next_attempt_at: string | null
          refresh_token_encrypted: string | null
          sync_status: string
          token_expires_at: string | null
          updated_at: string
          user_id: string
          watch_expiration: string | null
        }
        Insert: {
          access_token_encrypted?: string | null
          created_at?: string
          email_address: string
          error_count?: number
          history_id?: string | null
          id?: string
          is_active?: boolean
          last_error?: string | null
          last_sync_at?: string | null
          next_attempt_at?: string | null
          refresh_token_encrypted?: string | null
          sync_status?: string
          token_expires_at?: string | null
          updated_at?: string
          user_id: string
          watch_expiration?: string | null
        }
        Update: {
          access_token_encrypted?: string | null
          created_at?: string
          email_address?: string
          error_count?: number
          history_id?: string | null
          id?: string
          is_active?: boolean
          last_error?: string | null
          last_sync_at?: string | null
          next_attempt_at?: string | null
          refresh_token_encrypted?: string | null
          sync_status?: string
          token_expires_at?: string | null
          updated_at?: string
          user_id?: string
          watch_expiration?: string | null
        }
        Relationships: []
      }
      gmail_oauth_states: {
        Row: {
          consumed_at: string | null
          created_at: string
          expires_at: string
          id: string
          state: string
          user_id: string
        }
        Insert: {
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          state: string
          user_id: string
        }
        Update: {
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          state?: string
          user_id?: string
        }
        Relationships: []
      }
      goals_configuration_history: {
        Row: {
          changed_by: string | null
          daily_target: number
          goal_configuration_id: string
          goal_type: string
          id: string
          is_active: boolean
          monthly_target: number
          profile_id: string | null
          queue_id: string | null
          valid_from: string
          valid_to: string | null
          weekly_target: number
        }
        Insert: {
          changed_by?: string | null
          daily_target: number
          goal_configuration_id: string
          goal_type: string
          id?: string
          is_active: boolean
          monthly_target: number
          profile_id?: string | null
          queue_id?: string | null
          valid_from?: string
          valid_to?: string | null
          weekly_target: number
        }
        Update: {
          changed_by?: string | null
          daily_target?: number
          goal_configuration_id?: string
          goal_type?: string
          id?: string
          is_active?: boolean
          monthly_target?: number
          profile_id?: string | null
          queue_id?: string | null
          valid_from?: string
          valid_to?: string | null
          weekly_target?: number
        }
        Relationships: [
          {
            foreignKeyName: "goals_configuration_history_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goals_configuration_history_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goals_configuration_history_goal_configuration_id_fkey"
            columns: ["goal_configuration_id"]
            isOneToOne: false
            referencedRelation: "goals_configurations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goals_configuration_history_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goals_configuration_history_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goals_configuration_history_queue_id_fkey"
            columns: ["queue_id"]
            isOneToOne: false
            referencedRelation: "queues"
            referencedColumns: ["id"]
          },
        ]
      }
      goals_configurations: {
        Row: {
          created_at: string
          daily_target: number
          goal_type: string
          id: string
          is_active: boolean | null
          monthly_target: number
          profile_id: string | null
          queue_id: string | null
          updated_at: string
          weekly_target: number
        }
        Insert: {
          created_at?: string
          daily_target?: number
          goal_type: string
          id?: string
          is_active?: boolean | null
          monthly_target?: number
          profile_id?: string | null
          queue_id?: string | null
          updated_at?: string
          weekly_target?: number
        }
        Update: {
          created_at?: string
          daily_target?: number
          goal_type?: string
          id?: string
          is_active?: boolean | null
          monthly_target?: number
          profile_id?: string | null
          queue_id?: string | null
          updated_at?: string
          weekly_target?: number
        }
        Relationships: [
          {
            foreignKeyName: "goals_configurations_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goals_configurations_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goals_configurations_queue_id_fkey"
            columns: ["queue_id"]
            isOneToOne: false
            referencedRelation: "queues"
            referencedColumns: ["id"]
          },
        ]
      }
      instance_pauses: {
        Row: {
          auto: boolean
          created_at: string
          id: string
          instance: string
          investigated_at: string | null
          investigated_by: string | null
          investigation_notes: string | null
          paused_by: string | null
          paused_until: string
          reason: string
          resumed_at: string | null
          resumed_by: string | null
        }
        Insert: {
          auto?: boolean
          created_at?: string
          id?: string
          instance: string
          investigated_at?: string | null
          investigated_by?: string | null
          investigation_notes?: string | null
          paused_by?: string | null
          paused_until: string
          reason: string
          resumed_at?: string | null
          resumed_by?: string | null
        }
        Update: {
          auto?: boolean
          created_at?: string
          id?: string
          instance?: string
          investigated_at?: string | null
          investigated_by?: string | null
          investigation_notes?: string | null
          paused_by?: string | null
          paused_until?: string
          reason?: string
          resumed_at?: string | null
          resumed_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "instance_pauses_investigated_by_fkey"
            columns: ["investigated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "instance_pauses_investigated_by_fkey"
            columns: ["investigated_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "instance_pauses_paused_by_fkey"
            columns: ["paused_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "instance_pauses_paused_by_fkey"
            columns: ["paused_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "instance_pauses_resumed_by_fkey"
            columns: ["resumed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "instance_pauses_resumed_by_fkey"
            columns: ["resumed_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      ip_whitelist: {
        Row: {
          added_by: string | null
          created_at: string
          description: string | null
          id: string
          ip_address: string
        }
        Insert: {
          added_by?: string | null
          created_at?: string
          description?: string | null
          id?: string
          ip_address: string
        }
        Update: {
          added_by?: string | null
          created_at?: string
          description?: string | null
          id?: string
          ip_address?: string
        }
        Relationships: []
      }
      knowledge_base_articles: {
        Row: {
          category: string | null
          chunk_count: number
          content: string
          content_sha256: string | null
          created_at: string | null
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          embedding_status: string | null
          id: string
          is_published: boolean | null
          search_vector: unknown
          source_origin: string | null
          tags: string[] | null
          title: string
          updated_at: string | null
        }
        Insert: {
          category?: string | null
          chunk_count?: number
          content: string
          content_sha256?: string | null
          created_at?: string | null
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          embedding_status?: string | null
          id?: string
          is_published?: boolean | null
          search_vector?: unknown
          source_origin?: string | null
          tags?: string[] | null
          title: string
          updated_at?: string | null
        }
        Update: {
          category?: string | null
          chunk_count?: number
          content?: string
          content_sha256?: string | null
          created_at?: string | null
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          embedding_status?: string | null
          id?: string
          is_published?: boolean | null
          search_vector?: unknown
          source_origin?: string | null
          tags?: string[] | null
          title?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_base_articles_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "knowledge_base_articles_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_base_chunks: {
        Row: {
          article_id: string
          char_end: number
          char_start: number
          chunk_index: number
          content: string
          created_at: string
          id: string
        }
        Insert: {
          article_id: string
          char_end: number
          char_start: number
          chunk_index: number
          content: string
          created_at?: string
          id?: string
        }
        Update: {
          article_id?: string
          char_end?: number
          char_start?: number
          chunk_index?: number
          content?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_base_chunks_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "knowledge_base_articles"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_base_files: {
        Row: {
          article_id: string | null
          created_at: string | null
          deleted_at: string | null
          deleted_by: string | null
          extracted_text: string | null
          file_name: string
          file_size: number | null
          file_type: string | null
          file_url: string
          id: string
          processing_status: string | null
        }
        Insert: {
          article_id?: string | null
          created_at?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          extracted_text?: string | null
          file_name: string
          file_size?: number | null
          file_type?: string | null
          file_url: string
          id?: string
          processing_status?: string | null
        }
        Update: {
          article_id?: string | null
          created_at?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          extracted_text?: string | null
          file_name?: string
          file_size?: number | null
          file_type?: string | null
          file_url?: string
          id?: string
          processing_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_base_files_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "knowledge_base_articles"
            referencedColumns: ["id"]
          },
        ]
      }
      link_preview_cache: {
        Row: {
          created_at: string
          expires_at: string
          preview: Json | null
          updated_at: string
          url: string
          url_hash: string
        }
        Insert: {
          created_at?: string
          expires_at: string
          preview?: Json | null
          updated_at?: string
          url: string
          url_hash: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          preview?: Json | null
          updated_at?: string
          url?: string
          url_hash?: string
        }
        Relationships: []
      }
      link_preview_cache_metrics: {
        Row: {
          deleted_count: number
          duration_ms: number
          id: string
          ran_at: string
          remaining_count: number
          table_size_bytes: number
        }
        Insert: {
          deleted_count?: number
          duration_ms?: number
          id?: string
          ran_at?: string
          remaining_count?: number
          table_size_bytes?: number
        }
        Update: {
          deleted_count?: number
          duration_ms?: number
          id?: string
          ran_at?: string
          remaining_count?: number
          table_size_bytes?: number
        }
        Relationships: []
      }
      login_attempts: {
        Row: {
          attempt_count: number
          created_at: string
          email: string
          id: string
          ip_address: string | null
          last_attempt_at: string
          locked_until: string | null
          updated_at: string
          user_agent: string | null
        }
        Insert: {
          attempt_count?: number
          created_at?: string
          email: string
          id?: string
          ip_address?: string | null
          last_attempt_at?: string
          locked_until?: string | null
          updated_at?: string
          user_agent?: string | null
        }
        Update: {
          attempt_count?: number
          created_at?: string
          email?: string
          id?: string
          ip_address?: string | null
          last_attempt_at?: string
          locked_until?: string | null
          updated_at?: string
          user_agent?: string | null
        }
        Relationships: []
      }
      message_attempts: {
        Row: {
          attempt_no: number
          created_at: string
          duration_ms: number | null
          error_code: string | null
          error_message: string | null
          id: string
          message_id: string
          outcome: string
          provider_response: Json | null
          provider_status: number | null
        }
        Insert: {
          attempt_no: number
          created_at?: string
          duration_ms?: number | null
          error_code?: string | null
          error_message?: string | null
          id?: string
          message_id: string
          outcome: string
          provider_response?: Json | null
          provider_status?: number | null
        }
        Update: {
          attempt_no?: number
          created_at?: string
          duration_ms?: number | null
          error_code?: string | null
          error_message?: string | null
          id?: string
          message_id?: string
          outcome?: string
          provider_response?: Json | null
          provider_status?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "message_attempts_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      message_favorites: {
        Row: {
          created_at: string
          message_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          message_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_favorites_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      message_pins: {
        Row: {
          contact_id: string
          id: string
          message_id: string
          pinned_at: string
          pinned_by: string
        }
        Insert: {
          contact_id: string
          id?: string
          message_id: string
          pinned_at?: string
          pinned_by: string
        }
        Update: {
          contact_id?: string
          id?: string
          message_id?: string
          pinned_at?: string
          pinned_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_pins_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_pins_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      message_reactions: {
        Row: {
          contact_id: string | null
          created_at: string
          emoji: string
          id: string
          message_id: string
          user_id: string | null
        }
        Insert: {
          contact_id?: string | null
          created_at?: string
          emoji: string
          id?: string
          message_id: string
          user_id?: string | null
        }
        Update: {
          contact_id?: string | null
          created_at?: string
          emoji?: string
          id?: string
          message_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "message_reactions_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      message_reports: {
        Row: {
          created_at: string
          id: string
          message_id: string
          note: string | null
          reason: string
          reporter_id: string
          resolved_at: string | null
          resolved_by: string | null
          status: string
        }
        Insert: {
          created_at?: string
          id?: string
          message_id: string
          note?: string | null
          reason: string
          reporter_id: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          message_id?: string
          note?: string | null
          reason?: string
          reporter_id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_reports_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      message_templates: {
        Row: {
          category: string | null
          content: string
          created_at: string
          id: string
          is_global: boolean | null
          shortcut: string | null
          title: string
          updated_at: string
          use_count: number | null
          user_id: string
        }
        Insert: {
          category?: string | null
          content: string
          created_at?: string
          id?: string
          is_global?: boolean | null
          shortcut?: string | null
          title: string
          updated_at?: string
          use_count?: number | null
          user_id: string
        }
        Update: {
          category?: string | null
          content?: string
          created_at?: string
          id?: string
          is_global?: boolean | null
          shortcut?: string | null
          title?: string
          updated_at?: string
          use_count?: number | null
          user_id?: string
        }
        Relationships: []
      }
      messages: {
        Row: {
          agent_id: string | null
          anonymized_at: string | null
          audio_meme_id: string | null
          caption: string | null
          channel_connection_id: string | null
          channel_type: string | null
          client_message_id: string | null
          contact_id: string | null
          content: string
          created_at: string
          delivery_attempt_count: number
          delivery_claim_expires_at: string | null
          delivery_claim_token: string | null
          delivery_claimed_at: string | null
          delivery_claimed_by: string | null
          delivery_last_claim_token: string | null
          delivery_post_started_at: string | null
          external_id: string | null
          id: string
          is_deleted: boolean | null
          is_edited: boolean
          is_read: boolean | null
          link_preview: Json | null
          manually_resolved_at: string | null
          media_filename: string | null
          media_meta: Json | null
          media_mimetype: string | null
          media_size: number | null
          media_type: string | null
          media_url: string | null
          message_type: string
          ptt: boolean | null
          reply_to_id: string | null
          sender: string
          sender_display_name: string | null
          sender_participant_jid: string | null
          status: string | null
          status_updated_at: string | null
          transcribed_at: string | null
          transcription: string | null
          transcription_status: string | null
          updated_at: string
          whatsapp_connection_id: string | null
          whatsapp_group_id: string | null
        }
        Insert: {
          agent_id?: string | null
          anonymized_at?: string | null
          audio_meme_id?: string | null
          caption?: string | null
          channel_connection_id?: string | null
          channel_type?: string | null
          client_message_id?: string | null
          contact_id?: string | null
          content: string
          created_at?: string
          delivery_attempt_count?: number
          delivery_claim_expires_at?: string | null
          delivery_claim_token?: string | null
          delivery_claimed_at?: string | null
          delivery_claimed_by?: string | null
          delivery_last_claim_token?: string | null
          delivery_post_started_at?: string | null
          external_id?: string | null
          id?: string
          is_deleted?: boolean | null
          is_edited?: boolean
          is_read?: boolean | null
          link_preview?: Json | null
          manually_resolved_at?: string | null
          media_filename?: string | null
          media_meta?: Json | null
          media_mimetype?: string | null
          media_size?: number | null
          media_type?: string | null
          media_url?: string | null
          message_type?: string
          ptt?: boolean | null
          reply_to_id?: string | null
          sender: string
          sender_display_name?: string | null
          sender_participant_jid?: string | null
          status?: string | null
          status_updated_at?: string | null
          transcribed_at?: string | null
          transcription?: string | null
          transcription_status?: string | null
          updated_at?: string
          whatsapp_connection_id?: string | null
          whatsapp_group_id?: string | null
        }
        Update: {
          agent_id?: string | null
          anonymized_at?: string | null
          audio_meme_id?: string | null
          caption?: string | null
          channel_connection_id?: string | null
          channel_type?: string | null
          client_message_id?: string | null
          contact_id?: string | null
          content?: string
          created_at?: string
          delivery_attempt_count?: number
          delivery_claim_expires_at?: string | null
          delivery_claim_token?: string | null
          delivery_claimed_at?: string | null
          delivery_claimed_by?: string | null
          delivery_last_claim_token?: string | null
          delivery_post_started_at?: string | null
          external_id?: string | null
          id?: string
          is_deleted?: boolean | null
          is_edited?: boolean
          is_read?: boolean | null
          link_preview?: Json | null
          manually_resolved_at?: string | null
          media_filename?: string | null
          media_meta?: Json | null
          media_mimetype?: string | null
          media_size?: number | null
          media_type?: string | null
          media_url?: string | null
          message_type?: string
          ptt?: boolean | null
          reply_to_id?: string | null
          sender?: string
          sender_display_name?: string | null
          sender_participant_jid?: string | null
          status?: string | null
          status_updated_at?: string | null
          transcribed_at?: string | null
          transcription?: string | null
          transcription_status?: string | null
          updated_at?: string
          whatsapp_connection_id?: string | null
          whatsapp_group_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_audio_meme_id_fkey"
            columns: ["audio_meme_id"]
            isOneToOne: false
            referencedRelation: "audio_memes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_channel_connection_id_fkey"
            columns: ["channel_connection_id"]
            isOneToOne: false
            referencedRelation: "channel_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_channel_connection_id_fkey"
            columns: ["channel_connection_id"]
            isOneToOne: false
            referencedRelation: "channel_connections_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_reply_to_id_fkey"
            columns: ["reply_to_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_agent"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_whatsapp_group_id_fkey"
            columns: ["whatsapp_group_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      meta_capi_events: {
        Row: {
          action_source: string | null
          contact_id: string | null
          created_at: string | null
          custom_data: Json | null
          event_name: string
          event_source_url: string | null
          event_time: string | null
          id: string
          meta_response: Json | null
          pixel_id: string | null
          sent_to_meta: boolean | null
        }
        Insert: {
          action_source?: string | null
          contact_id?: string | null
          created_at?: string | null
          custom_data?: Json | null
          event_name: string
          event_source_url?: string | null
          event_time?: string | null
          id?: string
          meta_response?: Json | null
          pixel_id?: string | null
          sent_to_meta?: boolean | null
        }
        Update: {
          action_source?: string | null
          contact_id?: string | null
          created_at?: string | null
          custom_data?: Json | null
          event_name?: string
          event_source_url?: string | null
          event_time?: string | null
          id?: string
          meta_response?: Json | null
          pixel_id?: string | null
          sent_to_meta?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "meta_capi_events_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      mfa_backup_codes: {
        Row: {
          code_hash: string
          created_at: string
          id: string
          revoked_at: string | null
          used_at: string | null
          user_id: string
        }
        Insert: {
          code_hash: string
          created_at?: string
          id?: string
          revoked_at?: string | null
          used_at?: string | null
          user_id: string
        }
        Update: {
          code_hash?: string
          created_at?: string
          id?: string
          revoked_at?: string | null
          used_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      mfa_sessions: {
        Row: {
          created_at: string
          expires_at: string
          factor_id: string
          id: string
          user_id: string
          verified_at: string | null
        }
        Insert: {
          created_at?: string
          expires_at?: string
          factor_id: string
          id?: string
          user_id: string
          verified_at?: string | null
        }
        Update: {
          created_at?: string
          expires_at?: string
          factor_id?: string
          id?: string
          user_id?: string
          verified_at?: string | null
        }
        Relationships: []
      }
      multiplix_audience_members: {
        Row: {
          added_reason: string | null
          audience_id: string
          created_at: string
          id: string
          singu_company_id: string | null
          singu_contact_id: string | null
        }
        Insert: {
          added_reason?: string | null
          audience_id: string
          created_at?: string
          id?: string
          singu_company_id?: string | null
          singu_contact_id?: string | null
        }
        Update: {
          added_reason?: string | null
          audience_id?: string
          created_at?: string
          id?: string
          singu_company_id?: string | null
          singu_contact_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "multiplix_audience_members_audience_id_fkey"
            columns: ["audience_id"]
            isOneToOne: false
            referencedRelation: "multiplix_audiences"
            referencedColumns: ["id"]
          },
        ]
      }
      multiplix_audiences: {
        Row: {
          cached_count: number | null
          created_at: string
          definition: Json
          id: string
          kind: string
          last_used_at: string | null
          name: string
          owner_id: string | null
          shared_with_roles: string[]
          updated_at: string
        }
        Insert: {
          cached_count?: number | null
          created_at?: string
          definition?: Json
          id?: string
          kind: string
          last_used_at?: string | null
          name: string
          owner_id?: string | null
          shared_with_roles?: string[]
          updated_at?: string
        }
        Update: {
          cached_count?: number | null
          created_at?: string
          definition?: Json
          id?: string
          kind?: string
          last_used_at?: string | null
          name?: string
          owner_id?: string | null
          shared_with_roles?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      multiplix_blocks: {
        Row: {
          asset_id: string | null
          block_order: number
          block_type: Database["public"]["Enums"]["multiplix_block_type"]
          content: Json
          content_hash: string | null
          content_version: number
          created_at: string
          dispatch_id: string
          id: string
          media_caption: string | null
          media_url: string | null
          personalization_mode: string | null
          template_text: string | null
          updated_at: string
          voice_id: string | null
          voice_script: string | null
        }
        Insert: {
          asset_id?: string | null
          block_order?: number
          block_type: Database["public"]["Enums"]["multiplix_block_type"]
          content?: Json
          content_hash?: string | null
          content_version?: number
          created_at?: string
          dispatch_id: string
          id?: string
          media_caption?: string | null
          media_url?: string | null
          personalization_mode?: string | null
          template_text?: string | null
          updated_at?: string
          voice_id?: string | null
          voice_script?: string | null
        }
        Update: {
          asset_id?: string | null
          block_order?: number
          block_type?: Database["public"]["Enums"]["multiplix_block_type"]
          content?: Json
          content_hash?: string | null
          content_version?: number
          created_at?: string
          dispatch_id?: string
          id?: string
          media_caption?: string | null
          media_url?: string | null
          personalization_mode?: string | null
          template_text?: string | null
          updated_at?: string
          voice_id?: string | null
          voice_script?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "multiplix_blocks_dispatch_id_fkey"
            columns: ["dispatch_id"]
            isOneToOne: false
            referencedRelation: "multiplix_dispatches"
            referencedColumns: ["id"]
          },
        ]
      }
      multiplix_delivery_items: {
        Row: {
          attempt_count: number
          block_id: string
          created_at: string
          delivered_at: string | null
          dispatch_id: string
          dispatch_version: number
          error_class: string | null
          error_message: string | null
          external_id: string | null
          id: string
          idempotency_key: string | null
          lease_token: string | null
          lease_until: string | null
          next_attempt_at: string | null
          personalized_message: string | null
          provider_dispatch_started_at: string | null
          read_at: string | null
          recipient_id: string
          replied_at: string | null
          reply_attribution: string | null
          sent_at: string | null
          status: Database["public"]["Enums"]["multiplix_item_status"]
          updated_at: string
          voice_asset_id: string | null
          worker_id: string | null
        }
        Insert: {
          attempt_count?: number
          block_id: string
          created_at?: string
          delivered_at?: string | null
          dispatch_id: string
          dispatch_version: number
          error_class?: string | null
          error_message?: string | null
          external_id?: string | null
          id?: string
          idempotency_key?: string | null
          lease_token?: string | null
          lease_until?: string | null
          next_attempt_at?: string | null
          personalized_message?: string | null
          provider_dispatch_started_at?: string | null
          read_at?: string | null
          recipient_id: string
          replied_at?: string | null
          reply_attribution?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["multiplix_item_status"]
          updated_at?: string
          voice_asset_id?: string | null
          worker_id?: string | null
        }
        Update: {
          attempt_count?: number
          block_id?: string
          created_at?: string
          delivered_at?: string | null
          dispatch_id?: string
          dispatch_version?: number
          error_class?: string | null
          error_message?: string | null
          external_id?: string | null
          id?: string
          idempotency_key?: string | null
          lease_token?: string | null
          lease_until?: string | null
          next_attempt_at?: string | null
          personalized_message?: string | null
          provider_dispatch_started_at?: string | null
          read_at?: string | null
          recipient_id?: string
          replied_at?: string | null
          reply_attribution?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["multiplix_item_status"]
          updated_at?: string
          voice_asset_id?: string | null
          worker_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "multiplix_delivery_items_block_id_fkey"
            columns: ["block_id"]
            isOneToOne: false
            referencedRelation: "multiplix_blocks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "multiplix_delivery_items_dispatch_id_fkey"
            columns: ["dispatch_id"]
            isOneToOne: false
            referencedRelation: "multiplix_dispatches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "multiplix_delivery_items_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "multiplix_recipients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "multiplix_delivery_items_voice_asset_id_fkey"
            columns: ["voice_asset_id"]
            isOneToOne: false
            referencedRelation: "multiplix_voice_assets"
            referencedColumns: ["id"]
          },
        ]
      }
      multiplix_dispatches: {
        Row: {
          audience_filters: Json
          audience_version: number
          business_hours_only: boolean
          client_request_id: string | null
          completed_at: string | null
          created_at: string
          created_by: string
          delivered_count: number
          dispatch_version: number
          failed_count: number
          id: string
          media_type: string | null
          media_url: string | null
          message_template: string
          name: string
          origin: string | null
          outcome_unknown_count: number
          pause_reason: string | null
          paused_at: string | null
          schedule_timezone: string
          scheduled_at: string | null
          send_interval_max: number
          send_interval_min: number
          send_window_end: string | null
          send_window_start: string | null
          sent_count: number
          speed_profile: string
          started_at: string | null
          status: Database["public"]["Enums"]["multiplix_dispatch_status"]
          total_recipients: number
          typing_delay_max: number
          typing_delay_min: number
          updated_at: string
          whatsapp_connection_id: string | null
        }
        Insert: {
          audience_filters?: Json
          audience_version?: number
          business_hours_only?: boolean
          client_request_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by: string
          delivered_count?: number
          dispatch_version?: number
          failed_count?: number
          id?: string
          media_type?: string | null
          media_url?: string | null
          message_template: string
          name: string
          origin?: string | null
          outcome_unknown_count?: number
          pause_reason?: string | null
          paused_at?: string | null
          schedule_timezone?: string
          scheduled_at?: string | null
          send_interval_max?: number
          send_interval_min?: number
          send_window_end?: string | null
          send_window_start?: string | null
          sent_count?: number
          speed_profile?: string
          started_at?: string | null
          status?: Database["public"]["Enums"]["multiplix_dispatch_status"]
          total_recipients?: number
          typing_delay_max?: number
          typing_delay_min?: number
          updated_at?: string
          whatsapp_connection_id?: string | null
        }
        Update: {
          audience_filters?: Json
          audience_version?: number
          business_hours_only?: boolean
          client_request_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string
          delivered_count?: number
          dispatch_version?: number
          failed_count?: number
          id?: string
          media_type?: string | null
          media_url?: string | null
          message_template?: string
          name?: string
          origin?: string | null
          outcome_unknown_count?: number
          pause_reason?: string | null
          paused_at?: string | null
          schedule_timezone?: string
          scheduled_at?: string | null
          send_interval_max?: number
          send_interval_min?: number
          send_window_end?: string | null
          send_window_start?: string | null
          sent_count?: number
          speed_profile?: string
          started_at?: string | null
          status?: Database["public"]["Enums"]["multiplix_dispatch_status"]
          total_recipients?: number
          typing_delay_max?: number
          typing_delay_min?: number
          updated_at?: string
          whatsapp_connection_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "multiplix_dispatches_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "multiplix_dispatches_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_agent"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "multiplix_dispatches_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "multiplix_dispatches_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      multiplix_events: {
        Row: {
          correlation_id: string | null
          created_at: string
          dispatch_id: string
          id: string
          item_id: string | null
          kind: string
          payload: Json | null
          recipient_id: string | null
        }
        Insert: {
          correlation_id?: string | null
          created_at?: string
          dispatch_id: string
          id?: string
          item_id?: string | null
          kind: string
          payload?: Json | null
          recipient_id?: string | null
        }
        Update: {
          correlation_id?: string | null
          created_at?: string
          dispatch_id?: string
          id?: string
          item_id?: string | null
          kind?: string
          payload?: Json | null
          recipient_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "multiplix_events_dispatch_id_fkey"
            columns: ["dispatch_id"]
            isOneToOne: false
            referencedRelation: "multiplix_dispatches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "multiplix_events_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "multiplix_recipients"
            referencedColumns: ["id"]
          },
        ]
      }
      multiplix_recipients: {
        Row: {
          attempt_count: number
          audience_version: number | null
          company_id: string
          company_name_snapshot: string | null
          created_at: string
          delivered_at: string | null
          delivery_attempt_count: number
          delivery_claim_expires_at: string | null
          delivery_claim_token: string | null
          delivery_claimed_at: string | null
          delivery_claimed_by: string | null
          destino_e164: string | null
          destino_origem: string | null
          dispatch_id: string
          eligibility: Database["public"]["Enums"]["multiplix_eligibility"]
          eligibility_reason: string | null
          error_message: string | null
          external_id: string | null
          id: string
          inclusion_reason: string | null
          personalized_message: string | null
          provider_dispatch_started_at: string | null
          retry_after: string | null
          sent_at: string | null
          singu_contact_id: string | null
          status: Database["public"]["Enums"]["multiplix_recipient_status"]
          updated_at: string
          variables_snapshot: Json | null
        }
        Insert: {
          attempt_count?: number
          audience_version?: number | null
          company_id: string
          company_name_snapshot?: string | null
          created_at?: string
          delivered_at?: string | null
          delivery_attempt_count?: number
          delivery_claim_expires_at?: string | null
          delivery_claim_token?: string | null
          delivery_claimed_at?: string | null
          delivery_claimed_by?: string | null
          destino_e164?: string | null
          destino_origem?: string | null
          dispatch_id: string
          eligibility?: Database["public"]["Enums"]["multiplix_eligibility"]
          eligibility_reason?: string | null
          error_message?: string | null
          external_id?: string | null
          id?: string
          inclusion_reason?: string | null
          personalized_message?: string | null
          provider_dispatch_started_at?: string | null
          retry_after?: string | null
          sent_at?: string | null
          singu_contact_id?: string | null
          status?: Database["public"]["Enums"]["multiplix_recipient_status"]
          updated_at?: string
          variables_snapshot?: Json | null
        }
        Update: {
          attempt_count?: number
          audience_version?: number | null
          company_id?: string
          company_name_snapshot?: string | null
          created_at?: string
          delivered_at?: string | null
          delivery_attempt_count?: number
          delivery_claim_expires_at?: string | null
          delivery_claim_token?: string | null
          delivery_claimed_at?: string | null
          delivery_claimed_by?: string | null
          destino_e164?: string | null
          destino_origem?: string | null
          dispatch_id?: string
          eligibility?: Database["public"]["Enums"]["multiplix_eligibility"]
          eligibility_reason?: string | null
          error_message?: string | null
          external_id?: string | null
          id?: string
          inclusion_reason?: string | null
          personalized_message?: string | null
          provider_dispatch_started_at?: string | null
          retry_after?: string | null
          sent_at?: string | null
          singu_contact_id?: string | null
          status?: Database["public"]["Enums"]["multiplix_recipient_status"]
          updated_at?: string
          variables_snapshot?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "multiplix_recipients_dispatch_id_fkey"
            columns: ["dispatch_id"]
            isOneToOne: false
            referencedRelation: "multiplix_dispatches"
            referencedColumns: ["id"]
          },
        ]
      }
      multiplix_voice_assets: {
        Row: {
          caminho: string
          caracteres: number | null
          created_at: string
          created_by: string | null
          duracao_ms: number | null
          hash: string
          id: string
          invalidated_at: string | null
          modelo: string | null
          voice_id: string
        }
        Insert: {
          caminho: string
          caracteres?: number | null
          created_at?: string
          created_by?: string | null
          duracao_ms?: number | null
          hash: string
          id?: string
          invalidated_at?: string | null
          modelo?: string | null
          voice_id: string
        }
        Update: {
          caminho?: string
          caracteres?: number | null
          created_at?: string
          created_by?: string | null
          duracao_ms?: number | null
          hash?: string
          id?: string
          invalidated_at?: string | null
          modelo?: string | null
          voice_id?: string
        }
        Relationships: []
      }
      multiplix_voice_grants: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          origem: string | null
          perfis: string[] | null
          revoked_at: string | null
          roles: Database["public"]["Enums"]["app_role"][] | null
          titular: string
          voice_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          origem?: string | null
          perfis?: string[] | null
          revoked_at?: string | null
          roles?: Database["public"]["Enums"]["app_role"][] | null
          titular: string
          voice_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          origem?: string | null
          perfis?: string[] | null
          revoked_at?: string | null
          roles?: Database["public"]["Enums"]["app_role"][] | null
          titular?: string
          voice_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          created_at: string
          dedupe_key: string | null
          id: string
          is_read: boolean | null
          message: string
          metadata: Json | null
          read_at: string | null
          title: string
          type: string
          user_id: string
        }
        Insert: {
          created_at?: string
          dedupe_key?: string | null
          id?: string
          is_read?: boolean | null
          message: string
          metadata?: Json | null
          read_at?: string | null
          title: string
          type?: string
          user_id: string
        }
        Update: {
          created_at?: string
          dedupe_key?: string | null
          id?: string
          is_read?: boolean | null
          message?: string
          metadata?: Json | null
          read_at?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      nps_surveys: {
        Row: {
          agent_id: string | null
          contact_id: string
          created_at: string
          feedback: string | null
          id: string
          score: number
          survey_type: string
        }
        Insert: {
          agent_id?: string | null
          contact_id: string
          created_at?: string
          feedback?: string | null
          id?: string
          score: number
          survey_type?: string
        }
        Update: {
          agent_id?: string | null
          contact_id?: string
          created_at?: string
          feedback?: string | null
          id?: string
          score?: number
          survey_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "nps_surveys_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nps_surveys_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nps_surveys_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      number_reputation: {
        Row: {
          complaints_count: number
          created_at: string
          daily_limit: number | null
          failures_today: number
          health_score: number
          id: string
          last_reset_at: string | null
          messages_sent_today: number
          updated_at: string
          warmup_day: number | null
          warmup_status: string
          whatsapp_connection_id: string
        }
        Insert: {
          complaints_count?: number
          created_at?: string
          daily_limit?: number | null
          failures_today?: number
          health_score?: number
          id?: string
          last_reset_at?: string | null
          messages_sent_today?: number
          updated_at?: string
          warmup_day?: number | null
          warmup_status?: string
          whatsapp_connection_id: string
        }
        Update: {
          complaints_count?: number
          created_at?: string
          daily_limit?: number | null
          failures_today?: number
          health_score?: number
          id?: string
          last_reset_at?: string | null
          messages_sent_today?: number
          updated_at?: string
          warmup_day?: number | null
          warmup_status?: string
          whatsapp_connection_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "number_reputation_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: true
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "number_reputation_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: true
            referencedRelation: "whatsapp_connections_agent"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "number_reputation_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: true
            referencedRelation: "whatsapp_connections_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "number_reputation_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: true
            referencedRelation: "whatsapp_connections_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      ops_alert_thresholds: {
        Row: {
          descricao: string
          habilitado: boolean
          limiar: number
          sinal: string
          unidade: string
          updated_at: string
        }
        Insert: {
          descricao: string
          habilitado?: boolean
          limiar: number
          sinal: string
          unidade: string
          updated_at?: string
        }
        Update: {
          descricao?: string
          habilitado?: boolean
          limiar?: number
          sinal?: string
          unidade?: string
          updated_at?: string
        }
        Relationships: []
      }
      outbox: {
        Row: {
          chave_unica: string
          dados: Json
          evento_id: string
          ids: Json
          ocorrido_em: string
          origem: string
          tipo: string
          versao: number
        }
        Insert: {
          chave_unica: string
          dados?: Json
          evento_id?: string
          ids?: Json
          ocorrido_em?: string
          origem: string
          tipo: string
          versao?: number
        }
        Update: {
          chave_unica?: string
          dados?: Json
          evento_id?: string
          ids?: Json
          ocorrido_em?: string
          origem?: string
          tipo?: string
          versao?: number
        }
        Relationships: []
      }
      outbox_entregas: {
        Row: {
          destino: string
          entregue_em: string | null
          evento_id: string
          proxima_tentativa_em: string
          reservado_em: string | null
          status: string
          tentativas: number
          ultimo_erro: string | null
        }
        Insert: {
          destino: string
          entregue_em?: string | null
          evento_id: string
          proxima_tentativa_em?: string
          reservado_em?: string | null
          status?: string
          tentativas?: number
          ultimo_erro?: string | null
        }
        Update: {
          destino?: string
          entregue_em?: string | null
          evento_id?: string
          proxima_tentativa_em?: string
          reservado_em?: string | null
          status?: string
          tentativas?: number
          ultimo_erro?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "outbox_entregas_destino_fkey"
            columns: ["destino"]
            isOneToOne: false
            referencedRelation: "evento_destinos"
            referencedColumns: ["nome"]
          },
          {
            foreignKeyName: "outbox_entregas_destino_fkey"
            columns: ["destino"]
            isOneToOne: false
            referencedRelation: "evento_fila_saude"
            referencedColumns: ["destino"]
          },
          {
            foreignKeyName: "outbox_entregas_evento_id_fkey"
            columns: ["evento_id"]
            isOneToOne: false
            referencedRelation: "outbox"
            referencedColumns: ["evento_id"]
          },
        ]
      }
      outbox_events: {
        Row: {
          algoritmo: string
          assinatura: string
          created_at: string
          event_id: string
          id: string
          origem: string
          payload: Json
          processed_at: string | null
          tentativas: number
          tipo: string
        }
        Insert: {
          algoritmo?: string
          assinatura: string
          created_at?: string
          event_id: string
          id?: string
          origem: string
          payload: Json
          processed_at?: string | null
          tentativas?: number
          tipo: string
        }
        Update: {
          algoritmo?: string
          assinatura?: string
          created_at?: string
          event_id?: string
          id?: string
          origem?: string
          payload?: Json
          processed_at?: string | null
          tentativas?: number
          tipo?: string
        }
        Relationships: []
      }
      passkey_credentials: {
        Row: {
          backed_up: boolean | null
          counter: number
          created_at: string
          credential_id: string
          device_type: string | null
          friendly_name: string | null
          id: string
          last_used_at: string | null
          public_key: string
          transports: string[] | null
          user_id: string
        }
        Insert: {
          backed_up?: boolean | null
          counter?: number
          created_at?: string
          credential_id: string
          device_type?: string | null
          friendly_name?: string | null
          id?: string
          last_used_at?: string | null
          public_key: string
          transports?: string[] | null
          user_id: string
        }
        Update: {
          backed_up?: boolean | null
          counter?: number
          created_at?: string
          credential_id?: string
          device_type?: string | null
          friendly_name?: string | null
          id?: string
          last_used_at?: string | null
          public_key?: string
          transports?: string[] | null
          user_id?: string
        }
        Relationships: []
      }
      password_reset_requests: {
        Row: {
          created_at: string
          email: string
          id: string
          ip_address: string | null
          reason: string | null
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          token_expires_at: string | null
          updated_at: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          ip_address?: string | null
          reason?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          token_expires_at?: string | null
          updated_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          ip_address?: string | null
          reason?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          token_expires_at?: string | null
          updated_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      performance_snapshots: {
        Row: {
          created_at: string
          dom_nodes: number | null
          dom_ready: number | null
          fcp: number | null
          id: string
          memory_total: number | null
          memory_used: number | null
          network_type: string | null
          overall_score: number | null
          page_load: number | null
          profile_id: string
          rtt: number | null
          ttfb: number | null
          user_agent: string | null
        }
        Insert: {
          created_at?: string
          dom_nodes?: number | null
          dom_ready?: number | null
          fcp?: number | null
          id?: string
          memory_total?: number | null
          memory_used?: number | null
          network_type?: string | null
          overall_score?: number | null
          page_load?: number | null
          profile_id: string
          rtt?: number | null
          ttfb?: number | null
          user_agent?: string | null
        }
        Update: {
          created_at?: string
          dom_nodes?: number | null
          dom_ready?: number | null
          fcp?: number | null
          id?: string
          memory_total?: number | null
          memory_used?: number | null
          network_type?: string | null
          overall_score?: number | null
          page_load?: number | null
          profile_id?: string
          rtt?: number | null
          ttfb?: number | null
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "performance_snapshots_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "performance_snapshots_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      permissions: {
        Row: {
          category: string
          created_at: string
          description: string | null
          id: string
          name: string
        }
        Insert: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      pinned_conversations: {
        Row: {
          contact_id: string
          created_at: string
          id: string
          pinned_by: string
          position: number
        }
        Insert: {
          contact_id: string
          created_at?: string
          id?: string
          pinned_by: string
          position?: number
        }
        Update: {
          contact_id?: string
          created_at?: string
          id?: string
          pinned_by?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "pinned_conversations_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pinned_conversations_pinned_by_fkey"
            columns: ["pinned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pinned_conversations_pinned_by_fkey"
            columns: ["pinned_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      playbooks: {
        Row: {
          category: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_active: boolean
          name: string
          steps: Json
          updated_at: string
        }
        Insert: {
          category?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          steps?: Json
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          steps?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "playbooks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "playbooks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      pode_fechar_sinais: {
        Row: {
          connection_id: string | null
          conversa_id: string | null
          criado_em: string
          evento_id: string | null
          external_id: string
          gatilho: string
          id: string
          mensagem_id: string | null
          motivo: string | null
          recebido_em: string | null
          status: string
          telefone: string
          texto: string
        }
        Insert: {
          connection_id?: string | null
          conversa_id?: string | null
          criado_em?: string
          evento_id?: string | null
          external_id: string
          gatilho: string
          id?: string
          mensagem_id?: string | null
          motivo?: string | null
          recebido_em?: string | null
          status: string
          telefone: string
          texto: string
        }
        Update: {
          connection_id?: string | null
          conversa_id?: string | null
          criado_em?: string
          evento_id?: string | null
          external_id?: string
          gatilho?: string
          id?: string
          mensagem_id?: string | null
          motivo?: string | null
          recebido_em?: string | null
          status?: string
          telefone?: string
          texto?: string
        }
        Relationships: []
      }
      products: {
        Row: {
          category: string | null
          created_at: string
          currency: string
          description: string | null
          id: string
          image_url: string | null
          is_active: boolean | null
          name: string
          price: number
          retailer_id: string | null
          sku: string | null
          stock_quantity: number | null
          updated_at: string
          whatsapp_connection_id: string | null
        }
        Insert: {
          category?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          name: string
          price: number
          retailer_id?: string | null
          sku?: string | null
          stock_quantity?: number | null
          updated_at?: string
          whatsapp_connection_id?: string | null
        }
        Update: {
          category?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          name?: string
          price?: number
          retailer_id?: string | null
          sku?: string | null
          stock_quantity?: number | null
          updated_at?: string
          whatsapp_connection_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "products_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_agent"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          access_level: string | null
          avatar_url: string | null
          birthday: string | null
          can_download: boolean
          created_at: string
          department: string | null
          department_id: string | null
          email: string | null
          id: string
          is_active: boolean | null
          job_title: string | null
          max_chats: number | null
          name: string
          nickname: string | null
          permissions: Json | null
          phone: string | null
          role: string | null
          session_invalidated_at: string | null
          signature: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          access_level?: string | null
          avatar_url?: string | null
          birthday?: string | null
          can_download?: boolean
          created_at?: string
          department?: string | null
          department_id?: string | null
          email?: string | null
          id?: string
          is_active?: boolean | null
          job_title?: string | null
          max_chats?: number | null
          name: string
          nickname?: string | null
          permissions?: Json | null
          phone?: string | null
          role?: string | null
          session_invalidated_at?: string | null
          signature?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          access_level?: string | null
          avatar_url?: string | null
          birthday?: string | null
          can_download?: boolean
          created_at?: string
          department?: string | null
          department_id?: string | null
          email?: string | null
          id?: string
          is_active?: boolean | null
          job_title?: string | null
          max_chats?: number | null
          name?: string
          nickname?: string | null
          permissions?: Json | null
          phone?: string | null
          role?: string | null
          session_invalidated_at?: string | null
          signature?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
        ]
      }
      qr_attempts: {
        Row: {
          connection_id: string
          created_at: string
          error_message: string | null
          id: string
          status: string
        }
        Insert: {
          connection_id: string
          created_at?: string
          error_message?: string | null
          id?: string
          status: string
        }
        Update: {
          connection_id?: string
          created_at?: string
          error_message?: string | null
          id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "qr_attempts_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qr_attempts_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_agent"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qr_attempts_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qr_attempts_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      query_telemetry: {
        Row: {
          count_mode: string | null
          created_at: string
          duration_ms: number
          error_message: string | null
          id: string
          operation: string
          query_limit: number | null
          query_offset: number | null
          record_count: number | null
          rpc_name: string | null
          severity: string
          table_name: string | null
          user_id: string | null
        }
        Insert: {
          count_mode?: string | null
          created_at?: string
          duration_ms?: number
          error_message?: string | null
          id?: string
          operation?: string
          query_limit?: number | null
          query_offset?: number | null
          record_count?: number | null
          rpc_name?: string | null
          severity?: string
          table_name?: string | null
          user_id?: string | null
        }
        Update: {
          count_mode?: string | null
          created_at?: string
          duration_ms?: number
          error_message?: string | null
          id?: string
          operation?: string
          query_limit?: number | null
          query_offset?: number | null
          record_count?: number | null
          rpc_name?: string | null
          severity?: string
          table_name?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      queue_alert_dismissals: {
        Row: {
          alert_type: string
          created_at: string
          id: string
          kind: string
          metric_value: number | null
          profile_id: string
          queue_id: string
          severity: string
          threshold_value: number | null
        }
        Insert: {
          alert_type: string
          created_at?: string
          id?: string
          kind?: string
          metric_value?: number | null
          profile_id?: string
          queue_id: string
          severity?: string
          threshold_value?: number | null
        }
        Update: {
          alert_type?: string
          created_at?: string
          id?: string
          kind?: string
          metric_value?: number | null
          profile_id?: string
          queue_id?: string
          severity?: string
          threshold_value?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "queue_alert_dismissals_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "queue_alert_dismissals_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "queue_alert_dismissals_queue_id_fkey"
            columns: ["queue_id"]
            isOneToOne: false
            referencedRelation: "queues"
            referencedColumns: ["id"]
          },
        ]
      }
      queue_goals: {
        Row: {
          alerts_enabled: boolean | null
          created_at: string
          id: string
          max_avg_wait_minutes: number | null
          max_messages_pending: number | null
          max_waiting_contacts: number | null
          min_assignment_rate: number | null
          queue_id: string
          updated_at: string
        }
        Insert: {
          alerts_enabled?: boolean | null
          created_at?: string
          id?: string
          max_avg_wait_minutes?: number | null
          max_messages_pending?: number | null
          max_waiting_contacts?: number | null
          min_assignment_rate?: number | null
          queue_id: string
          updated_at?: string
        }
        Update: {
          alerts_enabled?: boolean | null
          created_at?: string
          id?: string
          max_avg_wait_minutes?: number | null
          max_messages_pending?: number | null
          max_waiting_contacts?: number | null
          min_assignment_rate?: number | null
          queue_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "queue_goals_queue_id_fkey"
            columns: ["queue_id"]
            isOneToOne: true
            referencedRelation: "queues"
            referencedColumns: ["id"]
          },
        ]
      }
      queue_members: {
        Row: {
          created_at: string
          id: string
          is_active: boolean | null
          profile_id: string
          queue_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean | null
          profile_id: string
          queue_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean | null
          profile_id?: string
          queue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "queue_members_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "queue_members_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "queue_members_queue_id_fkey"
            columns: ["queue_id"]
            isOneToOne: false
            referencedRelation: "queues"
            referencedColumns: ["id"]
          },
        ]
      }
      queue_positions: {
        Row: {
          contact_id: string
          created_at: string | null
          entered_at: string | null
          estimated_wait_minutes: number | null
          id: string
          notified: boolean | null
          position: number
          queue_id: string
        }
        Insert: {
          contact_id: string
          created_at?: string | null
          entered_at?: string | null
          estimated_wait_minutes?: number | null
          id?: string
          notified?: boolean | null
          position?: number
          queue_id: string
        }
        Update: {
          contact_id?: string
          created_at?: string | null
          entered_at?: string | null
          estimated_wait_minutes?: number | null
          id?: string
          notified?: boolean | null
          position?: number
          queue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "queue_positions_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "queue_positions_queue_id_fkey"
            columns: ["queue_id"]
            isOneToOne: false
            referencedRelation: "queues"
            referencedColumns: ["id"]
          },
        ]
      }
      queue_skill_requirements: {
        Row: {
          created_at: string | null
          id: string
          min_level: number | null
          queue_id: string
          skill_name: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          min_level?: number | null
          queue_id: string
          skill_name: string
        }
        Update: {
          created_at?: string | null
          id?: string
          min_level?: number | null
          queue_id?: string
          skill_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "queue_skill_requirements_queue_id_fkey"
            columns: ["queue_id"]
            isOneToOne: false
            referencedRelation: "queues"
            referencedColumns: ["id"]
          },
        ]
      }
      queues: {
        Row: {
          color: string
          created_at: string
          description: string | null
          distribution: string
          id: string
          is_active: boolean | null
          max_per_agent: number | null
          max_wait_time_minutes: number | null
          name: string
          overflow_queue_id: string | null
          paused: boolean
          priority: number | null
          sticky_enabled: boolean
          updated_at: string
        }
        Insert: {
          color?: string
          created_at?: string
          description?: string | null
          distribution?: string
          id?: string
          is_active?: boolean | null
          max_per_agent?: number | null
          max_wait_time_minutes?: number | null
          name: string
          overflow_queue_id?: string | null
          paused?: boolean
          priority?: number | null
          sticky_enabled?: boolean
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          description?: string | null
          distribution?: string
          id?: string
          is_active?: boolean | null
          max_per_agent?: number | null
          max_wait_time_minutes?: number | null
          name?: string
          overflow_queue_id?: string | null
          paused?: boolean
          priority?: number | null
          sticky_enabled?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "queues_overflow_queue_id_fkey"
            columns: ["overflow_queue_id"]
            isOneToOne: false
            referencedRelation: "queues"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limit_configs: {
        Row: {
          block_duration_minutes: number
          created_at: string
          endpoint_pattern: string
          id: string
          is_active: boolean | null
          max_requests: number
          name: string
          updated_at: string
          window_seconds: number
        }
        Insert: {
          block_duration_minutes?: number
          created_at?: string
          endpoint_pattern: string
          id?: string
          is_active?: boolean | null
          max_requests?: number
          name: string
          updated_at?: string
          window_seconds?: number
        }
        Update: {
          block_duration_minutes?: number
          created_at?: string
          endpoint_pattern?: string
          id?: string
          is_active?: boolean | null
          max_requests?: number
          name?: string
          updated_at?: string
          window_seconds?: number
        }
        Relationships: []
      }
      rate_limit_logs: {
        Row: {
          blocked: boolean | null
          city: string | null
          country: string | null
          created_at: string
          endpoint: string
          id: string
          ip_address: string
          request_count: number
          user_agent: string | null
          user_id: string | null
        }
        Insert: {
          blocked?: boolean | null
          city?: string | null
          country?: string | null
          created_at?: string
          endpoint: string
          id?: string
          ip_address: string
          request_count?: number
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          blocked?: boolean | null
          city?: string | null
          country?: string | null
          created_at?: string
          endpoint?: string
          id?: string
          ip_address?: string
          request_count?: number
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      reconnection_logs: {
        Row: {
          attempt: number
          connection_id: string
          created_at: string
          id: string
          reason: string | null
          result: string
        }
        Insert: {
          attempt: number
          connection_id: string
          created_at?: string
          id?: string
          reason?: string | null
          result: string
        }
        Update: {
          attempt?: number
          connection_id?: string
          created_at?: string
          id?: string
          reason?: string | null
          result?: string
        }
        Relationships: [
          {
            foreignKeyName: "reconnection_logs_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reconnection_logs_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_agent"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reconnection_logs_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reconnection_logs_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      regras_tarefa: {
        Row: {
          ativa: boolean
          atualizado_em: string
          campos_travados: string[]
          chave_negocio: string | null
          checklist_modelo: Json
          coluna_id: string | null
          conclusao: string
          condicao: Json
          criado_em: string
          descricao_modelo: string | null
          evento: string
          evento_conclusao: string | null
          id: string
          nome: string
          prazo_campo: string | null
          prioridade: string
          quadro_id: string | null
          responsavel: Json
          sistema: string
          sla_horas_uteis: number | null
          time_id: string
          tipo: string
          titulo_modelo: string
        }
        Insert: {
          ativa?: boolean
          atualizado_em?: string
          campos_travados?: string[]
          chave_negocio?: string | null
          checklist_modelo?: Json
          coluna_id?: string | null
          conclusao?: string
          condicao?: Json
          criado_em?: string
          descricao_modelo?: string | null
          evento: string
          evento_conclusao?: string | null
          id?: string
          nome: string
          prazo_campo?: string | null
          prioridade?: string
          quadro_id?: string | null
          responsavel?: Json
          sistema: string
          sla_horas_uteis?: number | null
          time_id: string
          tipo: string
          titulo_modelo: string
        }
        Update: {
          ativa?: boolean
          atualizado_em?: string
          campos_travados?: string[]
          chave_negocio?: string | null
          checklist_modelo?: Json
          coluna_id?: string | null
          conclusao?: string
          condicao?: Json
          criado_em?: string
          descricao_modelo?: string | null
          evento?: string
          evento_conclusao?: string | null
          id?: string
          nome?: string
          prazo_campo?: string | null
          prioridade?: string
          quadro_id?: string | null
          responsavel?: Json
          sistema?: string
          sla_horas_uteis?: number | null
          time_id?: string
          tipo?: string
          titulo_modelo?: string
        }
        Relationships: [
          {
            foreignKeyName: "regras_tarefa_coluna_id_fkey"
            columns: ["coluna_id"]
            isOneToOne: false
            referencedRelation: "tarefa_colunas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "regras_tarefa_quadro_id_fkey"
            columns: ["quadro_id"]
            isOneToOne: false
            referencedRelation: "tarefa_quadros"
            referencedColumns: ["id"]
          },
        ]
      }
      reminders: {
        Row: {
          contact_id: string | null
          created_at: string
          description: string | null
          id: string
          is_dismissed: boolean
          migrated_task_id: string | null
          notified_at: string | null
          profile_id: string
          remind_at: string
          title: string
        }
        Insert: {
          contact_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_dismissed?: boolean
          migrated_task_id?: string | null
          notified_at?: string | null
          profile_id: string
          remind_at: string
          title: string
        }
        Update: {
          contact_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_dismissed?: boolean
          migrated_task_id?: string | null
          notified_at?: string | null
          profile_id?: string
          remind_at?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminders_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminders_migrated_task_id_fkey"
            columns: ["migrated_task_id"]
            isOneToOne: false
            referencedRelation: "conversation_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminders_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminders_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          created_at: string
          id: string
          permission_id: string
          role: Database["public"]["Enums"]["app_role"]
        }
        Insert: {
          created_at?: string
          id?: string
          permission_id: string
          role: Database["public"]["Enums"]["app_role"]
        }
        Update: {
          created_at?: string
          id?: string
          permission_id?: string
          role?: Database["public"]["Enums"]["app_role"]
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_id_fkey"
            columns: ["permission_id"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_deals: {
        Row: {
          assigned_to: string | null
          contact_id: string | null
          created_at: string | null
          currency: string | null
          expected_close_date: string | null
          id: string
          lost_at: string | null
          lost_reason: string | null
          notes: string | null
          priority: string | null
          stage_id: string | null
          status: string | null
          tags: string[] | null
          title: string
          updated_at: string | null
          value: number | null
          won_at: string | null
        }
        Insert: {
          assigned_to?: string | null
          contact_id?: string | null
          created_at?: string | null
          currency?: string | null
          expected_close_date?: string | null
          id?: string
          lost_at?: string | null
          lost_reason?: string | null
          notes?: string | null
          priority?: string | null
          stage_id?: string | null
          status?: string | null
          tags?: string[] | null
          title: string
          updated_at?: string | null
          value?: number | null
          won_at?: string | null
        }
        Update: {
          assigned_to?: string | null
          contact_id?: string | null
          created_at?: string | null
          currency?: string | null
          expected_close_date?: string | null
          id?: string
          lost_at?: string | null
          lost_reason?: string | null
          notes?: string | null
          priority?: string | null
          stage_id?: string | null
          status?: string | null
          tags?: string[] | null
          title?: string
          updated_at?: string | null
          value?: number | null
          won_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sales_deals_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_deals_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_deals_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_deals_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "sales_pipeline_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_pipeline_stages: {
        Row: {
          color: string
          created_at: string | null
          id: string
          is_active: boolean | null
          name: string
          position: number
          updated_at: string | null
        }
        Insert: {
          color?: string
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          position?: number
          updated_at?: string | null
        }
        Update: {
          color?: string
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          position?: number
          updated_at?: string | null
        }
        Relationships: []
      }
      saved_filters: {
        Row: {
          created_at: string
          entity_type: string
          filters: Json
          id: string
          is_default: boolean | null
          is_shared: boolean | null
          name: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          entity_type: string
          filters?: Json
          id?: string
          is_default?: boolean | null
          is_shared?: boolean | null
          name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          entity_type?: string
          filters?: Json
          id?: string
          is_default?: boolean | null
          is_shared?: boolean | null
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      scheduled_messages: {
        Row: {
          contact_id: string
          content: string
          created_at: string
          created_by: string | null
          error_message: string | null
          id: string
          media_url: string | null
          message_id: string | null
          message_type: string
          scheduled_at: string
          sent_at: string | null
          status: string
          updated_at: string
          whatsapp_connection_id: string | null
        }
        Insert: {
          contact_id: string
          content: string
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          id?: string
          media_url?: string | null
          message_id?: string | null
          message_type?: string
          scheduled_at: string
          sent_at?: string | null
          status?: string
          updated_at?: string
          whatsapp_connection_id?: string | null
        }
        Update: {
          contact_id?: string
          content?: string
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          id?: string
          media_url?: string | null
          message_id?: string | null
          message_type?: string
          scheduled_at?: string
          sent_at?: string | null
          status?: string
          updated_at?: string
          whatsapp_connection_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "scheduled_messages_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_messages_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_messages_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_messages_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_messages_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_agent"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_messages_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_messages_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      scheduled_report_attempts: {
        Row: {
          config_id: string
          created_at: string
          delivered: number
          error: string | null
          failed: number
          http_status: number | null
          id: string
          occurrence_key: string
          status: string
          total: number
        }
        Insert: {
          config_id: string
          created_at?: string
          delivered?: number
          error?: string | null
          failed?: number
          http_status?: number | null
          id?: string
          occurrence_key: string
          status: string
          total?: number
        }
        Update: {
          config_id?: string
          created_at?: string
          delivered?: number
          error?: string | null
          failed?: number
          http_status?: number | null
          id?: string
          occurrence_key?: string
          status?: string
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "scheduled_report_attempts_config_id_fkey"
            columns: ["config_id"]
            isOneToOne: false
            referencedRelation: "scheduled_report_configs"
            referencedColumns: ["id"]
          },
        ]
      }
      scheduled_report_configs: {
        Row: {
          claimed_at: string | null
          claimed_until: string | null
          config: Json
          consecutive_failures: number
          created_at: string
          created_by: string | null
          frequency: string
          id: string
          is_active: boolean
          last_attempt_at: string | null
          last_attempt_error: string | null
          last_attempt_status: string | null
          last_delivery_at: string | null
          last_delivery_error: string | null
          last_delivery_status: string | null
          last_occurrence_key: string | null
          last_sent_at: string | null
          name: string
          next_send_at: string | null
          occurrence_key: string | null
          owner_user_id: string | null
          recipients: string[]
          report_type: string
          updated_at: string
        }
        Insert: {
          claimed_at?: string | null
          claimed_until?: string | null
          config?: Json
          consecutive_failures?: number
          created_at?: string
          created_by?: string | null
          frequency?: string
          id?: string
          is_active?: boolean
          last_attempt_at?: string | null
          last_attempt_error?: string | null
          last_attempt_status?: string | null
          last_delivery_at?: string | null
          last_delivery_error?: string | null
          last_delivery_status?: string | null
          last_occurrence_key?: string | null
          last_sent_at?: string | null
          name: string
          next_send_at?: string | null
          occurrence_key?: string | null
          owner_user_id?: string | null
          recipients?: string[]
          report_type?: string
          updated_at?: string
        }
        Update: {
          claimed_at?: string | null
          claimed_until?: string | null
          config?: Json
          consecutive_failures?: number
          created_at?: string
          created_by?: string | null
          frequency?: string
          id?: string
          is_active?: boolean
          last_attempt_at?: string | null
          last_attempt_error?: string | null
          last_attempt_status?: string | null
          last_delivery_at?: string | null
          last_delivery_error?: string | null
          last_delivery_status?: string | null
          last_occurrence_key?: string | null
          last_sent_at?: string | null
          name?: string
          next_send_at?: string | null
          occurrence_key?: string | null
          owner_user_id?: string | null
          recipients?: string[]
          report_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "scheduled_report_configs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_report_configs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      scheduled_reports: {
        Row: {
          created_at: string
          created_by: string | null
          format: string
          frequency: string
          id: string
          is_active: boolean | null
          last_sent_at: string | null
          name: string
          next_send_at: string | null
          recipients: string[]
          report_type: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          format?: string
          frequency?: string
          id?: string
          is_active?: boolean | null
          last_sent_at?: string | null
          name: string
          next_send_at?: string | null
          recipients?: string[]
          report_type?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          format?: string
          frequency?: string
          id?: string
          is_active?: boolean | null
          last_sent_at?: string | null
          name?: string
          next_send_at?: string | null
          recipients?: string[]
          report_type?: string
          updated_at?: string
        }
        Relationships: []
      }
      search_events: {
        Row: {
          clicked: boolean
          client_event_id: string
          created_at: string
          had_results: boolean
          id: string
          result_kind: string | null
          term_length: number
          user_id: string
        }
        Insert: {
          clicked?: boolean
          client_event_id?: string
          created_at?: string
          had_results: boolean
          id?: string
          result_kind?: string | null
          term_length: number
          user_id: string
        }
        Update: {
          clicked?: boolean
          client_event_id?: string
          created_at?: string
          had_results?: boolean
          id?: string
          result_kind?: string | null
          term_length?: number
          user_id?: string
        }
        Relationships: []
      }
      searchbox_budget_alert_cron: {
        Row: {
          captured_at: string
          id: boolean
          previous_command: string
          url: string
        }
        Insert: {
          captured_at?: string
          id?: boolean
          previous_command: string
          url: string
        }
        Update: {
          captured_at?: string
          id?: boolean
          previous_command?: string
          url?: string
        }
        Relationships: []
      }
      searchbox_budget_alert_emails: {
        Row: {
          attempt_count: number
          created_at: string
          http_status: number | null
          last_error: string | null
          mes: string
          request_id: number | null
          sessoes: number
          status: string
          updated_at: string
        }
        Insert: {
          attempt_count?: number
          created_at?: string
          http_status?: number | null
          last_error?: string | null
          mes: string
          request_id?: number | null
          sessoes: number
          status?: string
          updated_at?: string
        }
        Update: {
          attempt_count?: number
          created_at?: string
          http_status?: number | null
          last_error?: string | null
          mes?: string
          request_id?: number | null
          sessoes?: number
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      security_acl_alerts: {
        Row: {
          alert_type: string
          details: Json
          detected_at: string
          id: number
          object_name: string
          privilege: string
          resolved_at: string | null
          resolved_by: string | null
          role_name: string
          severity: string
        }
        Insert: {
          alert_type: string
          details?: Json
          detected_at?: string
          id?: never
          object_name: string
          privilege?: string
          resolved_at?: string | null
          resolved_by?: string | null
          role_name?: string
          severity: string
        }
        Update: {
          alert_type?: string
          details?: Json
          detected_at?: string
          id?: never
          object_name?: string
          privilege?: string
          resolved_at?: string | null
          resolved_by?: string | null
          role_name?: string
          severity?: string
        }
        Relationships: []
      }
      security_alerts: {
        Row: {
          alert_type: string
          created_at: string
          description: string | null
          id: string
          ip_address: string | null
          is_resolved: boolean | null
          metadata: Json | null
          resolved_at: string | null
          resolved_by: string | null
          severity: string
          title: string
          user_id: string | null
        }
        Insert: {
          alert_type: string
          created_at?: string
          description?: string | null
          id?: string
          ip_address?: string | null
          is_resolved?: boolean | null
          metadata?: Json | null
          resolved_at?: string | null
          resolved_by?: string | null
          severity?: string
          title: string
          user_id?: string | null
        }
        Update: {
          alert_type?: string
          created_at?: string
          description?: string | null
          id?: string
          ip_address?: string | null
          is_resolved?: boolean | null
          metadata?: Json | null
          resolved_at?: string | null
          resolved_by?: string | null
          severity?: string
          title?: string
          user_id?: string | null
        }
        Relationships: []
      }
      sicoob_contact_mapping: {
        Row: {
          contact_id: string
          created_at: string | null
          id: string
          sicoob_singular_id: string
          sicoob_user_id: string
          sicoob_vendedor_id: string
          zappweb_agent_id: string | null
        }
        Insert: {
          contact_id: string
          created_at?: string | null
          id?: string
          sicoob_singular_id: string
          sicoob_user_id: string
          sicoob_vendedor_id: string
          zappweb_agent_id?: string | null
        }
        Update: {
          contact_id?: string
          created_at?: string | null
          id?: string
          sicoob_singular_id?: string
          sicoob_user_id?: string
          sicoob_vendedor_id?: string
          zappweb_agent_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sicoob_contact_mapping_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sicoob_contact_mapping_zappweb_agent_id_fkey"
            columns: ["zappweb_agent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sicoob_contact_mapping_zappweb_agent_id_fkey"
            columns: ["zappweb_agent_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      sla_alert_events: {
        Row: {
          alert_type: string
          contact_id: string
          created_at: string
          id: string
          queue_id: string | null
          resolved_at: string | null
          resolved_by: string | null
          severity: string
        }
        Insert: {
          alert_type: string
          contact_id: string
          created_at?: string
          id?: string
          queue_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          severity: string
        }
        Update: {
          alert_type?: string
          contact_id?: string
          created_at?: string
          id?: string
          queue_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          severity?: string
        }
        Relationships: [
          {
            foreignKeyName: "sla_alert_events_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sla_alert_events_queue_id_fkey"
            columns: ["queue_id"]
            isOneToOne: false
            referencedRelation: "queues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sla_alert_events_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sla_alert_events_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      sla_alert_preferences: {
        Row: {
          alert_first_response: boolean
          alert_resolution: boolean
          enabled: boolean
          severity_breached: boolean
          severity_warning: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          alert_first_response?: boolean
          alert_resolution?: boolean
          enabled?: boolean
          severity_breached?: boolean
          severity_warning?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          alert_first_response?: boolean
          alert_resolution?: boolean
          enabled?: boolean
          severity_breached?: boolean
          severity_warning?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      sla_configurations: {
        Row: {
          created_at: string
          first_response_minutes: number
          id: string
          is_active: boolean | null
          is_default: boolean | null
          name: string
          priority: string
          resolution_minutes: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          first_response_minutes?: number
          id?: string
          is_active?: boolean | null
          is_default?: boolean | null
          name: string
          priority?: string
          resolution_minutes?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          first_response_minutes?: number
          id?: string
          is_active?: boolean | null
          is_default?: boolean | null
          name?: string
          priority?: string
          resolution_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      sla_rules: {
        Row: {
          agent_id: string | null
          company: string | null
          contact_id: string | null
          contact_type: string | null
          created_at: string
          first_response_minutes: number
          id: string
          is_active: boolean
          job_title: string | null
          metadata: Json | null
          name: string
          priority: number
          queue_id: string | null
          resolution_minutes: number
          updated_at: string
        }
        Insert: {
          agent_id?: string | null
          company?: string | null
          contact_id?: string | null
          contact_type?: string | null
          created_at?: string
          first_response_minutes?: number
          id?: string
          is_active?: boolean
          job_title?: string | null
          metadata?: Json | null
          name: string
          priority?: number
          queue_id?: string | null
          resolution_minutes?: number
          updated_at?: string
        }
        Update: {
          agent_id?: string | null
          company?: string | null
          contact_id?: string | null
          contact_type?: string | null
          created_at?: string
          first_response_minutes?: number
          id?: string
          is_active?: boolean
          job_title?: string | null
          metadata?: Json | null
          name?: string
          priority?: number
          queue_id?: string | null
          resolution_minutes?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sla_rules_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sla_rules_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sla_rules_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sla_rules_queue_id_fkey"
            columns: ["queue_id"]
            isOneToOne: false
            referencedRelation: "queues"
            referencedColumns: ["id"]
          },
        ]
      }
      sla_violations: {
        Row: {
          assigned_to: string | null
          contact_id: string
          detected_at: string
          elapsed_minutes: number
          escalation_pct: number
          id: string
          notified_at: string | null
          queue_id: string | null
          resolved_at: string | null
          resolved_by: string | null
          target_minutes: number
          violation_type: string
        }
        Insert: {
          assigned_to?: string | null
          contact_id: string
          detected_at?: string
          elapsed_minutes: number
          escalation_pct: number
          id?: string
          notified_at?: string | null
          queue_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          target_minutes: number
          violation_type: string
        }
        Update: {
          assigned_to?: string | null
          contact_id?: string
          detected_at?: string
          elapsed_minutes?: number
          escalation_pct?: number
          id?: string
          notified_at?: string | null
          queue_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          target_minutes?: number
          violation_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "sla_violations_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sla_violations_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sla_violations_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sla_violations_queue_id_fkey"
            columns: ["queue_id"]
            isOneToOne: false
            referencedRelation: "queues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sla_violations_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sla_violations_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      stickers: {
        Row: {
          archived_at: string | null
          archived_by: string | null
          category: string | null
          created_at: string | null
          id: string
          image_url: string
          is_favorite: boolean | null
          name: string | null
          owner_id: string | null
          updated_at: string | null
          uploaded_by: string | null
          use_count: number | null
        }
        Insert: {
          archived_at?: string | null
          archived_by?: string | null
          category?: string | null
          created_at?: string | null
          id?: string
          image_url: string
          is_favorite?: boolean | null
          name?: string | null
          owner_id?: string | null
          updated_at?: string | null
          uploaded_by?: string | null
          use_count?: number | null
        }
        Update: {
          archived_at?: string | null
          archived_by?: string | null
          category?: string | null
          created_at?: string | null
          id?: string
          image_url?: string
          is_favorite?: boolean | null
          name?: string | null
          owner_id?: string | null
          updated_at?: string | null
          uploaded_by?: string | null
          use_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "stickers_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stickers_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      talkx_ai_requests: {
        Row: {
          cost_usd: number | null
          created_at: string
          created_by: string
          entity_id: string | null
          entity_type: string | null
          id: string
          input_hash: string
          kind: string
          model: string | null
          output: Json | null
          status: string
          tokens_in: number
          tokens_out: number
        }
        Insert: {
          cost_usd?: number | null
          created_at?: string
          created_by: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          input_hash: string
          kind: string
          model?: string | null
          output?: Json | null
          status: string
          tokens_in?: number
          tokens_out?: number
        }
        Update: {
          cost_usd?: number | null
          created_at?: string
          created_by?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          input_hash?: string
          kind?: string
          model?: string | null
          output?: Json | null
          status?: string
          tokens_in?: number
          tokens_out?: number
        }
        Relationships: []
      }
      talkx_alerts: {
        Row: {
          campaign_id: string | null
          id: string
          kind: string
          opened_at: string
          payload: Json
          resolved_at: string | null
        }
        Insert: {
          campaign_id?: string | null
          id?: string
          kind: string
          opened_at?: string
          payload?: Json
          resolved_at?: string | null
        }
        Update: {
          campaign_id?: string | null
          id?: string
          kind?: string
          opened_at?: string
          payload?: Json
          resolved_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "talkx_alerts_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaign_metrics"
            referencedColumns: ["campaign_id"]
          },
          {
            foreignKeyName: "talkx_alerts_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaign_metrics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_alerts_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      talkx_blacklist: {
        Row: {
          blocked_by: string | null
          campaign_id: string | null
          contact_id: string | null
          created_at: string
          expires_at: string | null
          id: string
          import_batch_id: string | null
          origin: string
          phone: string | null
          reason: string | null
          reason_code: string | null
          removal_reason: string | null
          removed_at: string | null
          removed_by: string | null
          source_message_id: string | null
        }
        Insert: {
          blocked_by?: string | null
          campaign_id?: string | null
          contact_id?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          import_batch_id?: string | null
          origin?: string
          phone?: string | null
          reason?: string | null
          reason_code?: string | null
          removal_reason?: string | null
          removed_at?: string | null
          removed_by?: string | null
          source_message_id?: string | null
        }
        Update: {
          blocked_by?: string | null
          campaign_id?: string | null
          contact_id?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          import_batch_id?: string | null
          origin?: string
          phone?: string | null
          reason?: string | null
          reason_code?: string | null
          removal_reason?: string | null
          removed_at?: string | null
          removed_by?: string | null
          source_message_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "talkx_blacklist_blocked_by_fkey"
            columns: ["blocked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_blacklist_blocked_by_fkey"
            columns: ["blocked_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_blacklist_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaign_metrics"
            referencedColumns: ["campaign_id"]
          },
          {
            foreignKeyName: "talkx_blacklist_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaign_metrics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_blacklist_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_blacklist_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_blacklist_reason_code_fk"
            columns: ["reason_code"]
            isOneToOne: false
            referencedRelation: "talkx_suppression_reasons"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "talkx_blacklist_removed_by_fkey"
            columns: ["removed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_blacklist_removed_by_fkey"
            columns: ["removed_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_blacklist_source_message_id_fkey"
            columns: ["source_message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      talkx_campaign_events: {
        Row: {
          actor_id: string | null
          campaign_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string | null
          event_type: string
          id: string
          message: string | null
        }
        Insert: {
          actor_id?: string | null
          campaign_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          event_type: string
          id?: string
          message?: string | null
        }
        Update: {
          actor_id?: string | null
          campaign_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          event_type?: string
          id?: string
          message?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "talkx_campaign_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaign_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaign_events_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaign_metrics"
            referencedColumns: ["campaign_id"]
          },
          {
            foreignKeyName: "talkx_campaign_events_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaign_metrics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaign_events_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      talkx_campaign_segments: {
        Row: {
          campaign_id: string
          created_at: string
          paused_at: string | null
          position: number
          segment_id: string
          status: string
          updated_at: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          paused_at?: string | null
          position: number
          segment_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          paused_at?: string | null
          position?: number
          segment_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "talkx_campaign_segments_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaign_metrics"
            referencedColumns: ["campaign_id"]
          },
          {
            foreignKeyName: "talkx_campaign_segments_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaign_metrics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaign_segments_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaign_segments_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "talkx_segments"
            referencedColumns: ["id"]
          },
        ]
      }
      talkx_campaigns: {
        Row: {
          ab_enabled: boolean
          ab_metric: string
          ab_min_sample: number
          ab_winner_decided_at: string | null
          ab_winner_decided_by: string | null
          ab_winner_variant_id: string | null
          audience_filters: Json
          audience_snapshot_at: string | null
          audience_source: string
          business_hours_only: boolean
          cancelled_at: string | null
          cancelled_by: string | null
          completed_at: string | null
          confirm_consent: boolean
          consent_confirmed_at: string | null
          consent_confirmed_by: string | null
          created_at: string
          created_by: string | null
          delivered_count: number
          description: string | null
          draft_creation_key: string | null
          draft_step: number | null
          failed_count: number
          id: string
          interactive: Json | null
          investment: number | null
          launch_confirmations: Json | null
          launch_confirmed_at: string | null
          launch_confirmed_by: string | null
          launched_at: string | null
          launched_by: string | null
          legal_basis: string | null
          max_per_minute: number | null
          media_type: string | null
          media_url: string | null
          message_template: string
          name: string
          objective: string
          outcome_unknown_count: number
          owner: string | null
          pause_reason: string | null
          paused_at: string | null
          paused_by: string | null
          read_count: number
          recurrence_closed_at: string | null
          recurrence_closed_reason: string | null
          recurrence_end_at: string | null
          recurrence_frequency: string | null
          recurrence_next_campaign_id: string | null
          recurrence_series_id: string | null
          recurrence_weekdays: number[] | null
          replied_count: number
          respect_dnd: boolean
          respect_suppression: boolean
          responsible_id: string | null
          revision: number
          schedule_timezone: string
          scheduled_at: string | null
          segment_id: string | null
          send_interval_max: number
          send_interval_min: number
          send_weekdays: number[] | null
          send_window_end: string | null
          send_window_start: string | null
          sent_count: number
          skipped_count: number
          speed_profile: string
          started_at: string | null
          status: string
          template_id: string | null
          template_version_id: string | null
          total_recipients: number
          typing_delay_max: number
          typing_delay_min: number
          updated_at: string
          variables_config: Json
          whatsapp_connection_id: string | null
          worker_id: string | null
          worker_lease_expires_at: string | null
        }
        Insert: {
          ab_enabled?: boolean
          ab_metric?: string
          ab_min_sample?: number
          ab_winner_decided_at?: string | null
          ab_winner_decided_by?: string | null
          ab_winner_variant_id?: string | null
          audience_filters?: Json
          audience_snapshot_at?: string | null
          audience_source?: string
          business_hours_only?: boolean
          cancelled_at?: string | null
          cancelled_by?: string | null
          completed_at?: string | null
          confirm_consent?: boolean
          consent_confirmed_at?: string | null
          consent_confirmed_by?: string | null
          created_at?: string
          created_by?: string | null
          delivered_count?: number
          description?: string | null
          draft_creation_key?: string | null
          draft_step?: number | null
          failed_count?: number
          id?: string
          interactive?: Json | null
          investment?: number | null
          launch_confirmations?: Json | null
          launch_confirmed_at?: string | null
          launch_confirmed_by?: string | null
          launched_at?: string | null
          launched_by?: string | null
          legal_basis?: string | null
          max_per_minute?: number | null
          media_type?: string | null
          media_url?: string | null
          message_template: string
          name: string
          objective?: string
          outcome_unknown_count?: number
          owner?: string | null
          pause_reason?: string | null
          paused_at?: string | null
          paused_by?: string | null
          read_count?: number
          recurrence_closed_at?: string | null
          recurrence_closed_reason?: string | null
          recurrence_end_at?: string | null
          recurrence_frequency?: string | null
          recurrence_next_campaign_id?: string | null
          recurrence_series_id?: string | null
          recurrence_weekdays?: number[] | null
          replied_count?: number
          respect_dnd?: boolean
          respect_suppression?: boolean
          responsible_id?: string | null
          revision?: number
          schedule_timezone?: string
          scheduled_at?: string | null
          segment_id?: string | null
          send_interval_max?: number
          send_interval_min?: number
          send_weekdays?: number[] | null
          send_window_end?: string | null
          send_window_start?: string | null
          sent_count?: number
          skipped_count?: number
          speed_profile?: string
          started_at?: string | null
          status?: string
          template_id?: string | null
          template_version_id?: string | null
          total_recipients?: number
          typing_delay_max?: number
          typing_delay_min?: number
          updated_at?: string
          variables_config?: Json
          whatsapp_connection_id?: string | null
          worker_id?: string | null
          worker_lease_expires_at?: string | null
        }
        Update: {
          ab_enabled?: boolean
          ab_metric?: string
          ab_min_sample?: number
          ab_winner_decided_at?: string | null
          ab_winner_decided_by?: string | null
          ab_winner_variant_id?: string | null
          audience_filters?: Json
          audience_snapshot_at?: string | null
          audience_source?: string
          business_hours_only?: boolean
          cancelled_at?: string | null
          cancelled_by?: string | null
          completed_at?: string | null
          confirm_consent?: boolean
          consent_confirmed_at?: string | null
          consent_confirmed_by?: string | null
          created_at?: string
          created_by?: string | null
          delivered_count?: number
          description?: string | null
          draft_creation_key?: string | null
          draft_step?: number | null
          failed_count?: number
          id?: string
          interactive?: Json | null
          investment?: number | null
          launch_confirmations?: Json | null
          launch_confirmed_at?: string | null
          launch_confirmed_by?: string | null
          launched_at?: string | null
          launched_by?: string | null
          legal_basis?: string | null
          max_per_minute?: number | null
          media_type?: string | null
          media_url?: string | null
          message_template?: string
          name?: string
          objective?: string
          outcome_unknown_count?: number
          owner?: string | null
          pause_reason?: string | null
          paused_at?: string | null
          paused_by?: string | null
          read_count?: number
          recurrence_closed_at?: string | null
          recurrence_closed_reason?: string | null
          recurrence_end_at?: string | null
          recurrence_frequency?: string | null
          recurrence_next_campaign_id?: string | null
          recurrence_series_id?: string | null
          recurrence_weekdays?: number[] | null
          replied_count?: number
          respect_dnd?: boolean
          respect_suppression?: boolean
          responsible_id?: string | null
          revision?: number
          schedule_timezone?: string
          scheduled_at?: string | null
          segment_id?: string | null
          send_interval_max?: number
          send_interval_min?: number
          send_weekdays?: number[] | null
          send_window_end?: string | null
          send_window_start?: string | null
          sent_count?: number
          skipped_count?: number
          speed_profile?: string
          started_at?: string | null
          status?: string
          template_id?: string | null
          template_version_id?: string | null
          total_recipients?: number
          typing_delay_max?: number
          typing_delay_min?: number
          updated_at?: string
          variables_config?: Json
          whatsapp_connection_id?: string | null
          worker_id?: string | null
          worker_lease_expires_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "talkx_campaigns_ab_winner_decided_by_fkey"
            columns: ["ab_winner_decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaigns_ab_winner_decided_by_fkey"
            columns: ["ab_winner_decided_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaigns_ab_winner_variant_id_fkey"
            columns: ["ab_winner_variant_id"]
            isOneToOne: false
            referencedRelation: "talkx_template_variants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaigns_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaigns_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaigns_consent_confirmed_by_fkey"
            columns: ["consent_confirmed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaigns_consent_confirmed_by_fkey"
            columns: ["consent_confirmed_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaigns_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaigns_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaigns_launch_confirmed_by_fkey"
            columns: ["launch_confirmed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaigns_launch_confirmed_by_fkey"
            columns: ["launch_confirmed_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaigns_launched_by_fkey"
            columns: ["launched_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaigns_launched_by_fkey"
            columns: ["launched_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaigns_owner_fkey"
            columns: ["owner"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaigns_owner_fkey"
            columns: ["owner"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaigns_paused_by_fkey"
            columns: ["paused_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaigns_paused_by_fkey"
            columns: ["paused_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaigns_recurrence_next_campaign_id_fkey"
            columns: ["recurrence_next_campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaign_metrics"
            referencedColumns: ["campaign_id"]
          },
          {
            foreignKeyName: "talkx_campaigns_recurrence_next_campaign_id_fkey"
            columns: ["recurrence_next_campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaign_metrics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaigns_recurrence_next_campaign_id_fkey"
            columns: ["recurrence_next_campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaigns_responsible_id_fkey"
            columns: ["responsible_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaigns_responsible_id_fkey"
            columns: ["responsible_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaigns_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "talkx_segments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaigns_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "talkx_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaigns_template_version_id_fkey"
            columns: ["template_version_id"]
            isOneToOne: false
            referencedRelation: "talkx_template_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaigns_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaigns_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_agent"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaigns_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaigns_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      talkx_compra_evento: {
        Row: {
          atualizado_em: string
          campaign_id: string | null
          champions_pedido_id: string
          conversion_id: string | null
          criado_em: string
          evento_id: string | null
          formalizado_em: string | null
          motivo: string | null
          recipient_id: string | null
          singu_contato_id: string | null
          singu_empresa_id: string | null
          status: string
          valor: number | null
          zapp_contact_id: string | null
        }
        Insert: {
          atualizado_em?: string
          campaign_id?: string | null
          champions_pedido_id: string
          conversion_id?: string | null
          criado_em?: string
          evento_id?: string | null
          formalizado_em?: string | null
          motivo?: string | null
          recipient_id?: string | null
          singu_contato_id?: string | null
          singu_empresa_id?: string | null
          status: string
          valor?: number | null
          zapp_contact_id?: string | null
        }
        Update: {
          atualizado_em?: string
          campaign_id?: string | null
          champions_pedido_id?: string
          conversion_id?: string | null
          criado_em?: string
          evento_id?: string | null
          formalizado_em?: string | null
          motivo?: string | null
          recipient_id?: string | null
          singu_contato_id?: string | null
          singu_empresa_id?: string | null
          status?: string
          valor?: number | null
          zapp_contact_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "talkx_compra_evento_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaign_metrics"
            referencedColumns: ["campaign_id"]
          },
          {
            foreignKeyName: "talkx_compra_evento_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaign_metrics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_compra_evento_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_compra_evento_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "talkx_recipients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_compra_evento_zapp_contact_id_fkey"
            columns: ["zapp_contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      talkx_contact_attributes: {
        Row: {
          avg_ticket: number | null
          city: string | null
          company: string | null
          contact_id: string
          crm_sentiment: string | null
          crm_synced_at: string | null
          last_purchase_at: string | null
          lead_source: string | null
          orders_count: number
          owner_id: string | null
          purchases_synced_at: string | null
          relationship_score: number | null
          relationship_stage: string | null
          rfm_frequency: number | null
          rfm_monetary: number | null
          rfm_recency_days: number | null
          rfm_segment: string | null
          seller_name: string | null
          state: string | null
          total_spent: number
          updated_at: string
        }
        Insert: {
          avg_ticket?: number | null
          city?: string | null
          company?: string | null
          contact_id: string
          crm_sentiment?: string | null
          crm_synced_at?: string | null
          last_purchase_at?: string | null
          lead_source?: string | null
          orders_count?: number
          owner_id?: string | null
          purchases_synced_at?: string | null
          relationship_score?: number | null
          relationship_stage?: string | null
          rfm_frequency?: number | null
          rfm_monetary?: number | null
          rfm_recency_days?: number | null
          rfm_segment?: string | null
          seller_name?: string | null
          state?: string | null
          total_spent?: number
          updated_at?: string
        }
        Update: {
          avg_ticket?: number | null
          city?: string | null
          company?: string | null
          contact_id?: string
          crm_sentiment?: string | null
          crm_synced_at?: string | null
          last_purchase_at?: string | null
          lead_source?: string | null
          orders_count?: number
          owner_id?: string | null
          purchases_synced_at?: string | null
          relationship_score?: number | null
          relationship_stage?: string | null
          rfm_frequency?: number | null
          rfm_monetary?: number | null
          rfm_recency_days?: number | null
          rfm_segment?: string | null
          seller_name?: string | null
          state?: string | null
          total_spent?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "talkx_contact_attributes_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: true
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      talkx_conversions: {
        Row: {
          attribution: Json | null
          campaign_id: string
          created_at: string
          currency: string
          external_ref: string | null
          id: string
          link_id: string | null
          occurred_at: string
          recipient_id: string | null
          source: string | null
          value: number | null
        }
        Insert: {
          attribution?: Json | null
          campaign_id: string
          created_at?: string
          currency?: string
          external_ref?: string | null
          id?: string
          link_id?: string | null
          occurred_at?: string
          recipient_id?: string | null
          source?: string | null
          value?: number | null
        }
        Update: {
          attribution?: Json | null
          campaign_id?: string
          created_at?: string
          currency?: string
          external_ref?: string | null
          id?: string
          link_id?: string | null
          occurred_at?: string
          recipient_id?: string | null
          source?: string | null
          value?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "talkx_conversions_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaign_metrics"
            referencedColumns: ["campaign_id"]
          },
          {
            foreignKeyName: "talkx_conversions_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaign_metrics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_conversions_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_conversions_link_id_fkey"
            columns: ["link_id"]
            isOneToOne: false
            referencedRelation: "talkx_links"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_conversions_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "talkx_recipients"
            referencedColumns: ["id"]
          },
        ]
      }
      talkx_crm_link_issues: {
        Row: {
          attempts: number
          contact_id: string
          detail: string | null
          external_contact_id: string | null
          first_seen_at: string
          last_seen_at: string
          status: string
        }
        Insert: {
          attempts?: number
          contact_id: string
          detail?: string | null
          external_contact_id?: string | null
          first_seen_at?: string
          last_seen_at?: string
          status: string
        }
        Update: {
          attempts?: number
          contact_id?: string
          detail?: string | null
          external_contact_id?: string | null
          first_seen_at?: string
          last_seen_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "talkx_crm_link_issues_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: true
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      talkx_data_jobs: {
        Row: {
          created_at: string
          enabled: boolean
          interval_minutes: number
          job: string
          last_finished_at: string | null
          last_started_at: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          enabled?: boolean
          interval_minutes?: number
          job: string
          last_finished_at?: string | null
          last_started_at?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          interval_minutes?: number
          job?: string
          last_finished_at?: string | null
          last_started_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      talkx_delivery_log: {
        Row: {
          attempt: number
          campaign_id: string | null
          created_at: string
          duration_ms: number | null
          error_code: string | null
          http_status: number | null
          id: string
          outcome: string
          recipient_id: string | null
          stage: string
          worker_id: string | null
        }
        Insert: {
          attempt?: number
          campaign_id?: string | null
          created_at?: string
          duration_ms?: number | null
          error_code?: string | null
          http_status?: number | null
          id?: string
          outcome: string
          recipient_id?: string | null
          stage: string
          worker_id?: string | null
        }
        Update: {
          attempt?: number
          campaign_id?: string | null
          created_at?: string
          duration_ms?: number | null
          error_code?: string | null
          http_status?: number | null
          id?: string
          outcome?: string
          recipient_id?: string | null
          stage?: string
          worker_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "talkx_delivery_log_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaign_metrics"
            referencedColumns: ["campaign_id"]
          },
          {
            foreignKeyName: "talkx_delivery_log_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaign_metrics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_delivery_log_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_delivery_log_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "talkx_recipients"
            referencedColumns: ["id"]
          },
        ]
      }
      talkx_help_views: {
        Row: {
          article_id: string
          id: number
          user_id: string
          viewed_at: string
        }
        Insert: {
          article_id: string
          id?: never
          user_id?: string
          viewed_at?: string
        }
        Update: {
          article_id?: string
          id?: never
          user_id?: string
          viewed_at?: string
        }
        Relationships: []
      }
      talkx_link_clicks: {
        Row: {
          clicked_at: string
          id: string
          ip_hash: string | null
          link_id: string
          recipient_id: string | null
          ua: string | null
        }
        Insert: {
          clicked_at?: string
          id?: string
          ip_hash?: string | null
          link_id: string
          recipient_id?: string | null
          ua?: string | null
        }
        Update: {
          clicked_at?: string
          id?: string
          ip_hash?: string | null
          link_id?: string
          recipient_id?: string | null
          ua?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "talkx_link_clicks_link_id_fkey"
            columns: ["link_id"]
            isOneToOne: false
            referencedRelation: "talkx_links"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_link_clicks_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "talkx_recipients"
            referencedColumns: ["id"]
          },
        ]
      }
      talkx_links: {
        Row: {
          campaign_id: string
          created_at: string
          created_by: string | null
          id: string
          label: string
          slug: string
          target_url: string
          utm_campaign: string | null
          utm_content: string | null
          utm_medium: string | null
          utm_source: string | null
          utm_term: string | null
        }
        Insert: {
          campaign_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          label: string
          slug: string
          target_url: string
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
        }
        Update: {
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          label?: string
          slug?: string
          target_url?: string
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "talkx_links_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaign_metrics"
            referencedColumns: ["campaign_id"]
          },
          {
            foreignKeyName: "talkx_links_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaign_metrics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_links_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_links_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_links_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      talkx_optout_keywords: {
        Row: {
          active: boolean
          created_at: string
          created_by: string | null
          keyword: string
          match_mode: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          keyword: string
          match_mode?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          keyword?: string
          match_mode?: string
        }
        Relationships: [
          {
            foreignKeyName: "talkx_optout_keywords_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_optout_keywords_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      talkx_recipients: {
        Row: {
          attempt_count: number
          campaign_id: string
          click_count: number
          clicked_at: string | null
          contact_id: string
          created_at: string
          delivered_at: string | null
          delivery_attempt_count: number
          delivery_claim_expires_at: string | null
          delivery_claim_token: string | null
          delivery_claimed_at: string | null
          delivery_claimed_by: string | null
          delivery_last_claim_token: string | null
          error_message: string | null
          external_id: string | null
          failed_at: string | null
          id: string
          manual_retry_count: number
          media_type_snapshot: string | null
          media_url_snapshot: string | null
          message_snapshot_at: string | null
          personalized_message: string | null
          provider_dispatch_started_at: string | null
          read_at: string | null
          replied_at: string | null
          reply_message_id: string | null
          retry_after: string | null
          segment_id: string | null
          sent_at: string | null
          status: string
          status_changed_at: string
          updated_at: string
          variant_id: string | null
          variant_id_snapshot: string | null
        }
        Insert: {
          attempt_count?: number
          campaign_id: string
          click_count?: number
          clicked_at?: string | null
          contact_id: string
          created_at?: string
          delivered_at?: string | null
          delivery_attempt_count?: number
          delivery_claim_expires_at?: string | null
          delivery_claim_token?: string | null
          delivery_claimed_at?: string | null
          delivery_claimed_by?: string | null
          delivery_last_claim_token?: string | null
          error_message?: string | null
          external_id?: string | null
          failed_at?: string | null
          id?: string
          manual_retry_count?: number
          media_type_snapshot?: string | null
          media_url_snapshot?: string | null
          message_snapshot_at?: string | null
          personalized_message?: string | null
          provider_dispatch_started_at?: string | null
          read_at?: string | null
          replied_at?: string | null
          reply_message_id?: string | null
          retry_after?: string | null
          segment_id?: string | null
          sent_at?: string | null
          status?: string
          status_changed_at?: string
          updated_at?: string
          variant_id?: string | null
          variant_id_snapshot?: string | null
        }
        Update: {
          attempt_count?: number
          campaign_id?: string
          click_count?: number
          clicked_at?: string | null
          contact_id?: string
          created_at?: string
          delivered_at?: string | null
          delivery_attempt_count?: number
          delivery_claim_expires_at?: string | null
          delivery_claim_token?: string | null
          delivery_claimed_at?: string | null
          delivery_claimed_by?: string | null
          delivery_last_claim_token?: string | null
          error_message?: string | null
          external_id?: string | null
          failed_at?: string | null
          id?: string
          manual_retry_count?: number
          media_type_snapshot?: string | null
          media_url_snapshot?: string | null
          message_snapshot_at?: string | null
          personalized_message?: string | null
          provider_dispatch_started_at?: string | null
          read_at?: string | null
          replied_at?: string | null
          reply_message_id?: string | null
          retry_after?: string | null
          segment_id?: string | null
          sent_at?: string | null
          status?: string
          status_changed_at?: string
          updated_at?: string
          variant_id?: string | null
          variant_id_snapshot?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "talkx_recipients_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaign_metrics"
            referencedColumns: ["campaign_id"]
          },
          {
            foreignKeyName: "talkx_recipients_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaign_metrics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_recipients_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_recipients_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_recipients_reply_message_id_fkey"
            columns: ["reply_message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_recipients_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "talkx_template_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      talkx_segment_count_history: {
        Row: {
          captured_at: string
          contact_count: number
          counted_on: string
          id: string
          revision: number | null
          segment_id: string
        }
        Insert: {
          captured_at?: string
          contact_count?: number
          counted_on: string
          id?: string
          revision?: number | null
          segment_id: string
        }
        Update: {
          captured_at?: string
          contact_count?: number
          counted_on?: string
          id?: string
          revision?: number | null
          segment_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "talkx_segment_count_history_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "talkx_segments"
            referencedColumns: ["id"]
          },
        ]
      }
      talkx_segment_fields: {
        Row: {
          category: string
          enabled: boolean
          expr: string
          field: string
          kind: string
          ops: string[]
          source: string
        }
        Insert: {
          category: string
          enabled?: boolean
          expr: string
          field: string
          kind: string
          ops: string[]
          source?: string
        }
        Update: {
          category?: string
          enabled?: boolean
          expr?: string
          field?: string
          kind?: string
          ops?: string[]
          source?: string
        }
        Relationships: []
      }
      talkx_segment_library_history: {
        Row: {
          active_segments: number
          captured_at: string
          conversions: number
          counted_on: string
          crm360_segments: number
          deliveries: number
          total_segments: number
        }
        Insert: {
          active_segments?: number
          captured_at?: string
          conversions?: number
          counted_on: string
          crm360_segments?: number
          deliveries?: number
          total_segments?: number
        }
        Update: {
          active_segments?: number
          captured_at?: string
          conversions?: number
          counted_on?: string
          crm360_segments?: number
          deliveries?: number
          total_segments?: number
        }
        Relationships: []
      }
      talkx_segment_versions: {
        Row: {
          created_at: string
          created_by: string | null
          estimated_count: number
          id: string
          note: string | null
          rules: Json
          segment_id: string
          version_no: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          estimated_count?: number
          id?: string
          note?: string | null
          rules: Json
          segment_id: string
          version_no: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          estimated_count?: number
          id?: string
          note?: string | null
          rules?: Json
          segment_id?: string
          version_no?: number
        }
        Relationships: [
          {
            foreignKeyName: "talkx_segment_versions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_segment_versions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_segment_versions_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "talkx_segments"
            referencedColumns: ["id"]
          },
        ]
      }
      talkx_segments: {
        Row: {
          archived_at: string | null
          color: string | null
          created_at: string
          created_by: string | null
          description: string | null
          details: string | null
          draft_rules: Json | null
          draft_saved_at: string | null
          estimated_count: number
          icon: string | null
          id: string
          is_favorite: boolean
          last_used_at: string | null
          name: string
          origin: string
          published_at: string | null
          published_by: string | null
          revision: number
          rules: Json
          status: string
          tags: string[]
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          color?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          details?: string | null
          draft_rules?: Json | null
          draft_saved_at?: string | null
          estimated_count?: number
          icon?: string | null
          id?: string
          is_favorite?: boolean
          last_used_at?: string | null
          name: string
          origin?: string
          published_at?: string | null
          published_by?: string | null
          revision?: number
          rules?: Json
          status?: string
          tags?: string[]
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          color?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          details?: string | null
          draft_rules?: Json | null
          draft_saved_at?: string | null
          estimated_count?: number
          icon?: string | null
          id?: string
          is_favorite?: boolean
          last_used_at?: string | null
          name?: string
          origin?: string
          published_at?: string | null
          published_by?: string | null
          revision?: number
          rules?: Json
          status?: string
          tags?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "talkx_segments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_segments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_segments_published_by_fkey"
            columns: ["published_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_segments_published_by_fkey"
            columns: ["published_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      talkx_settings: {
        Row: {
          description: string | null
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          description?: string | null
          key: string
          updated_at?: string
          value: Json
        }
        Update: {
          description?: string | null
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      talkx_storage_purge_queue: {
        Row: {
          attempts: number
          bucket_id: string
          enqueued_at: string
          id: string
          last_error: string | null
          object_id: string | null
          object_name: string
          processed_at: string | null
          reason: string
        }
        Insert: {
          attempts?: number
          bucket_id: string
          enqueued_at?: string
          id?: string
          last_error?: string | null
          object_id?: string | null
          object_name: string
          processed_at?: string | null
          reason?: string
        }
        Update: {
          attempts?: number
          bucket_id?: string
          enqueued_at?: string
          id?: string
          last_error?: string | null
          object_id?: string | null
          object_name?: string
          processed_at?: string | null
          reason?: string
        }
        Relationships: []
      }
      talkx_suppression_reasons: {
        Row: {
          active: boolean
          code: string
          created_at: string
          created_by: string | null
          is_system: boolean
          label: string
          sort_order: number
          tone: string
        }
        Insert: {
          active?: boolean
          code: string
          created_at?: string
          created_by?: string | null
          is_system?: boolean
          label: string
          sort_order?: number
          tone?: string
        }
        Update: {
          active?: boolean
          code?: string
          created_at?: string
          created_by?: string | null
          is_system?: boolean
          label?: string
          sort_order?: number
          tone?: string
        }
        Relationships: []
      }
      talkx_template_variants: {
        Row: {
          content: string
          created_at: string
          id: string
          label: string
          media_type: string | null
          media_url: string | null
          template_id: string
          weight: number
        }
        Insert: {
          content: string
          created_at?: string
          id?: string
          label: string
          media_type?: string | null
          media_url?: string | null
          template_id: string
          weight?: number
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          label?: string
          media_type?: string | null
          media_url?: string | null
          template_id?: string
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "talkx_template_variants_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "talkx_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      talkx_template_versions: {
        Row: {
          category: string
          content: string
          created_at: string
          custom_variables: string[]
          description: string | null
          id: string
          media_type: string | null
          media_url: string | null
          name: string
          note: string | null
          saved_by: string | null
          status: string
          tags: string[]
          template_id: string
          version_number: number
        }
        Insert: {
          category: string
          content: string
          created_at?: string
          custom_variables?: string[]
          description?: string | null
          id?: string
          media_type?: string | null
          media_url?: string | null
          name: string
          note?: string | null
          saved_by?: string | null
          status?: string
          tags?: string[]
          template_id: string
          version_number: number
        }
        Update: {
          category?: string
          content?: string
          created_at?: string
          custom_variables?: string[]
          description?: string | null
          id?: string
          media_type?: string | null
          media_url?: string | null
          name?: string
          note?: string | null
          saved_by?: string | null
          status?: string
          tags?: string[]
          template_id?: string
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "talkx_template_versions_saved_by_fkey"
            columns: ["saved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_template_versions_saved_by_fkey"
            columns: ["saved_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_template_versions_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "talkx_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      talkx_templates: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          archived_at: string | null
          category: string
          channel: string
          content: string
          created_at: string
          created_by: string | null
          current_version_id: string | null
          custom_variables: string[]
          description: string | null
          icon: string | null
          id: string
          interactive: Json | null
          media_file_name: string | null
          media_height: number | null
          media_size_bytes: number | null
          media_type: string | null
          media_url: string | null
          media_width: number | null
          name: string
          rejection_reason: string | null
          status: string
          tags: string[]
          updated_at: string
          use_count: number
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          archived_at?: string | null
          category?: string
          channel?: string
          content: string
          created_at?: string
          created_by?: string | null
          current_version_id?: string | null
          custom_variables?: string[]
          description?: string | null
          icon?: string | null
          id?: string
          interactive?: Json | null
          media_file_name?: string | null
          media_height?: number | null
          media_size_bytes?: number | null
          media_type?: string | null
          media_url?: string | null
          media_width?: number | null
          name: string
          rejection_reason?: string | null
          status?: string
          tags?: string[]
          updated_at?: string
          use_count?: number
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          archived_at?: string | null
          category?: string
          channel?: string
          content?: string
          created_at?: string
          created_by?: string | null
          current_version_id?: string | null
          custom_variables?: string[]
          description?: string | null
          icon?: string | null
          id?: string
          interactive?: Json | null
          media_file_name?: string | null
          media_height?: number | null
          media_size_bytes?: number | null
          media_type?: string | null
          media_url?: string | null
          media_width?: number | null
          name?: string
          rejection_reason?: string | null
          status?: string
          tags?: string[]
          updated_at?: string
          use_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "talkx_templates_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_templates_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_templates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_templates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_templates_current_version_id_fkey"
            columns: ["current_version_id"]
            isOneToOne: false
            referencedRelation: "talkx_template_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      talkx_test_send_claims: {
        Row: {
          created_at: string
          id: string
          provider_message_id: string | null
          request_key: string
          sent_at: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          provider_message_id?: string | null
          request_key: string
          sent_at?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          provider_message_id?: string | null
          request_key?: string
          sent_at?: string | null
        }
        Relationships: []
      }
      talkx_test_sends: {
        Row: {
          campaign_id: string | null
          connection_id: string
          created_at: string
          created_by: string | null
          error: string | null
          id: string
          provider_message_id: string | null
          status: string
          template_id: string | null
          to_phone: string
        }
        Insert: {
          campaign_id?: string | null
          connection_id: string
          created_at?: string
          created_by?: string | null
          error?: string | null
          id?: string
          provider_message_id?: string | null
          status?: string
          template_id?: string | null
          to_phone: string
        }
        Update: {
          campaign_id?: string | null
          connection_id?: string
          created_at?: string
          created_by?: string | null
          error?: string | null
          id?: string
          provider_message_id?: string | null
          status?: string
          template_id?: string | null
          to_phone?: string
        }
        Relationships: [
          {
            foreignKeyName: "talkx_test_sends_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaign_metrics"
            referencedColumns: ["campaign_id"]
          },
          {
            foreignKeyName: "talkx_test_sends_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaign_metrics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_test_sends_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_test_sends_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_test_sends_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_agent"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_test_sends_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_test_sends_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_test_sends_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "talkx_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      tarefa_anexos: {
        Row: {
          caminho: string
          criado_em: string
          enviado_por_id: string
          hash_sha256: string | null
          id: string
          nome: string | null
          tamanho_bytes: number | null
          tarefa_id: string
          tipo: string | null
        }
        Insert: {
          caminho: string
          criado_em?: string
          enviado_por_id: string
          hash_sha256?: string | null
          id?: string
          nome?: string | null
          tamanho_bytes?: number | null
          tarefa_id: string
          tipo?: string | null
        }
        Update: {
          caminho?: string
          criado_em?: string
          enviado_por_id?: string
          hash_sha256?: string | null
          id?: string
          nome?: string | null
          tamanho_bytes?: number | null
          tarefa_id?: string
          tipo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tarefa_anexos_tarefa_id_fkey"
            columns: ["tarefa_id"]
            isOneToOne: false
            referencedRelation: "tarefas"
            referencedColumns: ["id"]
          },
        ]
      }
      tarefa_carteira: {
        Row: {
          atualizado_em: string
          origem_evento_id: string | null
          singu_empresa_id: string
          transferida_em: string
          vendedor_colaborador_id: string | null
        }
        Insert: {
          atualizado_em?: string
          origem_evento_id?: string | null
          singu_empresa_id: string
          transferida_em: string
          vendedor_colaborador_id?: string | null
        }
        Update: {
          atualizado_em?: string
          origem_evento_id?: string | null
          singu_empresa_id?: string
          transferida_em?: string
          vendedor_colaborador_id?: string | null
        }
        Relationships: []
      }
      tarefa_checklist: {
        Row: {
          feito: boolean
          feito_em: string | null
          feito_por_id: string | null
          id: string
          item: string
          obrigatorio: boolean
          posicao: number
          tarefa_id: string
        }
        Insert: {
          feito?: boolean
          feito_em?: string | null
          feito_por_id?: string | null
          id?: string
          item: string
          obrigatorio?: boolean
          posicao?: number
          tarefa_id: string
        }
        Update: {
          feito?: boolean
          feito_em?: string | null
          feito_por_id?: string | null
          id?: string
          item?: string
          obrigatorio?: boolean
          posicao?: number
          tarefa_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tarefa_checklist_tarefa_id_fkey"
            columns: ["tarefa_id"]
            isOneToOne: false
            referencedRelation: "tarefas"
            referencedColumns: ["id"]
          },
        ]
      }
      tarefa_colunas: {
        Row: {
          ativo: boolean
          id: string
          limite_cartoes: number | null
          nome: string
          posicao: number
          quadro_id: string
          status: string
        }
        Insert: {
          ativo?: boolean
          id?: string
          limite_cartoes?: number | null
          nome: string
          posicao?: number
          quadro_id: string
          status: string
        }
        Update: {
          ativo?: boolean
          id?: string
          limite_cartoes?: number | null
          nome?: string
          posicao?: number
          quadro_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "tarefa_colunas_quadro_id_fkey"
            columns: ["quadro_id"]
            isOneToOne: false
            referencedRelation: "tarefa_quadros"
            referencedColumns: ["id"]
          },
        ]
      }
      tarefa_comentarios: {
        Row: {
          autor_id: string | null
          autor_tipo: string
          criado_em: string
          id: string
          mencoes: string[]
          robo_id: string | null
          tarefa_id: string
          texto: string
        }
        Insert: {
          autor_id?: string | null
          autor_tipo?: string
          criado_em?: string
          id?: string
          mencoes?: string[]
          robo_id?: string | null
          tarefa_id: string
          texto: string
        }
        Update: {
          autor_id?: string | null
          autor_tipo?: string
          criado_em?: string
          id?: string
          mencoes?: string[]
          robo_id?: string | null
          tarefa_id?: string
          texto?: string
        }
        Relationships: [
          {
            foreignKeyName: "tarefa_comentarios_tarefa_id_fkey"
            columns: ["tarefa_id"]
            isOneToOne: false
            referencedRelation: "tarefas"
            referencedColumns: ["id"]
          },
        ]
      }
      tarefa_config: {
        Row: {
          atualizado_em: string
          chave: string
          descricao: string | null
          valor: Json
        }
        Insert: {
          atualizado_em?: string
          chave: string
          descricao?: string | null
          valor: Json
        }
        Update: {
          atualizado_em?: string
          chave?: string
          descricao?: string | null
          valor?: Json
        }
        Relationships: []
      }
      tarefa_eventos: {
        Row: {
          autor_id: string | null
          criado_em: string
          dados: Json
          seq: number
          tarefa_id: string
          tipo: string
          versao: number
        }
        Insert: {
          autor_id?: string | null
          criado_em?: string
          dados?: Json
          seq?: never
          tarefa_id: string
          tipo: string
          versao: number
        }
        Update: {
          autor_id?: string | null
          criado_em?: string
          dados?: Json
          seq?: never
          tarefa_id?: string
          tipo?: string
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "tarefa_eventos_tarefa_id_fkey"
            columns: ["tarefa_id"]
            isOneToOne: false
            referencedRelation: "tarefas"
            referencedColumns: ["id"]
          },
        ]
      }
      tarefa_feriados: {
        Row: {
          atualizado_em: string
          cidade: string | null
          data: string
          dp_feriado_id: string | null
          id: string
          nome: string | null
          origem: string | null
          removido_em: string | null
          uf: string | null
        }
        Insert: {
          atualizado_em?: string
          cidade?: string | null
          data: string
          dp_feriado_id?: string | null
          id?: string
          nome?: string | null
          origem?: string | null
          removido_em?: string | null
          uf?: string | null
        }
        Update: {
          atualizado_em?: string
          cidade?: string | null
          data?: string
          dp_feriado_id?: string | null
          id?: string
          nome?: string | null
          origem?: string | null
          removido_em?: string | null
          uf?: string | null
        }
        Relationships: []
      }
      tarefa_inbox: {
        Row: {
          dados: Json
          evento_id: string
          origem: string | null
          processado_em: string | null
          recebido_em: string
          resultado: Json | null
          tipo: string
        }
        Insert: {
          dados?: Json
          evento_id: string
          origem?: string | null
          processado_em?: string | null
          recebido_em?: string
          resultado?: Json | null
          tipo: string
        }
        Update: {
          dados?: Json
          evento_id?: string
          origem?: string | null
          processado_em?: string | null
          recebido_em?: string
          resultado?: Json | null
          tipo?: string
        }
        Relationships: []
      }
      tarefa_modelos_aviso: {
        Row: {
          aprovado_em: string | null
          aprovado_por_id: string | null
          ativo: boolean
          canal: string
          criado_em: string
          id: string
          nome: string
          sistema: string
          texto: string
        }
        Insert: {
          aprovado_em?: string | null
          aprovado_por_id?: string | null
          ativo?: boolean
          canal?: string
          criado_em?: string
          id?: string
          nome: string
          sistema: string
          texto: string
        }
        Update: {
          aprovado_em?: string | null
          aprovado_por_id?: string | null
          ativo?: boolean
          canal?: string
          criado_em?: string
          id?: string
          nome?: string
          sistema?: string
          texto?: string
        }
        Relationships: []
      }
      tarefa_motivos_cancelamento: {
        Row: {
          ativo: boolean
          criado_em: string
          id: string
          motivo: string
          posicao: number
          quadro_id: string | null
        }
        Insert: {
          ativo?: boolean
          criado_em?: string
          id?: string
          motivo: string
          posicao?: number
          quadro_id?: string | null
        }
        Update: {
          ativo?: boolean
          criado_em?: string
          id?: string
          motivo?: string
          posicao?: number
          quadro_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tarefa_motivos_cancelamento_quadro_id_fkey"
            columns: ["quadro_id"]
            isOneToOne: false
            referencedRelation: "tarefa_quadros"
            referencedColumns: ["id"]
          },
        ]
      }
      tarefa_papeis_vagos: {
        Row: {
          aberta_em: string
          escopo: string
          fechada_em: string | null
          papel: string
          sistema: string | null
          tarefa_id: string
        }
        Insert: {
          aberta_em?: string
          escopo: string
          fechada_em?: string | null
          papel: string
          sistema?: string | null
          tarefa_id: string
        }
        Update: {
          aberta_em?: string
          escopo?: string
          fechada_em?: string | null
          papel?: string
          sistema?: string | null
          tarefa_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tarefa_papeis_vagos_tarefa_id_fkey"
            columns: ["tarefa_id"]
            isOneToOne: true
            referencedRelation: "tarefas"
            referencedColumns: ["id"]
          },
        ]
      }
      tarefa_quadros: {
        Row: {
          ativo: boolean
          cargo_id: string | null
          criado_em: string
          departamento_id: string | null
          distribuicao: string
          exigir_resultado: string
          id: string
          limite_por_pessoa: number | null
          nome: string
          posicao: number
          sistema: string
          slug: string | null
          time_id: string
          tipo: string
        }
        Insert: {
          ativo?: boolean
          cargo_id?: string | null
          criado_em?: string
          departamento_id?: string | null
          distribuicao?: string
          exigir_resultado?: string
          id?: string
          limite_por_pessoa?: number | null
          nome: string
          posicao?: number
          sistema: string
          slug?: string | null
          time_id: string
          tipo?: string
        }
        Update: {
          ativo?: boolean
          cargo_id?: string | null
          criado_em?: string
          departamento_id?: string | null
          distribuicao?: string
          exigir_resultado?: string
          id?: string
          limite_por_pessoa?: number | null
          nome?: string
          posicao?: number
          sistema?: string
          slug?: string | null
          time_id?: string
          tipo?: string
        }
        Relationships: []
      }
      tarefa_robo_execucoes: {
        Row: {
          chave_unica: string
          criado_em: string
          dados: Json
          gatilho: string
          id: string
          profundidade: number
          proxima_em: string
          robo_id: string
          robo_versao: number
          status: string
          tarefa_alerta_id: string | null
          tarefa_id: string
          tentativas: number
          terminada_em: string | null
          ultimo_erro: string | null
        }
        Insert: {
          chave_unica: string
          criado_em?: string
          dados?: Json
          gatilho: string
          id?: string
          profundidade?: number
          proxima_em?: string
          robo_id: string
          robo_versao: number
          status?: string
          tarefa_alerta_id?: string | null
          tarefa_id: string
          tentativas?: number
          terminada_em?: string | null
          ultimo_erro?: string | null
        }
        Update: {
          chave_unica?: string
          criado_em?: string
          dados?: Json
          gatilho?: string
          id?: string
          profundidade?: number
          proxima_em?: string
          robo_id?: string
          robo_versao?: number
          status?: string
          tarefa_alerta_id?: string | null
          tarefa_id?: string
          tentativas?: number
          terminada_em?: string | null
          ultimo_erro?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tarefa_robo_execucoes_robo_id_fkey"
            columns: ["robo_id"]
            isOneToOne: false
            referencedRelation: "tarefa_robos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tarefa_robo_execucoes_tarefa_alerta_id_fkey"
            columns: ["tarefa_alerta_id"]
            isOneToOne: false
            referencedRelation: "tarefas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tarefa_robo_execucoes_tarefa_id_fkey"
            columns: ["tarefa_id"]
            isOneToOne: false
            referencedRelation: "tarefas"
            referencedColumns: ["id"]
          },
        ]
      }
      tarefa_robo_passos: {
        Row: {
          acao: string | null
          criado_em: string
          detalhe: Json
          erro: string | null
          execucao_id: string
          id: number
          ordem: number
          status: string
          tentativa: number
        }
        Insert: {
          acao?: string | null
          criado_em?: string
          detalhe?: Json
          erro?: string | null
          execucao_id: string
          id?: never
          ordem: number
          status: string
          tentativa: number
        }
        Update: {
          acao?: string | null
          criado_em?: string
          detalhe?: Json
          erro?: string | null
          execucao_id?: string
          id?: never
          ordem?: number
          status?: string
          tentativa?: number
        }
        Relationships: [
          {
            foreignKeyName: "tarefa_robo_passos_execucao_id_fkey"
            columns: ["execucao_id"]
            isOneToOne: false
            referencedRelation: "tarefa_robo_execucoes"
            referencedColumns: ["id"]
          },
        ]
      }
      tarefa_robo_versoes: {
        Row: {
          dados: Json
          gravado_em: string
          robo_id: string
          versao: number
        }
        Insert: {
          dados: Json
          gravado_em?: string
          robo_id: string
          versao: number
        }
        Update: {
          dados?: Json
          gravado_em?: string
          robo_id?: string
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "tarefa_robo_versoes_robo_id_fkey"
            columns: ["robo_id"]
            isOneToOne: false
            referencedRelation: "tarefa_robos"
            referencedColumns: ["id"]
          },
        ]
      }
      tarefa_robos: {
        Row: {
          acoes: Json
          ativo: boolean
          atualizado_em: string
          campo: string | null
          chave_negocio: string | null
          coluna_id: string | null
          condicao: Json
          criado_em: string
          evento: string | null
          gatilho: string
          id: string
          nome: string
          quadro_id: string | null
          regra_id: string | null
          sistema: string
          versao: number
        }
        Insert: {
          acoes: Json
          ativo?: boolean
          atualizado_em?: string
          campo?: string | null
          chave_negocio?: string | null
          coluna_id?: string | null
          condicao?: Json
          criado_em?: string
          evento?: string | null
          gatilho: string
          id?: string
          nome: string
          quadro_id?: string | null
          regra_id?: string | null
          sistema: string
          versao?: number
        }
        Update: {
          acoes?: Json
          ativo?: boolean
          atualizado_em?: string
          campo?: string | null
          chave_negocio?: string | null
          coluna_id?: string | null
          condicao?: Json
          criado_em?: string
          evento?: string | null
          gatilho?: string
          id?: string
          nome?: string
          quadro_id?: string | null
          regra_id?: string | null
          sistema?: string
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "tarefa_robos_coluna_id_fkey"
            columns: ["coluna_id"]
            isOneToOne: false
            referencedRelation: "tarefa_colunas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tarefa_robos_quadro_id_fkey"
            columns: ["quadro_id"]
            isOneToOne: false
            referencedRelation: "tarefa_quadros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tarefa_robos_regra_id_fkey"
            columns: ["regra_id"]
            isOneToOne: false
            referencedRelation: "regras_tarefa"
            referencedColumns: ["id"]
          },
        ]
      }
      tarefa_rodizio_posicao: {
        Row: {
          atualizado_em: string
          chave: string
          ultimo_colaborador_id: string | null
        }
        Insert: {
          atualizado_em?: string
          chave: string
          ultimo_colaborador_id?: string | null
        }
        Update: {
          atualizado_em?: string
          chave?: string
          ultimo_colaborador_id?: string | null
        }
        Relationships: []
      }
      tarefa_times_dp: {
        Row: {
          atualizado_em: string
          dp_departamento: string
          time_id: string
        }
        Insert: {
          atualizado_em?: string
          dp_departamento: string
          time_id: string
        }
        Update: {
          atualizado_em?: string
          dp_departamento?: string
          time_id?: string
        }
        Relationships: []
      }
      tarefas: {
        Row: {
          avisado_em: string | null
          campos_travados: string[]
          chave_idempotencia: string | null
          coluna_id: string | null
          coluna_retida_id: string | null
          compra_id: string | null
          concluida_em: string | null
          conclusao: string
          created_at: string
          criado_por_id: string | null
          cronometro_iniciado_em: string | null
          descricao: string | null
          estimativa_minutos: number | null
          etiquetas: string[]
          evento_conclusao: string | null
          fim_previsto: string | null
          id: string
          iniciada_em: string | null
          inicio_previsto: string | null
          item_id: string | null
          lembrar_em: string | null
          motivo_cancelamento: string | null
          motivo_espera: string | null
          origem_evento: string | null
          origem_evento_id: string | null
          os_id: string | null
          pedido_id: string | null
          posicao: number
          prazo: string | null
          prioridade: string
          quadro_id: string | null
          recurso_id: string | null
          ref_id: string | null
          ref_tipo: string | null
          regra_id: string | null
          responsavel_id: string | null
          responsavel_origem: string | null
          resultado: string | null
          sistema: string
          sla_horas_uteis: number | null
          status: string
          status_mudou_em: string
          tarefa_mae_id: string | null
          tarefa_mae_sistema: string | null
          tempo_gasto_minutos: number
          time_id: string | null
          tipo: string
          titulo: string
          updated_at: string
          versao: number
        }
        Insert: {
          avisado_em?: string | null
          campos_travados?: string[]
          chave_idempotencia?: string | null
          coluna_id?: string | null
          coluna_retida_id?: string | null
          compra_id?: string | null
          concluida_em?: string | null
          conclusao?: string
          created_at?: string
          criado_por_id?: string | null
          cronometro_iniciado_em?: string | null
          descricao?: string | null
          estimativa_minutos?: number | null
          etiquetas?: string[]
          evento_conclusao?: string | null
          fim_previsto?: string | null
          id?: string
          iniciada_em?: string | null
          inicio_previsto?: string | null
          item_id?: string | null
          lembrar_em?: string | null
          motivo_cancelamento?: string | null
          motivo_espera?: string | null
          origem_evento?: string | null
          origem_evento_id?: string | null
          os_id?: string | null
          pedido_id?: string | null
          posicao?: number
          prazo?: string | null
          prioridade?: string
          quadro_id?: string | null
          recurso_id?: string | null
          ref_id?: string | null
          ref_tipo?: string | null
          regra_id?: string | null
          responsavel_id?: string | null
          responsavel_origem?: string | null
          resultado?: string | null
          sistema: string
          sla_horas_uteis?: number | null
          status?: string
          status_mudou_em?: string
          tarefa_mae_id?: string | null
          tarefa_mae_sistema?: string | null
          tempo_gasto_minutos?: number
          time_id?: string | null
          tipo?: string
          titulo: string
          updated_at?: string
          versao?: number
        }
        Update: {
          avisado_em?: string | null
          campos_travados?: string[]
          chave_idempotencia?: string | null
          coluna_id?: string | null
          coluna_retida_id?: string | null
          compra_id?: string | null
          concluida_em?: string | null
          conclusao?: string
          created_at?: string
          criado_por_id?: string | null
          cronometro_iniciado_em?: string | null
          descricao?: string | null
          estimativa_minutos?: number | null
          etiquetas?: string[]
          evento_conclusao?: string | null
          fim_previsto?: string | null
          id?: string
          iniciada_em?: string | null
          inicio_previsto?: string | null
          item_id?: string | null
          lembrar_em?: string | null
          motivo_cancelamento?: string | null
          motivo_espera?: string | null
          origem_evento?: string | null
          origem_evento_id?: string | null
          os_id?: string | null
          pedido_id?: string | null
          posicao?: number
          prazo?: string | null
          prioridade?: string
          quadro_id?: string | null
          recurso_id?: string | null
          ref_id?: string | null
          ref_tipo?: string | null
          regra_id?: string | null
          responsavel_id?: string | null
          responsavel_origem?: string | null
          resultado?: string | null
          sistema?: string
          sla_horas_uteis?: number | null
          status?: string
          status_mudou_em?: string
          tarefa_mae_id?: string | null
          tarefa_mae_sistema?: string | null
          tempo_gasto_minutos?: number
          time_id?: string | null
          tipo?: string
          titulo?: string
          updated_at?: string
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "tarefas_coluna_id_fkey"
            columns: ["coluna_id"]
            isOneToOne: false
            referencedRelation: "tarefa_colunas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tarefas_coluna_retida_id_fkey"
            columns: ["coluna_retida_id"]
            isOneToOne: false
            referencedRelation: "tarefa_colunas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tarefas_quadro_id_fkey"
            columns: ["quadro_id"]
            isOneToOne: false
            referencedRelation: "tarefa_quadros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tarefas_regra_id_fkey"
            columns: ["regra_id"]
            isOneToOne: false
            referencedRelation: "regras_tarefa"
            referencedColumns: ["id"]
          },
        ]
      }
      team_chat_media_acl_r2_db_020_rb: {
        Row: {
          media_bucket: string | null
          media_path: string | null
          media_type: string | null
          message_id: string
          recorded_at: string
        }
        Insert: {
          media_bucket?: string | null
          media_path?: string | null
          media_type?: string | null
          message_id: string
          recorded_at?: string
        }
        Update: {
          media_bucket?: string | null
          media_path?: string | null
          media_type?: string | null
          message_id?: string
          recorded_at?: string
        }
        Relationships: []
      }
      team_conversation_members: {
        Row: {
          conversation_id: string
          id: string
          is_archived: boolean
          is_muted: boolean | null
          is_pinned: boolean
          joined_at: string
          last_read_at: string | null
          member_role: string
          profile_id: string
        }
        Insert: {
          conversation_id: string
          id?: string
          is_archived?: boolean
          is_muted?: boolean | null
          is_pinned?: boolean
          joined_at?: string
          last_read_at?: string | null
          member_role?: string
          profile_id: string
        }
        Update: {
          conversation_id?: string
          id?: string
          is_archived?: boolean
          is_muted?: boolean | null
          is_pinned?: boolean
          joined_at?: string
          last_read_at?: string | null
          member_role?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_conversation_members_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "team_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_conversation_members_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_conversation_members_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      team_conversations: {
        Row: {
          avatar_url: string | null
          created_at: string
          created_by: string | null
          department_id: string | null
          direct_member_a: string | null
          direct_member_b: string | null
          id: string
          metadata: Json
          name: string | null
          type: string
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          created_by?: string | null
          department_id?: string | null
          direct_member_a?: string | null
          direct_member_b?: string | null
          id?: string
          metadata?: Json
          name?: string | null
          type?: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          created_by?: string | null
          department_id?: string | null
          direct_member_a?: string | null
          direct_member_b?: string | null
          id?: string
          metadata?: Json
          name?: string | null
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_conversations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_conversations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_conversations_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_conversations_direct_member_a_fkey"
            columns: ["direct_member_a"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_conversations_direct_member_a_fkey"
            columns: ["direct_member_a"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_conversations_direct_member_b_fkey"
            columns: ["direct_member_b"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_conversations_direct_member_b_fkey"
            columns: ["direct_member_b"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      team_message_mentions: {
        Row: {
          conversation_id: string
          created_at: string
          id: string
          mentioned_profile_id: string
          message_id: string
        }
        Insert: {
          conversation_id: string
          created_at?: string
          id?: string
          mentioned_profile_id: string
          message_id: string
        }
        Update: {
          conversation_id?: string
          created_at?: string
          id?: string
          mentioned_profile_id?: string
          message_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_message_mentions_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "team_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_message_mentions_mentioned_profile_id_fkey"
            columns: ["mentioned_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_message_mentions_mentioned_profile_id_fkey"
            columns: ["mentioned_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_message_mentions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "team_message_read_state"
            referencedColumns: ["message_id"]
          },
          {
            foreignKeyName: "team_message_mentions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "team_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      team_message_reactions: {
        Row: {
          conversation_id: string
          created_at: string
          emoji: string
          id: string
          message_id: string
          profile_id: string
        }
        Insert: {
          conversation_id: string
          created_at?: string
          emoji: string
          id?: string
          message_id: string
          profile_id: string
        }
        Update: {
          conversation_id?: string
          created_at?: string
          emoji?: string
          id?: string
          message_id?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_message_reactions_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "team_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "team_message_read_state"
            referencedColumns: ["message_id"]
          },
          {
            foreignKeyName: "team_message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "team_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_message_reactions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_message_reactions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      team_message_receipts: {
        Row: {
          conversation_id: string
          delivered_at: string | null
          id: string
          message_id: string
          profile_id: string
          read_at: string | null
          status: string
        }
        Insert: {
          conversation_id: string
          delivered_at?: string | null
          id?: string
          message_id: string
          profile_id: string
          read_at?: string | null
          status?: string
        }
        Update: {
          conversation_id?: string
          delivered_at?: string | null
          id?: string
          message_id?: string
          profile_id?: string
          read_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_message_receipts_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "team_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_message_receipts_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "team_message_read_state"
            referencedColumns: ["message_id"]
          },
          {
            foreignKeyName: "team_message_receipts_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "team_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_message_receipts_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_message_receipts_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      team_messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          is_edited: boolean
          media_bucket: string | null
          media_path: string | null
          media_type: string | null
          media_url: string | null
          message_type: string
          metadata: Json | null
          reply_to_id: string | null
          sender_id: string
          status: string
          updated_at: string
        }
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          is_edited?: boolean
          media_bucket?: string | null
          media_path?: string | null
          media_type?: string | null
          media_url?: string | null
          message_type?: string
          metadata?: Json | null
          reply_to_id?: string | null
          sender_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          is_edited?: boolean
          media_bucket?: string | null
          media_path?: string | null
          media_type?: string | null
          media_url?: string | null
          message_type?: string
          metadata?: Json | null
          reply_to_id?: string | null
          sender_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "team_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_messages_reply_to_id_fkey"
            columns: ["reply_to_id"]
            isOneToOne: false
            referencedRelation: "team_message_read_state"
            referencedColumns: ["message_id"]
          },
          {
            foreignKeyName: "team_messages_reply_to_id_fkey"
            columns: ["reply_to_id"]
            isOneToOne: false
            referencedRelation: "team_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      training_sessions: {
        Row: {
          completed_at: string | null
          created_at: string
          feedback: string | null
          id: string
          messages: Json | null
          profile_id: string
          scenario_name: string
          scenario_type: string | null
          score: number | null
          started_at: string
          status: string | null
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          feedback?: string | null
          id?: string
          messages?: Json | null
          profile_id: string
          scenario_name: string
          scenario_type?: string | null
          score?: number | null
          started_at?: string
          status?: string | null
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          feedback?: string | null
          id?: string
          messages?: Json | null
          profile_id?: string
          scenario_name?: string
          scenario_type?: string | null
          score?: number | null
          started_at?: string
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "training_sessions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_sessions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      user_devices: {
        Row: {
          browser: string | null
          city: string | null
          country: string | null
          created_at: string
          device_fingerprint: string
          device_name: string | null
          first_seen_at: string
          id: string
          ip_address: string | null
          is_trusted: boolean | null
          last_seen_at: string
          os: string | null
          user_id: string
        }
        Insert: {
          browser?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          device_fingerprint: string
          device_name?: string | null
          first_seen_at?: string
          id?: string
          ip_address?: string | null
          is_trusted?: boolean | null
          last_seen_at?: string
          os?: string | null
          user_id: string
        }
        Update: {
          browser?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          device_fingerprint?: string
          device_name?: string | null
          first_seen_at?: string
          id?: string
          ip_address?: string | null
          is_trusted?: boolean | null
          last_seen_at?: string
          os?: string | null
          user_id?: string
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
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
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
      user_service_accounts: {
        Row: {
          account_email: string
          created_at: string
          id: string
          is_active: boolean
          service_type: Database["public"]["Enums"]["service_account_type"]
          updated_at: string
          user_id: string
        }
        Insert: {
          account_email: string
          created_at?: string
          id?: string
          is_active?: boolean
          service_type: Database["public"]["Enums"]["service_account_type"]
          updated_at?: string
          user_id: string
        }
        Update: {
          account_email?: string
          created_at?: string
          id?: string
          is_active?: boolean
          service_type?: Database["public"]["Enums"]["service_account_type"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_sessions: {
        Row: {
          auth_session_id: string | null
          device_id: string | null
          ended_at: string | null
          expires_at: string
          id: string
          ip_address: string | null
          is_active: boolean | null
          last_activity_at: string
          started_at: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          auth_session_id?: string | null
          device_id?: string | null
          ended_at?: string | null
          expires_at?: string
          id?: string
          ip_address?: string | null
          is_active?: boolean | null
          last_activity_at?: string
          started_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth_session_id?: string | null
          device_id?: string | null
          ended_at?: string | null
          expires_at?: string
          id?: string
          ip_address?: string | null
          is_active?: boolean | null
          last_activity_at?: string
          started_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_sessions_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "user_devices"
            referencedColumns: ["id"]
          },
        ]
      }
      user_settings: {
        Row: {
          auto_assignment_enabled: boolean | null
          auto_assignment_method: string | null
          auto_transcription_enabled: boolean | null
          away_message: string | null
          browser_notifications_enabled: boolean | null
          business_hours_enabled: boolean | null
          business_hours_end: string | null
          business_hours_start: string | null
          closing_message: string | null
          compact_mode: boolean | null
          created_at: string
          goal_sound_type: string | null
          id: string
          inactivity_timeout: number | null
          language: string | null
          mention_sound_enabled: boolean | null
          mention_sound_type: string | null
          message_sound_type: string | null
          new_message_sound_enabled: boolean | null
          onboarding_completed: boolean
          quiet_hours_enabled: boolean | null
          quiet_hours_end: string | null
          quiet_hours_start: string | null
          sentiment_alert_enabled: boolean | null
          sentiment_alert_threshold: number | null
          sentiment_consecutive_count: number | null
          sla_breach_sound_enabled: boolean | null
          sla_sound_type: string | null
          sound_enabled: boolean | null
          sound_volume: number
          theme: string | null
          transcription_notification_enabled: boolean | null
          transcription_sound_type: string | null
          tts_speed: number | null
          tts_voice_id: string | null
          updated_at: string
          user_id: string
          welcome_message: string | null
          work_days: number[] | null
        }
        Insert: {
          auto_assignment_enabled?: boolean | null
          auto_assignment_method?: string | null
          auto_transcription_enabled?: boolean | null
          away_message?: string | null
          browser_notifications_enabled?: boolean | null
          business_hours_enabled?: boolean | null
          business_hours_end?: string | null
          business_hours_start?: string | null
          closing_message?: string | null
          compact_mode?: boolean | null
          created_at?: string
          goal_sound_type?: string | null
          id?: string
          inactivity_timeout?: number | null
          language?: string | null
          mention_sound_enabled?: boolean | null
          mention_sound_type?: string | null
          message_sound_type?: string | null
          new_message_sound_enabled?: boolean | null
          onboarding_completed?: boolean
          quiet_hours_enabled?: boolean | null
          quiet_hours_end?: string | null
          quiet_hours_start?: string | null
          sentiment_alert_enabled?: boolean | null
          sentiment_alert_threshold?: number | null
          sentiment_consecutive_count?: number | null
          sla_breach_sound_enabled?: boolean | null
          sla_sound_type?: string | null
          sound_enabled?: boolean | null
          sound_volume?: number
          theme?: string | null
          transcription_notification_enabled?: boolean | null
          transcription_sound_type?: string | null
          tts_speed?: number | null
          tts_voice_id?: string | null
          updated_at?: string
          user_id: string
          welcome_message?: string | null
          work_days?: number[] | null
        }
        Update: {
          auto_assignment_enabled?: boolean | null
          auto_assignment_method?: string | null
          auto_transcription_enabled?: boolean | null
          away_message?: string | null
          browser_notifications_enabled?: boolean | null
          business_hours_enabled?: boolean | null
          business_hours_end?: string | null
          business_hours_start?: string | null
          closing_message?: string | null
          compact_mode?: boolean | null
          created_at?: string
          goal_sound_type?: string | null
          id?: string
          inactivity_timeout?: number | null
          language?: string | null
          mention_sound_enabled?: boolean | null
          mention_sound_type?: string | null
          message_sound_type?: string | null
          new_message_sound_enabled?: boolean | null
          onboarding_completed?: boolean
          quiet_hours_enabled?: boolean | null
          quiet_hours_end?: string | null
          quiet_hours_start?: string | null
          sentiment_alert_enabled?: boolean | null
          sentiment_alert_threshold?: number | null
          sentiment_consecutive_count?: number | null
          sla_breach_sound_enabled?: boolean | null
          sla_sound_type?: string | null
          sound_enabled?: boolean | null
          sound_volume?: number
          theme?: string | null
          transcription_notification_enabled?: boolean | null
          transcription_sound_type?: string | null
          tts_speed?: number | null
          tts_voice_id?: string | null
          updated_at?: string
          user_id?: string
          welcome_message?: string | null
          work_days?: number[] | null
        }
        Relationships: []
      }
      voice_command_logs: {
        Row: {
          action: string
          created_at: string | null
          data: Json | null
          duration_ms: number | null
          id: string
          response: string | null
          success: boolean | null
          transcript: string
          user_id: string
        }
        Insert: {
          action: string
          created_at?: string | null
          data?: Json | null
          duration_ms?: number | null
          id?: string
          response?: string | null
          success?: boolean | null
          transcript: string
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string | null
          data?: Json | null
          duration_ms?: number | null
          id?: string
          response?: string | null
          success?: boolean | null
          transcript?: string
          user_id?: string
        }
        Relationships: []
      }
      voip_profile_credentials: {
        Row: {
          created_at: string
          id: string
          profile_id: string
          ramal: string
          updated_at: string
          vault_secret_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          profile_id: string
          ramal: string
          updated_at?: string
          vault_secret_id: string
        }
        Update: {
          created_at?: string
          id?: string
          profile_id?: string
          ramal?: string
          updated_at?: string
          vault_secret_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "voip_profile_credentials_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voip_profile_credentials_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      warroom_alerts: {
        Row: {
          alert_type: string
          created_at: string | null
          dedupe_key: string | null
          dismissed_by: string | null
          id: string
          is_read: boolean | null
          message: string
          source: string | null
          title: string
        }
        Insert: {
          alert_type?: string
          created_at?: string | null
          dedupe_key?: string | null
          dismissed_by?: string | null
          id?: string
          is_read?: boolean | null
          message: string
          source?: string | null
          title: string
        }
        Update: {
          alert_type?: string
          created_at?: string | null
          dedupe_key?: string | null
          dismissed_by?: string | null
          id?: string
          is_read?: boolean | null
          message?: string
          source?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "warroom_alerts_dismissed_by_fkey"
            columns: ["dismissed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warroom_alerts_dismissed_by_fkey"
            columns: ["dismissed_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      webauthn_challenges: {
        Row: {
          challenge: string
          created_at: string
          expires_at: string
          id: string
          type: string
          user_id: string | null
        }
        Insert: {
          challenge: string
          created_at?: string
          expires_at?: string
          id?: string
          type: string
          user_id?: string | null
        }
        Update: {
          challenge?: string
          created_at?: string
          expires_at?: string
          id?: string
          type?: string
          user_id?: string | null
        }
        Relationships: []
      }
      webhook_failures: {
        Row: {
          endpoint: string
          error_at: string
          error_message: string
          event_type: string | null
          external_id: string | null
          id: string
          instance: string | null
          payload_sha256: string | null
          payload_truncated: Json | null
          replay_payload: Json | null
          resolved: boolean
          resolved_at: string | null
          retry_count: number
        }
        Insert: {
          endpoint: string
          error_at?: string
          error_message: string
          event_type?: string | null
          external_id?: string | null
          id?: string
          instance?: string | null
          payload_sha256?: string | null
          payload_truncated?: Json | null
          replay_payload?: Json | null
          resolved?: boolean
          resolved_at?: string | null
          retry_count?: number
        }
        Update: {
          endpoint?: string
          error_at?: string
          error_message?: string
          event_type?: string | null
          external_id?: string | null
          id?: string
          instance?: string | null
          payload_sha256?: string | null
          payload_truncated?: Json | null
          replay_payload?: Json | null
          resolved?: boolean
          resolved_at?: string | null
          retry_count?: number
        }
        Relationships: []
      }
      webhook_rate_limits: {
        Row: {
          created_at: string
          event_count: number
          event_type: string
          id: string
          instance_id: string
          window_start: string
        }
        Insert: {
          created_at?: string
          event_count?: number
          event_type: string
          id?: string
          instance_id: string
          window_start?: string
        }
        Update: {
          created_at?: string
          event_count?: number
          event_type?: string
          id?: string
          instance_id?: string
          window_start?: string
        }
        Relationships: []
      }
      whatsapp_connection_queues: {
        Row: {
          created_at: string
          id: string
          queue_id: string
          whatsapp_connection_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          queue_id: string
          whatsapp_connection_id: string
        }
        Update: {
          created_at?: string
          id?: string
          queue_id?: string
          whatsapp_connection_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_connection_queues_queue_id_fkey"
            columns: ["queue_id"]
            isOneToOne: false
            referencedRelation: "queues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_connection_queues_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_connection_queues_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_agent"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_connection_queues_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_connection_queues_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_connections: {
        Row: {
          auto_reconnect_enabled: boolean
          battery_level: number | null
          capabilities: Json
          created_at: string
          created_by: string | null
          farewell_enabled: boolean | null
          farewell_message: string | null
          health_reason: string | null
          health_response_ms: number | null
          health_status: string | null
          id: string
          instance_id: string | null
          instance_token_secret_id: string | null
          is_default: boolean | null
          is_plugged: boolean | null
          last_health_check: string | null
          max_retries: number | null
          name: string
          phone_number: string
          qr_code: string | null
          reconnect_interval_seconds: number
          reconnect_max_attempts: number
          removed_at: string | null
          removed_by: string | null
          removed_reason: string | null
          retry_count: number | null
          status: string | null
          updated_at: string
        }
        Insert: {
          auto_reconnect_enabled?: boolean
          battery_level?: number | null
          capabilities?: Json
          created_at?: string
          created_by?: string | null
          farewell_enabled?: boolean | null
          farewell_message?: string | null
          health_reason?: string | null
          health_response_ms?: number | null
          health_status?: string | null
          id?: string
          instance_id?: string | null
          instance_token_secret_id?: string | null
          is_default?: boolean | null
          is_plugged?: boolean | null
          last_health_check?: string | null
          max_retries?: number | null
          name: string
          phone_number: string
          qr_code?: string | null
          reconnect_interval_seconds?: number
          removed_at?: string | null
          removed_by?: string | null
          removed_reason?: string | null
          reconnect_max_attempts?: number
          retry_count?: number | null
          status?: string | null
          updated_at?: string
        }
        Update: {
          auto_reconnect_enabled?: boolean
          battery_level?: number | null
          capabilities?: Json
          created_at?: string
          created_by?: string | null
          farewell_enabled?: boolean | null
          farewell_message?: string | null
          health_reason?: string | null
          health_response_ms?: number | null
          health_status?: string | null
          id?: string
          instance_id?: string | null
          instance_token_secret_id?: string | null
          is_default?: boolean | null
          is_plugged?: boolean | null
          last_health_check?: string | null
          max_retries?: number | null
          name?: string
          phone_number?: string
          qr_code?: string | null
          reconnect_interval_seconds?: number
          removed_at?: string | null
          removed_by?: string | null
          removed_reason?: string | null
          reconnect_max_attempts?: number
          retry_count?: number | null
          status?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_connections_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_connections_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_flows: {
        Row: {
          created_at: string | null
          created_by: string | null
          description: string | null
          flow_json: Json
          id: string
          name: string
          published_at: string | null
          screens: Json
          status: string | null
          updated_at: string | null
          whatsapp_connection_id: string | null
          whatsapp_flow_id: string | null
        }
        Insert: {
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          flow_json?: Json
          id?: string
          name: string
          published_at?: string | null
          screens?: Json
          status?: string | null
          updated_at?: string | null
          whatsapp_connection_id?: string | null
          whatsapp_flow_id?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          flow_json?: Json
          id?: string
          name?: string
          published_at?: string | null
          screens?: Json
          status?: string | null
          updated_at?: string | null
          whatsapp_connection_id?: string | null
          whatsapp_flow_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_flows_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_flows_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_flows_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_flows_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_agent"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_flows_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_flows_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_groups: {
        Row: {
          avatar_url: string | null
          category: string | null
          created_at: string
          description: string | null
          group_id: string
          id: string
          is_admin: boolean | null
          name: string
          participant_count: number | null
          updated_at: string
          whatsapp_connection_id: string | null
        }
        Insert: {
          avatar_url?: string | null
          category?: string | null
          created_at?: string
          description?: string | null
          group_id: string
          id?: string
          is_admin?: boolean | null
          name: string
          participant_count?: number | null
          updated_at?: string
          whatsapp_connection_id?: string | null
        }
        Update: {
          avatar_url?: string | null
          category?: string | null
          created_at?: string
          description?: string | null
          group_id?: string
          id?: string
          is_admin?: boolean | null
          name?: string
          participant_count?: number | null
          updated_at?: string
          whatsapp_connection_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_groups_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_groups_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_agent"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_groups_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_groups_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_templates: {
        Row: {
          buttons: Json | null
          category: string
          content: string
          created_at: string
          created_by: string | null
          footer_text: string | null
          header_text: string | null
          id: string
          language: string
          name: string
          status: string
          updated_at: string
          variables: string[] | null
          whatsapp_connection_id: string | null
        }
        Insert: {
          buttons?: Json | null
          category?: string
          content: string
          created_at?: string
          created_by?: string | null
          footer_text?: string | null
          header_text?: string | null
          id?: string
          language?: string
          name: string
          status?: string
          updated_at?: string
          variables?: string[] | null
          whatsapp_connection_id?: string | null
        }
        Update: {
          buttons?: Json | null
          category?: string
          content?: string
          created_at?: string
          created_by?: string | null
          footer_text?: string | null
          header_text?: string | null
          id?: string
          language?: string
          name?: string
          status?: string
          updated_at?: string
          variables?: string[] | null
          whatsapp_connection_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_templates_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_templates_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_agent"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_templates_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_templates_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      whisper_messages: {
        Row: {
          audio_path: string | null
          contact_id: string
          content: string
          created_at: string | null
          id: string
          is_read: boolean | null
          sender_id: string
          target_agent_id: string
        }
        Insert: {
          audio_path?: string | null
          contact_id: string
          content: string
          created_at?: string | null
          id?: string
          is_read?: boolean | null
          sender_id: string
          target_agent_id: string
        }
        Update: {
          audio_path?: string | null
          contact_id?: string
          content?: string
          created_at?: string | null
          id?: string
          is_read?: boolean | null
          sender_id?: string
          target_agent_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "whisper_messages_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whisper_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whisper_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whisper_messages_target_agent_id_fkey"
            columns: ["target_agent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whisper_messages_target_agent_id_fkey"
            columns: ["target_agent_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      catalog_send_stats: {
        Row: {
          chave: string | null
          enviados: number | null
          falhas: number | null
          grao: string | null
          parciais: number | null
          rotulo: string | null
          taxa_falha: number | null
          taxa_parcial: number | null
          total: number | null
        }
        Relationships: []
      }
      channel_connections_safe: {
        Row: {
          channel_type: Database["public"]["Enums"]["channel_type"] | null
          created_at: string | null
          created_by: string | null
          external_account_id: string | null
          external_page_id: string | null
          id: string | null
          is_active: boolean | null
          name: string | null
          status: string | null
          updated_at: string | null
          webhook_url: string | null
          whatsapp_connection_id: string | null
        }
        Insert: {
          channel_type?: Database["public"]["Enums"]["channel_type"] | null
          created_at?: string | null
          created_by?: string | null
          external_account_id?: string | null
          external_page_id?: string | null
          id?: string | null
          is_active?: boolean | null
          name?: string | null
          status?: string | null
          updated_at?: string | null
          webhook_url?: string | null
          whatsapp_connection_id?: string | null
        }
        Update: {
          channel_type?: Database["public"]["Enums"]["channel_type"] | null
          created_at?: string | null
          created_by?: string | null
          external_account_id?: string | null
          external_page_id?: string | null
          id?: string | null
          is_active?: boolean | null
          name?: string | null
          status?: string | null
          updated_at?: string | null
          webhook_url?: string | null
          whatsapp_connection_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "channel_connections_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "channel_connections_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "channel_connections_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "channel_connections_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_agent"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "channel_connections_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "channel_connections_whatsapp_connection_id_fkey"
            columns: ["whatsapp_connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      evento_fila_saude: {
        Row: {
          ativo: boolean | null
          com_erro: number | null
          destino: string | null
          idade_minutos: number | null
          mortos: number | null
          pendentes: number | null
          sem_destino: number | null
        }
        Relationships: []
      }
      gmail_accounts_safe: {
        Row: {
          created_at: string | null
          email_address: string | null
          id: string | null
          is_active: boolean | null
          last_error: string | null
          last_sync_at: string | null
          sync_status: string | null
          token_expires_at: string | null
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string | null
          email_address?: string | null
          id?: string | null
          is_active?: boolean | null
          last_error?: string | null
          last_sync_at?: string | null
          sync_status?: string | null
          token_expires_at?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          email_address?: string | null
          id?: string | null
          is_active?: boolean | null
          last_error?: string | null
          last_sync_at?: string | null
          sync_status?: string | null
          token_expires_at?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      password_reset_requests_safe: {
        Row: {
          created_at: string | null
          email: string | null
          id: string | null
          ip_address: string | null
          reason: string | null
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string | null
          token_expires_at: string | null
          updated_at: string | null
          user_agent: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string | null
          email?: string | null
          id?: string | null
          ip_address?: string | null
          reason?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string | null
          token_expires_at?: string | null
          updated_at?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          email?: string | null
          id?: string | null
          ip_address?: string | null
          reason?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string | null
          token_expires_at?: string | null
          updated_at?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      pode_fechar_sinais_pendentes: {
        Row: {
          conversa_id: string | null
          criado_em: string | null
          evento_id: string | null
          external_id: string | null
          gatilho: string | null
          id: string | null
          mensagem_id: string | null
          motivo: string | null
          recebido_em: string | null
          status: string | null
          telefone: string | null
        }
        Insert: {
          conversa_id?: string | null
          criado_em?: string | null
          evento_id?: string | null
          external_id?: string | null
          gatilho?: string | null
          id?: string | null
          mensagem_id?: string | null
          motivo?: string | null
          recebido_em?: string | null
          status?: string | null
          telefone?: string | null
        }
        Update: {
          conversa_id?: string | null
          criado_em?: string | null
          evento_id?: string | null
          external_id?: string | null
          gatilho?: string | null
          id?: string | null
          mensagem_id?: string | null
          motivo?: string | null
          recebido_em?: string | null
          status?: string | null
          telefone?: string | null
        }
        Relationships: []
      }
      profiles_public: {
        Row: {
          avatar_url: string | null
          department: string | null
          id: string | null
          is_active: boolean | null
          job_title: string | null
          name: string | null
          user_id: string | null
        }
        Insert: {
          avatar_url?: string | null
          department?: string | null
          id?: string | null
          is_active?: boolean | null
          job_title?: string | null
          name?: string | null
          user_id?: string | null
        }
        Update: {
          avatar_url?: string | null
          department?: string | null
          id?: string | null
          is_active?: boolean | null
          job_title?: string | null
          name?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      searchbox_usage_daily: {
        Row: {
          degradacoes: number | null
          dia: string | null
          sessoes: number | null
          ultimo_evento_em: string | null
        }
        Relationships: []
      }
      slo_inbound_latency_daily: {
        Row: {
          dentro_do_prazo_pct: number | null
          dia: string | null
          estouradas: number | null
          latencia_maxima_s: number | null
          latencia_media_s: number | null
          latencia_p50_s: number | null
          latencia_p90_s: number | null
          latencia_p95_s: number | null
          respondidas: number | null
        }
        Relationships: []
      }
      talkx_campaign_metrics: {
        Row: {
          campaign_id: string | null
          campaign_name: string | null
          completed_at: string | null
          created_at: string | null
          delivered_count: number | null
          delivery_rate_pct: number | null
          duration_secs: number | null
          id: string | null
          outcome_unknown_count: number | null
          replied_count: number | null
          reply_rate_pct: number | null
          segment_id: string | null
          sent_count: number | null
          started_at: string | null
          status: string | null
          template_id: string | null
          total_recipients: number | null
        }
        Insert: {
          campaign_id?: string | null
          campaign_name?: string | null
          completed_at?: string | null
          created_at?: string | null
          delivered_count?: number | null
          delivery_rate_pct?: never
          duration_secs?: never
          id?: string | null
          outcome_unknown_count?: number | null
          replied_count?: never
          reply_rate_pct?: never
          segment_id?: string | null
          sent_count?: number | null
          started_at?: string | null
          status?: string | null
          template_id?: string | null
          total_recipients?: number | null
        }
        Update: {
          campaign_id?: string | null
          campaign_name?: string | null
          completed_at?: string | null
          created_at?: string | null
          delivered_count?: number | null
          delivery_rate_pct?: never
          duration_secs?: never
          id?: string | null
          outcome_unknown_count?: number | null
          replied_count?: never
          reply_rate_pct?: never
          segment_id?: string | null
          sent_count?: number | null
          started_at?: string | null
          status?: string | null
          template_id?: string | null
          total_recipients?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "talkx_campaigns_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "talkx_segments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_campaigns_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "talkx_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      talkx_campaign_optouts: {
        Row: {
          auto_optout_count: number | null
          campaign_id: string | null
          last_optout_at: string | null
          optout_count: number | null
        }
        Relationships: [
          {
            foreignKeyName: "talkx_blacklist_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaign_metrics"
            referencedColumns: ["campaign_id"]
          },
          {
            foreignKeyName: "talkx_blacklist_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaign_metrics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talkx_blacklist_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "talkx_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      talkx_engine_health: {
        Row: {
          campaign_id: string | null
          detail: Json | null
          kind: string | null
          metric_count: number | null
          metric_rate: number | null
          observed_at: string | null
          recipient_id: string | null
          return_message: string | null
          status: string | null
        }
        Relationships: []
      }
      team_message_read_state: {
        Row: {
          all_read: boolean | null
          conversation_id: string | null
          member_count: number | null
          message_id: string | null
          read_count: number | null
        }
        Relationships: [
          {
            foreignKeyName: "team_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "team_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      v_crm_outbox_cadastro_pendente: {
        Row: {
          attempt_count: number | null
          available_at: string | null
          cadastro_waits: number | null
          created_at: string | null
          id: string | null
          last_error_code: string | null
          normalized_phone: string | null
          status: string | null
          updated_at: string | null
        }
        Insert: {
          attempt_count?: number | null
          available_at?: string | null
          cadastro_waits?: number | null
          created_at?: string | null
          id?: string | null
          last_error_code?: string | null
          normalized_phone?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Update: {
          attempt_count?: number | null
          available_at?: string | null
          cadastro_waits?: number | null
          created_at?: string | null
          id?: string | null
          last_error_code?: string | null
          normalized_phone?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      whatsapp_connections_agent: {
        Row: {
          id: string | null
          is_default: boolean | null
          name: string | null
          phone_number: string | null
          status: string | null
        }
        Insert: {
          id?: string | null
          is_default?: boolean | null
          name?: string | null
          phone_number?: string | null
          status?: string | null
        }
        Update: {
          id?: string | null
          is_default?: boolean | null
          name?: string | null
          phone_number?: string | null
          status?: string | null
        }
        Relationships: []
      }
      whatsapp_connections_public: {
        Row: {
          id: string | null
          is_default: boolean | null
          name: string | null
          status: string | null
        }
        Insert: {
          id?: string | null
          is_default?: boolean | null
          name?: string | null
          status?: string | null
        }
        Update: {
          id?: string | null
          is_default?: boolean | null
          name?: string | null
          status?: string | null
        }
        Relationships: []
      }
      whatsapp_connections_safe: {
        Row: {
          battery_level: number | null
          created_at: string | null
          created_by: string | null
          farewell_enabled: boolean | null
          farewell_message: string | null
          health_reason: string | null
          health_response_ms: number | null
          health_status: string | null
          id: string | null
          instance_id: string | null
          is_default: boolean | null
          is_plugged: boolean | null
          last_health_check: string | null
          max_retries: number | null
          name: string | null
          phone_number: string | null
          qr_code: string | null
          retry_count: number | null
          status: string | null
          updated_at: string | null
        }
        Insert: {
          battery_level?: number | null
          created_at?: string | null
          created_by?: string | null
          farewell_enabled?: boolean | null
          farewell_message?: string | null
          health_reason?: string | null
          health_response_ms?: number | null
          health_status?: string | null
          id?: string | null
          instance_id?: never
          is_default?: boolean | null
          is_plugged?: boolean | null
          last_health_check?: string | null
          max_retries?: number | null
          name?: string | null
          phone_number?: string | null
          qr_code?: never
          retry_count?: number | null
          status?: string | null
          updated_at?: string | null
        }
        Update: {
          battery_level?: number | null
          created_at?: string | null
          created_by?: string | null
          farewell_enabled?: boolean | null
          farewell_message?: string | null
          health_reason?: string | null
          health_response_ms?: number | null
          health_status?: string | null
          id?: string | null
          instance_id?: never
          is_default?: boolean | null
          is_plugged?: boolean | null
          last_health_check?: string | null
          max_retries?: number | null
          name?: string | null
          phone_number?: string | null
          qr_code?: never
          retry_count?: number | null
          status?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_connections_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_connections_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      accept_department_invite: { Args: { p_code: string }; Returns: Json }
      add_agent_xp: {
        Args: { p_profile_id: string; p_xp: number }
        Returns: Json
      }
      add_contact_tag: {
        Args: { p_contact_id: string; p_tag: string }
        Returns: string[]
      }
      add_department_member: {
        Args: { p_department_id: string; p_profile_id: string }
        Returns: Json
      }
      set_department_active: {
        Args: { p_department_id: string; p_active: boolean }
        Returns: Json
      }
      add_wa_tag_if_not_exists: {
        Args: { p_contact_id: string; p_prefix: string; p_tag: string }
        Returns: undefined
      }
      admin_cron_jobs_permitidos: { Args: never; Returns: string[] }
      archive_media_item: {
        Args: { p_id: string; p_table: string }
        Returns: undefined
      }
      admin_inbox_silence: {
        Args: never
        Returns: {
          connection_id: string
          connection_name: string
          connection_status: string
          is_silent: boolean
          last_inbound_at: string
          last_outbound_at: string
          received_1h: number
          received_24h: number
          received_5m: number
          silence_minutes: number
          top_conversations: Json
        }[]
      }
      admin_list_cron_jobs: {
        Args: never
        Returns: {
          active: boolean
          failures_24h: number
          failures_7d: number
          jobname: string
          last_failure_at: string
          last_failure_message: string
          last_return_message: string
          last_run_at: string
          last_status: string
          permitido: boolean
          runs_24h: number
          schedule: string
        }[]
      }
      admin_set_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: {
          out_new_role: Database["public"]["Enums"]["app_role"]
          out_old_role: Database["public"]["Enums"]["app_role"]
          out_user_id: string
        }[]
      }
      admin_toggle_cron_job: {
        Args: { p_ativo: boolean; p_jobname: string }
        Returns: Json
      }
      admin_unlock_login: { Args: { p_email: string }; Returns: undefined }
      agent_workload: {
        Args: never
        Returns: {
          last_send_at: string
          open_chats: number
          profile_id: string
          waiting_chats: number
        }[]
      }
      ai_alert_tick: { Args: { p_janela_minutos?: number }; Returns: Json }
      ai_budget_reconcile: { Args: never; Returns: number }
      ai_budget_release: {
        Args: { p_id: string; p_reason: string }
        Returns: undefined
      }
      ai_budget_reserve: {
        Args: {
          p_estimated_tokens: number
          p_function_name: string
          p_idempotency_key: string
          p_limit_tokens: number
          p_ttl_ms: number
          p_user_id: string
        }
        Returns: {
          allowed: boolean
          id: string
          limit_tokens: number
          used_tokens: number
        }[]
      }
      ai_budget_settle: {
        Args: { p_actual_tokens: number; p_id: string }
        Returns: undefined
      }
      ai_capability_blocked: {
        Args: { p_modality: string; p_purpose: string }
        Returns: boolean
      }
      ai_capability_unblock: {
        Args: { p_modality: string; p_motivo: string; p_purpose: string }
        Returns: Json
      }
      ai_is_canonical_churn_risk: {
        Args: { p_value: string }
        Returns: boolean
      }
      ai_is_canonical_priority: { Args: { p_value: string }; Returns: boolean }
      ai_is_canonical_sentiment: { Args: { p_value: string }; Returns: boolean }
      ai_is_canonical_urgency: { Args: { p_value: string }; Returns: boolean }
      ai_jobs_health: { Args: { p_window_hours?: number }; Returns: Json }
      ai_provider_endpoint_is_safe: {
        Args: { endpoint: string }
        Returns: boolean
      }
      ai_provider_secret_name_is_safe: {
        Args: { secret_name: string }
        Returns: boolean
      }
      ai_rate_limit_hit: {
        Args: { p_key: string; p_window_start: string }
        Returns: number
      }
      ai_rate_limit_purge: { Args: { p_older_than: string }; Returns: number }
      ai_sentiment_summary: { Args: { p_days?: number }; Returns: Json }
      ai_text_array: { Args: { p_value: Json }; Returns: string[] }
      ai_usage_capability_key: {
        Args: { p_function_name: string; p_metadata: Json }
        Returns: Json
      }
      ai_usage_cost_summary: {
        Args: { p_since: string; p_top_functions?: number; p_until: string }
        Returns: Json
      }
      ai_usage_incident_ack: {
        Args: { p_incident_id: string; p_motivo?: string }
        Returns: Json
      }
      ai_usage_incident_register: {
        Args: {
          p_alvo_id: string
          p_detalhe?: Json
          p_escopo: string
          p_janela: string
          p_samples?: number
          p_sinal: string
          p_valor: number
        }
        Returns: Json
      }
      ai_usage_incident_resolve: {
        Args: { p_incident_id: string }
        Returns: Json
      }
      ai_usage_snapshot: {
        Args: { p_since: string; p_top?: number; p_until: string }
        Returns: Json
      }
      ai_usage_summary: {
        Args: {
          p_bucket_seconds?: number
          p_since: string
          p_top_functions?: number
          p_top_users?: number
          p_until?: string
        }
        Returns: Json
      }
      ai_utility_health: { Args: { p_window_hours?: number }; Returns: Json }
      app_bootstrap: { Args: never; Returns: Json }
      apply_chatbot_engine_cron: { Args: never; Returns: undefined }
      apply_client_wallet: { Args: { p_contact_id: string }; Returns: string }
      apply_pg_cron_escalonamento: {
        Args: { p_reverter?: boolean }
        Returns: number
      }
      apply_zapp_cron_secrets_l5: { Args: never; Returns: undefined }
      archive_talkx_segment: { Args: { p_segment_id: string }; Returns: Json }
      archive_team_conversation: {
        Args: { p_archived?: boolean; p_conversation_id: string }
        Returns: Json
      }
      soft_delete_team_message: { Args: { p_message_id: string }; Returns: Json }
      archive_talkx_template: {
        Args: { p_archived?: boolean; p_template_id: string }
        Returns: Json
      }
      assume_conversation: { Args: { p_contact_id: string }; Returns: Json }
      attribute_multiplix_item_reply: {
        Args: {
          p_message_id: string
          p_phone: string
          p_quoted_external_id?: string
        }
        Returns: Json
      }
      attribute_talkx_reply: {
        Args: { p_contact_id: string; p_message_id: string; p_phone: string }
        Returns: Json
      }
      auto_pause_instance: {
        Args: { p_instance: string; p_minutes: number; p_reason: string }
        Returns: Json
      }
      automation_trigger_matches: {
        Args: {
          p_at: string
          p_connection_id: string
          p_contact_id: string
          p_content: string
          p_trigger_config: Json
          p_trigger_type: string
        }
        Returns: boolean
      }
      backfill_reminders_to_conversation_tasks: { Args: never; Returns: number }
      backoff_scheduled_report: {
        Args: { p_config_id: string }
        Returns: string
      }
      bump_chatbot_flow_execution: {
        Args: { p_flow_id: string }
        Returns: undefined
      }
      cadastrar_cliente_respondeu_destino: {
        Args: {
          p_segredo: string
          p_segredo_vault_nome: string
          p_sistema: string
          p_url: string
        }
        Returns: {
          ativo: boolean
          segredo_atualizado: boolean
          sistema: string
          url: string
        }[]
      }
      calculate_level: { Args: { xp_amount: number }; Returns: number }
      can_access_realtime_topic: { Args: { _topic: string }; Returns: boolean }
      can_delete_contacts: {
        Args: { p_ids: string[] }
        Returns: {
          can_delete: boolean
          contact_id: string
        }[]
      }
      can_edit_contact:
        | {
            Args: { p_assigned_to: string; p_queue_id: string }
            Returns: boolean
          }
        | {
            Args: {
              p_assigned_to: string
              p_is_admin: boolean
              p_profile_id: string
              p_queue_id: string
              p_visible_agent_ids: string[]
            }
            Returns: boolean
          }
      can_insert_team_conversation_member: {
        Args: {
          _conversation_id: string
          _member_role: string
          _profile_id: string
        }
        Returns: boolean
      }
      cancel_ai_job: {
        Args: { p_id: string; p_reason: string }
        Returns: boolean
      }
      catalog_rate_limit_hit: {
        Args: {
          p_action: string
          p_limit: number
          p_user: string
          p_window_ms: number
        }
        Returns: boolean
      }
      check_sla_alert_events: { Args: never; Returns: number }
      check_sla_alert_events_tick: { Args: never; Returns: number }
      check_sla_violations: { Args: never; Returns: number }
      claim_ai_jobs: {
        Args: { p_lease_seconds?: number; p_limit?: number; p_worker: string }
        Returns: {
          attempt_count: number
          available_at: string
          created_at: string
          effect_started_at: string | null
          expires_at: string | null
          finished_at: string | null
          function_name: string
          heartbeat_at: string | null
          id: string
          idempotency_key: string
          kind: string
          last_error_code: string | null
          lease_expires_at: string | null
          lease_token: string | null
          locked_at: string | null
          locked_by: string | null
          max_attempts: number
          payload: Json
          priority: number
          result: Json | null
          started_at: string | null
          status: string
          updated_at: string
          user_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "ai_jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_crm_sync_outbox: {
        Args: { p_limit?: number; p_worker: string }
        Returns: {
          attempt_count: number
          available_at: string
          cadastro_waits: number
          closure_id: string | null
          completed_at: string | null
          contact_id: string | null
          created_at: string
          external_company_id: string | null
          external_contact_id: string | null
          external_interaction_id: string | null
          id: string
          idempotency_key: string
          last_error_code: string | null
          lease_token: string | null
          locked_at: string | null
          locked_by: string | null
          max_attempts: number
          normalized_phone: string | null
          payload: Json
          status: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "crm_sync_outbox"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_crm_sync_outbox_by_id: {
        Args: { p_id: string; p_worker: string }
        Returns: {
          attempt_count: number
          available_at: string
          cadastro_waits: number
          closure_id: string | null
          completed_at: string | null
          contact_id: string | null
          created_at: string
          external_company_id: string | null
          external_contact_id: string | null
          external_interaction_id: string | null
          id: string
          idempotency_key: string
          last_error_code: string | null
          lease_token: string | null
          locked_at: string | null
          locked_by: string | null
          max_attempts: number
          normalized_phone: string | null
          payload: Json
          status: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "crm_sync_outbox"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_due_csat_surveys: {
        Args: { p_limit?: number }
        Returns: {
          agent_id: string
          contact_id: string
          conversation_id: string
          id: string
          message_text: string
          phone: string
          send_at: string
        }[]
      }
      claim_multiplix_item: {
        Args: {
          p_dispatch_id: string
          p_item_id: string
          p_lease_seconds?: number
          p_worker: string
        }
        Returns: {
          block_id: string
          claim_expires_at: string
          claim_token: string
          company_id: string
          delivery_attempt_count: number
          item_id: string
          recipient_id: string
        }[]
      }
      claim_multiplix_recipient: {
        Args: {
          p_dispatch_id: string
          p_lease_seconds?: number
          p_recipient_id: string
          p_worker: string
        }
        Returns: {
          claim_expires_at: string
          claim_token: string
          company_id: string
          delivery_attempt_count: number
          recipient_id: string
        }[]
      }
      claim_outbound_message: {
        Args: {
          p_agent_id: string
          p_lease_seconds?: number
          p_message_id: string
          p_worker: string
        }
        Returns: {
          agent_id: string
          caption: string
          claim_expires_at: string
          claim_token: string
          client_message_id: string
          contact_id: string
          contact_phone: string
          content: string
          delivery_attempt_count: number
          media_filename: string
          media_mimetype: string
          media_url: string
          message_id: string
          message_type: string
          reply_external_id: string
          reply_to_id: string
          whatsapp_connection_id: string
          whatsapp_instance_name: string
        }[]
      }
      claim_scheduled_report: {
        Args: {
          p_config_id: string
          p_lease_seconds?: number
          p_occurrence_key: string
        }
        Returns: Json
      }
      claim_talkx_campaign_worker: {
        Args: {
          p_campaign_id: string
          p_lease_seconds?: number
          p_worker: string
        }
        Returns: boolean
      }
      claim_talkx_recipient: {
        Args: {
          p_campaign_id: string
          p_lease_seconds?: number
          p_recipient_id: string
          p_worker: string
        }
        Returns: {
          claim_expires_at: string
          claim_token: string
          contact_id: string
          delivery_attempt_count: number
          recipient_id: string
        }[]
      }
      cleanup_crm_sync_outbox: {
        Args: {
          p_dead_letter_days?: number
          p_limit?: number
          p_succeeded_days?: number
        }
        Returns: number
      }
      cleanup_expired_challenges: { Args: never; Returns: undefined }
      cleanup_link_preview_cache: {
        Args: never
        Returns: {
          deleted_count: number
          duration_ms: number
          remaining_count: number
          table_size_bytes: number
        }[]
      }
      clear_login_attempts: { Args: { p_email: string }; Returns: undefined }
      close_conversation_atomic: {
        Args: {
          p_classification?: string
          p_client_request_id: string
          p_close_reason: string
          p_contact_id: string
          p_notes?: string
          p_outcome?: string
        }
        Returns: {
          closure_id: string
          contact_id: string
          conversation_status: string
          conversation_status_changed_at: string
          event_id: string
        }[]
      }
      close_stale_calls: { Args: never; Returns: number }
      commit_copilot_tick: {
        Args: {
          p_insights?: Json
          p_patch: Json
          p_session_id: string
          p_state_version: number
        }
        Returns: number
      }
      complete_crm_sync_outbox: {
        Args: {
          p_company_id: string
          p_contact_id: string
          p_id: string
          p_interaction_id: string
          p_lease_token: string
        }
        Returns: undefined
      }
      complete_multiplix_dispatch_if_drained: {
        Args: { p_dispatch_id: string }
        Returns: boolean
      }
      complete_multiplix_dispatch_if_items_drained: {
        Args: { p_dispatch_id: string }
        Returns: boolean
      }
      complete_multiplix_item: {
        Args: {
          p_claim_token: string
          p_error_message?: string
          p_item_id: string
          p_status: string
        }
        Returns: undefined
      }
      complete_multiplix_recipient: {
        Args: {
          p_claim_token: string
          p_error_message?: string
          p_recipient_id: string
          p_status: string
        }
        Returns: undefined
      }
      complete_outbound_message: {
        Args: {
          p_claim_token: string
          p_delivery_status?: string
          p_external_id: string
          p_message_id: string
        }
        Returns: {
          agent_id: string | null
          anonymized_at: string | null
          audio_meme_id: string | null
          caption: string | null
          channel_connection_id: string | null
          channel_type: string | null
          client_message_id: string | null
          contact_id: string | null
          content: string
          created_at: string
          delivery_attempt_count: number
          delivery_claim_expires_at: string | null
          delivery_claim_token: string | null
          delivery_claimed_at: string | null
          delivery_claimed_by: string | null
          delivery_last_claim_token: string | null
          delivery_post_started_at: string | null
          external_id: string | null
          id: string
          is_deleted: boolean | null
          is_edited: boolean
          is_read: boolean | null
          link_preview: Json | null
          manually_resolved_at: string | null
          media_filename: string | null
          media_meta: Json | null
          media_mimetype: string | null
          media_size: number | null
          media_type: string | null
          media_url: string | null
          message_type: string
          ptt: boolean | null
          reply_to_id: string | null
          sender: string
          sender_display_name: string | null
          sender_participant_jid: string | null
          status: string | null
          status_updated_at: string | null
          transcribed_at: string | null
          transcription: string | null
          transcription_status: string | null
          updated_at: string
          whatsapp_connection_id: string | null
          whatsapp_group_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "messages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      complete_talkx_campaign_if_drained: {
        Args: { p_campaign_id: string }
        Returns: boolean
      }
      complete_talkx_recipient: {
        Args: {
          p_claim_token: string
          p_error_message?: string
          p_recipient_id: string
          p_status: string
        }
        Returns: undefined
      }
      confirm_talkx_campaign_launch: {
        Args: {
          p_campaign_id: string
          p_confirmations: Json
          p_expected_revision: number
        }
        Returns: {
          campaign_id: string
          confirmed_at: string
          revision: number
        }[]
      }
      consume_gmail_oauth_state: {
        Args: { p_state: string; p_user_id: string }
        Returns: boolean
      }
      consume_login_gate: {
        Args: {
          p_email: string
          p_email_max: number
          p_email_window_seconds: number
          p_ip: string
          p_ip_max: number
          p_ip_window_seconds: number
        }
        Returns: {
          allowed: boolean
          attempts: number
          is_locked: boolean
          locked_until: string
          remaining: number
        }[]
      }
      consume_rate_limit: {
        Args: { p_key: string; p_max: number; p_window_seconds: number }
        Returns: {
          allowed: boolean
          remaining: number
        }[]
      }
      contact_trash_purge_after: {
        Args: { p_deleted_at: string }
        Returns: string
      }
      contacts_count_by_type: {
        Args: { include_legacy?: boolean }
        Returns: {
          contact_type: string
          count: number
        }[]
      }
      contacts_stats_series: {
        Args: { p_include_legacy?: boolean }
        Returns: Json
      }
      contacts_trash: {
        Args: { p_limit?: number; p_offset?: number; p_search?: string }
        Returns: {
          company: string
          days_left: number
          deleted_at: string
          id: string
          name: string
          phone: string
          purge_after: string
        }[]
      }
      conversation_closure_day: {
        Args: { p_created_at: string }
        Returns: string
      }
      conversation_owner: {
        Args: { p_connection_id: string; p_contact_id: string }
        Returns: string
      }
      count_multiplix_dead_letters: {
        Args: { p_dispatch_id?: string }
        Returns: number
      }
      count_searchbox_sessions_this_month: { Args: never; Returns: number }
      create_department_invite: {
        Args: {
          p_department_id: string
          p_expires_hours?: number
          p_max_uses?: number
        }
        Returns: Json
      }
      create_team_group_conversation: {
        Args: {
          p_department_id?: string
          p_member_ids?: string[]
          p_name?: string
        }
        Returns: string
      }
      credit_agent_mini_game_xp: {
        Args: { p_game_id: string; p_profile_id: string; p_xp: number }
        Returns: Json
      }
      crisis_room_snapshot: { Args: never; Returns: Json }
      crm_sync_outbox_cron_enabled: { Args: never; Returns: boolean }
      current_profile_id: { Args: never; Returns: string }
      dashboard_active_conversations: {
        Args: { p_agent_id?: string; p_since: string }
        Returns: Json
      }
      dashboard_contact_counts: {
        Args: {
          p_agent?: string
          p_queue?: string
          p_since?: string
          p_until?: string
        }
        Returns: Json
      }
      dashboard_daily_series: {
        Args: { p_days?: number }
        Returns: {
          active_contacts: number
          conversations_opened: number
          conversations_resolved: number
          median_response_time_seconds: number
          messages_received: number
          messages_sent: number
          metric_date: string
          new_contacts: number
        }[]
      }
      dashboard_hourly_volume: {
        Args: { p_agent?: string; p_days?: number; p_queue?: string }
        Returns: {
          day: string
          hour: number
          message_count: number
        }[]
      }
      dashboard_kpi:
        | {
            Args: {
              p_agent?: string
              p_from: string
              p_queue?: string
              p_until: string
            }
            Returns: Json
          }
        | {
            Args: { p_agent?: string; p_queue?: string; p_since?: string }
            Returns: Json
          }
      dashboard_leaderboard: {
        Args: { p_limit?: number; p_period?: string }
        Returns: Json
      }
      dashboard_sentiment_alerts: {
        Args: { p_since?: string }
        Returns: {
          created_at: string
          details: Json
          entity_id: string
          id: string
        }[]
      }
      decide_talkx_ab_winner: {
        Args: { p_campaign_id: string; p_variant_id?: string }
        Returns: Json
      }
      decrypt_gmail_token: { Args: { p_encrypted: string }; Returns: string }
      delete_contact: { Args: { p_id: string }; Returns: string }
      delete_contacts: { Args: { p_ids: string[] }; Returns: number }
      delete_department: {
        Args: { p_department_id: string; p_move_to?: string }
        Returns: Json
      }
      delete_department_invite: { Args: { p_invite_id: string }; Returns: Json }
      delete_talkx_campaign: {
        Args: { p_campaign_id: string }
        Returns: string
      }
      delete_talkx_template: { Args: { p_template_id: string }; Returns: Json }
      delivery_stats: {
        Args: { p_contact_id: string; p_hours?: number }
        Returns: Json
      }
      departments_overview: {
        Args: never
        Returns: {
          conversation_count: number
          department_id: string
          is_active: boolean
          member_count: number
          name: string
          queue_count: number
        }[]
      }
      discard_talkx_segment_draft: {
        Args: { p_segment_id: string }
        Returns: Json
      }
      dispatch_scheduled_messages: {
        Args: { p_limit?: number }
        Returns: {
          failure_reason: string
          message_id: string
          outcome: string
          scheduled_message_id: string
        }[]
      }
      duplicate_talkx_campaign: {
        Args: { p_campaign_id: string }
        Returns: {
          ab_enabled: boolean
          ab_metric: string
          ab_min_sample: number
          ab_winner_decided_at: string | null
          ab_winner_decided_by: string | null
          ab_winner_variant_id: string | null
          audience_filters: Json
          audience_snapshot_at: string | null
          audience_source: string
          business_hours_only: boolean
          cancelled_at: string | null
          cancelled_by: string | null
          completed_at: string | null
          confirm_consent: boolean
          consent_confirmed_at: string | null
          consent_confirmed_by: string | null
          created_at: string
          created_by: string | null
          delivered_count: number
          description: string | null
          draft_creation_key: string | null
          draft_step: number | null
          failed_count: number
          id: string
          interactive: Json | null
          investment: number | null
          launch_confirmations: Json | null
          launch_confirmed_at: string | null
          launch_confirmed_by: string | null
          launched_at: string | null
          launched_by: string | null
          legal_basis: string | null
          max_per_minute: number | null
          media_type: string | null
          media_url: string | null
          message_template: string
          name: string
          objective: string
          outcome_unknown_count: number
          owner: string | null
          pause_reason: string | null
          paused_at: string | null
          paused_by: string | null
          read_count: number
          recurrence_closed_at: string | null
          recurrence_closed_reason: string | null
          recurrence_end_at: string | null
          recurrence_frequency: string | null
          recurrence_next_campaign_id: string | null
          recurrence_series_id: string | null
          recurrence_weekdays: number[] | null
          replied_count: number
          respect_dnd: boolean
          respect_suppression: boolean
          responsible_id: string | null
          revision: number
          schedule_timezone: string
          scheduled_at: string | null
          segment_id: string | null
          send_interval_max: number
          send_interval_min: number
          send_weekdays: number[] | null
          send_window_end: string | null
          send_window_start: string | null
          sent_count: number
          skipped_count: number
          speed_profile: string
          started_at: string | null
          status: string
          template_id: string | null
          template_version_id: string | null
          total_recipients: number
          typing_delay_max: number
          typing_delay_min: number
          updated_at: string
          variables_config: Json
          whatsapp_connection_id: string | null
          worker_id: string | null
          worker_lease_expires_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "talkx_campaigns"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      duplicate_talkx_template: {
        Args: { p_template_id: string }
        Returns: Json
      }
      edit_message: {
        Args: { p_message_id: string; p_new_content: string }
        Returns: {
          agent_id: string | null
          anonymized_at: string | null
          audio_meme_id: string | null
          caption: string | null
          channel_connection_id: string | null
          channel_type: string | null
          client_message_id: string | null
          contact_id: string | null
          content: string
          created_at: string
          delivery_attempt_count: number
          delivery_claim_expires_at: string | null
          delivery_claim_token: string | null
          delivery_claimed_at: string | null
          delivery_claimed_by: string | null
          delivery_last_claim_token: string | null
          delivery_post_started_at: string | null
          external_id: string | null
          id: string
          is_deleted: boolean | null
          is_edited: boolean
          is_read: boolean | null
          link_preview: Json | null
          manually_resolved_at: string | null
          media_filename: string | null
          media_meta: Json | null
          media_mimetype: string | null
          media_size: number | null
          media_type: string | null
          media_url: string | null
          message_type: string
          ptt: boolean | null
          reply_to_id: string | null
          sender: string
          sender_display_name: string | null
          sender_participant_jid: string | null
          status: string | null
          status_updated_at: string | null
          transcribed_at: string | null
          transcription: string | null
          transcription_status: string | null
          updated_at: string
          whatsapp_connection_id: string | null
          whatsapp_group_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "messages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      effective_role: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      encrypt_gmail_token: { Args: { p_token: string }; Returns: string }
      enqueue_ai_job: {
        Args: {
          p_available_at?: string
          p_expires_at?: string
          p_function_name: string
          p_idempotency_key: string
          p_kind: string
          p_max_attempts?: number
          p_payload: Json
          p_priority?: number
          p_user_id: string
        }
        Returns: string
      }
      enqueue_group_outbound_message: {
        Args: {
          p_caption?: string
          p_client_message_id: string
          p_content: string
          p_group_id: string
          p_media_url?: string
          p_message_type?: string
          p_reply_to_id?: string
          p_whatsapp_connection_id?: string
        }
        Returns: {
          agent_id: string | null
          anonymized_at: string | null
          audio_meme_id: string | null
          caption: string | null
          channel_connection_id: string | null
          channel_type: string | null
          client_message_id: string | null
          contact_id: string | null
          content: string
          created_at: string
          delivery_attempt_count: number
          delivery_claim_expires_at: string | null
          delivery_claim_token: string | null
          delivery_claimed_at: string | null
          delivery_claimed_by: string | null
          delivery_last_claim_token: string | null
          delivery_post_started_at: string | null
          external_id: string | null
          id: string
          is_deleted: boolean | null
          is_edited: boolean
          is_read: boolean | null
          link_preview: Json | null
          manually_resolved_at: string | null
          media_filename: string | null
          media_meta: Json | null
          media_mimetype: string | null
          media_size: number | null
          media_type: string | null
          media_url: string | null
          message_type: string
          ptt: boolean | null
          reply_to_id: string | null
          sender: string
          sender_display_name: string | null
          sender_participant_jid: string | null
          status: string | null
          status_updated_at: string | null
          transcribed_at: string | null
          transcription: string | null
          transcription_status: string | null
          updated_at: string
          whatsapp_connection_id: string | null
          whatsapp_group_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "messages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      enqueue_outbound_message: {
        Args: {
          p_caption?: string
          p_client_message_id: string
          p_contact_id: string
          p_content: string
          p_media_url?: string
          p_message_type?: string
          p_reply_to_id?: string
          p_whatsapp_connection_id?: string
        }
        Returns: {
          agent_id: string | null
          anonymized_at: string | null
          audio_meme_id: string | null
          caption: string | null
          channel_connection_id: string | null
          channel_type: string | null
          client_message_id: string | null
          contact_id: string | null
          content: string
          created_at: string
          delivery_attempt_count: number
          delivery_claim_expires_at: string | null
          delivery_claim_token: string | null
          delivery_claimed_at: string | null
          delivery_claimed_by: string | null
          delivery_last_claim_token: string | null
          delivery_post_started_at: string | null
          external_id: string | null
          id: string
          is_deleted: boolean | null
          is_edited: boolean
          is_read: boolean | null
          link_preview: Json | null
          manually_resolved_at: string | null
          media_filename: string | null
          media_meta: Json | null
          media_mimetype: string | null
          media_size: number | null
          media_type: string | null
          media_url: string | null
          message_type: string
          ptt: boolean | null
          reply_to_id: string | null
          sender: string
          sender_display_name: string | null
          sender_participant_jid: string | null
          status: string | null
          status_updated_at: string | null
          transcribed_at: string | null
          transcription: string | null
          transcription_status: string | null
          updated_at: string
          whatsapp_connection_id: string | null
          whatsapp_group_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "messages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      enqueue_rich_outbound_message: {
        Args: {
          p_client_message_id: string
          p_contact_id: string
          p_delivery_payload: Json
          p_display_content: string
          p_message_type: string
          p_reply_to_id?: string
          p_whatsapp_connection_id?: string
        }
        Returns: {
          agent_id: string | null
          anonymized_at: string | null
          audio_meme_id: string | null
          caption: string | null
          channel_connection_id: string | null
          channel_type: string | null
          client_message_id: string | null
          contact_id: string | null
          content: string
          created_at: string
          delivery_attempt_count: number
          delivery_claim_expires_at: string | null
          delivery_claim_token: string | null
          delivery_claimed_at: string | null
          delivery_claimed_by: string | null
          delivery_last_claim_token: string | null
          delivery_post_started_at: string | null
          external_id: string | null
          id: string
          is_deleted: boolean | null
          is_edited: boolean
          is_read: boolean | null
          link_preview: Json | null
          manually_resolved_at: string | null
          media_filename: string | null
          media_meta: Json | null
          media_mimetype: string | null
          media_size: number | null
          media_type: string | null
          media_url: string | null
          message_type: string
          ptt: boolean | null
          reply_to_id: string | null
          sender: string
          sender_display_name: string | null
          sender_participant_jid: string | null
          status: string | null
          status_updated_at: string | null
          transcribed_at: string | null
          transcription: string | null
          transcription_status: string | null
          updated_at: string
          whatsapp_connection_id: string | null
          whatsapp_group_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "messages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      enroll_followup_sequence: {
        Args: { p_contact_id: string; p_trigger_event: string }
        Returns: Json
      }
      evaluate_feature_flags: { Args: never; Returns: string[] }
      eventos_aplicar_efeito_colaborador: {
        Args: { p_dados: Json; p_ids: Json; p_tipo: string }
        Returns: undefined
      }
      eventos_aplicar_efeito_pedido_formalizado: {
        Args: { p_dados: Json; p_ids: Json; p_tipo: string }
        Returns: undefined
      }
      eventos_finalizar: {
        Args: {
          p_destino: string
          p_erro?: string
          p_evento_id: string
          p_ok: boolean
        }
        Returns: string
      }
      eventos_publicar: {
        Args: {
          p_chave_unica?: string
          p_dados?: Json
          p_ids?: Json
          p_origem: string
          p_tipo: string
          p_versao?: number
        }
        Returns: string
      }
      eventos_reaplicar_colaboradores: {
        Args: { p_limite?: number }
        Returns: number
      }
      eventos_reaplicar_pedidos: { Args: { p_limite?: number }; Returns: Json }
      eventos_receber: {
        Args: {
          p_dados: Json
          p_evento_id: string
          p_ids: Json
          p_ocorrido_em: string
          p_origem: string
          p_tipo: string
        }
        Returns: boolean
      }
      eventos_reenfileirar: {
        Args: { p_destino?: string; p_evento_id: string }
        Returns: number
      }
      eventos_reenviar_janela: {
        Args: { p_ate: string; p_de: string; p_destino: string }
        Returns: number
      }
      eventos_reprocessar_entrada: {
        Args: { p_evento_id: string }
        Returns: boolean
      }
      eventos_republicar_sem_destino: {
        Args: { p_limite?: number; p_tipo?: string }
        Returns: number
      }
      eventos_reservar_lote: { Args: { p_limite?: number }; Returns: Json }
      expire_orphan_user_sessions: { Args: never; Returns: number }
      expire_stale_agent_presence: { Args: never; Returns: undefined }
      expire_user_sessions: { Args: never; Returns: number }
      external_sync_colaborador: {
        Args: {
          p_active: boolean
          p_dp_colaborador_id: string
          p_email: string
          p_full_name: string
          p_phone_e164: string
        }
        Returns: undefined
      }
      fail_crm_sync_outbox: {
        Args: { p_error_code: string; p_id: string; p_lease_token: string }
        Returns: undefined
      }
      fail_outbound_message: {
        Args: {
          p_claim_token: string
          p_message_id: string
          p_retryable?: boolean
        }
        Returns: {
          agent_id: string | null
          anonymized_at: string | null
          audio_meme_id: string | null
          caption: string | null
          channel_connection_id: string | null
          channel_type: string | null
          client_message_id: string | null
          contact_id: string | null
          content: string
          created_at: string
          delivery_attempt_count: number
          delivery_claim_expires_at: string | null
          delivery_claim_token: string | null
          delivery_claimed_at: string | null
          delivery_claimed_by: string | null
          delivery_last_claim_token: string | null
          delivery_post_started_at: string | null
          external_id: string | null
          id: string
          is_deleted: boolean | null
          is_edited: boolean
          is_read: boolean | null
          link_preview: Json | null
          manually_resolved_at: string | null
          media_filename: string | null
          media_meta: Json | null
          media_mimetype: string | null
          media_size: number | null
          media_type: string | null
          media_url: string | null
          message_type: string
          ptt: boolean | null
          reply_to_id: string | null
          sender: string
          sender_display_name: string | null
          sender_participant_jid: string | null
          status: string | null
          status_updated_at: string | null
          transcribed_at: string | null
          transcription: string | null
          transcription_status: string | null
          updated_at: string
          whatsapp_connection_id: string | null
          whatsapp_group_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "messages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      find_or_create_direct_conversation: {
        Args: { other_profile_id: string }
        Returns: string
      }
      finish_ai_job: {
        Args: {
          p_error_code?: string
          p_id: string
          p_lease_token: string
          p_result?: Json
          p_status: string
        }
        Returns: boolean
      }
      fn_capture_csat_replies: { Args: { p_limit?: number }; Returns: number }
      fn_list_audio_meme_categories: {
        Args: never
        Returns: {
          category: string
          total: number
        }[]
      }
      fn_list_audio_memes_for_user: {
        Args: { p_category?: string; p_only_favs?: boolean; p_search?: string }
        Returns: {
          audio_url: string
          category: string
          created_at: string
          duration_seconds: number
          id: string
          is_favorite: boolean
          name: string
          use_count: number
        }[]
      }
      fn_send_audio_meme: {
        Args: { p_meme_id: string }
        Returns: {
          audio_url: string
          category: string
          created_at: string
          duration_seconds: number | null
          id: string
          is_favorite: boolean
          name: string
          uploaded_by: string | null
          use_count: number
        }
        SetofOptions: {
          from: "*"
          to: "audio_memes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      fn_toggle_user_meme_favorite: {
        Args: { p_meme_id: string }
        Returns: boolean
      }
      get_ai_jobs_cron_secret: { Args: never; Returns: string }
      get_ai_usage_outbox_drain_cron_secret: { Args: never; Returns: string }
      get_auto_close_conversations_cron_secret: { Args: never; Returns: string }
      get_avatars_refresh_cron_secret: { Args: never; Returns: string }
      get_channel_credentials: {
        Args: { _connection_id: string }
        Returns: Json
      }
      get_channel_credentials_safe: {
        Args: { p_channel_id: string }
        Returns: Json
      }
      get_chatbot_engine_cron_secret: { Args: never; Returns: string }
      get_cliente_respondeu_outbox_drain_cron_secret: {
        Args: never
        Returns: string
      }
      get_cliente_respondeu_secret: {
        Args: { p_nome: string }
        Returns: string
      }
      get_connection_health_check_cron_secret: { Args: never; Returns: string }
      get_connection_instance: {
        Args: { _connection_id: string }
        Returns: string
      }
      get_connection_qr_code: {
        Args: { _connection_id: string }
        Returns: string
      }
      get_conversation_tab_counts: {
        Args: { p_contact_id: string }
        Returns: {
          files_total: number
          notes_total: number
          tasks_open: number
        }[]
      }
      get_crm_sync_health: { Args: never; Returns: Json }
      get_csat_dispatch_cron_secret: { Args: never; Returns: string }
      get_department_whatsapp_api_key: {
        Args: { p_department_id: string }
        Returns: string
      }
      get_department_whatsapp_config: {
        Args: { p_department_id: string }
        Returns: {
          has_api_key: boolean
          instance_id: string
          mode: string
        }[]
      }
      get_department_whatsapp_connection_name: {
        Args: { p_instance_id: string }
        Returns: string
      }
      get_department_whatsapp_credentials: {
        Args: { p_department_id: string }
        Returns: Json
      }
      get_department_whatsapp_mode: {
        Args: { p_department_id: string }
        Returns: string
      }
      get_gmail_tokens: {
        Args: { p_account_id: string }
        Returns: {
          access_token: string
          refresh_token: string
        }[]
      }
      get_identity_matrix: {
        Args: never
        Returns: {
          access_level: string
          auth_user_id: string
          created_at: string
          display_name: string
          effective_permissions: string
          email: string
          is_active: boolean
          is_banned: boolean
          last_sign_in_at: string
          profile_id: string
          profile_role_cached: string
          user_roles_list: string
        }[]
      }
      get_inbox_contact_summaries: {
        Args: { p_contact_ids: string[] }
        Returns: {
          contact_id: string
          last_message_content: string
          last_message_created_at: string
          last_message_external_id: string
          last_message_id: string
          last_message_is_read: boolean
          last_message_media_url: string
          last_message_sender: string
          last_message_status: string
          last_message_type: string
          unread_count: number
        }[]
      }
      get_instance_token: { Args: { p_instance_id: string }; Returns: string }
      get_last_message_dates: {
        Args: { contact_ids: string[] }
        Returns: {
          contact_id: string
          last_message_at: string
        }[]
      }
      get_multiplix_cron_secret: { Args: never; Returns: string }
      get_my_protection_policy: {
        Args: never
        Returns: {
          bloquear_copia: boolean
          bloquear_impressao: boolean
          limite_fichas_hora: number
          marca_dagua: boolean
          mascarar_contato: boolean
          origem: string
        }[]
      }
      get_own_gmail_accounts: {
        Args: never
        Returns: {
          created_at: string
          email_address: string
          id: string
          is_active: boolean
          last_error: string
          last_sync_at: string
          sync_status: string
          token_expires_at: string
          updated_at: string
          user_id: string
        }[]
      }
      get_own_lockout_status: {
        Args: { p_email: string }
        Returns: {
          attempt_count: number
          locked_until: string
        }[]
      }
      get_profile_id_for_user: { Args: { _user_id: string }; Returns: string }
      get_profile_role_for_check: {
        Args: { p_user_id: string }
        Returns: {
          access_level: string
          permissions: Json
          role: string
        }[]
      }
      get_scheduled_report_cron_secret: { Args: never; Returns: string }
      get_send_metrics: {
        Args: { p_connection_id?: string; p_since?: string }
        Returns: Json
      }
      get_talkx_cron_secret: { Args: never; Returns: string }
      get_talkx_send_url: { Args: never; Returns: string }
      get_team_birthdays: {
        Args: never
        Returns: {
          birthday_day: number
          birthday_month: number
          id: string
        }[]
      }
      get_team_conversation_previews: {
        Args: never
        Returns: {
          conversation_id: string
          last_message_content: string
          last_message_created_at: string
          last_message_id: string
          last_message_sender_id: string
          last_message_type: string
        }[]
      }
      get_team_inbox: {
        Args: never
        Returns: {
          conversation_id: string
          conversation_name: string
          conversation_type: string
          department_id: string
          is_muted: boolean
          last_message_at: string
          last_message_text: string
          last_sender_id: string
          member_count: number
          unread_count: number
        }[]
      }
      get_team_messages_page: {
        Args: {
          p_before_id?: string
          p_conversation_id: string
          p_limit?: number
        }
        Returns: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          is_edited: boolean
          media_bucket: string
          media_path: string
          media_type: string
          media_url: string
          message_type: string
          reply_to_id: string
          sender_avatar: string
          sender_id: string
          sender_name: string
          updated_at: string
        }[]
      }
      get_team_profiles: {
        Args: never
        Returns: {
          avatar_url: string
          created_at: string
          department: string
          department_id: string
          email: string
          id: string
          is_active: boolean
          job_title: string
          max_chats: number
          name: string
          phone: string
          role: string
          user_id: string
        }[]
      }
      get_team_unread_counts: {
        Args: never
        Returns: {
          conversation_id: string
          unread_count: number
        }[]
      }
      get_visible_agent_ids: { Args: { _user_id: string }; Returns: string[] }
      get_voip_profile_credentials: {
        Args: { p_profile_id: string }
        Returns: {
          ramal: string
          sip_password: string
        }[]
      }
      goal_target_at: {
        Args: { p_at?: string; p_goal_configuration_id: string }
        Returns: {
          daily_target: number
          is_active: boolean
          monthly_target: number
          valid_from: string
          weekly_target: number
        }[]
      }
      goal_target_at_period: {
        Args: { p_at?: string; p_goal_configuration_ids: string[] }
        Returns: {
          daily_target: number
          goal_configuration_id: string
          is_active: boolean
          monthly_target: number
          weekly_target: number
        }[]
      }
      grant_agent_achievement: {
        Args: {
          p_description: string
          p_name: string
          p_profile_id: string
          p_type: string
          p_xp_reward: number
        }
        Returns: Json
      }
      grant_agent_achievement_internal: {
        Args: {
          p_description: string
          p_name: string
          p_profile_id: string
          p_type: string
          p_xp_reward: number
        }
        Returns: Json
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      heartbeat_ai_job: {
        Args: { p_id: string; p_lease_seconds?: number; p_lease_token: string }
        Returns: boolean
      }
      heartbeat_multiplix_item: {
        Args: {
          p_claim_token: string
          p_item_id: string
          p_lease_seconds?: number
        }
        Returns: boolean
      }
      hold_conversation: {
        Args: { p_contact_id: string; p_minutes?: number }
        Returns: string
      }
      hold_conversation_from_device: {
        Args: {
          p_connection_id: string
          p_contact_id: string
          p_minutes?: number
          p_owner_user_id?: string
        }
        Returns: string
      }
      inbox_unread_total: { Args: never; Returns: number }
      inbox_wait_summary: {
        Args: { p_queue_id?: string }
        Returns: {
          avg_open_seconds: number
          max_wait_seconds: number
          queue_id: string
          waiting_count: number
        }[]
      }
      increment_agent_messages: {
        Args: { p_profile_id: string; p_type: string }
        Returns: Json
      }
      increment_agent_resolutions: {
        Args: { p_profile_id: string }
        Returns: Json
      }
      increment_custom_emoji_use: {
        Args: { p_emoji_id: string }
        Returns: number
      }
      ingest_inbound_message: {
        Args: {
          p_connection_id: string
          p_content: string
          p_created_at: string
          p_external_id: string
          p_media_url: string
          p_message_type: string
          p_phone: string
          p_push_name: string
        }
        Returns: {
          assigned_to: string
          avatar_url: string
          contact_created: boolean
          contact_id: string
          contact_name: string
          message_id: string
          outcome: string
        }[]
      }
      instance_auth_event_series: {
        Args: { p_window?: string }
        Returns: {
          auth_failures: number
          bucket: string
          disconnected: number
          errors: number
          instance: string
          total: number
        }[]
      }
      is_account_locked: {
        Args: { check_email: string }
        Returns: {
          attempts: number
          is_locked: boolean
          locked_until: string
        }[]
      }
      is_admin: { Args: { _user_id: string }; Returns: boolean }
      is_admin_or_supervisor: { Args: { _user_id: string }; Returns: boolean }
      is_contact_visible_to_user: {
        Args: { _contact_id: string; _user_id: string }
        Returns: boolean
      }
      is_country_allowed: {
        Args: { check_country_code: string }
        Returns: boolean
      }
      is_country_blocked: {
        Args: { check_country_code: string }
        Returns: boolean
      }
      is_instance_paused: { Args: { p_instance: string }; Returns: boolean }
      is_ip_blocked: { Args: { check_ip: string }; Returns: boolean }
      is_ip_whitelisted: { Args: { check_ip: string }; Returns: boolean }
      is_last_team_conversation_owner: {
        Args: { _conversation_id: string; _profile_id: string }
        Returns: boolean
      }
      is_privileged_contact_caller: { Args: never; Returns: boolean }
      is_team_conversation_creator: {
        Args: { _conversation_id: string; _user_id: string }
        Returns: boolean
      }
      is_team_conversation_member: {
        Args: { _conversation_id: string; _user_id: string }
        Returns: boolean
      }
      is_valid_talkx_schedule_timezone: {
        Args: { p_timezone: string }
        Returns: boolean
      }
      is_within_business_hours: {
        Args: { connection_id: string }
        Returns: boolean
      }
      kick_talkx_campaign: {
        Args: { p_campaign_id: string }
        Returns: undefined
      }
      leave_team_group: { Args: { p_conversation_id: string }; Returns: Json }
      lgpd_purge_por_prazo: { Args: { p_limit?: number }; Returns: Json }
      link_email_crm_contact_guarded: {
        Args: {
          p_external_company_id: string
          p_external_contact_id: string
          p_linked_by: string
          p_normalized_phone: string
          p_zapp_contact_id: string
        }
        Returns: undefined
      }
      list_message_attempts: {
        Args: { p_message_id: string }
        Returns: {
          attempt_no: number
          created_at: string
          error_code: string
          error_message: string
          outcome: string
        }[]
      }
      list_message_attempts_admin: {
        Args: { p_message_id: string }
        Returns: {
          attempt_no: number
          created_at: string
          error_code: string
          error_message: string
          outcome: string
          provider_response: Json
        }[]
      }
      list_multiplix_claimable_items: {
        Args: { p_dispatch_id: string; p_limit?: number }
        Returns: {
          attempt_count: number
          block_id: string
          block_order: number
          company_id: string
          item_id: string
          next_attempt_at: string
          recipient_id: string
        }[]
      }
      list_multiplix_dead_letters: {
        Args: { p_dispatch_id?: string; p_limit?: number }
        Returns: {
          attempt_count: number
          block_id: string
          block_order: number
          destino_mascarado: string
          dispatch_id: string
          dispatch_name: string
          error_class: string
          error_message: string
          failed_at: string
          item_id: string
          next_attempt_at: string
          recipient_id: string
        }[]
      }
      log_audit_event: {
        Args: {
          p_action: string
          p_details?: Json
          p_entity_id?: string
          p_entity_type?: string
          p_user_agent?: string
        }
        Returns: undefined
      }
      log_login_block: {
        Args: {
          p_country_code: string
          p_email: string
          p_ip: string
          p_reason: string
          p_user_agent: string
        }
        Returns: undefined
      }
      log_message_attempt: {
        Args: {
          p_attempt_no: number
          p_duration_ms?: number
          p_error_code?: string
          p_error_message?: string
          p_message_id: string
          p_outcome: string
          p_provider_response?: Json
          p_provider_status?: number
        }
        Returns: boolean
      }
      log_search_event: {
        Args: {
          p_clicked: boolean
          p_event_id?: string
          p_result_count: number
          p_result_kind?: string
          p_term: string
        }
        Returns: undefined
      }
      log_talkx_campaign_checklist: {
        Args: { p_campaign_id: string; p_items: Json }
        Returns: string
      }
      log_unauthorized_inbox_scope: {
        Args: { p_scope: string }
        Returns: undefined
      }
      managerial_shift_window: {
        Args: never
        Returns: {
          closes_at: string
          is_open_now: boolean
          opens_at: string
        }[]
      }
      mark_ai_job_effect_started: {
        Args: { p_id: string; p_lease_token: string }
        Returns: boolean
      }
      mark_first_response: {
        Args: { p_contact_id: string }
        Returns: undefined
      }
      mark_multiplix_item_dispatch_started: {
        Args: { p_claim_token: string; p_item_id: string }
        Returns: undefined
      }
      mark_multiplix_recipient_dispatch_started: {
        Args: { p_claim_token: string; p_recipient_id: string }
        Returns: undefined
      }
      mark_outbound_post_started: {
        Args: { p_claim_token: string; p_message_id: string }
        Returns: {
          agent_id: string | null
          anonymized_at: string | null
          audio_meme_id: string | null
          caption: string | null
          channel_connection_id: string | null
          channel_type: string | null
          client_message_id: string | null
          contact_id: string | null
          content: string
          created_at: string
          delivery_attempt_count: number
          delivery_claim_expires_at: string | null
          delivery_claim_token: string | null
          delivery_claimed_at: string | null
          delivery_claimed_by: string | null
          delivery_last_claim_token: string | null
          delivery_post_started_at: string | null
          external_id: string | null
          id: string
          is_deleted: boolean | null
          is_edited: boolean
          is_read: boolean | null
          link_preview: Json | null
          manually_resolved_at: string | null
          media_filename: string | null
          media_meta: Json | null
          media_mimetype: string | null
          media_size: number | null
          media_type: string | null
          media_url: string | null
          message_type: string
          ptt: boolean | null
          reply_to_id: string | null
          sender: string
          sender_display_name: string | null
          sender_participant_jid: string | null
          status: string | null
          status_updated_at: string | null
          transcribed_at: string | null
          transcription: string | null
          transcription_status: string | null
          updated_at: string
          whatsapp_connection_id: string | null
          whatsapp_group_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "messages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      mark_pause_investigated: {
        Args: { p_notes?: string; p_pause_id: string }
        Returns: Json
      }
      mark_talkx_recipient_dispatch_started: {
        Args: { p_claim_token: string; p_recipient_id: string }
        Returns: undefined
      }
      mark_team_conversation_read: {
        Args: { p_conversation_id: string }
        Returns: undefined
      }
      mcp_exec: { Args: { max_rows?: number; sql: string }; Returns: Json }
      mcp_exec_many: {
        Args: { max_rows?: number; statements: string[] }
        Returns: Json
      }
      merge_brinde_state: {
        Args: { p_delta: Json; p_session_id: string; p_version: number }
        Returns: boolean
      }
      merge_contacts_atomic: {
        Args: {
          p_merged_fields?: Json
          p_primary_id: string
          p_secondary_ids: string[]
        }
        Returns: Json
      }
      message_sender_atual: { Args: { _message_id: string }; Returns: string }
      messages_daily_counts: {
        Args: { p_from: string; p_to: string }
        Returns: {
          dia: string
          total: number
        }[]
      }
      messages_heatmap_day_hour: {
        Args: { p_from: string; p_to: string }
        Returns: {
          dia_semana: number
          hora: number
          total: number
        }[]
      }
      mfa_backup_restantes: { Args: never; Returns: number }
      mfa_consumir_codigo_backup: {
        Args: { p_codigo: string }
        Returns: {
          ok: boolean
          restantes: number
        }[]
      }
      mfa_gerar_codigos_backup: {
        Args: { p_codigos: string[] }
        Returns: {
          gerados: number
          restantes: number
        }[]
      }
      multiplix_confirm_dispatch: {
        Args: {
          p_actor_id: string
          p_allow_manage_all: boolean
          p_correlation_id?: string
          p_dispatch_id: string
          p_expected_version: number
          p_scheduled_at?: string
        }
        Returns: {
          block_count: number
          created: boolean
          dispatch_id: string
          dispatch_version: number
          items_created: number
          items_total: number
          recipient_count: number
          scheduled_at: string
          status: Database["public"]["Enums"]["multiplix_dispatch_status"]
        }[]
      }
      multiplix_connection_daily_usage: {
        Args: { p_connection_id: string }
        Returns: Json
      }
      multiplix_create_draft: {
        Args: {
          p_client_request_id: string
          p_confirm_over_limit?: boolean
          p_created_by: string
          p_name: string
          p_recipients: Json
          p_scheduled_at?: string
          p_template: string
          p_whatsapp_connection_id?: string
        }
        Returns: {
          created: boolean
          dispatch_id: string
          duplicated_count: number
          recipient_count: number
        }[]
      }
      multiplix_dispatch_window_is_open: {
        Args: { p_dispatch_id: string }
        Returns: boolean
      }
      multiplix_materialize_legacy_queue: {
        Args: { p_correlation_id?: string; p_dispatch_id: string }
        Returns: {
          created: boolean
          items_created: number
          items_total: number
        }[]
      }
      multiplix_pressao_de_contato: {
        Args: { p_company_ids: string[]; p_dias?: number }
        Returns: {
          acionamentos: number
          canal_marketing: number
          canal_operacional: number
          company_id: string
          em_conversa: boolean
          empresa: string
          origens: string[]
          ultimo_acionamento: string
        }[]
      }
      my_active_sessions: {
        Args: never
        Returns: {
          auth_session_id: string
          device_id: string
          id: string
          ip_address: string
          is_current: boolean
          last_activity_at: string
          started_at: string
          user_agent: string
        }[]
      }
      my_calls_kpi: {
        Args: {
          p_channel?: string
          p_from?: string
          p_scope?: string
          p_to?: string
        }
        Returns: {
          answered: number
          avg_talk_seconds: number
          inbound: number
          missed_inbound: number
          outbound: number
          total: number
        }[]
      }
      my_network_status: {
        Args: never
        Returns: {
          country: string
          ip_seen: string
        }[]
      }
      normalize_city_name: { Args: { p_city: string }; Returns: string }
      notify_due_reminders: { Args: never; Returns: number }
      notify_due_tasks: { Args: never; Returns: number }
      notify_searchbox_budget: { Args: never; Returns: number }
      notify_sla_violations: { Args: never; Returns: number }
      notify_team_mentions: { Args: { p_message_id: string }; Returns: number }
      nps_metrics: {
        Args: { p_from?: string; p_to?: string }
        Returns: {
          avg_score: number
          detractors: number
          nps_score: number
          passives: number
          promoters: number
          total_responses: number
        }[]
      }
      ops_alert_check: { Args: never; Returns: Json }
      ops_health_snapshot: { Args: never; Returns: Json }
      ops_metrics: { Args: { p_window_hours?: number }; Returns: Json }
      pause_dispatches_for_connection: {
        Args: { p_connection_id: string; p_reason: string }
        Returns: number
      }
      pause_instance: {
        Args: { p_instance: string; p_minutes: number; p_reason: string }
        Returns: Json
      }
      persist_conversation_analysis: {
        Args: {
          p_analysis: Json
          p_analyzed_at: string
          p_contact_id: string
          p_expected_projection_updated_at: string
          p_should_project: boolean
        }
        Returns: Json
      }
      persist_multiplix_item_message_snapshot: {
        Args: {
          p_claim_token: string
          p_item_id: string
          p_personalized_message: string
        }
        Returns: string
      }
      persist_multiplix_recipient_message_snapshot: {
        Args: {
          p_claim_token: string
          p_personalized_message: string
          p_recipient_id: string
        }
        Returns: string
      }
      persist_sentiment_alert: {
        Args: {
          p_analysis_id: string
          p_contact_id: string
          p_details: Json
          p_notification_message: string
          p_notification_title: string
          p_recipient_user_id: string
        }
        Returns: {
          audit_created: boolean
          duplicate: boolean
          notification_created: boolean
        }[]
      }
      persist_talkx_recipient_message_snapshot: {
        Args: {
          p_claim_token: string
          p_media_type?: string
          p_media_url?: string
          p_personalized_message: string
          p_recipient_id: string
          p_variant_id?: string
        }
        Returns: {
          media_type_snapshot: string
          media_url_snapshot: string
          personalized_message: string
          variant_id_snapshot: string
        }[]
      }
      phone_variants: { Args: { p_phone: string }; Returns: string[] }
      pin_message: { Args: { p_message_id: string }; Returns: string }
      promo_tarefas_agenda_saude: {
        Args: never
        Returns: {
          agendado: boolean
          ativo: boolean
          nome: string
          ultima_execucao: string
          ultimo_status: string
        }[]
      }
      publish_talkx_segment: {
        Args: {
          p_expected_revision: number
          p_note?: string
          p_segment_id: string
        }
        Returns: Json
      }
      purge_contacts: { Args: { p_ids: string[] }; Returns: number }
      purge_gmail_account_data: {
        Args: { p_account_id: string; p_confirm: string }
        Returns: Json
      }
      purge_old_search_events: { Args: never; Returns: number }
      purge_qr_attempts: { Args: never; Returns: number }
      purge_talkx_expired_data: { Args: { p_limit?: number }; Returns: Json }
      purge_talkx_expired_data_tick: {
        Args: { p_limit?: number }
        Returns: Json
      }
      purge_voice_changer_tmp: {
        Args: { p_limit?: number; p_ttl_hours?: number }
        Returns: Json
      }
      purge_voice_command_logs: {
        Args: { p_limit?: number; p_retention_days?: number }
        Returns: Json
      }
      purge_voice_command_logs_tick: {
        Args: { p_limit?: number; p_retention_days?: number }
        Returns: Json
      }
      queue_pick_agent: {
        Args: { p_contact_id: string; p_queue_id: string }
        Returns: string
      }
      queue_rebalance_cron_runs: {
        Args: { p_limit?: number }
        Returns: {
          end_time: string
          jobid: number
          return_message: string
          runid: number
          start_time: string
          status: string
        }[]
      }
      reap_ai_jobs: { Args: never; Returns: number }
      reassign_absent_agents: {
        Args: { inactive_minutes?: number }
        Returns: number
      }
      reassign_overloaded_agents: { Args: never; Returns: number }
      recalcular_retencao_copiloto: {
        Args: { p_dias?: number }
        Returns: number
      }
      record_away_message: {
        Args: { p_connection_id: string; p_contact_id: string }
        Returns: boolean
      }
      record_failed_login: {
        Args: { p_email: string; p_ip_address?: string; p_user_agent?: string }
        Returns: {
          attempts: number
          is_locked: boolean
          locked_until: string
        }[]
      }
      record_incoming_call_event: {
        Args: {
          p_contact_id: string
          p_direction?: string
          p_is_video: boolean
          p_provider_event_id?: string
          p_should_notify?: boolean
          p_status: string
          p_whatsapp_connection_id: string
        }
        Returns: {
          call_id: string
          duplicate: boolean
          notification_created: boolean
          notification_id: string
        }[]
      }
      record_multiplix_item_delivered: {
        Args: {
          p_connection_id: string
          p_event?: string
          p_external_id: string
        }
        Returns: boolean
      }
      record_multiplix_item_sent: {
        Args: {
          p_claim_token: string
          p_external_id: string
          p_item_id: string
        }
        Returns: undefined
      }
      record_multiplix_recipient_delivered: {
        Args: { p_connection_id: string; p_external_id: string }
        Returns: boolean
      }
      record_multiplix_recipient_sent: {
        Args: {
          p_claim_token: string
          p_external_id: string
          p_recipient_id: string
        }
        Returns: undefined
      }
      record_scheduled_report_attempt: {
        Args: {
          p_advance_occurrence?: boolean
          p_config_id: string
          p_delivered?: number
          p_error?: string
          p_failed?: number
          p_http_status?: number
          p_occurrence_key: string
          p_status: string
          p_total?: number
        }
        Returns: Json
      }
      record_sla_alert: {
        Args: { p_alert_type: string; p_contact_id: string; p_severity: string }
        Returns: string
      }
      record_sla_resolution_outcome: {
        Args: { p_contact_id: string; p_resolved_at?: string }
        Returns: boolean
      }
      record_talkx_conversion: {
        Args: {
          p_attribution?: Json
          p_campaign_id: string
          p_currency?: string
          p_external_ref: string
          p_link_id?: string
          p_occurred_at?: string
          p_recipient_id?: string
          p_source: string
          p_value: number
        }
        Returns: Json
      }
      record_talkx_link_click: {
        Args: {
          p_ip_hash?: string
          p_recipient?: string
          p_slug: string
          p_ua?: string
        }
        Returns: Json
      }
      record_talkx_recipient_delivered: {
        Args: {
          p_connection_id: string
          p_event?: string
          p_external_id: string
        }
        Returns: boolean
      }
      record_talkx_recipient_receipt: {
        Args: {
          p_connection_id: string
          p_event: string
          p_external_id: string
        }
        Returns: boolean
      }
      record_talkx_recipient_sent: {
        Args: {
          p_claim_token: string
          p_external_id: string
          p_recipient_id: string
        }
        Returns: undefined
      }
      register_agent_active_day: {
        Args: { p_day: string; p_profile_id: string }
        Returns: Json
      }
      register_conversation_ownership: {
        Args: {
          p_connection_id: string
          p_contact_id: string
          p_minutes?: number
        }
        Returns: string
      }
      register_first_response_internal: {
        Args: {
          p_before_created_at?: string
          p_contact_id: string
          p_responded_at: string
        }
        Returns: undefined
      }
      register_multiplix_connection_failure: {
        Args: {
          p_connection_id: string
          p_error_class?: string
          p_signal?: string
        }
        Returns: Json
      }
      release_conversation: {
        Args: { p_connection_id: string; p_contact_id: string }
        Returns: boolean
      }
      release_conversation_ownership: {
        Args: { p_contact_id: string }
        Returns: boolean
      }
      release_multiplix_item_claim: {
        Args: { p_claim_token: string; p_item_id: string }
        Returns: boolean
      }
      release_multiplix_recipient_claim: {
        Args: { p_claim_token: string; p_recipient_id: string }
        Returns: boolean
      }
      release_scheduled_report_claim: {
        Args: { p_config_id: string }
        Returns: Json
      }
      release_talkx_campaign_worker: {
        Args: { p_campaign_id: string; p_worker: string }
        Returns: boolean
      }
      release_talkx_recipient_claim: {
        Args: { p_claim_token: string; p_recipient_id: string }
        Returns: boolean
      }
      remind_me_about_message: {
        Args: { p_message_id: string; p_note?: string; p_remind_at: string }
        Returns: string
      }
      remove_contact_tag: {
        Args: { p_contact_id: string; p_tag: string }
        Returns: string[]
      }
      remove_department_member: {
        Args: { p_department_id: string; p_profile_id: string }
        Returns: Json
      }
      remove_team_member: {
        Args: { p_conversation_id: string; p_profile_id: string }
        Returns: Json
      }
      remove_wa_label_from_all_contacts: {
        Args: { p_connection_id: string; p_label_prefix: string }
        Returns: undefined
      }
      remove_wa_tag_by_prefix: {
        Args: { p_contact_id: string; p_prefix: string }
        Returns: undefined
      }
      rename_wa_label_on_all_contacts: {
        Args: {
          p_connection_id: string
          p_label_prefix: string
          p_new_tag: string
        }
        Returns: undefined
      }
      reopen_conversation: {
        Args: { p_contact_id: string }
        Returns: {
          contact_id: string
          conversation_status: string
          conversation_status_changed_at: string
          event_id: string
          reopened: boolean
        }[]
      }
      reopen_conversation_core: {
        Args: { p_contact_id: string; p_performed_by?: string }
        Returns: {
          contact_id: string
          conversation_status: string
          conversation_status_changed_at: string
          event_id: string
          reopened: boolean
        }[]
      }
      reorder_multiplix_blocks: {
        Args: { p_block_ids: string[]; p_dispatch_id: string }
        Returns: {
          block_id: string
          block_order: number
        }[]
      }
      replace_ai_conversation_tags: {
        Args: { p_contact_id: string; p_tags: Json }
        Returns: Json
      }
      replace_talkx_draft_recipients: {
        Args: { p_campaign_id: string; p_contact_ids: string[] }
        Returns: number
      }
      report_message: {
        Args: { p_message_id: string; p_note?: string; p_reason: string }
        Returns: string
      }
      request_department_access: {
        Args: { p_department_id: string }
        Returns: Json
      }
      requeue_crm_sync_outbox: {
        Args: { p_error_code?: string; p_limit?: number; p_status?: string }
        Returns: number
      }
      require_contact_edit_permission: {
        Args: { p_contact_id: string }
        Returns: undefined
      }
      require_contact_global_admin: { Args: never; Returns: undefined }
      reschedule_multiplix_item: {
        Args: {
          p_claim_token: string
          p_error_message?: string
          p_item_id: string
          p_retry_after: string
        }
        Returns: Json
      }
      reschedule_multiplix_recipient: {
        Args: {
          p_claim_token: string
          p_error_message?: string
          p_recipient_id: string
          p_retry_after: string
        }
        Returns: Json
      }
      reschedule_talkx_recipient: {
        Args: {
          p_claim_token: string
          p_error_message?: string
          p_recipient_id: string
          p_retry_after: string
        }
        Returns: Json
      }
      resolve_applicable_first_response_minutes: {
        Args: { p_contact_id: string }
        Returns: number
      }
      resolve_applicable_resolution_minutes: {
        Args: { p_contact_id: string }
        Returns: number
      }
      resolve_contact_guard_actor: { Args: never; Returns: string }
      resolve_network_policy: {
        Args: {
          p_city?: string
          p_country_code: string
          p_default_max_requests?: number
          p_default_window_seconds?: number
          p_endpoint?: string
          p_ip: string
        }
        Returns: {
          allowed: boolean
          rate_limit_max_requests: number
          rate_limit_window_seconds: number
          reason: string
        }[]
      }
      resolve_outbound_whatsapp_connection: {
        Args: {
          p_assigned_connection_id: string
          p_explicit_connection_id: string
        }
        Returns: string
      }
      resolve_sla_alert: { Args: { p_event_id: string }; Returns: string }
      resolve_talkx_outcome_unknown: {
        Args: {
          p_confirm_duplicate_risk?: boolean
          p_confirm_relaunch?: boolean
          p_note?: string
          p_recipient_id: string
          p_resolution: string
        }
        Returns: Json
      }
      resolve_unconfirmed_message: {
        Args: { p_message_id: string; p_outcome: string }
        Returns: string
      }
      restore_contacts: { Args: { p_ids: string[] }; Returns: number }
      restore_talkx_segment: { Args: { p_segment_id: string }; Returns: Json }
      resume_instance: { Args: { p_instance: string }; Returns: number }
      resumo_orcamento_ia: { Args: { p_dias?: number }; Returns: Json }
      retry_talkx_recipient: {
        Args: { p_recipient_id: string }
        Returns: boolean
      }
      retry_talkx_recipients: {
        Args: {
          p_campaign_id: string
          p_confirm_relaunch?: boolean
          p_recipient_ids: string[]
        }
        Returns: Json
      }
      return_conversation_to_queue: {
        Args: { p_contact_id: string; p_reason?: string }
        Returns: Json
      }
      revoke_auth_sessions: {
        Args: {
          p_actor_user_id?: string
          p_preserve_session_id?: string
          p_scope: string
          p_target_session_id?: string
          p_target_user_id?: string
        }
        Returns: number
      }
      rpc_queue_goal_metrics: {
        Args: never
        Returns: {
          assigned_contacts: number
          assignment_rate: number
          avg_wait_minutes: number
          contacts_open: number
          coverage: string
          messages_pending: number
          queue_id: string
          queue_name: string
          received_contacts: number
          waiting_contacts: number
        }[]
      }
      run_automation_time_inactive: { Args: never; Returns: Json }
      run_automation_time_inactive_tick: { Args: never; Returns: Json }
      run_automations: {
        Args: {
          p_agent_id?: string
          p_connection_id?: string
          p_contact_id: string
          p_content?: string
          p_event: string
          p_event_key?: string
        }
        Returns: Json
      }
      run_copilot_retention: {
        Args: { p_target_date?: string }
        Returns: undefined
      }
      run_crm_sync_outbox_cleanup: {
        Args: {
          p_dead_letter_days?: number
          p_limit?: number
          p_succeeded_days?: number
        }
        Returns: number
      }
      run_followup_sequences: { Args: { p_limit?: number }; Returns: Json }
      run_followup_sequences_tick: { Args: { p_limit?: number }; Returns: Json }
      run_queue_rebalance: { Args: never; Returns: Json }
      run_queue_rebalance_tick: { Args: never; Returns: Json }
      save_talkx_campaign_draft: {
        Args: {
          p_campaign_id: string
          p_creation_key: string
          p_expected_revision: number
          p_payload: Json
        }
        Returns: {
          campaign_id: string
          creation_replayed: boolean
          revision: number
        }[]
      }
      save_talkx_segment_draft: {
        Args: {
          p_expected_revision: number
          p_payload: Json
          p_segment_id: string
        }
        Returns: Json
      }
      save_talkx_template: {
        Args: {
          p_category: string
          p_content: string
          p_custom_variables: string[]
          p_expected_updated_at: string
          p_interactive?: Json
          p_media_type: string
          p_media_url: string
          p_name: string
          p_note: string
          p_status: string
          p_tags: string[]
          p_template_id: string
        }
        Returns: string
      }
      save_talkx_template_variants: {
        Args: {
          p_expected_updated_at: string
          p_template_id: string
          p_variants: Json
        }
        Returns: Json
      }
      schedule_next_talkx_recurrence: {
        Args: { p_campaign_id: string }
        Returns: Json
      }
      score_security_acl: { Args: never; Returns: Json }
      search_contacts: {
        Args: {
          company_filter?: string
          contact_type_filter?: string
          date_from?: string
          include_legacy?: boolean
          job_title_filter?: string
          page_offset?: number
          page_size?: number
          search_term?: string
          sort_direction?: string
          sort_field?: string
          tag_filter?: string
        }
        Returns: {
          address: string
          address_number: string
          avatar_url: string
          city: string
          company: string
          contact_type: string
          created_at: string
          email: string
          id: string
          job_title: string
          latitude: number
          longitude: number
          name: string
          neighborhood: string
          nickname: string
          notes: string
          phone: string
          postal_code: string
          state: string
          surname: string
          tags: string[]
          total_count: number
          updated_at: string
        }[]
      }
      search_email_threads: {
        Args: {
          p_account: string
          p_after?: string
          p_limit?: number
          p_q: string
        }
        Returns: {
          last_message_at: string
          match_field: string
          match_snippet: string
          thread_id: string
        }[]
      }
      search_insights: {
        Args: { p_days?: number }
        Returns: {
          average_term_length: number
          searches_by_kind: Json
          searches_with_click: number
          searches_without_results: number
          total_searches: number
        }[]
      }
      search_knowledge_base: {
        Args: { max_results?: number; search_query: string }
        Returns: {
          category: string
          content: string
          id: string
          rank: number
          tags: string[]
          title: string
        }[]
      }
      search_my_calls: {
        Args: {
          p_channel?: string
          p_direction?: string
          p_from?: string
          p_limit?: number
          p_offset?: number
          p_q?: string
          p_result?: string
          p_scope?: string
          p_to?: string
        }
        Returns: {
          agent_id: string
          agent_notes: string
          answered_at: string
          answered_by: string
          channel: string
          contact_avatar_url: string
          contact_id: string
          contact_name: string
          contact_phone: string
          direction: string
          end_reason: string
          ended_at: string
          id: string
          notes: string
          peer_name: string
          peer_number: string
          recording_status: string
          started_at: string
          status: string
          talk_seconds: number
          total_count: number
        }[]
      }
      search_team_messages: {
        Args: { p_conversation_id: string; p_limit?: number; p_query: string }
        Returns: {
          content: string
          created_at: string
          id: string
          sender_id: string
          sender_name: string
        }[]
      }
      searchbox_budget_alert_tick: { Args: never; Returns: number }
      secd_caller_ok: {
        Args: { p_admin_only: boolean; p_subject_user_id: string }
        Returns: boolean
      }
      sentiment_trend: {
        Args: { p_days?: number }
        Returns: {
          dia: string
          indice: number
          media: number
          negativos: number
          neutros: number
          positivos: number
          total: number
        }[]
      }
      set_call_agent_notes: {
        Args: { p_call_id: string; p_notes: string }
        Returns: undefined
      }
      set_contact_blocked: {
        Args: { p_blocked: boolean; p_contact_id: string }
        Returns: string
      }
      set_conversation_status: {
        Args: { p_contact_id: string; p_next: string; p_reason?: string }
        Returns: undefined
      }
      set_conversations_status: {
        Args: {
          p_contact_ids: string[]
          p_expected_current?: string
          p_next: string
          p_reason?: string
          p_restore?: boolean
        }
        Returns: {
          contact_id: string
          outcome: string
          previous_status: string
        }[]
      }
      set_default_whatsapp_connection: {
        Args: { p_connection_id: string }
        Returns: string
      }
      set_department_active: {
        Args: { p_active: boolean; p_department_id: string }
        Returns: Json
      }
      set_department_whatsapp_config: {
        Args: {
          p_api_key?: string
          p_department_id: string
          p_instance_id?: string
          p_whatsapp_mode: string
        }
        Returns: Json
      }
      set_instance_token: {
        Args: { p_connection_id: string; p_token: string }
        Returns: string
      }
      set_talkx_campaign_ab: {
        Args: {
          p_ab_enabled: boolean
          p_ab_metric?: string
          p_ab_min_sample?: number
          p_campaign_id: string
          p_expected_revision: number
        }
        Returns: {
          ab_enabled: boolean
          ab_metric: string
          ab_min_sample: number
          campaign_id: string
          revision: number
        }[]
      }
      set_team_member_pref: {
        Args: { p_conversation_id: string; p_is_muted?: boolean }
        Returns: undefined
      }
      set_team_member_role: {
        Args: {
          p_conversation_id: string
          p_new_role: string
          p_profile_id: string
        }
        Returns: undefined
      }
      set_voip_profile_credentials: {
        Args: { p_profile_id: string; p_ramal: string; p_sip_password: string }
        Returns: string
      }
      should_send_away_message: {
        Args: { p_connection_id: string; p_contact_id: string }
        Returns: string
      }
      sincronizar_promessas_da_memoria: {
        Args: { p_autor_id?: string; p_contact_id: string }
        Returns: number
      }
      skill_based_assign: { Args: { p_queue_id: string }; Returns: string }
      sla_alert_severity: {
        Args: {
          p_inicio: string
          p_pct_para_risco?: number
          p_target_minutes: number
        }
        Returns: string
      }
      sla_first_response_by_actor: {
        Args: { p_since?: string }
        Returns: {
          agent_id: string
          breached: number
          evaluated: number
          on_time: number
          pending: number
          queue_id: string
        }[]
      }
      sla_first_response_metrics: { Args: { p_since?: string }; Returns: Json }
      sla_hex32: { Args: { p_valor: number }; Returns: string }
      sla_incident_key: { Args: { p_ids: string[] }; Returns: string }
      sla_mon_resolve_answered: { Args: never; Returns: number }
      sla_mon_run: { Args: { p_window_hours?: number }; Returns: number }
      sla_monitor_check: { Args: never; Returns: string }
      sla_violation_upsert: {
        Args: {
          p_assigned_to: string
          p_contact_id: string
          p_elapsed: number
          p_faixa: number
          p_queue_id: string
          p_target: number
          p_tipo: string
        }
        Returns: number
      }
      snapshot_talkx_campaign_audience: {
        Args: { p_campaign_id: string; p_expected_revision: number }
        Returns: Json
      }
      store_gmail_tokens: {
        Args: {
          p_access_token: string
          p_account_id: string
          p_refresh_token?: string
        }
        Returns: undefined
      }
      sweep_multiplix_stuck_items: {
        Args: { p_limit?: number }
        Returns: number
      }
      sweep_multiplix_stuck_recipients: {
        Args: { p_limit?: number }
        Returns: number
      }
      sweep_stuck_outbound_messages: {
        Args: { p_limit?: number; p_min_age?: string }
        Returns: Json
      }
      sweep_talkx_stuck_recipients: {
        Args: { p_limit?: number }
        Returns: number
      }
      talk_me_claim: {
        Args: { p_contact_id: string }
        Returns: {
          assigned_to: string
          claimed_at: string
          contact_id: string
          conversation_status: string
          queue_id: string
        }[]
      }
      talk_me_eligible_waiting_contacts: {
        Args: { p_contact_id?: string; p_queue_id?: string }
        Returns: {
          avatar_url: string
          company: string
          contact_id: string
          contact_name: string
          job_title: string
          last_message_at: string
          last_message_caption: string
          last_message_content: string
          last_message_id: string
          last_message_media_url: string
          last_message_type: string
          pending_message_count: number
          queue_id: string
          waiting_since: string
        }[]
      }
      talk_me_list_pending_messages: {
        Args: { p_contact_id: string; p_limit?: number }
        Returns: {
          caption: string
          content: string
          created_at: string
          media_url: string
          message_id: string
          message_type: string
          sender: string
        }[]
      }
      talk_me_list_queues: {
        Args: never
        Returns: {
          oldest_waiting_at: string
          queue_color: string
          queue_id: string
          queue_name: string
          waiting_count: number
        }[]
      }
      talk_me_list_waiting: {
        Args: {
          p_cursor_contact_id?: string
          p_cursor_waiting_since?: string
          p_limit?: number
          p_queue_id: string
          p_search?: string
        }
        Returns: {
          avatar_url: string
          company: string
          contact_id: string
          contact_name: string
          job_title: string
          last_message_at: string
          last_message_caption: string
          last_message_content: string
          last_message_id: string
          last_message_media_url: string
          last_message_type: string
          pending_message_count: number
          queue_color: string
          queue_id: string
          queue_name: string
          queue_position: number
          total_count: number
          waiting_since: string
        }[]
      }
      talkx_analytics_scope: {
        Args: {
          p_audience_source?: string
          p_channel?: string
          p_department_id?: string
        }
        Returns: {
          campaign_id: string
        }[]
      }
      talkx_apply_contact_attributes_batch: {
        Args: { p_rows: Json }
        Returns: number
      }
      talkx_assign_variant: {
        Args: { p_contact_id: string; p_template_id: string }
        Returns: string
      }
      talkx_attribute_purchases: {
        Args: { p_limit?: number; p_since?: string }
        Returns: Json
      }
      talkx_audience_query: {
        Args: {
          p_contact_ids?: string[]
          p_respect_suppression?: boolean
          p_rules: Json
        }
        Returns: {
          id: string
          invalid_phone: boolean
          is_suppressed: boolean
          legacy_or_deleted: boolean
        }[]
      }
      talkx_benchmarks: {
        Args: { p_days?: number; p_limit?: number }
        Returns: Json
      }
      talkx_block_recipient: {
        Args: { p_recipient_id: string }
        Returns: string
      }
      talkx_campaign_heatmap: { Args: { p_campaign_id: string }; Returns: Json }
      talkx_campaign_launch_checks: {
        Args: { p_campaign_id: string }
        Returns: Json
      }
      talkx_campaign_logs: {
        Args: {
          p_after?: string
          p_after_id?: string
          p_campaign_id: string
          p_limit?: number
        }
        Returns: {
          attempt: number
          campaign_id: string
          created_at: string
          duration_ms: number
          error_code: string
          http_status: number
          id: string
          outcome: string
          recipient_id: string
          stage: string
          worker_id: string
        }[]
      }
      talkx_campaign_pace: { Args: { p_campaign_id: string }; Returns: Json }
      talkx_campaign_queue_by_segment: {
        Args: { p_campaign_id: string }
        Returns: Json
      }
      talkx_campaign_ranking: {
        Args: { p_limit?: number; p_metric?: string }
        Returns: Json
      }
      talkx_campaign_recipients_page: {
        Args: {
          p_campaign_id: string
          p_cursor?: string
          p_page_size?: number
          p_search?: string
          p_segment_id?: string
          p_status?: string
        }
        Returns: Json
      }
      talkx_campaign_reply_stats: {
        Args: { p_campaign_id: string }
        Returns: Json
      }
      talkx_campaign_report: { Args: { p_campaign: string }; Returns: Json }
      talkx_campaign_resume_precheck: {
        Args: { p_campaign_id: string }
        Returns: Json
      }
      talkx_campaign_revenue: { Args: { p_campaign: string }; Returns: Json }
      talkx_campaign_segment_progress: {
        Args: { p_campaign_id: string }
        Returns: {
          delivered: number
          failed: number
          pending_segments: number
          percent: number
          position: number
          remaining: number
          segment_id: string
          sent: number
          status: string
          total: number
          total_segments: number
        }[]
      }
      talkx_campaign_send_payload: {
        Args: { p_campaign_id: string; p_recipient_id: string }
        Returns: Json
      }
      talkx_campaign_variant_stats: {
        Args: { p_campaign_id: string }
        Returns: {
          click_rate: number
          clicks: number
          deliveries: number
          delivery_rate: number
          label: string
          reads: number
          replies: number
          reply_rate: number
          sent: number
          total: number
          variant_id: string
          weight: number
        }[]
      }
      talkx_campaign_window_open: {
        Args: { p_at?: string; p_campaign_id: string }
        Returns: {
          allowed: boolean
          next_window: string
          reason: string
        }[]
      }
      talkx_compile_segment_rules: {
        Args: { p_depth?: number; p_rules: Json }
        Returns: string
      }
      talkx_connection_send_budget: {
        Args: { p_connection_id: string }
        Returns: Json
      }
      talkx_connection_send_budget_internal: {
        Args: { p_connection_id: string }
        Returns: Json
      }
      talkx_contact_attributes_batch: {
        Args: { p_contact_ids?: string[] }
        Returns: {
          avg_ticket: number
          city: string
          company: string
          contact_id: string
          crm_sentiment: string
          last_purchase_at: string
          lead_source: string
          orders_count: number
          owner_id: string
          relationship_score: number
          relationship_stage: string
          rfm_frequency: number
          rfm_monetary: number
          rfm_recency_days: number
          rfm_segment: string
          seller_name: string
          state: string
          total_spent: number
          updated_at: string
        }[]
      }
      talkx_contato_do_singu: {
        Args: { p_singu_contato_id: string; p_singu_empresa_id: string }
        Returns: string
      }
      talkx_crm360_contact_count: { Args: never; Returns: number }
      talkx_crm360_contact_eligible: {
        Args: { p_contact_id: string }
        Returns: boolean
      }
      talkx_crm360_contact_ids: {
        Args: { p_after?: string; p_limit?: number }
        Returns: Json
      }
      talkx_current_profile_id: { Args: never; Returns: string }
      talkx_delete_link: { Args: { p_link_id: string }; Returns: Json }
      talkx_engine_alerts: { Args: never; Returns: Json }
      talkx_engine_cron_runs: {
        Args: { p_limit?: number }
        Returns: {
          end_time: string
          jobid: number
          return_message: string
          runid: number
          start_time: string
          status: string
        }[]
      }
      talkx_engine_window_open: {
        Args: { p_campaign_id: string }
        Returns: boolean
      }
      talkx_help_top_topics: {
        Args: { p_days?: number }
        Returns: {
          article_id: string
          unique_viewers: number
          views: number
        }[]
      }
      talkx_increment_delivered: {
        Args: { p_campaign_id: string }
        Returns: undefined
      }
      talkx_insights: { Args: { p_from: string; p_to: string }; Returns: Json }
      talkx_interactive_is_valid: { Args: { p_value: Json }; Returns: boolean }
      talkx_interactive_reserve_text: {
        Args: { p_body: string; p_value: Json }
        Returns: string
      }
      talkx_match_optout: { Args: { p_text: string }; Returns: string }
      talkx_monitor_panel: {
        Args: {
          p_bucket?: string
          p_campaign_id: string
          p_day?: string
          p_segment_id?: string
          p_window_minutes?: number
        }
        Returns: Json
      }
      talkx_multiplix_connection_sent_count: {
        Args: { p_connection_id: string; p_since: string }
        Returns: number
      }
      talkx_next_recipients: {
        Args: { p_campaign_id: string; p_limit?: number }
        Returns: {
          attempt_count: number
          contact_company: string
          contact_id: string
          contact_name: string
          contact_nickname: string
          contact_phone: string
          personalized_message: string
          recipient_id: string
          retry_after: string
          status: string
          variant_id: string
        }[]
      }
      talkx_normalize_optout_text: { Args: { p_text: string }; Returns: string }
      talkx_overview_stats: {
        Args: {
          p_audience_source?: string
          p_channel?: string
          p_department_id?: string
          p_from: string
          p_timezone?: string
          p_to: string
        }
        Returns: Json
      }
      talkx_recipient_is_suppressed: {
        Args: { p_contact_id: string; p_phone: string }
        Returns: boolean
      }
      talkx_recompute_purchase_metrics: {
        Args: { p_limit?: number }
        Returns: number
      }
      talkx_record_crm_link_batch_result: {
        Args: { p_rows: Json }
        Returns: Json
      }
      talkx_refresh_segment_library_history: {
        Args: { p_months?: number; p_timezone?: string }
        Returns: number
      }
      talkx_registrar_venda_pedido: {
        Args: {
          p_contato_singu: string
          p_dados: Json
          p_empresa_singu: string
          p_fonte: string
          p_ocorrido_em: string
          p_pedido_id: string
          p_valor: number
        }
        Returns: Json
      }
      talkx_resolve_audience: {
        Args: {
          p_after?: string
          p_contact_ids?: string[]
          p_limit?: number
          p_mode?: string
          p_rules?: Json
          p_segment_ids?: string[]
        }
        Returns: Json
      }
      talkx_resolve_speed_pace: {
        Args: {
          p_send_interval_max: number
          p_send_interval_min: number
          p_speed_profile: string
          p_typing_delay_max: number
          p_typing_delay_min: number
        }
        Returns: {
          send_interval_max: number
          send_interval_min: number
          speed_profile: string
          typing_delay_max: number
          typing_delay_min: number
        }[]
      }
      talkx_run_crm_link_batch: { Args: { p_limit?: number }; Returns: Json }
      talkx_run_data_job_sync_contact_attributes: {
        Args: never
        Returns: undefined
      }
      talkx_run_data_jobs: { Args: { p_force?: boolean }; Returns: Json }
      talkx_segment_bulk_action: {
        Args: { p_action: string; p_segment_ids: string[]; p_tag?: string }
        Returns: {
          action: string
          archived_at: string
          error_code: string
          error_message: string
          segment_id: string
          status: string
          succeeded: boolean
          tags: string[]
        }[]
      }
      talkx_segment_count_history: {
        Args: { p_days?: number; p_segment_id: string }
        Returns: Json
      }
      talkx_segment_library_month: {
        Args: { p_month_start: string; p_timezone?: string }
        Returns: {
          active_segments: number
          conversions: number
          crm360_segments: number
          deliveries: number
          total_segments: number
        }[]
      }
      talkx_segment_library_stats: {
        Args: { p_timezone?: string }
        Returns: Json
      }
      talkx_segment_tags: { Args: { p_segment: string }; Returns: Json }
      talkx_set_campaign_investment: {
        Args: { p_campaign_id: string; p_investment: number }
        Returns: Json
      }
      talkx_set_template_status: {
        Args: { p_reason?: string; p_status: string; p_template_id: string }
        Returns: Json
      }
      talkx_snapshot_segment_counts: {
        Args: { p_lookback_days?: number }
        Returns: number
      }
      talkx_suppress_contact: {
        Args: {
          p_campaign_id?: string
          p_contact_id: string
          p_origin: string
          p_phone: string
          p_reason: string
          p_reason_code: string
          p_source_message_id: string
        }
        Returns: string
      }
      talkx_suppression_activity: {
        Args: { p_limite?: number; p_offset?: number }
        Returns: Json
      }
      talkx_suppression_list: {
        Args: {
          p_ate?: string
          p_busca?: string
          p_campanha?: string
          p_de?: string
          p_direcao?: string
          p_limite?: number
          p_motivos?: string[]
          p_offset?: number
          p_ordenacao?: string
          p_origens?: string[]
          p_status?: string
        }
        Returns: Json
      }
      talkx_suppression_stats: { Args: { p_days?: number }; Returns: Json }
      talkx_sync_campaign_segments: {
        Args: { p_campaign_id: string; p_segment_ids: string[] }
        Returns: undefined
      }
      talkx_template_interactive_valid: {
        Args: { p_interactive: Json }
        Returns: boolean
      }
      talkx_template_library_kpis: { Args: never; Returns: Json }
      talkx_template_library_stats: {
        Args: { p_days?: number; p_top?: number }
        Returns: Json
      }
      talkx_template_metrics: { Args: { p_template_id: string }; Returns: Json }
      talkx_template_stats: {
        Args: { p_from: string; p_template_id: string; p_to: string }
        Returns: Json
      }
      talkx_top_segments: { Args: { p_limit?: number }; Returns: Json }
      talkx_upsert_link: {
        Args: {
          p_campaign_id: string
          p_label: string
          p_link_id?: string
          p_target_url: string
          p_utm_campaign?: string
          p_utm_content?: string
          p_utm_medium?: string
          p_utm_source?: string
          p_utm_term?: string
        }
        Returns: Json
      }
      talkx_validate_interactive: { Args: { p_value: Json }; Returns: boolean }
      tarefas_abrir_papel_vago: {
        Args: {
          p_escopo: string
          p_evento_id: string
          p_papel: string
          p_sistema: string
          p_sistema_papel: string
          p_time_id: string
        }
        Returns: string
      }
      tarefas_admin_config_listar: { Args: never; Returns: Json }
      tarefas_admin_config_salvar: { Args: { p_itens: Json }; Returns: Json }
      tarefas_ajustar_para_janela: {
        Args: {
          p_abre?: string
          p_fecha?: string
          p_feriados?: string[]
          p_fuso?: string
          p_instante: string
        }
        Returns: string
      }
      tarefas_andar_dias_uteis: {
        Args: {
          p_dia: string
          p_feriados: string[]
          p_n: number
          p_sentido: number
        }
        Returns: string
      }
      tarefas_api_atualizar: {
        Args: {
          p_autor_id: string
          p_patch: Json
          p_tarefa_id: string
          p_versao: number
        }
        Returns: Json
      }
      tarefas_api_listar: {
        Args: { p_desde_seq?: number; p_responsavel_id: string }
        Returns: Json
      }
      tarefas_aplicar_acesso: {
        Args: { p_dados: Json; p_evento_id: string; p_tipo: string }
        Returns: Json
      }
      tarefas_aplicar_carteira: {
        Args: { p_dados: Json; p_evento_id: string }
        Returns: Json
      }
      tarefas_aplicar_colaborador: {
        Args: { p_dados: Json; p_tipo: string }
        Returns: Json
      }
      tarefas_avaliar_condicao: {
        Args: { p_condicao: Json; p_dados: Json }
        Returns: boolean
      }
      tarefas_avaliar_folha: {
        Args: { c: Json; p_dados: Json }
        Returns: boolean
      }
      tarefas_condicao_data: { Args: { p_valor: Json }; Returns: string }
      tarefas_condicao_valida: {
        Args: { p_cond: Json; p_nivel?: number }
        Returns: boolean
      }
      tarefas_config: {
        Args: { p_chave: string; p_padrao: Json }
        Returns: Json
      }
      tarefas_cronometro: {
        Args: { p_acao: string; p_minutos?: number; p_tarefa_id: string }
        Returns: Json
      }
      tarefas_dia_util: {
        Args: { p_data: string; p_feriados: string[] }
        Returns: boolean
      }
      tarefas_dias_uteis_entre: {
        Args: { p_a: string; p_b: string; p_feriados: string[] }
        Returns: number
      }
      tarefas_disponivel: {
        Args: { p_colaborador_id: string }
        Returns: boolean
      }
      tarefas_eh_dia_util: { Args: { p_data: string }; Returns: boolean }
      tarefas_fechar_papeis_preenchidos: {
        Args: { p_tipo: string }
        Returns: string[]
      }
      tarefas_feriados_do_espelho: {
        Args: { p_cidade?: string; p_uf?: string }
        Returns: string[]
      }
      tarefas_horas_uteis_entre: {
        Args: { p_fim: string; p_inicio: string }
        Returns: number
      }
      tarefas_meu_colaborador_id: { Args: never; Returns: string }
      tarefas_modelo_aviso_aprovar: {
        Args: { p_aprovar?: boolean; p_id: string }
        Returns: Json
      }
      tarefas_modelo_aviso_ligar: {
        Args: { p_ativo: boolean; p_id: string }
        Returns: Json
      }
      tarefas_modelo_aviso_salvar: { Args: { p_modelo: Json }; Returns: Json }
      tarefas_ocupantes: {
        Args: { p_departamento?: string; p_papel: string; p_sistema?: string }
        Returns: string[]
      }
      tarefas_origem: {
        Args: {
          p_criado_por_id: string
          p_regra_id: string
          p_responsavel_id: string
        }
        Returns: string
      }
      tarefas_pode: {
        Args: {
          p_acao: string
          p_criado_por_id: string
          p_responsavel_id: string
          p_time_id: string
        }
        Returns: boolean
      }
      tarefas_pode_aprovar_aviso: { Args: never; Returns: boolean }
      tarefas_pode_configurar: { Args: { p_time_id: string }; Returns: boolean }
      tarefas_pode_configurar_algum: { Args: never; Returns: boolean }
      tarefas_pode_mudar_prazo: {
        Args: { p_criado_por_id: string; p_responsavel_id: string }
        Returns: boolean
      }
      tarefas_pode_na_tarefa: {
        Args: { p_acao: string; p_tarefa_id: string }
        Returns: boolean
      }
      tarefas_pode_no_anexo: {
        Args: { p_acao: string; p_caminho: string }
        Returns: boolean
      }
      tarefas_pode_ver_quadro: {
        Args: { p_quadro_id: string }
        Returns: boolean
      }
      tarefas_prazo_horas_uteis: {
        Args: { p_horas: number; p_inicio: string }
        Returns: string
      }
      tarefas_preencher_modelo: {
        Args: { p_dados: Json; p_modelo: string }
        Returns: string
      }
      tarefas_processar_evento: {
        Args: {
          p_dados: Json
          p_evento_id: string
          p_origem: string
          p_tipo: string
        }
        Returns: Json
      }
      tarefas_proximo_dia_util: {
        Args: { p_data: string; p_feriados: string[] }
        Returns: string
      }
      tarefas_publicar_ponte: {
        Args: {
          p_prazo_anterior: string
          p_status_anterior: string
          t: Database["public"]["Tables"]["tarefas"]["Row"]
        }
        Returns: string
      }
      tarefas_regra_remover: {
        Args: { p_apagar?: boolean; p_id: string }
        Returns: Json
      }
      tarefas_regra_salvar: { Args: { p_regra: Json }; Returns: Json }
      tarefas_resolver_responsavel: {
        Args: {
          p_base?: string
          p_dados: Json
          p_quadro_id?: string
          p_resp: Json
          p_time_id: string
        }
        Returns: Json
      }
      tarefas_responsavel_valido: { Args: { p_resp: Json }; Returns: boolean }
      tarefas_robo_acao: {
        Args: {
          a: Json
          p_exec: Database["public"]["Tables"]["tarefa_robo_execucoes"]["Row"]
          p_ordem: number
          p_robo: Database["public"]["Tables"]["tarefa_robos"]["Row"]
        }
        Returns: Json
      }
      tarefas_robo_acao_valida: { Args: { a: Json }; Returns: boolean }
      tarefas_robo_enfileirar: {
        Args: {
          p_chave: string
          p_dados?: Json
          p_gatilho: string
          p_robo_id: string
          p_robo_versao: number
          p_tarefa_id: string
        }
        Returns: string
      }
      tarefas_robo_executar: {
        Args: { p_agora?: string; p_execucao_id: string }
        Returns: string
      }
      tarefas_robo_ligar: {
        Args: { p_ativo: boolean; p_id: string }
        Returns: Json
      }
      tarefas_robo_salvar: { Args: { p_robo: Json }; Returns: Json }
      tarefas_robos_reprocessar: {
        Args: { p_execucao_id: string }
        Returns: boolean
      }
      tarefas_robos_rodar: {
        Args: { p_agora?: string; p_limite?: number }
        Returns: Json
      }
      tarefas_rodizio_escolher: {
        Args: {
          p_chave: string
          p_criterio: string
          p_membros: string[]
          p_quadro_id: string
          p_time_id: string
        }
        Returns: string
      }
      tarefas_somar_dias_uteis: {
        Args: { p_feriados: string[]; p_inicio: string; p_n: number }
        Returns: string
      }
      tarefas_somar_horas_uteis: {
        Args: {
          p_abre?: string
          p_fecha?: string
          p_feriados?: string[]
          p_fuso?: string
          p_horas: number
          p_inicio: string
        }
        Returns: string
      }
      tarefas_subtrair_dias_uteis: {
        Args: { p_feriados: string[]; p_fim: string; p_n: number }
        Returns: string
      }
      tarefas_ultimo_dia_util_ate: {
        Args: { p_data: string; p_feriados: string[] }
        Returns: string
      }
      tarefas_valor: { Args: { p_campo: string; p_dados: Json }; Returns: Json }
      tarefas_varrer_atrasos: { Args: { p_agora?: string }; Returns: number }
      toggle_message_favorite: {
        Args: { p_message_id: string }
        Returns: boolean
      }
      toggle_team_reaction: {
        Args: { p_emoji: string; p_message_id: string }
        Returns: Json
      }
      transfer_conversation: {
        Args: {
          p_contact_id: string
          p_expect_unassigned?: boolean
          p_expected_agent_id?: string
          p_note?: string
          p_to_agent_id?: string
          p_to_queue_id?: string
        }
        Returns: string
      }
      transfer_team_conversation_department: {
        Args: { p_conversation_id: string; p_to_department_id: string }
        Returns: Json
      }
      transfer_team_conversation_ownership: {
        Args: { p_conversation_id: string; p_new_owner_id: string }
        Returns: Json
      }
      transition_multiplix_dispatch: {
        Args: {
          p_action: string
          p_dispatch_id: string
          p_pause_reason?: string
        }
        Returns: {
          current_status: string
          dispatch_id: string
          previous_status: string
        }[]
      }
      transition_talkx_campaign: {
        Args: {
          p_action: string
          p_actor_id?: string
          p_campaign_id: string
          p_pause_reason?: string
        }
        Returns: {
          campaign_id: string
          current_status: string
          previous_status: string
        }[]
      }
      trigger_ai_jobs_tick: { Args: never; Returns: undefined }
      trigger_auto_close_conversations: { Args: never; Returns: undefined }
      trigger_crm_sync_outbox: { Args: never; Returns: number }
      trigger_csat_dispatch: { Args: never; Returns: undefined }
      trigger_due_scheduled_report_configs: { Args: never; Returns: undefined }
      trigger_pending_multiplix_dispatches: { Args: never; Returns: undefined }
      trigger_talkx_engine_tick: { Args: never; Returns: undefined }
      unpin_message: { Args: { p_message_id: string }; Returns: boolean }
      update_agent_streak: {
        Args: { p_increment: boolean; p_profile_id: string }
        Returns: Json
      }
      update_own_profile: {
        Args: {
          p_avatar_url?: string
          p_birthday?: string
          p_display_name?: string
          p_phone?: string
          p_signature?: string
        }
        Returns: boolean
      }
      update_talkx_campaign_limits: {
        Args: {
          p_campaign_id: string
          p_expected_revision: number
          p_limits: Json
        }
        Returns: {
          campaign_id: string
          revision: number
        }[]
      }
      update_talkx_template_with_snapshot: {
        Args: {
          p_category: string
          p_content: string
          p_custom_variables: string[]
          p_description: string
          p_expected_updated_at: string
          p_interactive?: Json
          p_media_type: string
          p_media_url: string
          p_name: string
          p_status: string
          p_tags: string[]
          p_template_id: string
        }
        Returns: {
          template_id: string
          updated_at: string
          version_number: number
        }[]
      }
      upsert_crm_contact_link_guarded: {
        Args: {
          p_external_company_id: string
          p_external_contact_id: string
          p_normalized_phone: string
          p_zapp_contact_id: string
        }
        Returns: undefined
      }
      upsert_my_call: {
        Args: {
          p_answered_at?: string
          p_channel?: string
          p_contact_id?: string
          p_direction: string
          p_end_reason?: string
          p_ended_at?: string
          p_id: string
          p_peer_name?: string
          p_peer_number?: string
          p_provider_call_id?: string
          p_status?: string
          p_talk_seconds?: number
        }
        Returns: string
      }
      user_has_permission: {
        Args: { _permission_name: string; _user_id: string }
        Returns: boolean
      }
      validate_talkx_send_weekdays: {
        Args: { p_error: string; p_weekdays: Json }
        Returns: number[]
      }
      warroom_agent_today: { Args: { p_date?: string }; Returns: Json }
      warroom_queue_stats: { Args: never; Returns: Json }
      webhook_dead_letter_fila: {
        Args: { p_limit?: number }
        Returns: {
          endpoint: string
          error_at: string
          event_type: string
          external_id: string
          id: string
          retry_count: number
          tem_payload: boolean
          total: number
        }[]
      }
    }
    Enums: {
      ai_provider_type:
        | "lovable_ai"
        | "openai_compatible"
        | "google_gemini"
        | "custom_webhook"
        | "custom_agent"
      app_role: "admin" | "supervisor" | "agent"
      channel_type:
        | "whatsapp"
        | "instagram"
        | "telegram"
        | "messenger"
        | "webchat"
        | "email"
      multiplix_block_type: "text" | "voice_ai" | "audio_recorded" | "file"
      multiplix_dispatch_status:
        | "draft"
        | "scheduled"
        | "sending"
        | "paused"
        | "completed"
        | "completed_with_failures"
        | "failed"
        | "cancelled"
      multiplix_eligibility:
        | "eligible"
        | "no_destination"
        | "suppressed"
        | "out_of_scope"
        | "media_pending"
        | "connection_unavailable"
        | "requires_template"
      multiplix_item_status:
        | "pending"
        | "sending"
        | "sent"
        | "delivered"
        | "read"
        | "failed"
        | "failed_transient"
        | "skipped"
        | "cancelled"
        | "outcome_unknown"
      multiplix_recipient_status:
        | "pending"
        | "sending"
        | "sent"
        | "delivered"
        | "read"
        | "failed"
        | "skipped"
        | "cancelled"
        | "outcome_unknown"
      service_account_type:
        | "google_sheets"
        | "google_docs"
        | "google_calendar"
        | "google_drive"
        | "dropbox"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      ai_provider_type: [
        "lovable_ai",
        "openai_compatible",
        "google_gemini",
        "custom_webhook",
        "custom_agent",
      ],
      app_role: ["admin", "supervisor", "agent"],
      channel_type: [
        "whatsapp",
        "instagram",
        "telegram",
        "messenger",
        "webchat",
        "email",
      ],
      multiplix_block_type: ["text", "voice_ai", "audio_recorded", "file"],
      multiplix_dispatch_status: [
        "draft",
        "scheduled",
        "sending",
        "paused",
        "completed",
        "completed_with_failures",
        "failed",
        "cancelled",
      ],
      multiplix_eligibility: [
        "eligible",
        "no_destination",
        "suppressed",
        "out_of_scope",
        "media_pending",
        "connection_unavailable",
        "requires_template",
      ],
      multiplix_item_status: [
        "pending",
        "sending",
        "sent",
        "delivered",
        "read",
        "failed",
        "failed_transient",
        "skipped",
        "cancelled",
        "outcome_unknown",
      ],
      multiplix_recipient_status: [
        "pending",
        "sending",
        "sent",
        "delivered",
        "read",
        "failed",
        "skipped",
        "cancelled",
        "outcome_unknown",
      ],
      service_account_type: [
        "google_sheets",
        "google_docs",
        "google_calendar",
        "google_drive",
        "dropbox",
      ],
    },
  },
} as const
