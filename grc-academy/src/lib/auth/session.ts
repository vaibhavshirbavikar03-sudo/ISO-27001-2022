import "server-only";
import { cache } from "react";
import { createClient, type ServerClient } from "@/lib/supabase/server";
import { resolveAccess, type Access, type MembershipSummary, type UserProfile } from "./access";

export interface SessionContext {
  profile: UserProfile;
  memberships: MembershipSummary[];
  access: Access;
}

/**
 * The signed-in user's identity and access, resolved once per request.
 * Uses getUser(), which validates the session with Supabase Auth (it does not
 * trust the cookie contents alone). Returns null when not signed in.
 */
export const getSession = cache(async (): Promise<SessionContext | null> => {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return null;
  return loadSessionContext(supabase, user.id);
});

/**
 * Load profile + memberships for an authenticated user through the given
 * (RLS-scoped) client. Exposed for the sign-in flow, where the new session
 * lives on the client instance before it reaches the request cookies.
 */
export async function loadSessionContext(supabase: ServerClient, userId: string): Promise<SessionContext | null> {
  const [{ data: profileRow }, { data: memberRows }] = await Promise.all([
    supabase.from("users").select("id, email, full_name, is_super_admin").eq("id", userId).maybeSingle(),
    supabase
      .from("organization_members")
      .select("id, role, status, department_id, created_at, organization:organizations!inner(id, name, status)")
      .eq("user_id", userId)
      .order("created_at", { ascending: true }),
  ]);

  if (!profileRow) return null;

  const profile: UserProfile = {
    id: profileRow.id,
    email: profileRow.email,
    fullName: profileRow.full_name,
    isSuperAdmin: profileRow.is_super_admin,
  };

  const memberships: MembershipSummary[] = (memberRows ?? []).map((m) => ({
    id: m.id,
    role: m.role,
    status: m.status,
    departmentId: m.department_id,
    organization: m.organization,
  }));

  return { profile, memberships, access: resolveAccess(profile, memberships) };
}
