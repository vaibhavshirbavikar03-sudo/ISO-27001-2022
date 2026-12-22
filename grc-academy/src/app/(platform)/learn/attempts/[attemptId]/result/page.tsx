import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Check, X } from "lucide-react";
import { StartAssessmentForm } from "@/components/assessments/start-assessment-form";
import { Alert, Badge, Card, CardBody, PageHeader, StatCard } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { getAttempt, getAttemptResult, myAssessments } from "@/lib/queries/assessments";
import { learnerOverview, requireLearner } from "@/lib/queries/learning";
import { uuidSchema } from "@/lib/validation/organization";
import { formatScore, QUESTION_TYPE_LABELS } from "@/lib/validation/questions";

export const metadata: Metadata = { title: "Assessment result" };

export default async function AttemptResultPage({ params }: PageProps<"/learn/attempts/[attemptId]/result">) {
  const { profile } = await requireLearner();
  const { attemptId } = await params;
  if (!uuidSchema.safeParse(attemptId).success) notFound();
  const r = await getAttemptResult(attemptId);
  if (!r) {
    // Still in progress (or not the caller's): the attempt page decides.
    if (await getAttempt(attemptId)) redirect(`/learn/attempts/${attemptId}`);
    notFound();
  }
  const [overview, assessments] = await Promise.all([learnerOverview(profile.id), myAssessments()]);
  const assignment = overview.find((a) => a.assignmentId === r.assignmentId);
  const state = assessments.get(r.assignmentId);
  const canRetake =
    !!state && !state.passed && !state.openAttemptId && state.attemptsUsed < state.maxAttempts && assignment?.assignmentStatus === "active";
  const left = state ? state.maxAttempts - state.attemptsUsed : 0;

  return (
    <>
      <Link href={`/learn/training/${r.assignmentId}`} className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" /> {assignment?.title ?? "Training"}
      </Link>
      <PageHeader
        title={`Assessment result — attempt ${r.attemptNo}`}
        description={`${r.status === "expired" ? "Time ran out" : "Submitted"} ${formatDateTime(r.submittedAt)} · attempt ${r.attemptNo} of ${r.maxAttempts}`}
      />

      {r.passed ? (
        <Alert tone="success" className="mb-4" title="Passed">
          You scored {formatScore(r.scorePercent)} against a pass mark of {r.passPercentage}%.
        </Alert>
      ) : (
        <Alert tone="danger" className="mb-4" title="Not passed">
          You scored {formatScore(r.scorePercent)}; the pass mark is {r.passPercentage}%.{" "}
          {canRetake
            ? `You have ${left} attempt${left === 1 ? "" : "s"} left. Review the lessons and try again.`
            : state?.passed
              ? "You passed in another attempt."
              : "You have no attempts left. Contact your training administrator if you need another attempt."}
        </Alert>
      )}

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard label="Total questions" value={r.totalQuestions} />
        <StatCard label="Correct answers" value={r.correctCount} />
        <StatCard label="Incorrect answers" value={r.totalQuestions - r.correctCount} />
        <StatCard label="Score" value={formatScore(r.scorePercent)} />
        <StatCard label="Result" value={r.passed ? "Pass" : "Fail"} />
      </div>

      {canRetake && (
        <Card className="mb-6">
          <CardBody>
            <StartAssessmentForm assignmentId={r.assignmentId} label="Retake assessment" />
          </CardBody>
        </Card>
      )}

      <h2 className="mb-2 text-lg font-semibold text-ink">Your answers</h2>
      {!r.answersRevealed && (
        <p className="mb-4 text-sm text-muted">
          Correct answers and explanations are shown once you pass or have used all your attempts. You can see which questions you got right.
        </p>
      )}
      <ol className="space-y-4">
        {r.questions.map((q, i) => (
          <li key={q.id}>
            <Card className="p-5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                <span className="font-medium uppercase tracking-wide">Question {i + 1}</span>
                <Badge>{QUESTION_TYPE_LABELS[q.type]}</Badge>
                {q.is_correct ? (
                  <Badge tone="success">Correct</Badge>
                ) : (
                  <Badge tone="danger">Incorrect</Badge>
                )}
              </div>
              {q.scenario && <p className="mt-3 whitespace-pre-line rounded-md bg-slate-50 p-3 text-sm text-slate-700">{q.scenario}</p>}
              <p className="mt-3 whitespace-pre-line font-medium text-ink">{q.prompt}</p>
              <ul className="mt-3 space-y-1.5 text-sm">
                {q.options.map((o) => (
                  <li
                    key={o.id}
                    className={`flex items-start gap-2 rounded-md border px-3 py-2 ${
                      o.correct ? "border-emerald-300 bg-emerald-50" : o.selected ? "border-slate-300 bg-slate-50" : "border-border"
                    }`}
                  >
                    <span className="mt-0.5 w-4 shrink-0" aria-hidden>
                      {o.correct ? <Check className="size-4 text-emerald-700" /> : o.selected && r.answersRevealed ? <X className="size-4 text-red-700" /> : null}
                    </span>
                    <span className="text-ink">
                      {o.text}
                      {o.selected && <span className="ml-2 text-xs text-muted">(your answer)</span>}
                      {o.correct && <span className="sr-only"> (correct answer)</span>}
                    </span>
                  </li>
                ))}
              </ul>
              {q.explanation && <p className="mt-3 text-sm text-slate-700">{q.explanation}</p>}
            </Card>
          </li>
        ))}
      </ol>
    </>
  );
}
