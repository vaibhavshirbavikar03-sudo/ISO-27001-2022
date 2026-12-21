import type { Metadata } from "next";
import Link from "next/link";
import { AlarmClock, CircleCheck, Clock, Percent, Users } from "lucide-react";
import { Card, CardHeader, EmptyState, PageHeader, ProgressBar, StatCard, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { requireOrgRole } from "@/lib/auth/guards";
import { formatNumber } from "@/lib/format";
import { addCounts, departmentSummaries, frameworkSummaries, pendingOf, rateOf, type StatusCounts } from "@/lib/queries/assignments";
import { StatusByGroupChart } from "@/components/charts/status-by-group-chart";
import { NO_DEPARTMENT } from "@/lib/reports/aggregate";
import { createClient } from "@/lib/supabase/server";
import { formatScore } from "@/lib/validation/questions";

export const metadata: Metadata = { title: "Organization dashboard" };

const ic = "size-4";

function pct(c: StatusCounts | undefined): string {
  const r = c ? rateOf(c) : null;
  return r == null ? "—" : `${r}%`;
}

export default async function OrgAdminDashboard() {
  const ctx = await requireOrgRole(["org_admin"]);
  const supabase = await createClient();
  const [{ count: employees }, { data: departments }, deptStats, fwStats, { data: frameworks }] = await Promise.all([
    supabase.from("organization_members").select("id", { count: "exact", head: true }).eq("organization_id", ctx.organizationId).neq("status", "inactive"),
    supabase
      .from("departments")
      .select("id, name, organization_members!organization_members_department_fkey(count)")
      .eq("organization_id", ctx.organizationId)
      .order("name"),
    departmentSummaries(ctx.organizationId),
    frameworkSummaries(ctx.organizationId),
    supabase.from("frameworks").select("id, name"),
  ]);
  const [{ data: scores }, { count: submittedCount }, { count: passedCount }, { count: certificates }] = await Promise.all([
    supabase.from("assessment_score_summary").select("assessed, average_score").eq("organization_id", ctx.organizationId).maybeSingle(),
    supabase.from("assessment_attempts").select("id", { count: "exact", head: true }).eq("organization_id", ctx.organizationId).neq("status", "in_progress"),
    supabase.from("assessment_attempts").select("id", { count: "exact", head: true }).eq("organization_id", ctx.organizationId).eq("passed", true),
    supabase.from("certificates").select("id", { count: "exact", head: true }).eq("organization_id", ctx.organizationId).eq("status", "valid"),
  ]);
  const deptName = new Map((departments ?? []).map((d) => [d.id, d.name]));
  // Same grouping and order as the report page's department chart.
  const deptChart = deptStats
    .map((d) => ({ label: d.departmentId ? (deptName.get(d.departmentId) ?? "Department") : NO_DEPARTMENT, ...d.counts }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const submitted = submittedCount ?? 0;
  const passedAttempts = passedCount ?? 0;
  const totals = addCounts(deptStats.map((d) => d.counts));
  const rate = rateOf(totals);
  const byDept = new Map(deptStats.map((d) => [d.departmentId, d.counts]));
  const unassigned = byDept.get(null);
  const fwName = new Map((frameworks ?? []).map((f) => [f.id, f.name]));
  const fwRows = fwStats
    .map((f) => ({ name: f.frameworkId ? (fwName.get(f.frameworkId) ?? "Framework") : "Organization-specific", counts: f.counts }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <>
      <PageHeader title="Organization dashboard" description="Training completion and assessment performance for your organization." />

      <section aria-label="Training statistics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Total employees" value={formatNumber(employees)} hint="Active and invited" icon={<Users aria-hidden className={ic} />} />
        <StatCard label="Completed training" value={formatNumber(totals.completed)} hint="Assignments completed" icon={<CircleCheck aria-hidden className={ic} />} />
        <StatCard label="Pending training" value={formatNumber(pendingOf(totals))} hint={`${formatNumber(totals.in_progress)} in progress`} icon={<Clock aria-hidden className={ic} />} />
        <StatCard label="Overdue training" value={formatNumber(totals.overdue)} hint="Past deadline, not completed" icon={<AlarmClock aria-hidden className={ic} />} />
        <StatCard label="Overall completion" value={rate == null ? null : `${rate}%`} hint={totals.total ? `${formatNumber(totals.total)} assignments` : "No training assigned"} icon={<Percent aria-hidden className={ic} />} />
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Framework-wise completion"
            action={<Link href="/org/assignments" className="text-sm font-medium text-brand hover:underline">Assignments</Link>}
          />
          {fwRows.length ? (
            <ul className="divide-y divide-border">
              {fwRows.map((f) => {
                const r = rateOf(f.counts);
                return (
                  <li key={f.name} className="px-5 py-3">
                    <div className="mb-1.5 flex justify-between gap-3 text-sm">
                      <span className="font-medium text-ink">{f.name}</span>
                      <span className="tabular-nums text-muted">
                        {f.counts.completed}/{f.counts.total} · {r ?? 0}%
                      </span>
                    </div>
                    <ProgressBar value={r ?? 0} label={`${f.name} completion`} />
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState title="No training assigned yet" description="Completion by framework appears once training is assigned." />
          )}
        </Card>
        <Card>
          <CardHeader
            title="Departments"
            description="Headcount and training completion by department."
            action={<Link href="/org/departments" className="text-sm font-medium text-brand hover:underline">Manage</Link>}
          />
          {departments?.length ? (
            <Table caption="Department headcount">
              <THead>
                <TR>
                  <TH>Department</TH>
                  <TH className="px-3 text-right">Members</TH>
                  <TH className="px-3 text-right">Overdue</TH>
                  <TH className="px-3 text-right">Completion</TH>
                </TR>
              </THead>
              <TBody>
                {departments.map((d) => (
                  <TR key={d.id}>
                    <TD className="whitespace-normal font-medium text-ink">{d.name}</TD>
                    <TD className="px-3 text-right tabular-nums">{d.organization_members[0]?.count ?? 0}</TD>
                    <TD className="px-3 text-right tabular-nums">{byDept.get(d.id)?.overdue ?? 0}</TD>
                    <TD className="px-3 text-right tabular-nums">{pct(byDept.get(d.id))}</TD>
                  </TR>
                ))}
                {unassigned && (
                  <TR>
                    <TD className="text-muted">No department</TD>
                    <TD className="px-3 text-right">—</TD>
                    <TD className="px-3 text-right tabular-nums">{unassigned.overdue}</TD>
                    <TD className="px-3 text-right tabular-nums">{pct(unassigned)}</TD>
                  </TR>
                )}
              </TBody>
            </Table>
          ) : (
            <EmptyState title="No departments yet" description="Create departments and add employees to see completion by department." />
          )}
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader
            title="Training status by department"
            action={<Link href="/org/reports" className="text-sm font-medium text-brand hover:underline">Reports</Link>}
          />
          <div className="px-5 py-4">
            {deptChart.length ? (
              <StatusByGroupChart groupLabel="Department" data={deptChart} />
            ) : (
              <p className="text-sm text-muted">No training assigned yet.</p>
            )}
            <p className="mt-2 text-xs text-muted">Figures by department are in the table above and in Reports.</p>
          </div>
        </Card>
        <Card>
          <CardHeader
            title="Assessment performance"
            description="Submitted attempts and best scores across all assessments."
            action={<Link href="/org/results" className="text-sm font-medium text-brand hover:underline">Results</Link>}
          />
          {submitted ? (
            <dl className="grid grid-cols-2 gap-px bg-border">
              {[
                ["Learners assessed", formatNumber(scores?.assessed ?? 0)],
                ["Average best score", formatScore(scores?.average_score ?? null)],
                ["Attempts submitted", formatNumber(submitted)],
                ["Attempt pass rate", `${Math.round((passedAttempts / submitted) * 100)}%`],
                ["Failed assessment", formatNumber(totals.failed)],
                ["Valid certificates", formatNumber(certificates ?? 0)],
              ].map(([k, v]) => (
                <div key={k} className="bg-white px-5 py-4">
                  <dt className="text-sm text-muted">{k}</dt>
                  <dd className="mt-1 text-xl font-semibold tabular-nums text-ink">{v}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <EmptyState title="No assessment attempts yet" description="Results appear after employees complete assessments." />
          )}
        </Card>
      </div>
    </>
  );
}
