import type { Metadata } from "next";
import { Card, EmptyState, MemberStatusBadge, PageHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { requireOrgRole } from "@/lib/auth/guards";
import { coordinatedDepartments } from "@/lib/queries/coordinator";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Department employees" };

export default async function CoordinatorEmployeesPage() {
  const ctx = await requireOrgRole(["coordinator"]);
  const departments = await coordinatedDepartments(ctx.organizationId, ctx.membership.id);
  const deptName = new Map(departments.map((d) => [d.id, d.name]));

  const supabase = await createClient();
  const { data } = departments.length
    ? await supabase
        .from("organization_members")
        .select("id, status, department_id, employee_code, job_title, user:users!organization_members_user_id_fkey(full_name, email)")
        .in("department_id", departments.map((d) => d.id))
        .neq("id", ctx.membership.id)
        .order("created_at")
    : { data: [] };

  return (
    <>
      <PageHeader title="Employees" description="Employees in the departments you coordinate. Contact your administrator to make changes." />
      <Card>
        {data && data.length > 0 ? (
          <Table caption="Department employees">
            <THead>
              <TR>
                <TH>Name</TH>
                <TH>Department</TH>
                <TH>Job title</TH>
                <TH>Employee ID</TH>
                <TH>Status</TH>
              </TR>
            </THead>
            <TBody>
              {data.map((m) => (
                <TR key={m.id}>
                  <TD>
                    <p className="font-medium text-ink">{m.user?.full_name || "—"}</p>
                    <p className="text-xs text-muted">{m.user?.email}</p>
                  </TD>
                  <TD>{m.department_id ? deptName.get(m.department_id) : "—"}</TD>
                  <TD>{m.job_title ?? "—"}</TD>
                  <TD className="font-mono text-xs">{m.employee_code ?? "—"}</TD>
                  <TD><MemberStatusBadge status={m.status} /></TD>
                </TR>
              ))}
            </TBody>
          </Table>
        ) : (
          <EmptyState title="No employees to show" description={departments.length ? "Your departments have no other members yet." : "You are not assigned to coordinate a department."} />
        )}
      </Card>
    </>
  );
}
