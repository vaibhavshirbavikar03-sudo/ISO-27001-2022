import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Alert, Badge, buttonClasses, Card, EmptyState, PageHeader, ProgressBar, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { requireOrgRole } from "@/lib/auth/guards";
import { formatDate, stringParam } from "@/lib/format";
import { assignmentsWithCounts, pendingOf, rateOf } from "@/lib/queries/assignments";
import { ASSIGNMENT_TARGET_LABELS, todayUtc } from "@/lib/validation/assignments";

export const metadata: Metadata = { title: "Assignments" };

export default async function AssignmentsPage({ searchParams }: PageProps<"/org/assignments">) {
  const ctx = await requireOrgRole(["org_admin"]);
  const sp = await searchParams;
  const view = stringParam(sp.view) === "all" ? "all" : "active";
  const rows = await assignmentsWithCounts(ctx.organizationId, { includeCancelled: view === "all" });
  const today = todayUtc();

  return (
    <>
      <PageHeader
        title="Assignments"
        description="Assign training to everyone, departments or individuals, with deadlines and passing criteria."
        actions={
          <Link href="/org/assignments/new" className={buttonClasses("primary")}>
            <Plus aria-hidden className="size-4" /> New assignment
          </Link>
        }
      />
      {stringParam(sp.cancelled) && <Alert tone="success" className="mb-4">Assignment cancelled.</Alert>}

      <nav aria-label="Assignment filter" className="mb-4 flex gap-2 text-sm">
        <Link href="/org/assignments" aria-current={view === "active" ? "page" : undefined} className={buttonClasses(view === "active" ? "secondary" : "ghost", "sm")}>
          Active
        </Link>
        <Link href="/org/assignments?view=all" aria-current={view === "all" ? "page" : undefined} className={buttonClasses(view === "all" ? "secondary" : "ghost", "sm")}>
          Include cancelled
        </Link>
      </nav>

      <Card>
        {rows.length ? (
          <Table caption="Training assignments">
            <THead>
              <TR>
                <TH>Assignment</TH>
                <TH>Assigned to</TH>
                <TH>Deadline</TH>
                <TH className="text-right">Assignees</TH>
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
                      <Link href={`/org/assignments/${a.id}`} className="font-medium text-brand hover:underline">
                        {a.title}
                      </Link>
                      <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                        {a.framework?.name ?? "Organization-specific"}
                        {a.status === "cancelled" && <Badge tone="neutral">Cancelled</Badge>}
                        {a.status === "active" && a.assigned_on > today && <Badge tone="info">Starts {formatDate(a.assigned_on)}</Badge>}
                      </p>
                    </TD>
                    <TD>{ASSIGNMENT_TARGET_LABELS[a.target_type]}</TD>
                    <TD className={a.status === "active" && a.due_on < today ? "font-medium text-amber-800" : undefined}>{formatDate(a.due_on)}</TD>
                    <TD className="text-right tabular-nums">{a.counts.total}</TD>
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
          <EmptyState
            title="No assignments yet"
            description="Select frameworks, make sure the modules you need are published, then assign them to your employees."
            action={<Link href="/org/assignments/new" className={buttonClasses("primary")}>New assignment</Link>}
          />
        )}
      </Card>
    </>
  );
}
