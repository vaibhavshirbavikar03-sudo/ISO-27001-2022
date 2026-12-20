import type { Metadata } from "next";
import Link from "next/link";
import { AlarmClock, CircleCheck, Clock, Users } from "lucide-react";
import { Alert, Card, CardHeader, EmptyState, PageHeader, ProgressBar, StatCard, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { requireOrgRole } from "@/lib/auth/guards";
import { formatNumber } from "@/lib/format";
import { addCounts, assignmentsWithCounts, departmentSummaries, pendingOf, rateOf } from "@/lib/queries/assignments";
import { coordinatedDepartments } from "@/lib/queries/coordinator";
import { StatusByGroupChart } from "@/components/charts/status-by-group-chart";
import { reportRows } from "@/lib/queries/reports";
import { byAssignment } from "@/lib/reports/aggregate";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Department dashboard" };

const ic = "size-4";

export default async function CoordinatorDashboard() {
  const ctx = await requireOrgRole(["coordinator"]);
  const departments = await coordinatedDepartments(ctx.organizationId, ctx.membership.id);
  let employees = 0;
  if (departments.length) {
    const supabase = await createClient();
    const { count } = await supabase
      .from("organization_members")
      .select("id", { count: "exact", head: true })
      .in("department_id", departments.map((d) => d.id))
      .neq("status", "inactive")
      .neq("id", ctx.membership.id);
    employees = count ?? 0;
  }
  // RLS limits both to employees of the coordinated departments.
  const [deptStats, assignments, { rows }] = await Promise.all([
    departmentSummaries(ctx.organizationId),
    assignmentsWithCounts(ctx.organizationId),
    reportRows(ctx.organizationId, {}),
  ]);
  const byTraining = byAssignment(rows);
  const totals = addCounts(deptStats.map((d) => d.counts));
  const rate = rateOf(totals);

  return (
    <>
      <PageHeader
        title="Department dashboard"
        description={departments.length ? `Coordinating: ${departments.map((d) => d.name).join(", ")}` : "Training progress for employees in your department."}
      />
      {departments.length === 0 && (
        <Alert tone="info" className="mb-6">
          You are not yet assigned to coordinate a department. Your organization administrator can assign you from the Departments page.
        </Alert>
      )}

      <section aria-label="Department statistics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Department employees" value={formatNumber(employees)} icon={<Users aria-hidden className={ic} />} />
        <StatCard label="Completed" value={formatNumber(totals.completed)} hint={rate == null ? "No training assigned" : `${rate}% completion`} icon={<CircleCheck aria-hidden className={ic} />} />
        <StatCard label="Pending" value={formatNumber(pendingOf(totals))} hint={`${formatNumber(totals.in_progress)} in progress`} icon={<Clock aria-hidden className={ic} />} />
        <StatCard label="Overdue" value={formatNumber(totals.overdue)} hint="Past deadline, not completed" icon={<AlarmClock aria-hidden className={ic} />} />
      </section>

      <Card className="mt-6">
        <CardHeader
          title="Assigned training"
          description="Progress of your department's employees, by assignment."
          action={<Link href="/coordinator/training" className="text-sm font-medium text-brand hover:underline">Training status</Link>}
        />
        {assignments.length ? (
          <Table caption="Department training by assignment">
            <THead>
              <TR>
                <TH>Assignment</TH>
                <TH className="text-right">Pending</TH>
                <TH className="text-right">Overdue</TH>
                <TH className="min-w-40">Completion</TH>
              </TR>
            </THead>
            <TBody>
              {assignments.slice(0, 8).map((a) => (
                <TR key={a.id}>
                  <TD>
                    <Link href={`/coordinator/training/${a.id}`} className="font-medium text-brand hover:underline">
                      {a.title}
                    </Link>
                  </TD>
                  <TD className="text-right tabular-nums">{pendingOf(a.counts)}</TD>
                  <TD className="text-right tabular-nums">{a.counts.overdue}</TD>
                  <TD>
                    <ProgressBar value={rateOf(a.counts) ?? 0} label={`Completion of ${a.title}`} />
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        ) : (
          <EmptyState title="No assigned training" description="Training progress appears here once your administrator assigns training to your department." />
        )}
      </Card>

      {byTraining.length > 0 && (
        <Card className="mt-6 min-w-0">
          <CardHeader
            title="Training status by assignment"
            action={<Link href="/coordinator/reports" className="text-sm font-medium text-brand hover:underline">Reports</Link>}
          />
          <div className="px-5 py-4">
            <StatusByGroupChart groupLabel="Assignment" data={byTraining} />
          </div>
        </Card>
      )}
    </>
  );
}
