import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { resendInvite, setEmployeeStatus } from "@/actions/employees";
import { ConfirmActionButton } from "@/components/forms/confirm-action-button";
import { EmployeeForm } from "@/components/org/employee-form";
import { Card, CardBody, CardHeader, MemberStatusBadge, PageHeader } from "@/components/ui";
import { requireOrgRole } from "@/lib/auth/guards";
import { formatDate } from "@/lib/format";
import { departmentOptions } from "@/lib/queries/organization";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/organization";

export const metadata: Metadata = { title: "Manage employee" };

export default async function EmployeeDetailPage({ params }: PageProps<"/org/employees/[id]">) {
  const ctx = await requireOrgRole(["org_admin"]);
  const id = uuidSchema.safeParse((await params).id);
  if (!id.success) notFound();

  const supabase = await createClient();
  const [{ data: m }, departments] = await Promise.all([
    supabase
      .from("organization_members")
      .select("id, role, status, department_id, employee_code, job_title, invited_at, joined_at, deactivated_at, created_at, user:users!organization_members_user_id_fkey(full_name, email)")
      .eq("id", id.data)
      .eq("organization_id", ctx.organizationId)
      .maybeSingle(),
    departmentOptions(ctx.organizationId),
  ]);
  if (!m || !m.user) notFound();
  const isSelf = m.id === ctx.membership.id;

  return (
    <>
      <PageHeader
        title={m.user.full_name || m.user.email}
        description={m.user.email}
        actions={<Link href="/org/employees" className="text-sm font-medium text-brand hover:underline">Back to employees</Link>}
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader title="Details" />
          <CardBody>
            <EmployeeForm
              departments={departments}
              defaults={{
                id: m.id,
                fullName: m.user.full_name,
                email: m.user.email,
                role: m.role,
                departmentId: m.department_id,
                employeeCode: m.employee_code,
                jobTitle: m.job_title,
              }}
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Access" />
          <CardBody className="space-y-4 text-sm">
            <dl className="grid grid-cols-2 gap-y-2">
              <dt className="text-muted">Status</dt>
              <dd><MemberStatusBadge status={m.status} /></dd>
              <dt className="text-muted">Invited</dt>
              <dd>{formatDate(m.invited_at)}</dd>
              <dt className="text-muted">Joined</dt>
              <dd>{formatDate(m.joined_at)}</dd>
              {m.deactivated_at && (
                <>
                  <dt className="text-muted">Deactivated</dt>
                  <dd>{formatDate(m.deactivated_at)}</dd>
                </>
              )}
            </dl>
            {isSelf ? (
              <p className="text-muted">You cannot change your own access.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {m.status === "invited" && <ConfirmActionButton action={resendInvite} fields={{ id: m.id }} label="Resend invitation" />}
                {m.status === "inactive" ? (
                  <ConfirmActionButton action={setEmployeeStatus} fields={{ id: m.id, status: "active" }} label="Reactivate" variant="primary" />
                ) : (
                  <ConfirmActionButton
                    action={setEmployeeStatus}
                    fields={{ id: m.id, status: "inactive" }}
                    label="Deactivate"
                    variant="danger"
                    confirm={`Deactivate ${m.user.full_name || m.user.email}? They will no longer be able to sign in.`}
                  />
                )}
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
