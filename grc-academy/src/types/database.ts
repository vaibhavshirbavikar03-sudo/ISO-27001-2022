export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      assessment_attempts: {
        Row: {
          assignment_id: string;
          attempt_no: number;
          correct_count: number | null;
          expires_at: string | null;
          id: string;
          member_id: string;
          organization_id: string;
          pass_percentage: number;
          passed: boolean | null;
          score_percent: number | null;
          started_at: string;
          status: Database["public"]["Enums"]["attempt_status"];
          submitted_at: string | null;
          total_questions: number;
          user_assignment_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          assignment_id: string;
          attempt_no: number;
          correct_count?: number | null;
          expires_at?: string | null;
          id?: string;
          member_id: string;
          organization_id: string;
          pass_percentage: number;
          passed?: boolean | null;
          score_percent?: number | null;
          started_at?: string;
          status?: Database["public"]["Enums"]["attempt_status"];
          submitted_at?: string | null;
          total_questions?: number;
          user_assignment_id: string;
          user_id: string;
        };
        Update: {
          assignment_id?: string;
          attempt_no?: number;
          correct_count?: number | null;
          expires_at?: string | null;
          id?: string;
          member_id?: string;
          organization_id?: string;
          pass_percentage?: number;
          passed?: boolean | null;
          score_percent?: number | null;
          started_at?: string;
          status?: Database["public"]["Enums"]["attempt_status"];
          submitted_at?: string | null;
          total_questions?: number;
          user_assignment_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "assessment_attempts_assignment_id_fkey";
            columns: ["assignment_id"];
            isOneToOne: false;
            referencedRelation: "assignment_summary";
            referencedColumns: ["assignment_id"];
          },
          {
            foreignKeyName: "assessment_attempts_assignment_id_fkey";
            columns: ["assignment_id"];
            isOneToOne: false;
            referencedRelation: "training_assignments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assessment_attempts_member_fkey";
            columns: ["organization_id", "member_id"];
            isOneToOne: false;
            referencedRelation: "organization_members";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "assessment_attempts_user_assignment_id_fkey";
            columns: ["user_assignment_id"];
            isOneToOne: false;
            referencedRelation: "assignment_progress";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assessment_attempts_user_assignment_id_fkey";
            columns: ["user_assignment_id"];
            isOneToOne: false;
            referencedRelation: "report_training_rows";
            referencedColumns: ["user_assignment_id"];
          },
          {
            foreignKeyName: "assessment_attempts_user_assignment_id_fkey";
            columns: ["user_assignment_id"];
            isOneToOne: false;
            referencedRelation: "user_assignments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assessment_attempts_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      assessment_options: {
        Row: {
          id: string;
          is_correct: boolean;
          question_id: string;
          sort_order: number;
          text: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          is_correct?: boolean;
          question_id: string;
          sort_order: number;
          text: string;
        };
        Update: {
          id?: string;
          is_correct?: boolean;
          question_id?: string;
          sort_order?: number;
          text?: string;
        };
        Relationships: [
          {
            foreignKeyName: "assessment_options_question_id_fkey";
            columns: ["question_id"];
            isOneToOne: false;
            referencedRelation: "assessment_questions";
            referencedColumns: ["id"];
          },
        ];
      };
      assessment_questions: {
        Row: {
          ai_assisted: boolean;
          approved_at: string | null;
          approved_by: string | null;
          created_at: string;
          created_by: string | null;
          explanation: string | null;
          id: string;
          module_id: string;
          organization_id: string | null;
          prompt: string;
          scenario: string | null;
          status: Database["public"]["Enums"]["question_status"];
          type: Database["public"]["Enums"]["question_type"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          ai_assisted?: boolean;
          approved_at?: string | null;
          approved_by?: string | null;
          created_at?: string;
          created_by?: string | null;
          explanation?: string | null;
          id?: string;
          module_id: string;
          organization_id?: string | null;
          prompt: string;
          scenario?: string | null;
          status?: Database["public"]["Enums"]["question_status"];
          type: Database["public"]["Enums"]["question_type"];
          updated_at?: string;
        };
        Update: {
          ai_assisted?: boolean;
          approved_at?: string | null;
          approved_by?: string | null;
          created_at?: string;
          created_by?: string | null;
          explanation?: string | null;
          id?: string;
          module_id?: string;
          organization_id?: string | null;
          prompt?: string;
          scenario?: string | null;
          status?: Database["public"]["Enums"]["question_status"];
          type?: Database["public"]["Enums"]["question_type"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "assessment_questions_approved_by_fkey";
            columns: ["approved_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assessment_questions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assessment_questions_module_id_fkey";
            columns: ["module_id"];
            isOneToOne: false;
            referencedRelation: "training_modules";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assessment_questions_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      assignment_modules: {
        Row: {
          assignment_id: string;
          module_id: string;
          organization_id: string;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          assignment_id: string;
          module_id: string;
          organization_id: string;
          sort_order: number;
        };
        Update: {
          assignment_id?: string;
          module_id?: string;
          organization_id?: string;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: "assignment_modules_assignment_fkey";
            columns: ["organization_id", "assignment_id"];
            isOneToOne: false;
            referencedRelation: "assignment_summary";
            referencedColumns: ["organization_id", "assignment_id"];
          },
          {
            foreignKeyName: "assignment_modules_assignment_fkey";
            columns: ["organization_id", "assignment_id"];
            isOneToOne: false;
            referencedRelation: "training_assignments";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "assignment_modules_module_id_fkey";
            columns: ["module_id"];
            isOneToOne: false;
            referencedRelation: "training_modules";
            referencedColumns: ["id"];
          },
        ];
      };
      assignment_targets: {
        Row: {
          assignment_id: string;
          created_at: string;
          department_id: string | null;
          id: number;
          member_id: string | null;
          organization_id: string;
        };
        ComputedFields: never;
        Insert: {
          assignment_id: string;
          created_at?: string;
          department_id?: string | null;
          id?: never;
          member_id?: string | null;
          organization_id: string;
        };
        Update: {
          assignment_id?: string;
          created_at?: string;
          department_id?: string | null;
          id?: never;
          member_id?: string | null;
          organization_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "assignment_targets_assignment_fkey";
            columns: ["organization_id", "assignment_id"];
            isOneToOne: false;
            referencedRelation: "assignment_summary";
            referencedColumns: ["organization_id", "assignment_id"];
          },
          {
            foreignKeyName: "assignment_targets_assignment_fkey";
            columns: ["organization_id", "assignment_id"];
            isOneToOne: false;
            referencedRelation: "training_assignments";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "assignment_targets_department_fkey";
            columns: ["organization_id", "department_id"];
            isOneToOne: false;
            referencedRelation: "departments";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "assignment_targets_member_fkey";
            columns: ["organization_id", "member_id"];
            isOneToOne: false;
            referencedRelation: "organization_members";
            referencedColumns: ["organization_id", "id"];
          },
        ];
      };
      attempt_questions: {
        Row: {
          attempt_id: string;
          is_correct: boolean | null;
          option_order: string[];
          position: number;
          question_id: string;
          selected: string[];
        };
        ComputedFields: never;
        Insert: {
          attempt_id: string;
          is_correct?: boolean | null;
          option_order: string[];
          position: number;
          question_id: string;
          selected?: string[];
        };
        Update: {
          attempt_id?: string;
          is_correct?: boolean | null;
          option_order?: string[];
          position?: number;
          question_id?: string;
          selected?: string[];
        };
        Relationships: [
          {
            foreignKeyName: "attempt_questions_attempt_id_fkey";
            columns: ["attempt_id"];
            isOneToOne: false;
            referencedRelation: "assessment_attempts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attempt_questions_question_id_fkey";
            columns: ["question_id"];
            isOneToOne: false;
            referencedRelation: "assessment_questions";
            referencedColumns: ["id"];
          },
        ];
      };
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
      certificates: {
        Row: {
          assignment_id: string;
          certificate_no: string;
          completed_at: string;
          framework_name: string | null;
          framework_version: string | null;
          holder_name: string;
          id: string;
          issued_at: string;
          member_id: string;
          module_titles: string[];
          organization_id: string;
          organization_name: string;
          pass_percentage: number | null;
          revoke_reason: string | null;
          revoked_at: string | null;
          revoked_by: string | null;
          score_percent: number | null;
          status: Database["public"]["Enums"]["certificate_status"];
          training_title: string;
          user_assignment_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          assignment_id: string;
          certificate_no: string;
          completed_at: string;
          framework_name?: string | null;
          framework_version?: string | null;
          holder_name: string;
          id?: string;
          issued_at?: string;
          member_id: string;
          module_titles?: string[];
          organization_id: string;
          organization_name: string;
          pass_percentage?: number | null;
          revoke_reason?: string | null;
          revoked_at?: string | null;
          revoked_by?: string | null;
          score_percent?: number | null;
          status?: Database["public"]["Enums"]["certificate_status"];
          training_title: string;
          user_assignment_id: string;
          user_id: string;
        };
        Update: {
          assignment_id?: string;
          certificate_no?: string;
          completed_at?: string;
          framework_name?: string | null;
          framework_version?: string | null;
          holder_name?: string;
          id?: string;
          issued_at?: string;
          member_id?: string;
          module_titles?: string[];
          organization_id?: string;
          organization_name?: string;
          pass_percentage?: number | null;
          revoke_reason?: string | null;
          revoked_at?: string | null;
          revoked_by?: string | null;
          score_percent?: number | null;
          status?: Database["public"]["Enums"]["certificate_status"];
          training_title?: string;
          user_assignment_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "certificates_assignment_id_fkey";
            columns: ["assignment_id"];
            isOneToOne: false;
            referencedRelation: "assignment_summary";
            referencedColumns: ["assignment_id"];
          },
          {
            foreignKeyName: "certificates_assignment_id_fkey";
            columns: ["assignment_id"];
            isOneToOne: false;
            referencedRelation: "training_assignments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "certificates_member_fkey";
            columns: ["organization_id", "member_id"];
            isOneToOne: false;
            referencedRelation: "organization_members";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "certificates_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "certificates_revoked_by_fkey";
            columns: ["revoked_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "certificates_user_assignment_id_fkey";
            columns: ["user_assignment_id"];
            isOneToOne: true;
            referencedRelation: "assignment_progress";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "certificates_user_assignment_id_fkey";
            columns: ["user_assignment_id"];
            isOneToOne: true;
            referencedRelation: "report_training_rows";
            referencedColumns: ["user_assignment_id"];
          },
          {
            foreignKeyName: "certificates_user_assignment_id_fkey";
            columns: ["user_assignment_id"];
            isOneToOne: true;
            referencedRelation: "user_assignments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "certificates_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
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
      lesson_progress: {
        Row: {
          completed_at: string | null;
          id: string;
          last_seen_at: string;
          lesson_id: string;
          member_id: string;
          module_id: string;
          organization_id: string;
          seconds_spent: number;
          started_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          completed_at?: string | null;
          id?: string;
          last_seen_at?: string;
          lesson_id: string;
          member_id: string;
          module_id: string;
          organization_id: string;
          seconds_spent?: number;
          started_at?: string;
          user_id: string;
        };
        Update: {
          completed_at?: string | null;
          id?: string;
          last_seen_at?: string;
          lesson_id?: string;
          member_id?: string;
          module_id?: string;
          organization_id?: string;
          seconds_spent?: number;
          started_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lesson_progress_lesson_id_fkey";
            columns: ["lesson_id"];
            isOneToOne: false;
            referencedRelation: "training_lessons";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "lesson_progress_member_fkey";
            columns: ["organization_id", "member_id"];
            isOneToOne: false;
            referencedRelation: "organization_members";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "lesson_progress_module_id_fkey";
            columns: ["module_id"];
            isOneToOne: false;
            referencedRelation: "training_modules";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "lesson_progress_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      module_acknowledgements: {
        Row: {
          acknowledged_at: string;
          id: string;
          member_id: string;
          module_id: string;
          organization_id: string;
          statement: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          acknowledged_at?: string;
          id?: string;
          member_id: string;
          module_id: string;
          organization_id: string;
          statement: string;
          user_id: string;
        };
        Update: {
          acknowledged_at?: string;
          id?: string;
          member_id?: string;
          module_id?: string;
          organization_id?: string;
          statement?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "module_acknowledgements_member_fkey";
            columns: ["organization_id", "member_id"];
            isOneToOne: false;
            referencedRelation: "organization_members";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "module_acknowledgements_module_id_fkey";
            columns: ["module_id"];
            isOneToOne: false;
            referencedRelation: "training_modules";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "module_acknowledgements_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      module_quiz_settings: {
        Row: {
          module_id: string;
          organization_id: string | null;
          question_count: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          module_id: string;
          organization_id?: string | null;
          question_count?: number;
          updated_at?: string;
        };
        Update: {
          module_id?: string;
          organization_id?: string | null;
          question_count?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "module_quiz_settings_module_id_fkey";
            columns: ["module_id"];
            isOneToOne: true;
            referencedRelation: "training_modules";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "module_quiz_settings_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          body: string;
          created_at: string;
          emailed_at: string | null;
          id: string;
          link: string | null;
          organization_id: string | null;
          read_at: string | null;
          title: string;
          type: Database["public"]["Enums"]["notification_type"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          body?: string;
          created_at?: string;
          emailed_at?: string | null;
          id?: string;
          link?: string | null;
          organization_id?: string | null;
          read_at?: string | null;
          title: string;
          type: Database["public"]["Enums"]["notification_type"];
          user_id: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          emailed_at?: string | null;
          id?: string;
          link?: string | null;
          organization_id?: string | null;
          read_at?: string | null;
          title?: string;
          type?: Database["public"]["Enums"]["notification_type"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_user_id_fkey";
            columns: ["user_id"];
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
      platform_settings: {
        Row: {
          default_due_days: number;
          default_max_attempts: number;
          default_pass_percentage: number;
          id: boolean;
          platform_notice: string | null;
          registration_open: boolean;
          support_email: string | null;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          default_due_days?: number;
          default_max_attempts?: number;
          default_pass_percentage?: number;
          id?: boolean;
          platform_notice?: string | null;
          registration_open?: boolean;
          support_email?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          default_due_days?: number;
          default_max_attempts?: number;
          default_pass_percentage?: number;
          id?: boolean;
          platform_notice?: string | null;
          registration_open?: boolean;
          support_email?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "platform_settings_updated_by_fkey";
            columns: ["updated_by"];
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
      training_assignments: {
        Row: {
          assigned_on: string;
          cancelled_at: string | null;
          cancelled_by: string | null;
          certificate_enabled: boolean;
          created_at: string;
          created_by: string | null;
          description: string;
          due_on: string;
          framework_id: string | null;
          id: string;
          max_attempts: number;
          organization_id: string;
          pass_percentage: number;
          status: Database["public"]["Enums"]["assignment_state"];
          target_type: Database["public"]["Enums"]["assignment_target"];
          time_limit_minutes: number | null;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          assigned_on?: string;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          certificate_enabled?: boolean;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          due_on: string;
          framework_id?: string | null;
          id?: string;
          max_attempts?: number;
          organization_id: string;
          pass_percentage?: number;
          status?: Database["public"]["Enums"]["assignment_state"];
          target_type: Database["public"]["Enums"]["assignment_target"];
          time_limit_minutes?: number | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          assigned_on?: string;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          certificate_enabled?: boolean;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          due_on?: string;
          framework_id?: string | null;
          id?: string;
          max_attempts?: number;
          organization_id?: string;
          pass_percentage?: number;
          status?: Database["public"]["Enums"]["assignment_state"];
          target_type?: Database["public"]["Enums"]["assignment_target"];
          time_limit_minutes?: number | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "training_assignments_cancelled_by_fkey";
            columns: ["cancelled_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "training_assignments_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "training_assignments_framework_id_fkey";
            columns: ["framework_id"];
            isOneToOne: false;
            referencedRelation: "frameworks";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "training_assignments_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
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
      user_assignments: {
        Row: {
          assignment_id: string;
          completed_at: string | null;
          created_at: string;
          id: string;
          last_reminded_at: string | null;
          member_id: string;
          notified_assigned_at: string | null;
          notified_due_soon_at: string | null;
          notified_overdue_at: string | null;
          organization_id: string;
          started_at: string | null;
          status: Database["public"]["Enums"]["training_status"];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          assignment_id: string;
          completed_at?: string | null;
          created_at?: string;
          id?: string;
          last_reminded_at?: string | null;
          member_id: string;
          notified_assigned_at?: string | null;
          notified_due_soon_at?: string | null;
          notified_overdue_at?: string | null;
          organization_id: string;
          started_at?: string | null;
          status?: Database["public"]["Enums"]["training_status"];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          assignment_id?: string;
          completed_at?: string | null;
          created_at?: string;
          id?: string;
          last_reminded_at?: string | null;
          member_id?: string;
          notified_assigned_at?: string | null;
          notified_due_soon_at?: string | null;
          notified_overdue_at?: string | null;
          organization_id?: string;
          started_at?: string | null;
          status?: Database["public"]["Enums"]["training_status"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_assignments_assignment_fkey";
            columns: ["organization_id", "assignment_id"];
            isOneToOne: false;
            referencedRelation: "assignment_summary";
            referencedColumns: ["organization_id", "assignment_id"];
          },
          {
            foreignKeyName: "user_assignments_assignment_fkey";
            columns: ["organization_id", "assignment_id"];
            isOneToOne: false;
            referencedRelation: "training_assignments";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "user_assignments_member_fkey";
            columns: ["organization_id", "member_id"];
            isOneToOne: false;
            referencedRelation: "organization_members";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "user_assignments_user_id_fkey";
            columns: ["user_id"];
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
      assessment_results: {
        Row: {
          assignment_id: string;
          attempts: number;
          best_score: number | null;
          last_submitted_at: string | null;
          member_id: string;
          organization_id: string;
          passed: boolean | null;
          user_assignment_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "assessment_attempts_assignment_id_fkey";
            columns: ["assignment_id"];
            isOneToOne: false;
            referencedRelation: "assignment_summary";
            referencedColumns: ["assignment_id"];
          },
          {
            foreignKeyName: "assessment_attempts_assignment_id_fkey";
            columns: ["assignment_id"];
            isOneToOne: false;
            referencedRelation: "training_assignments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assessment_attempts_member_fkey";
            columns: ["organization_id", "member_id"];
            isOneToOne: false;
            referencedRelation: "organization_members";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "assessment_attempts_user_assignment_id_fkey";
            columns: ["user_assignment_id"];
            isOneToOne: false;
            referencedRelation: "assignment_progress";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assessment_attempts_user_assignment_id_fkey";
            columns: ["user_assignment_id"];
            isOneToOne: false;
            referencedRelation: "report_training_rows";
            referencedColumns: ["user_assignment_id"];
          },
          {
            foreignKeyName: "assessment_attempts_user_assignment_id_fkey";
            columns: ["user_assignment_id"];
            isOneToOne: false;
            referencedRelation: "user_assignments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assessment_attempts_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      assessment_score_summary: {
        Row: {
          assessed: number;
          average_score: number | null;
          organization_id: string;
        };
        ComputedFields: never;
        Relationships: [];
      };
      assignment_progress: {
        Row: {
          assigned_on: string;
          assignment_id: string;
          assignment_status: Database["public"]["Enums"]["assignment_state"];
          completed_at: string | null;
          created_at: string;
          due_on: string;
          effective_status: string | null;
          framework_id: string | null;
          id: string;
          last_reminded_at: string | null;
          member_id: string;
          organization_id: string;
          started_at: string | null;
          status: Database["public"]["Enums"]["training_status"];
          title: string;
          user_id: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "training_assignments_framework_id_fkey";
            columns: ["framework_id"];
            isOneToOne: false;
            referencedRelation: "frameworks";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_assignments_assignment_fkey";
            columns: ["organization_id", "assignment_id"];
            isOneToOne: false;
            referencedRelation: "assignment_summary";
            referencedColumns: ["organization_id", "assignment_id"];
          },
          {
            foreignKeyName: "user_assignments_assignment_fkey";
            columns: ["organization_id", "assignment_id"];
            isOneToOne: false;
            referencedRelation: "training_assignments";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "user_assignments_member_fkey";
            columns: ["organization_id", "member_id"];
            isOneToOne: false;
            referencedRelation: "organization_members";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "user_assignments_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      assignment_summary: {
        Row: {
          assignment_id: string;
          completed: number;
          failed: number;
          in_progress: number;
          not_started: number;
          organization_id: string;
          overdue: number;
          total: number;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "training_assignments_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      department_training_summary: {
        Row: {
          completed: number;
          department_id: string | null;
          failed: number;
          in_progress: number;
          not_started: number;
          organization_id: string;
          overdue: number;
          total: number;
        };
        ComputedFields: never;
        Relationships: [];
      };
      framework_training_summary: {
        Row: {
          completed: number;
          failed: number;
          framework_id: string | null;
          in_progress: number;
          not_started: number;
          organization_id: string;
          overdue: number;
          total: number;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "training_assignments_framework_id_fkey";
            columns: ["framework_id"];
            isOneToOne: false;
            referencedRelation: "frameworks";
            referencedColumns: ["id"];
          },
        ];
      };
      report_training_rows: {
        Row: {
          assigned_on: string;
          assignment_id: string;
          assignment_title: string;
          attempts: number;
          best_score: number | null;
          certificate_no: string | null;
          certificate_status: Database["public"]["Enums"]["certificate_status"] | null;
          completed_at: string | null;
          department_id: string | null;
          department_name: string | null;
          due_on: string;
          effective_status: string | null;
          employee_code: string | null;
          employee_email: string | null;
          employee_name: string | null;
          framework_id: string | null;
          framework_name: string | null;
          member_id: string;
          organization_id: string;
          started_at: string | null;
          user_assignment_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "training_assignments_framework_id_fkey";
            columns: ["framework_id"];
            isOneToOne: false;
            referencedRelation: "frameworks";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_assignments_assignment_fkey";
            columns: ["organization_id", "assignment_id"];
            isOneToOne: false;
            referencedRelation: "assignment_summary";
            referencedColumns: ["organization_id", "assignment_id"];
          },
          {
            foreignKeyName: "user_assignments_assignment_fkey";
            columns: ["organization_id", "assignment_id"];
            isOneToOne: false;
            referencedRelation: "training_assignments";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "user_assignments_member_fkey";
            columns: ["organization_id", "member_id"];
            isOneToOne: false;
            referencedRelation: "organization_members";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "user_assignments_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      training_status_rows: {
        Row: {
          assignment_id: string;
          department_id: string | null;
          effective_status: string | null;
          framework_id: string | null;
          member_id: string;
          organization_id: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "training_assignments_framework_id_fkey";
            columns: ["framework_id"];
            isOneToOne: false;
            referencedRelation: "frameworks";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_assignments_assignment_fkey";
            columns: ["organization_id", "assignment_id"];
            isOneToOne: false;
            referencedRelation: "assignment_summary";
            referencedColumns: ["organization_id", "assignment_id"];
          },
          {
            foreignKeyName: "user_assignments_assignment_fkey";
            columns: ["organization_id", "assignment_id"];
            isOneToOne: false;
            referencedRelation: "training_assignments";
            referencedColumns: ["organization_id", "id"];
          },
          {
            foreignKeyName: "user_assignments_member_fkey";
            columns: ["organization_id", "member_id"];
            isOneToOne: false;
            referencedRelation: "organization_members";
            referencedColumns: ["organization_id", "id"];
          },
        ];
      };
    };
    Functions: {
      abandoned_uploads: {
        Args: { p_limit?: number; p_min_age_hours?: number };
        Returns: {
          created_at: string;
          path: string;
          size_bytes: number;
        }[];
      };
      accept_my_invitations: { Args: Record<PropertyKey, never>; Returns: number };
      acknowledge_policy: { Args: { p_module: string; p_statement: string }; Returns: undefined };
      add_assignment_targets: {
        Args: { p_assignment: string; p_department_ids: string[]; p_member_ids: string[] };
        Returns: number;
      };
      cancel_training_assignment: { Args: { p_assignment: string }; Returns: undefined };
      complete_lesson: { Args: { p_lesson: string }; Returns: Json };
      create_training_assignment: {
        Args: {
          p_assigned_on: string;
          p_certificate_enabled: boolean;
          p_department_ids: string[];
          p_description: string;
          p_due_on: string;
          p_framework: string;
          p_max_attempts: number;
          p_member_ids: string[];
          p_module_ids: string[];
          p_org: string;
          p_pass_percentage: number;
          p_target: Database["public"]["Enums"]["assignment_target"];
          p_title: string;
        };
        Returns: string;
      };
      delete_question: { Args: { p_question: string }; Returns: undefined };
      effective_training_status: {
        Args: { p_due_on: string; p_status: Database["public"]["Enums"]["training_status"] };
        Returns: string;
      };
      get_attempt: { Args: { p_attempt: string }; Returns: Json };
      get_attempt_result: { Args: { p_attempt: string }; Returns: Json };
      mark_notifications_read: { Args: { p_ids?: string[] }; Returns: number };
      move_training_lesson: { Args: { p_direction: string; p_lesson: string }; Returns: undefined };
      move_training_module: { Args: { p_direction: string; p_module: string }; Returns: undefined };
      my_assessments: {
        Args: Record<PropertyKey, never>;
        Returns: {
          assignment_id: string;
          attempts_used: number;
          best_score: number;
          has_assessment: boolean;
          max_attempts: number;
          open_attempt_id: string;
          open_expires_at: string;
          pass_percentage: number;
          passed: boolean;
          question_count: number;
          time_limit_minutes: number;
          user_assignment_id: string;
        }[];
      };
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
      record_lesson_time: { Args: { p_lesson: string }; Returns: number };
      register_organization: {
        Args: { p_industry: string; p_name: string; p_size_band: string; p_user_id: string };
        Returns: string;
      };
      remove_assignee: { Args: { p_user_assignment: string }; Returns: undefined };
      review_module: {
        Args: {
          p_action: Database["public"]["Enums"]["review_action"];
          p_ai_attested?: boolean;
          p_comment?: string;
          p_module: string;
        };
        Returns: Database["public"]["Enums"]["content_status"];
      };
      review_question: {
        Args: { p_action: string; p_ai_attested?: boolean; p_question: string };
        Returns: Database["public"]["Enums"]["question_status"];
      };
      revoke_certificate: { Args: { p_certificate: string; p_reason: string }; Returns: undefined };
      save_attempt_answer: {
        Args: { p_attempt: string; p_question: string; p_selected: string[] };
        Returns: undefined;
      };
      save_question: {
        Args: {
          p_ai_assisted?: boolean;
          p_explanation: string;
          p_module: string;
          p_options: Json;
          p_prompt: string;
          p_question: string;
          p_scenario: string;
          p_type: Database["public"]["Enums"]["question_type"];
        };
        Returns: string;
      };
      send_assignment_reminders: {
        Args: { p_assignment: string; p_member_ids?: string[] };
        Returns: number;
      };
      set_module_quiz: { Args: { p_module: string; p_question_count: number }; Returns: undefined };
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
      start_assessment: { Args: { p_assignment: string }; Returns: string };
      start_lesson: { Args: { p_lesson: string }; Returns: Json };
      submit_assessment: { Args: { p_attempt: string }; Returns: Json };
      update_platform_settings: {
        Args: {
          p_default_due_days: number;
          p_default_max_attempts: number;
          p_default_pass_percentage: number;
          p_platform_notice: string;
          p_registration_open: boolean;
          p_support_email: string;
        };
        Returns: {
          default_due_days: number;
          default_max_attempts: number;
          default_pass_percentage: number;
          id: boolean;
          platform_notice: string | null;
          registration_open: boolean;
          support_email: string | null;
          updated_at: string;
          updated_by: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "platform_settings";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      verify_certificate: {
        Args: { p_reference: string };
        Returns: {
          certificate_no: string;
          completed_at: string;
          framework_name: string;
          framework_version: string;
          holder_name: string;
          issued_at: string;
          organization_name: string;
          revoked_at: string;
          status: Database["public"]["Enums"]["certificate_status"];
          training_title: string;
        }[];
      };
    };
    Enums: {
      asset_kind: "pdf" | "presentation" | "document" | "video" | "image";
      assignment_state: "active" | "cancelled";
      assignment_target: "organization" | "departments" | "individuals";
      attempt_status: "in_progress" | "submitted" | "expired";
      certificate_status: "valid" | "revoked";
      content_status: "draft" | "in_review" | "published" | "archived";
      member_role: "org_admin" | "coordinator" | "employee";
      member_status: "invited" | "active" | "inactive";
      module_type: "course" | "policy";
      notification_type:
        | "assignment_new"
        | "assignment_due_soon"
        | "assignment_overdue"
        | "assignment_reminder"
        | "assignment_cancelled"
        | "assessment_completed"
        | "certificate_issued";
      organization_status: "pending" | "active" | "suspended";
      question_status: "draft" | "approved" | "retired";
      question_type: "single_choice" | "multi_select" | "true_false" | "scenario";
      review_action: "submitted" | "approved" | "changes_requested" | "archived" | "restored";
      training_status: "not_started" | "in_progress" | "completed" | "failed";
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
      assignment_state: ["active", "cancelled"],
      assignment_target: ["organization", "departments", "individuals"],
      attempt_status: ["in_progress", "submitted", "expired"],
      certificate_status: ["valid", "revoked"],
      content_status: ["draft", "in_review", "published", "archived"],
      member_role: ["org_admin", "coordinator", "employee"],
      member_status: ["invited", "active", "inactive"],
      module_type: ["course", "policy"],
      notification_type: [
        "assignment_new",
        "assignment_due_soon",
        "assignment_overdue",
        "assignment_reminder",
        "assignment_cancelled",
        "assessment_completed",
        "certificate_issued",
      ],
      organization_status: ["pending", "active", "suspended"],
      question_status: ["draft", "approved", "retired"],
      question_type: ["single_choice", "multi_select", "true_false", "scenario"],
      review_action: ["submitted", "approved", "changes_requested", "archived", "restored"],
      training_status: ["not_started", "in_progress", "completed", "failed"],
    },
  },
} as const;
