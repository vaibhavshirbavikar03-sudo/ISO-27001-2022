import Link from "next/link";
import { removeAssignee, sendReminders } from "@/actions/assignments";
import { ConfirmActionButton } from "@/components/forms/confirm-action-button";
import { EmptyState, Table, TBody, TD, TH, THead, TR, TrainingStatusBadge } from "@/components/ui";
import { formatDate, formatDateTime } from "@/lib/format";
import { formatScore } from "@/lib/validation/questions";
import { isTrainingStatus, TRAINING_STATUSES, TRAINING_STATUS_LABELS, type TrainingStatus } from "@/lib/validation/assignments";

export interface AssigneeRow {
  id: string;
  memberId: string;
  status: string;
  effectiveStatus: string;
  startedAt: string | null;
  completedAt: string | null;
  lastRemindedAt: string | null;
  name: string;
  email: string;
  memberStatus: string;
  department: string | null;
  attempts?: number;
  bestScore?: number | null;
}

/** Status filter links (server-rendered; no client state). */
export function StatusFilter({ basePath, current, counts }: { basePath: string; current: TrainingStatus | ""; counts: Record<string, number> }) {
  const link = (status: TrainingStatus | "", label: string, n: number) => (
    <Link
      key={status || "all"}
      href={status ? `${basePath}?status=${status}` : basePath}
      aria-current={current === status ? "page" : undefined}
      className={`rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset ${current === status ? "bg-navy-800 text-white ring-navy-800" : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"}`}
    >
      {label} <span className="tabular-nums">({n})</span>
    </Link>
  );
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return (
    <nav aria-label="Filter by status" className="flex flex-wrap gap-2 px-5 pb-4">
      {link("", "All", total)}
      {TRAINING_STATUSES.map((s) => link(s, TRAINING_STATUS_LABELS[s], counts[s] ?? 0))}
    </nav>
  );
}

export function AssigneeTable({
  assignmentId,
  rows,
  canRemind,
  canRemove,
  filtered,
}: {
  assignmentId: string;
  rows: AssigneeRow[];
  canRemind: boolean;
  canRemove: boolean;
  filtered: boolean;
}) {
  if (!rows.length) {
    return <EmptyState title={filtered ? "No one with this status" : "No one assigned"} description={filtered ? "Choose another status filter." : undefined} />;
  }
  return (
    <Table caption="Assignees and training status">
      <THead>
        <TR>
          <TH>Employee</TH>
          <TH>Department</TH>
          <TH>Status</TH>
          <TH>Best score</TH>
          <TH>Started</TH>
          <TH>Completed</TH>
          <TH>Last reminder</TH>
          {(canRemind || canRemove) && (
            <TH className="text-right">
              <span className="sr-only">Actions</span>
            </TH>
          )}
        </TR>
      </THead>
      <TBody>
        {rows.map((r) => {
          const pending = r.status === "not_started" || r.status === "in_progress";
          return (
            <TR key={r.id}>
              <TD>
                <p className="font-medium text-ink">{r.name}</p>
                <p className="text-xs text-muted">
                  {r.email}
                  {r.memberStatus === "inactive" ? " · deactivated" : r.memberStatus === "invited" ? " · invited" : ""}
                </p>
              </TD>
              <TD>{r.department ?? <span className="text-muted">Unassigned</span>}</TD>
              <TD>
                <TrainingStatusBadge status={isTrainingStatus(r.effectiveStatus) ? r.effectiveStatus : "not_started"} />
              </TD>
              <TD className="tabular-nums">
                {r.attempts ? (
                  <>
                    {formatScore(r.bestScore)}
                    <span className="block text-xs text-muted">
                      {r.attempts} attempt{r.attempts === 1 ? "" : "s"}
                    </span>
                  </>
                ) : (
                  "—"
                )}
              </TD>
              <TD>{formatDate(r.startedAt)}</TD>
              <TD>{formatDate(r.completedAt)}</TD>
              <TD className="text-xs">{r.lastRemindedAt ? formatDateTime(r.lastRemindedAt) : "—"}</TD>
              {(canRemind || canRemove) && (
                <TD className="text-right">
                  <div className="flex flex-wrap justify-end gap-2">
                    {canRemind && pending && r.memberStatus !== "inactive" && (
                      <ConfirmActionButton action={sendReminders} fields={{ id: assignmentId, memberId: r.memberId }} label="Remind" variant="ghost" />
                    )}
                    {canRemove && r.status === "not_started" && (
                      <ConfirmActionButton
                        action={removeAssignee}
                        fields={{ userAssignmentId: r.id }}
                        label="Remove"
                        variant="ghost"
                        confirm={`Remove ${r.name} from this assignment?`}
                      />
                    )}
                  </div>
                </TD>
              )}
            </TR>
          );
        })}
      </TBody>
    </Table>
  );
}
