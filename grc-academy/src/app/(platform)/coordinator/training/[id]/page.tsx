import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { sendReminders } from "@/actions/assignments";
import { AssigneeTable, StatusFilter } from "@/components/assignments/assignee-table";
import { ConfirmActionButton } from "@/components/forms/confirm-action-button";
import { Alert, Card, CardHeader, PageHeader, StatCard } from "@/components/ui";
import { requireOrgRole } from "@/lib/auth/guards";
import { formatDate, stringParam } from "@/lib/format";
import { assignmentAssignees, assignmentModules } from "@/lib/queries/assignments";
import { createClient } from "@/lib/supabase/server";
import { completionRate, isTrainingStatus, todayUtc } from "@/lib/validation/assignments";
import { uuidSchema } from "@/lib/validation/organization";

export const metadata: Metadata = { title: "Training status" };

export default async function CoordinatorAssignmentPage({ params, searchParams }: PageProps<"/coordinator/training/[id]">) {
  const ctx = await requireOrgRole(["coordinator"]);
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const sp = await searchParams;
  const filter = isTrainingStatus(stringParam(sp.status)) ? stringParam(sp.status) : "";

  const supabase = await createClient();
  // RLS: only assignments that include employees of the caller's departments.
  const { data: a } = await supabase
    .from("training_assignments")
    .select("id, title, description, assigned_on, due_on, pass_percentage, status, framework:frameworks(name)")
    .eq("id", id)
    .eq("organization_id", ctx.organizationId)
    .eq("status", "active")
    .maybeSingle();
  if (!a) notFound();

  const [assignees, modules] = await Promise.all([assignmentAssignees(a.id), assignmentModules(a.id)]);
  const counts: Record<string, number> = {};
  for (const r of assignees) counts[r.effectiveStatus] = (counts[r.effectiveStatus] ?? 0) + 1;
  const active = assignees.filter((r) => r.memberStatus !== "inactive");
  const completed = active.filter((r) => r.effectiveStatus === "completed").length;
  const pending = active.filter((r) => r.status === "not_started" || r.status === "in_progress").length;
  const rate = completionRate(completed, active.length);
  const released = a.assigned_on <= todayUtc();
  const shown = filter ? assignees.filter((r) => r.effectiveStatus === filter) : assignees;

  return (
    <>
      <Link href="/coordinator/training" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" /> Training status
      </Link>
      <PageHeader
        title={a.title}
        description={`${a.framework?.name ?? "Organization-specific training"} · Due ${formatDate(a.due_on)} · Pass mark ${a.pass_percentage}%`}
        actions={
          released && pending > 0 ? (
            <ConfirmActionButton
              action={sendReminders}
              fields={{ id: a.id }}
              label="Remind department"
              variant="secondary"
              confirm={`Send a reminder to ${pending} ${pending === 1 ? "employee" : "employees"} in your department who have not completed this training?`}
            />
          ) : undefined
        }
      />
      {!released && (
        <Alert tone="info" className="mb-4">
          This assignment starts on {formatDate(a.assigned_on)}.
        </Alert>
      )}
      <section aria-label="Department statistics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Department employees" value={active.length} />
        <StatCard label="Completed" value={completed} hint={rate == null ? undefined : `${rate}% completion`} />
        <StatCard label="Pending" value={pending} />
        <StatCard label="Overdue" value={counts.overdue ?? 0} />
      </section>

      <Card className="mt-6">
        <CardHeader title="Employees" description="Only employees of the departments you coordinate are shown. Reminders are limited to one per person per day." />
        <StatusFilter basePath={`/coordinator/training/${a.id}`} current={filter as never} counts={counts} />
        <AssigneeTable assignmentId={a.id} rows={shown} canRemind={released} canRemove={false} filtered={Boolean(filter)} />
      </Card>

      <Card className="mt-6">
        <CardHeader title="Modules" />
        <ol className="divide-y divide-border">
          {modules.map((m, i) => (
            <li key={m.id} className="px-5 py-3 text-sm">
              <span className="mr-2 text-xs tabular-nums text-muted">{i + 1}.</span>
              <span className="font-medium text-ink">{m.title}</span>
              {m.minutes ? <span className="ml-2 text-xs text-muted">{m.minutes} min</span> : null}
            </li>
          ))}
        </ol>
      </Card>
    </>
  );
}
