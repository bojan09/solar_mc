// Generated from the Supabase schema (MCP generate_typescript_types), trimmed to the Database type. Regenerate after migrations.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  __InternalSupabase: { PostgrestVersion: '17.1' };
  public: {
    Tables: {
      invitations: {
        Row: { created_at: string; created_by: string; email: string | null; expires_at: string; id: string; kind: string; max_uses: number | null; org_id: string; revoked_at: string | null; role: string; token_hash: string; uses: number };
        Insert: { created_at?: string; created_by?: string; email?: string | null; expires_at: string; id?: string; kind: string; max_uses?: number | null; org_id: string; revoked_at?: string | null; role: string; token_hash: string; uses?: number };
        Update: { created_at?: string; created_by?: string; email?: string | null; expires_at?: string; id?: string; kind?: string; max_uses?: number | null; org_id?: string; revoked_at?: string | null; role?: string; token_hash?: string; uses?: number };
        Relationships: [{ foreignKeyName: 'invitations_org_id_fkey'; columns: ['org_id']; isOneToOne: false; referencedRelation: 'organizations'; referencedColumns: ['id'] }];
      };
      memberships: {
        Row: { approved_at: string | null; approved_by: string | null; created_at: string; joined_via: string; org_id: string; role: string; status: string; updated_at: string; user_id: string };
        Insert: { approved_at?: string | null; approved_by?: string | null; created_at?: string; joined_via: string; org_id: string; role: string; status: string; updated_at?: string; user_id: string };
        Update: { approved_at?: string | null; approved_by?: string | null; created_at?: string; joined_via?: string; org_id?: string; role?: string; status?: string; updated_at?: string; user_id?: string };
        Relationships: [{ foreignKeyName: 'memberships_org_id_fkey'; columns: ['org_id']; isOneToOne: false; referencedRelation: 'organizations'; referencedColumns: ['id'] }];
      };
      organizations: {
        Row: { created_at: string; created_by: string; id: string; name: string };
        Insert: { created_at?: string; created_by?: string; id?: string; name: string };
        Update: { created_at?: string; created_by?: string; id?: string; name?: string };
        Relationships: [];
      };
      profiles: {
        Row: { created_at: string; email: string | null; full_name: string | null; id: string; phone: string | null; updated_at: string };
        Insert: { created_at?: string; email?: string | null; full_name?: string | null; id: string; phone?: string | null; updated_at?: string };
        Update: { created_at?: string; email?: string | null; full_name?: string | null; id?: string; phone?: string | null; updated_at?: string };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      accept_invitation: { Args: { p_token: string }; Returns: { org_id: string; org_name: string; role: string; status: string }[] };
      create_invitation: { Args: { p_days?: number; p_email?: string; p_kind: string; p_max_uses?: number; p_org: string; p_role: string }; Returns: { expires_at: string; invitation_id: string; token: string }[] };
      create_organization: { Args: { p_name: string }; Returns: { org_id: string; org_name: string }[] };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};

export type Role = 'owner' | 'technician' | 'viewer';
export type MembershipStatus = 'pending' | 'active' | 'removed';
