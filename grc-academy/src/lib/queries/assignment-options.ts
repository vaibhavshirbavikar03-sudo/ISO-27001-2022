import "server-only";
import type { PickerMember } from "@/components/assignments/member-picker";
import { fetchRows } from "@/lib/supabase/paginate";
import { createClient } from "@/lib/supabase/server";

/** Members who can receive training (active or invited), for pickers. RLS-scoped to the caller's organization. */
export async function assignableMembers(organizationId: string): Promise<PickerMember[]> {
  const supabase = await createClient();
  const { data } = await fetchRows(
    (from, to) =>
      supabase
        .from("organization_members")
        .select("id, department_id, user:users!organization_members_user_id_fkey(full_name, email), department:departments!organization_members_department_fkey(name)")
        .eq("organization_id", organizationId)
        .neq("status", "inactive")
        .order("id")
        .range(from, to),
    20000,
  );
  return (data ?? [])
    .map((m) => ({
      id: m.id,
      name: m.user?.full_name || m.user?.email || "Unknown",
      email: m.user?.email ?? "",
      departmentId: m.department_id,
      departmentName: m.department?.name ?? null,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
