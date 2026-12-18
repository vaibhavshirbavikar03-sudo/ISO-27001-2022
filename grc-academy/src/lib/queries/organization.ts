import "server-only";
import { createClient } from "@/lib/supabase/server";

/** Department <select> options for the caller's organization (RLS-scoped). */
export async function departmentOptions(organizationId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("departments").select("id, name").eq("organization_id", organizationId).order("name");
  return (data ?? []).map((d) => ({ value: d.id, label: d.name }));
}

/** Active members with the coordinator role, as <select> options. */
export async function coordinatorOptions(organizationId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("organization_members")
    .select("id, user:users!organization_members_user_id_fkey(full_name, email)")
    .eq("organization_id", organizationId)
    .eq("role", "coordinator")
    .eq("status", "active");
  return (data ?? [])
    .map((m) => ({ value: m.id, label: m.user ? m.user.full_name || m.user.email : m.id }))
    .sort((a, b) => a.label.localeCompare(b.label));
}
