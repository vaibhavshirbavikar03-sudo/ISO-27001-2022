import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2, Lock } from "lucide-react";
import { Alert, Badge, buttonClasses, Card, CardBody, CardHeader, PageHeader, ProgressBar, TrainingStatusBadge } from "@/components/ui";
import { AssessmentPanel } from "@/components/assessments/assessment-panel";
import { formatDate } from "@/lib/format";
import { myAssessments } from "@/lib/queries/assessments";
import { learnerOverview, requireLearner } from "@/lib/queries/learning";
import { uuidSchema } from "@/lib/validation/organization";

export const metadata: Metadata = { title: "Training" };

export default async function LearnerAssignmentPage({ params }: PageProps<"/learn/training/[id]">) {
  const { profile } = await requireLearner();
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const [all, assessments] = await Promise.all([learnerOverview(profile.id), myAssessments()]);
  const a = all.find((x) => x.assignmentId === id);
  if (!a) notFound();
  const assessment = assessments.get(a.assignmentId);
  const hasAssessment = !!assessment?.hasAssessment;
  const active = a.assignmentStatus === "active";

  return (
    <>
      <Link href="/learn/training" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" /> My training
      </Link>
      <PageHeader
        title={a.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {active ? <TrainingStatusBadge status={a.status} /> : <Badge>Cancelled</Badge>}
            <span>Assigned {formatDate(a.assignedOn)}</span>
            <span aria-hidden>·</span>
            <span>Due {formatDate(a.dueOn)}</span>
          </span>
        }
      />
      {!active && <Alert tone="info" className="mb-4">This training was cancelled by your organization. You no longer need to complete it.</Alert>}
      {a.status === "overdue" && <Alert tone="warning" className="mb-4">This training is past its deadline. Please complete it as soon as possible.</Alert>}
      {a.status === "completed" && (
        <Alert tone="success" className="mb-4">
          You completed this training on {formatDate(a.completedAt)}.
        </Alert>
      )}

      <Card className="mb-6">
        <CardBody className="space-y-3">
          {a.description && <p className="whitespace-pre-line text-slate-700">{a.description}</p>}
          <div className="flex items-center gap-3">
            <ProgressBar value={a.percent} label="Overall progress" />
            <span className="w-10 text-right text-sm tabular-nums text-muted">{a.percent}%</span>
          </div>
          <p className="text-xs text-muted">
            Complete every lesson{a.modules.some((m) => m.progress.isPolicy) ? " and acknowledge each policy" : ""}
            {hasAssessment ? `, then pass the final assessment (pass mark ${a.passPercentage}%),` : ""} to finish this training.
          </p>
        </CardBody>
      </Card>

      <ol className="space-y-4">
        {a.modules.map((m, i) => {
          const p = m.progress;
          const href = `/learn/modules/${m.id}`;
          const action = p.done ? "Review" : p.completedLessons || p.lessons.some((l) => l.started) ? "Continue" : "Start";
          const target = p.nextLessonId && !p.done ? `${href}/lessons/${p.nextLessonId}` : href;
          return (
            <li key={m.id}>
              <Card className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted">Module {i + 1}</p>
                    {active ? (
                      <Link href={href} className="text-base font-semibold text-ink hover:text-brand hover:underline">
                        {m.title}
                      </Link>
                    ) : (
                      <p className="text-base font-semibold text-ink">{m.title}</p>
                    )}
                    <p className="mt-1 flex flex-wrap gap-2 text-xs text-muted">
                      {m.type === "policy" && <Badge>Policy</Badge>}
                      {m.frameworkName && <span>{m.frameworkName}</span>}
                      <span>
                        {p.completedLessons}/{p.lessons.length} lessons
                      </span>
                      {m.minutes ? <span>About {m.minutes} min</span> : null}
                    </p>
                  </div>
                  {p.done ? (
                    <span className="flex items-center gap-1.5 text-sm font-medium text-emerald-700">
                      <CheckCircle2 aria-hidden className="size-4" /> Done
                    </span>
                  ) : !active ? (
                    <span className="flex items-center gap-1.5 text-sm text-muted">
                      <Lock aria-hidden className="size-4" /> Closed
                    </span>
                  ) : (
                    <Link href={target} className={buttonClasses("primary", "sm")}>
                      {action}
                    </Link>
                  )}
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <ProgressBar value={p.percent} label={`Progress in ${m.title}`} />
                  <span className="w-10 text-right text-xs tabular-nums text-muted">{p.percent}%</span>
                </div>
              </Card>
            </li>
          );
        })}
      </ol>

      {assessment && hasAssessment && (
        <Card className="mt-6">
          <CardHeader title="Final assessment" description="Covers every module in this training." />
          <CardBody>
            <AssessmentPanel assignment={a} assessment={assessment} />
          </CardBody>
        </Card>
      )}
    </>
  );
}
