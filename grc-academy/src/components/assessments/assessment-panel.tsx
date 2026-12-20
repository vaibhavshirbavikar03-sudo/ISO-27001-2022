import Link from "next/link";
import { buttonClasses } from "@/components/ui";
import type { LearnerAssessment } from "@/lib/queries/assessments";
import type { LearnerAssignment } from "@/lib/queries/learning";
import { assessmentAvailability, formatScore } from "@/lib/validation/questions";
import { StartAssessmentForm } from "./start-assessment-form";

/** Facts and the next step for an assignment's final assessment. */
export function AssessmentPanel({ assignment, assessment }: { assignment: LearnerAssignment; assessment: LearnerAssessment }) {
  const lessonsDone = assignment.modules.every((m) => m.progress.done);
  const state = assessmentAvailability({
    hasAssessment: assessment.hasAssessment,
    lessonsDone,
    passed: assessment.passed,
    attemptsUsed: assessment.attemptsUsed,
    maxAttempts: assessment.maxAttempts,
    openAttemptId: assessment.openAttemptId,
    active: assignment.assignmentStatus === "active",
  });
  if (state === "none") return null;
  const left = assessment.maxAttempts - assessment.attemptsUsed;

  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Fact label="Questions" value={String(assessment.questionCount)} />
        <Fact label="Pass mark" value={`${assessment.passPercentage}%`} />
        <Fact label="Time limit" value={assessment.timeLimitMinutes ? `${assessment.timeLimitMinutes} min` : "None"} />
        <Fact label="Attempts used" value={`${assessment.attemptsUsed} of ${assessment.maxAttempts}`} />
      </dl>
      {assessment.bestScore !== null && (
        <p className="text-sm text-muted">
          Best score: <span className="font-medium text-ink">{formatScore(assessment.bestScore)}</span>
        </p>
      )}
      {state === "passed" && <p className="text-sm font-medium text-emerald-700">You passed this assessment.</p>}
      {state === "closed" && <p className="text-sm text-muted">This training is closed.</p>}
      {state === "locked" && <p className="text-sm text-muted">Complete every lesson{assignment.modules.some((m) => m.progress.isPolicy) ? " and policy acknowledgement" : ""} to unlock the assessment.</p>}
      {state === "exhausted" && (
        <p className="text-sm text-red-700">You have used all your attempts. Contact your training administrator if you need another attempt.</p>
      )}
      {state === "resume" && (
        <Link href={`/learn/attempts/${assessment.openAttemptId}`} className={buttonClasses("primary", "sm")}>
          Resume assessment
        </Link>
      )}
      {(state === "start" || state === "retake") && (
        <>
          <p className="text-sm text-muted">
            {state === "retake" ? `${left} attempt${left === 1 ? "" : "s"} left. ` : ""}Questions and answer options are shuffled for each attempt
            {assessment.timeLimitMinutes ? "; the timer starts when you begin" : ""}.
          </p>
          <StartAssessmentForm assignmentId={assignment.assignmentId} label={state === "retake" ? "Retake assessment" : "Take assessment"} />
        </>
      )}
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="font-medium tabular-nums text-ink">{value}</dd>
    </div>
  );
}
