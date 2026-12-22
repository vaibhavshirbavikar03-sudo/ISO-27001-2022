import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { cancelAssignment, sendReminders } from "@/actions/assignments";
import { AddAssigneesForm } from "@/components/assignments/add-assignees-form";
import { AssigneeTable, StatusFilter } from "@/components/assignments/assignee-table";
import { AssignmentSettingsForm } from "@/components/assignments/settings-form";
import { ConfirmActionButton } from "@/components/forms/confirm-action-button";
import { Alert, Badge, Card, CardBody, CardHeader, PageHeader, StatCard } from "@/components/ui";
import { requireOrgRole } from "@/lib/auth/guards";
import { formatDate, formatDateTime, stringParam } from "@/lib/format";
import { assignableMembers } from "@/lib/queries/assignment-options";
import { assignmentAssignees, assignmentModules } from "@/lib/queries/assignments";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/organization";
import { ASSIGNMENT_TARGET_LABELS, completionRate, isTrainingStatus, todayUtc } from "@/lib/validation/assignments";

export const metadata: Metadata = { title: "Assignment" };

const HISTORY_LABELS: Record<string, string> = {
  "assignment.created": "Assignment created",
  "assignment.updated": "Settings changed",
  "assignment.assignees_added": "People added",
  "assignment.assignee_removed": "Person removed",
  "assignment.reminded": "Reminders sent",
  "assignment.cancelled": "Assignment cancelled",
};

function describeHistory(metadata: unknown): string {
  if (!metadata || typeof metadata !== "object") return "";
  const m = metadata as Record<string, unknown>;
  const parts: string[] = [];
  if (typeof m.assignees === "number") parts.push(`${m.assignees} assigned`);
  if (typeof m.added === "number") parts.push(`${m.added} added`);
  if (typeof m.sent === "number") parts.push(`${m.sent} sent`);
  if (typeof m.due_on === "string" && !("assignees" in m)) parts.push(`deadline ${formatDate(m.due_on)}`);
  if (typeof m.pass_percentage === "number" && !("assignees" in m)) parts.push(`pass mark ${m.pass_percentage}%`);
  if (typeof m.max_attempts === "number" && !("assignees" in m)) parts.push(`${m.max_attempts} attempts`);
  if (typeof m.time_limit_minutes === "number" && !("assignees" in m)) parts.push(`${m.time_limit_minutes}-minute limit`);
  if (m.time_limit_minutes === "none") parts.push("no time limit");
  if (typeof m.certificate_enabled === "boolean" && !("assignees" in m)) parts.push(m.certificate_enabled ? "certificate on" : "certificate off");
  if (m.role === "coordinator") parts.push("by coordinator");
  return parts.join(", ");
}

