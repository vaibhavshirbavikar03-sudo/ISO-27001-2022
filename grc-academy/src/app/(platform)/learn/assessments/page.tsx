import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card, CardHeader, EmptyState, PageHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { myAssessments, myAttempts } from "@/lib/queries/assessments";
import { learnerOverview, requireLearner } from "@/lib/queries/learning";
import { assessmentAvailability, formatScore } from "@/lib/validation/questions";

export const metadata: Metadata = { title: "Assessments" };

const AVAILABILITY_LABEL = {
  locked: "Finish the lessons first",
  resume: "In progress",
  start: "Ready to take",
  retake: "Retake available",
  passed: "Passed",
  exhausted: "No attempts left",
  closed: "Closed",
} as const;

export default async function AssessmentsPage() {
  const { profile } = await requireLearner();
  const [overview, assessments, attempts] = await Promise.all([learnerOverview(profile.id), myAssessments(), myAttempts(profile.id)]);
  const rows = overview
    .map((a) => ({ a, s: assessments.get(a.assignmentId) }))
    .filter((r) => r.s?.hasAssessment || (r.s?.attemptsUsed ?? 0) > 0);

  return (
    <>
      <PageHeader title="Assessments" description="Your final assessments, scores and attempt history." />
      <Card className="mb-6">
        <CardHeader title="Your assessments" />
        {rows.length ? (
          <Table caption="Your assessments">
            <THead>
              <TR>
                <TH>Training</TH>
                <TH>Attempts</TH>
                <TH>Best score</TH>
                <TH>Pass mark</TH>
                <TH>Status</TH>
              </TR>
            </THead>
            <TBody>
              {rows.map(({ a, s }) => {
                const state = assessmentAvailability({
                  hasAssessment: true,
                  lessonsDone: a.modules.every((m) => m.progress.done),
                  passed: s!.passed,
                  attemptsUsed: s!.attemptsUsed,
                  maxAttempts: s!.maxAttempts,
                  openAttemptId: s!.openAttemptId,
                  active: a.assignmentStatus === "active",
                });
                return (
                  <TR key={a.id}>
                    <TD>
                      <Link href={`/learn/training/${a.assignmentId}`} className="font-medium text-brand hover:underline">
                        {a.title}
                      </Link>
                    </TD>
                    <TD className="tabular-nums">
                      {s!.attemptsUsed} of {s!.maxAttempts}
                    </TD>
                    <TD className="tabular-nums">{s!.bestScore === null ? "—" : formatScore(s!.bestScore)}</TD>
                    <TD className="tabular-nums">{s!.passPercentage}%</TD>
                    <TD>
                      <Badge tone={state === "passed" ? "success" : state === "exhausted" ? "danger" : state === "locked" || state === "closed" ? "neutral" : "info"}>
                        {state === "none" ? "—" : AVAILABILITY_LABEL[state]}
                      </Badge>
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        ) : (
          <EmptyState title="No assessments yet" description="Assessments appear here when training assigned to you includes one." />
        )}
      </Card>

      <Card>
        <CardHeader title="Attempt history" />
        {attempts.length ? (
          <Table caption="Attempt history">
            <THead>
              <TR>
                <TH>Training</TH>
                <TH>Attempt</TH>
                <TH>Submitted</TH>
                <TH>Correct</TH>
                <TH>Score</TH>
                <TH>Result</TH>
              </TR>
            </THead>
            <TBody>
              {attempts.map((t) => (
                <TR key={t.id}>
                  <TD>{t.assignmentTitle}</TD>
                  <TD className="tabular-nums">#{t.attemptNo}</TD>
                  <TD>{t.status === "in_progress" ? "—" : formatDateTime(t.submittedAt)}</TD>
                  <TD className="tabular-nums">{t.status === "in_progress" || t.correctCount === null ? "—" : `${t.correctCount} of ${t.totalQuestions}`}</TD>
                  <TD className="tabular-nums">{formatScore(t.scorePercent)}</TD>
                  <TD>
                    {t.status === "in_progress" ? (
                      <Link href={`/learn/attempts/${t.id}`} className="text-brand hover:underline">
                        Resume
                      </Link>
                    ) : (
                      <Link href={`/learn/attempts/${t.id}/result`} className="inline-flex items-center gap-2 hover:underline">
                        <Badge tone={t.passed ? "success" : "danger"}>{t.passed ? "Pass" : "Fail"}</Badge>
                        <span className="text-sm text-brand">View</span>
                      </Link>
                    )}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        ) : (
          <EmptyState title="No attempts yet" description="Your submitted assessments will be listed here." />
        )}
      </Card>
    </>
  );
}
