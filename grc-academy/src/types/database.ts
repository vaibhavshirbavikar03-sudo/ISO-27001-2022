export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      audit_logs: {
        Row: {
          action: string;
          actor_email: string | null;
          actor_user_id: string | null;
          created_at: string;
          entity_id: string | null;
          entity_type: string;
          id: number;
          ip_address: unknown;
          metadata: NonNullable<Json>;
          organization_id: string | null;
          user_agent: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_email?: string | null;
          actor_user_id?: string | null;
          created_at?: string;
          entity_id?: string | null;
          entity_type: string;
          id?: never;
          ip_address?: unknown;
          metadata?: NonNullable<Json>;
          organization_id?: string | null;
          user_agent?: string | null;
        };
        Update: {
          action?: string;
          actor_email?: string | null;
          actor_user_id?: string | null;
          created_at?: string;
          entity_id?: string | null;
          entity_type?: string;
          id?: never;
          ip_address?: unknown;
          metadata?: NonNullable<Json>;
          organization_id?: string | null;
          user_agent?: string | null;
        };
        Relationships: [];
      };
      content_reviews: {
        Row: {
          action: Database["public"]["Enums"]["review_action"];
          actor_user_id: string | null;
          ai_attested: boolean;
          comment: string | null;
          created_at: string;
          from_status: Database["public"]["Enums"]["content_status"];
          id: number;
          module_id: string;
          organization_id: string | null;
          to_status: Database["public"]["Enums"]["content_status"];
        };
        ComputedFields: never;
        Insert: {
          action: Database["public"]["Enums"]["review_action"];
          actor_user_id?: string | null;
          ai_attested?: boolean;
          comment?: string | null;
          created_at?: string;
          from_status: Database["public"]["Enums"]["content_status"];
          id?: never;
          module_id: string;
          organization_id?: string | null;
          to_status: Database["public"]["Enums"]["content_status"];
        };
        Update: {
          action?: Database["public"]["Enums"]["review_action"];
          actor_user_id?: string | null;
          ai_attested?: boolean;
          comment?: string | null;
          created_at?: string;
          from_status?: Database["public"]["Enums"]["content_status"];
          id?: never;
          module_id?: string;
          organization_id?: string | null;
          to_status?: Database["public"]["Enums"]["content_status"];
        };
        Relationships: [
          {
            foreignKeyName: "content_reviews_actor_user_id_fkey";
            columns: ["actor_user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "content_reviews_module_id_fkey";
            columns: ["module_id"];
            isOneToOne: false;
            referencedRelation: "training_modules";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "content_reviews_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      departments: {
        Row: {
          coordinator_member_id: string | null;
          created_at: string;
          description: string | null;
          id: string;
          name: string;
          organization_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          coordinator_member_id?: string | null;
          created_at?: string;
          description?: string | null;
          id?: string;
          name: string;
          organization_id: string;
          updated_at?: string;
        };
        Update: {
          coordinator_member_id?: string | null;
          created_at?: string;
          description?: string | null;
          id?: string;
          name?: string;
          organization_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "departments_coordinator_fkey";
            columns: ["organization_id", "coordinator_member_id"];
            isOneToOne: false;
            referencedRelation: "organization_members";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "departments_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      framework_categories: {
        Row: {
          created_at: string;
          description: string | null;
          id: string;
          name: string;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string | null;
          id?: string;
          name: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          id?: string;
          name?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      framework_versions: {
        Row: {
          created_at: string;
          created_by: string | null;
          framework_id: string;
          id: string;
          is_current: boolean;
          notes: string | null;
          published_at: string | null;
          published_on: string | null;
          status: Database["public"]["Enums"]["content_status"];
          updated_at: string;
          version_label: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          framework_id: string;
          id?: string;
          is_current?: boolean;
          notes?: string | null;
          published_at?: string | null;
          published_on?: string | null;
          status?: Database["public"]["Enums"]["content_status"];
          updated_at?: string;
          version_label: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          framework_id?: string;
          id?: string;
          is_current?: boolean;
          notes?: string | null;
          published_at?: string | null;
          published_on?: string | null;
          status?: Database["public"]["Enums"]["content_status"];
          updated_at?: string;
          version_label?: string;
        };
        Relationships: [
          {
            foreignKeyName: "framework_versions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "framework_versions_framework_id_fkey";
            columns: ["framework_id"];
            isOneToOne: false;
            referencedRelation: "frameworks";
            referencedColumns: ["id"];
          },
        ];
      };
      frameworks: {
        Row: {
          category_id: string;
          code: string;
          created_at: string;
          created_by: string | null;
          description: string;
          id: string;
          issuing_body: string | null;
          name: string;
          published_at: string | null;
          short_name: string;
          status: Database["public"]["Enums"]["content_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          category_id: string;
          code: string;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          id?: string;
          issuing_body?: string | null;
          name: string;
          published_at?: string | null;
          short_name: string;
          status?: Database["public"]["Enums"]["content_status"];
          updated_at?: string;
        };
        Update: {
          category_id?: string;
          code?: string;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          id?: string;
          issuing_body?: string | null;
          name?: string;
          published_at?: string | null;
          short_name?: string;
          status?: Database["public"]["Enums"]["content_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "frameworks_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "framework_categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "frameworks_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      organization_frameworks: {
        Row: {
          framework_id: string;
          framework_version_id: string;
          organization_id: string;
          selected_at: string;
          selected_by: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          framework_id: string;
          framework_version_id: string;
          organization_id: string;
          selected_at?: string;
          selected_by?: string | null;
          updated_at?: string;
        };
        Update: {
          framework_id?: string;
          framework_version_id?: string;
          organization_id?: string;
          selected_at?: string;
          selected_by?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "organization_frameworks_framework_id_fkey";
            columns: ["framework_id"];
            isOneToOne: false;
            referencedRelation: "frameworks";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organization_frameworks_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organization_frameworks_selected_by_fkey";
            columns: ["selected_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organization_frameworks_version_fkey";
            columns: ["framework_id", "framework_version_id"];
            isOneToOne: false;
            referencedRelation: "framework_versions";
            referencedColumns: ["framework_id", "id"];
          },
        ];
      };
      organization_members: {
        Row: {
          created_at: string;
          deactivated_at: string | null;
          department_id: string | null;
          employee_code: string | null;
          id: string;
          invited_at: string | null;
          invited_by: string | null;
          job_title: string | null;
          joined_at: string | null;
          organization_id: string;
          role: Database["public"]["Enums"]["member_role"];
          status: Database["public"]["Enums"]["member_status"];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          deactivated_at?: string | null;
          department_id?: string | null;
          employee_code?: string | null;
          id?: string;
          invited_at?: string | null;
          invited_by?: string | null;
          job_title?: string | null;
          joined_at?: string | null;
          organization_id: string;
          role?: Database["public"]["Enums"]["member_role"];
          status?: Database["public"]["Enums"]["member_status"];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          deactivated_at?: string | null;
          department_id?: string | null;
          employee_code?: string | null;
          id?: string;
          invited_at?: string | null;
          invited_by?: string | null;
          job_title?: string | null;
          joined_at?: string | null;
          organization_id?: string;
          role?: Database["public"]["Enums"]["member_role"];
          status?: Database["public"]["Enums"]["member_status"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "organization_members_department_fkey";
            columns: ["organization_id", "department_id"];
            isOneToOne: false;
            referencedRelation: "departments";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "organization_members_invited_by_fkey";
            columns: ["invited_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organization_members_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organization_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      organizations: {
        Row: {
          activated_at: string | null;
          activated_by: string | null;
          created_at: string;
          id: string;
          industry: string | null;
          name: string;
          size_band: string | null;
          slug: string;
          status: Database["public"]["Enums"]["organization_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          activated_at?: string | null;
          activated_by?: string | null;
          created_at?: string;
          id?: string;
          industry?: string | null;
          name: string;
          size_band?: string | null;
          slug: string;
          status?: Database["public"]["Enums"]["organization_status"];
          updated_at?: string;
        };
        Update: {
          activated_at?: string | null;
          activated_by?: string | null;
          created_at?: string;
          id?: string;
          industry?: string | null;
          name?: string;
          size_band?: string | null;
          slug?: string;
          status?: Database["public"]["Enums"]["organization_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "organizations_activated_by_fkey";
            columns: ["activated_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      training_assets: {
        Row: {
          created_at: string;
          file_name: string;
          id: string;
          kind: Database["public"]["Enums"]["asset_kind"];
          lesson_id: string;
          mime_type: string;
          module_id: string;
          organization_id: string | null;
          size_bytes: number;
          storage_path: string;
          uploaded_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          file_name: string;
          id?: string;
          kind: Database["public"]["Enums"]["asset_kind"];
          lesson_id: string;
          mime_type: string;
          module_id: string;
          organization_id?: string | null;
          size_bytes: number;
          storage_path: string;
          uploaded_by?: string | null;
        };
        Update: {
          created_at?: string;
          file_name?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["asset_kind"];
          lesson_id?: string;
          mime_type?: string;
          module_id?: string;
          organization_id?: string | null;
          size_bytes?: number;
          storage_path?: string;
          uploaded_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "training_assets_lesson_fkey";
            columns: ["module_id", "lesson_id"];
            isOneToOne: false;
            referencedRelation: "training_lessons";
            referencedColumns: ["module_id", "id"];
          },
          {
            foreignKeyName: "training_assets_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "training_assets_uploaded_by_fkey";
            columns: ["uploaded_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      training_lessons: {
        Row: {
          body: NonNullable<Json>;
          created_at: string;
          created_by: string | null;
          id: string;
          min_seconds: number;
          module_id: string;
          organization_id: string | null;
          sort_order: number;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          body?: NonNullable<Json>;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          min_seconds?: number;
          module_id: string;
          organization_id?: string | null;
          sort_order?: number;
          title: string;
          updated_at?: string;
        };
        Update: {
          body?: NonNullable<Json>;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          min_seconds?: number;
          module_id?: string;
          organization_id?: string | null;
          sort_order?: number;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "training_lessons_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "training_lessons_module_id_fkey";
            columns: ["module_id"];
            isOneToOne: false;
            referencedRelation: "training_modules";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "training_lessons_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      training_modules: {
        Row: {
          ai_assisted: boolean;
          created_at: string;
          created_by: string | null;
          estimated_minutes: number | null;
          framework_version_id: string | null;
          id: string;
          learning_objectives: string[];
          module_type: Database["public"]["Enums"]["module_type"];
          organization_id: string | null;
          published_at: string | null;
          published_by: string | null;
          sort_order: number;
          status: Database["public"]["Enums"]["content_status"];
          summary: string;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          ai_assisted?: boolean;
          created_at?: string;
          created_by?: string | null;
          estimated_minutes?: number | null;
          framework_version_id?: string | null;
          id?: string;
          learning_objectives?: string[];
          module_type?: Database["public"]["Enums"]["module_type"];
          organization_id?: string | null;
          published_at?: string | null;
          published_by?: string | null;
          sort_order?: number;
          status?: Database["public"]["Enums"]["content_status"];
          summary?: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          ai_assisted?: boolean;
          created_at?: string;
          created_by?: string | null;
          estimated_minutes?: number | null;
          framework_version_id?: string | null;
          id?: string;
          learning_objectives?: string[];
          module_type?: Database["public"]["Enums"]["module_type"];
          organization_id?: string | null;
          published_at?: string | null;
          published_by?: string | null;
          sort_order?: number;
          status?: Database["public"]["Enums"]["content_status"];
          summary?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "training_modules_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "training_modules_framework_version_id_fkey";
            columns: ["framework_version_id"];
            isOneToOne: false;
            referencedRelation: "framework_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "training_modules_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "training_modules_published_by_fkey";
            columns: ["published_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      users: {
        Row: {
          created_at: string;
          email: string;
          full_name: string;
          id: string;
          is_super_admin: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email: string;
          full_name?: string;
          id: string;
          is_super_admin?: boolean;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          email?: string;
          full_name?: string;
          id?: string;
          is_super_admin?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      accept_my_invitations: { Args: Record<PropertyKey, never>; Returns: number };
      move_training_lesson: { Args: { p_direction: string; p_lesson: string }; Returns: undefined };
      move_training_module: { Args: { p_direction: string; p_module: string }; Returns: undefined };
      rate_limit_hit: {
        Args: { p_key: string; p_max: number; p_window_seconds: number };
        Returns: boolean;
      };
      record_audit: {
        Args: {
          p_action: string;
          p_actor_user_id?: string;
          p_entity_id?: string;
          p_entity_type: string;
          p_ip?: unknown;
          p_metadata?: Json;
          p_organization_id?: string;
          p_user_agent?: string;
        };
        Returns: number;
      };
      register_organization: {
        Args: { p_industry: string; p_name: string; p_size_band: string; p_user_id: string };
        Returns: string;
      };
      review_module: {
        Args: {
          p_action: Database["public"]["Enums"]["review_action"];
          p_ai_attested?: boolean;
          p_comment?: string;
          p_module: string;
        };
        Returns: Database["public"]["Enums"]["content_status"];
      };
      set_organization_status: {
        Args: { p_org: string; p_status: Database["public"]["Enums"]["organization_status"] };
        Returns: {
          activated_at: string | null;
          activated_by: string | null;
          created_at: string;
          id: string;
          industry: string | null;
          name: string;
          size_band: string | null;
          slug: string;
          status: Database["public"]["Enums"]["organization_status"];
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "organizations";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
    };
    Enums: {
      asset_kind: "pdf" | "presentation" | "document" | "video" | "image";
      content_status: "draft" | "in_review" | "published" | "archived";
      member_role: "org_admin" | "coordinator" | "employee";
      member_status: "invited" | "active" | "inactive";
      module_type: "course" | "policy";
      organization_status: "pending" | "active" | "suspended";
      review_action: "submitted" | "approved" | "changes_requested" | "archived" | "restored";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      asset_kind: ["pdf", "presentation", "document", "video", "image"],
      content_status: ["draft", "in_review", "published", "archived"],
      member_role: ["org_admin", "coordinator", "employee"],
      member_status: ["invited", "active", "inactive"],
      module_type: ["course", "policy"],
      organization_status: ["pending", "active", "suspended"],
      review_action: ["submitted", "approved", "changes_requested", "archived", "restored"],
    },
  },
} as const;