export default async function AssignmentPage({ params, searchParams }: PageProps<"/org/assignments/[id]">) {
  const ctx = await requireOrgRole(["org_admin"]);
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const sp = await searchParams;
  const filter = isTrainingStatus(stringParam(sp.status)) ? stringParam(sp.status) : "";

  const supabase = await createClient();
  const { data: a } = await supabase
    .from("training_assignments")
    .select("id, title, description, target_type, assigned_on, due_on, pass_percentage, max_attempts, time_limit_minutes, certificate_enabled, status, cancelled_at, created_at, framework:frameworks(name)")
    .eq("id", id)
    .eq("organization_id", ctx.organizationId)
    .maybeSingle();
  if (!a) notFound();

  const [assignees, modules, { data: targets }, { data: history }, members, { data: departments }] = await Promise.all([
    assignmentAssignees(a.id),
    assignmentModules(a.id),
    supabase.from("assignment_targets").select("department:departments(name)").eq("assignment_id", a.id).not("department_id", "is", null),
    supabase
      .from("audit_logs")
      .select("id, action, actor_email, created_at, metadata")
      .eq("organization_id", ctx.organizationId)
      .eq("entity_type", "training_assignment")
      .eq("entity_id", a.id)
      .order("created_at", { ascending: false })
      .limit(50),
    assignableMembers(ctx.organizationId),
    supabase.from("departments").select("id, name").eq("organization_id", ctx.organizationId).order("name"),
  ]);

  const counts: Record<string, number> = {};
  for (const r of assignees) counts[r.effectiveStatus] = (counts[r.effectiveStatus] ?? 0) + 1;
  const active = assignees.filter((r) => r.memberStatus !== "inactive");
  const completed = active.filter((r) => r.effectiveStatus === "completed").length;
  const rate = completionRate(completed, active.length);
  const pending = active.filter((r) => r.status === "not_started" || r.status === "in_progress").length;
  const shown = filter ? assignees.filter((r) => r.effectiveStatus === filter) : assignees;
  const assignedIds = new Set(assignees.map((r) => r.memberId));
  const isActive = a.status === "active";
  const released = a.assigned_on <= todayUtc();
  const targetDepartments = (targets ?? []).map((t) => t.department?.name).filter(Boolean);

  return (
    <>
      <Link href="/org/assignments" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" /> Assignments
      </Link>
      <PageHeader
        title={a.title}
        description={`${a.framework?.name ?? "Organization-specific training"} · ${ASSIGNMENT_TARGET_LABELS[a.target_type]}${targetDepartments.length ? `: ${targetDepartments.join(", ")}` : ""}`}
        actions={
          isActive ? (
            <>
              {released && pending > 0 && (
                <ConfirmActionButton
                  action={sendReminders}
                  fields={{ id: a.id }}
                  label="Remind all pending"
                  variant="secondary"
                  confirm={`Send a reminder to ${pending} ${pending === 1 ? "person" : "people"} who have not completed this training?`}
                />
              )}
              <ConfirmActionButton
                action={cancelAssignment}
                fields={{ id: a.id }}
                label="Cancel assignment"
                variant="danger"
                confirm="Cancel this assignment? Assignees will be notified and it can no longer be changed."
              />
            </>
          ) : (
            <Badge tone="neutral">Cancelled {formatDate(a.cancelled_at)}</Badge>
          )
        }
      />

      {stringParam(sp.created) && (
        <Alert tone="success" className="mb-4">
          Training assigned to {assignees.length} {assignees.length === 1 ? "person" : "people"}.
          {released ? " They have been notified." : ` They will be notified on ${formatDate(a.assigned_on)}.`}
        </Alert>
      )}
      {isActive && !released && (
        <Alert tone="info" className="mb-4">
          This assignment starts on {formatDate(a.assigned_on)}. Employees do not see it until then.
        </Alert>
      )}

      <section aria-label="Assignment statistics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Assigned" value={active.length} />
        <StatCard label="Completed" value={completed} />
        <StatCard label="Pending" value={pending} hint={`${counts.in_progress ?? 0} in progress`} />
        <StatCard label="Overdue" value={counts.overdue ?? 0} hint={`Due ${formatDate(a.due_on)}`} />
        <StatCard label="Completion" value={rate == null ? null : `${rate}%`} hint={`${counts.failed ?? 0} failed assessment`} />
      </section>

      <Card className="mt-6 min-w-0">
        <CardHeader
          title="Assignees"
          description="Overdue is shown automatically after the deadline for anyone who has not completed."
          action={
            <Link href={`/org/results?assignment=${a.id}`} className="text-sm font-medium text-brand hover:underline">
              Assessment results
            </Link>
          }
        />
        <StatusFilter basePath={`/org/assignments/${a.id}`} current={filter as never} counts={counts} />
        <AssigneeTable assignmentId={a.id} rows={shown} canRemind={isActive && released} canRemove={isActive} filtered={Boolean(filter)} />
      </Card>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
        <div className="contents">
          <Card>
            <CardHeader title="Modules" description={`${modules.length} in this assignment`} />
            <ol className="divide-y divide-border">
              {modules.map((m, i) => (
                <li key={m.id} className="flex items-start gap-3 px-5 py-3 text-sm">
                  <span className="mt-0.5 w-5 text-right text-xs tabular-nums text-muted">{i + 1}.</span>
                  <span className="min-w-0 flex-1">
                    <Link href={`/org/content/${m.id}/preview?assignment=${a.id}`} className="font-medium text-ink hover:text-brand hover:underline">
                      {m.title}
                    </Link>
                    <span className="mt-0.5 flex gap-2 text-xs text-muted">
                      {m.custom && <span>Organization-specific</span>}
                      {m.minutes ? <span>{m.minutes} min</span> : null}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          </Card>

          <Card>
            <CardHeader title="Settings" description={`Assigned on ${formatDate(a.assigned_on)}`} />
            <CardBody>
              {isActive ? (
                <AssignmentSettingsForm
                  settings={{
                    id: a.id,
                    title: a.title,
                    description: a.description,
                    dueOn: a.due_on,
                    passPercentage: a.pass_percentage,
                    maxAttempts: a.max_attempts,
                    timeLimitMinutes: a.time_limit_minutes,
                    certificateEnabled: a.certificate_enabled,
                  }}
                />
              ) : (
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <dt className="text-muted">Deadline</dt>
                  <dd>{formatDate(a.due_on)}</dd>
                  <dt className="text-muted">Passing %</dt>
                  <dd>{a.pass_percentage}%</dd>
                  <dt className="text-muted">Attempts</dt>
                  <dd>{a.max_attempts}</dd>
                  <dt className="text-muted">Time limit</dt>
                  <dd>{a.time_limit_minutes ? `${a.time_limit_minutes} min` : "None"}</dd>
                  <dt className="text-muted">Certificate</dt>
                  <dd>{a.certificate_enabled ? "Yes" : "No"}</dd>
                </dl>
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      {isActive && (
        <Card className="mt-6">
          <CardHeader title="Add people" description="Add departments or individual employees. New people are notified when the assignment has started." />
          <CardBody>
            <AddAssigneesForm assignmentId={a.id} departments={departments ?? []} members={members.filter((m) => !assignedIds.has(m.id))} />
          </CardBody>
        </Card>
      )}

      <Card className="mt-6">
        <CardHeader title="History" description="Assignment changes and reminders, from the audit log." />
        {history?.length ? (
          <ol className="divide-y divide-border">
            {history.map((h) => (
              <li key={h.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 py-3 text-sm">
                <span className="min-w-0">
                  <span className="font-medium text-ink">{HISTORY_LABELS[h.action] ?? h.action}</span>
                  {describeHistory(h.metadata) && <span className="text-muted"> · {describeHistory(h.metadata)}</span>}
                  <span className="block text-xs text-muted">{h.actor_email ?? "System"}</span>
                </span>
                <time className="text-xs text-muted" dateTime={h.created_at}>
                  {formatDateTime(h.created_at)}
                </time>
              </li>
            ))}
          </ol>
        ) : (
          <p className="px-5 pb-5 text-sm text-muted">No recorded changes.</p>
        )}
      </Card>
    </>
  );
}
