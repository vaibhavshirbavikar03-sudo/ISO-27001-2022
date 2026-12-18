import type { Metadata } from "next";
import Link from "next/link";
import { AlarmClock, CircleCheck, Clock, Percent, Users } from "lucide-react";
import { Card, CardHeader, EmptyState, PageHeader, StatCard, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { requireOrgRole } from "@/lib/auth/guards";
import { formatNumber } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Organization dashboard" };

const ic = "size-4";

export default async function OrgAdminDashboard() {
  const ctx = await requireOrgRole(["org_admin"]);
  const supabase = await createClient();
  const [{ count: employees }, { data: departments }] = await Promise.all([
    supabase.from("organization_members").select("id", { count: "exact", head: true }).eq("organization_id", ctx.organizationId).neq("status", "inactive"),
    supabase
      .from("departments")
      .select("id, name, organization_members!organization_members_department_fkey(count)")
      .eq("organization_id", ctx.organizationId)
      .order("name"),
  ]);

  return (
    <>
      <PageHeader title="Organization dashboard" description="Training completion and assessment performance for your organization." />

      <section aria-label="Training statistics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Total employees" value={formatNumber(employees)} hint="Active and invited" icon={<Users aria-hidden className={ic} />} />
        <StatCard label="Completed training" value={null} hint="From Phase 5" icon={<CircleCheck aria-hidden className={ic} />} />
        <StatCard label="Pending training" value={null} hint="From Phase 5" icon={<Clock aria-hidden className={ic} />} />
        <StatCard label="Overdue training" value={null} hint="From Phase 5" icon={<AlarmClock aria-hidden className={ic} />} />
        <StatCard label="Overall completion" value={null} hint="From Phase 5" icon={<Percent aria-hidden className={ic} />} />
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Framework-wise completion" />
          <EmptyState title="No training assigned yet" description="Completion by framework appears once frameworks are selected and training is assigned." />
        </Card>
        <Card>
          <CardHeader
            title="Departments"
            description="Headcount by department. Completion rates are added with training assignments."
            action={<Link href="/org/departments" className="text-sm font-medium text-brand hover:underline">Manage</Link>}
          />
          {departments?.length ? (
            <Table caption="Department headcount">
              <THead>
                <TR>
                  <TH>Department</TH>
                  <TH className="text-right">Members</TH>
                </TR>
              </THead>
              <TBody>
                {departments.map((d) => (
                  <TR key={d.id}>
                    <TD className="font-medium text-ink">{d.name}</TD>
                    <TD className="text-right tabular-nums">{d.organization_members[0]?.count ?? 0}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          ) : (
            <EmptyState title="No departments yet" description="Create departments and add employees to see completion by department." />
          )}
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader title="Assessment performance" description="Average scores and pass rates." />
        <EmptyState title="No assessment attempts yet" description="Results appear after employees complete assessments." />
      </Card>
    </>
  );
}
