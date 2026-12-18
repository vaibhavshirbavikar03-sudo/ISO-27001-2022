import type { Metadata } from "next";
import Link from "next/link";
import { Alert, Badge, Card, EmptyState, PageHeader, ProgressBar, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { requireOrgRole } from "@/lib/auth/guards";
import { formatDate } from "@/lib/format";
import { coordinatedDepartments } from "@/lib/queries/coordinator";
import { assignmentsWithCounts, pendingOf, rateOf } from "@/lib/queries/assignments";
import { todayUtc } from "@/lib/validation/assignments";

export const metadata: Metadata = { title: "Training status" };

/** Assignments that include employees of the coordinator's departments; counts cover those employees only (RLS). */
export default async function CoordinatorTrainingPage() {
  const ctx = await requireOrgRole(["coordinator"]);
  const [departments, rows] = await Promise.all([
    coordinatedDepartments(ctx.organizationId, ctx.membership.id),
    assignmentsWithCounts(ctx.organizationId),
  ]);
  const today = todayUtc();

  return (
    <>
      <PageHeader
        title="Training status"
        description={departments.length ? `Assigned training for ${departments.map((d) => d.name).join(", ")}.` : "Assigned training for your department."}
      />
      {departments.length === 0 && (
        <Alert tone="info" className="mb-4">
          You are not yet assigned to coordinate a department. Your organization administrator can assign you from the Departments page.
        </Alert>
      )}
      <Card>
        {rows.length ? (
          <Table caption="Department training assignments">
            <THead>
              <TR>
                <TH>Assignment</TH>
                <TH>Deadline</TH>
                <TH className="text-right">Employees</TH>
                <TH className="text-right">Completed</TH>
                <TH className="text-right">Pending</TH>
                <TH className="text-right">Overdue</TH>
                <TH className="min-w-40">Completion</TH>
              </TR>
            </THead>
            <TBody>
              {rows.map((a) => {
                const rate = rateOf(a.counts);
                return (
                  <TR key={a.id}>
                    <TD>
                      <Link href={`/coordinator/training/${a.id}`} className="font-medium text-brand hover:underline">
                        {a.title}
                      </Link>
                      <p className="mt-0.5 flex flex-wrap gap-2 text-xs text-muted">
                        {a.framework?.name ?? "Organization-specific"}
                        {a.assigned_on > today && <Badge tone="info">Starts {formatDate(a.assigned_on)}</Badge>}
                      </p>
                    </TD>
                    <TD className={a.due_on < today ? "font-medium text-amber-800" : undefined}>{formatDate(a.due_on)}</TD>
                    <TD className="text-right tabular-nums">{a.counts.total}</TD>
                    <TD className="text-right tabular-nums">{a.counts.completed}</TD>
                    <TD className="text-right tabular-nums">{pendingOf(a.counts)}</TD>
                    <TD className="text-right tabular-nums">{a.counts.overdue}</TD>
                    <TD>
                      <div className="flex items-center gap-2">
                        <ProgressBar value={rate ?? 0} label={`Completion of ${a.title}`} />
                        <span className="w-10 text-right text-xs tabular-nums text-muted">{rate == null ? "—" : `${rate}%`}</span>
                      </div>
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        ) : (
          <EmptyState title="No assigned training" description="Training appears here when your administrator assigns it to employees in your department." />
        )}
      </Card>
    </>
  );
}
