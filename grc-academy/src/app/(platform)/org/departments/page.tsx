import type { Metadata } from "next";
import Link from "next/link";
import { deleteDepartment } from "@/actions/departments";
import { ConfirmActionButton } from "@/components/forms/confirm-action-button";
import { DepartmentForm } from "@/components/org/department-form";
import { buttonClasses, Card, CardBody, CardHeader, EmptyState, PageHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { requireOrgRole } from "@/lib/auth/guards";
import { coordinatorOptions } from "@/lib/queries/organization";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Departments" };

export default async function DepartmentsPage() {
  const ctx = await requireOrgRole(["org_admin"]);
  const supabase = await createClient();
  const [{ data: departments, error }, coordinators] = await Promise.all([
    supabase
      .from("departments")
      .select(
        "id, name, description, members:organization_members!organization_members_department_fkey(count), coordinator:organization_members!departments_coordinator_fkey(id, user:users!organization_members_user_id_fkey(full_name, email))",
      )
      .eq("organization_id", ctx.organizationId)
      .order("name"),
    coordinatorOptions(ctx.organizationId),
  ]);
  if (error) throw new Error("Failed to load departments");

  return (
    <>
      <PageHeader title="Departments" description="Organize employees into departments and assign coordinators to monitor their training." />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          {departments && departments.length > 0 ? (
            <Table caption="Departments">
              <THead>
                <TR>
                  <TH>Department</TH>
                  <TH>Coordinator</TH>
                  <TH className="text-right">Members</TH>
                  <TH className="text-right">Actions</TH>
                </TR>
              </THead>
              <TBody>
                {departments.map((d) => (
                  <TR key={d.id}>
                    <TD className="whitespace-normal">
                      <p className="font-medium text-ink">{d.name}</p>
                      {d.description && <p className="text-xs text-muted">{d.description}</p>}
                    </TD>
                    <TD>{d.coordinator?.user ? d.coordinator.user.full_name || d.coordinator.user.email : <span className="text-muted">None</span>}</TD>
                    <TD className="text-right tabular-nums">{d.members[0]?.count ?? 0}</TD>
                    <TD>
                      <div className="flex items-start justify-end gap-2">
                        <Link href={`/org/departments/${d.id}`} className={buttonClasses("secondary", "sm")}>Edit</Link>
                        <ConfirmActionButton
                          action={deleteDepartment}
                          fields={{ id: d.id }}
                          label="Delete"
                          variant="ghost"
                          confirm={`Delete the ${d.name} department? Its employees will become unassigned.`}
                        />
                      </div>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          ) : (
            <EmptyState title="No departments yet" description="Create your first department using the form." />
          )}
        </Card>
        <Card>
          <CardHeader title="New department" />
          <CardBody>
            <DepartmentForm coordinators={coordinators} />
          </CardBody>
        </Card>
      </div>
    </>
  );
}
