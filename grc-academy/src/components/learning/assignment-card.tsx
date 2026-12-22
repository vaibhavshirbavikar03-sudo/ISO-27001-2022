import Link from "next/link";
import { CalendarClock } from "lucide-react";
import { Badge, Card, ProgressBar, TrainingStatusBadge } from "@/components/ui";
import { formatDate } from "@/lib/format";
import type { LearnerAssignment } from "@/lib/queries/learning";

/** Summary card of one assignment for the learner. */
export function AssignmentCard({ a }: { a: LearnerAssignment }) {
  const cancelled = a.assignmentStatus !== "active";
  // Every lesson done but not completed: only the final assessment is left.
  const assessmentDue = !cancelled && a.status !== "completed" && a.modules.length > 0 && a.modules.every((m) => m.progress.done);
  return (
    <Card className="flex min-w-0 flex-col p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <Link href={`/learn/training/${a.assignmentId}`} className="min-w-0 text-base font-semibold text-ink hover:text-brand hover:underline">
          {a.title}
        </Link>
        {cancelled ? <Badge>Cancelled</Badge> : <TrainingStatusBadge status={a.status} />}
      </div>
      <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
        <CalendarClock aria-hidden className="size-4" />
        {a.status === "completed" ? `Completed ${formatDate(a.completedAt)}` : `Due ${formatDate(a.dueOn)}`}
        <span aria-hidden>·</span>
        {a.modules.length} {a.modules.length === 1 ? "module" : "modules"}
      </p>
      <div className="mt-4 flex items-center gap-3">
        <ProgressBar value={a.percent} label={`Progress in ${a.title}`} />
        <span className="w-10 text-right text-xs tabular-nums text-muted">{a.percent}%</span>
      </div>
      {assessmentDue && (
        <Link href={`/learn/training/${a.assignmentId}`} className="mt-3 text-sm font-medium text-brand hover:underline">
          Lessons complete — take the final assessment
        </Link>
      )}
    </Card>
  );
}
