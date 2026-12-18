import "server-only";
import { createClient } from "@/lib/supabase/server";

/** Departments the given membership coordinates (RLS also restricts this). */
export async function coordinatedDepartments(organizationId: string, membershipId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("departments")
    .select("id, name")
    .eq("organization_id", organizationId)
    .eq("coordinator_member_id", membershipId)
    .order("name");
  return data ?? [];
}
