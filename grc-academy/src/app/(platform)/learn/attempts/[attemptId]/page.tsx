import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AttemptPlayer } from "@/components/assessments/attempt-player";
import { Alert, PageHeader } from "@/components/ui";
import { getAttempt } from "@/lib/queries/assessments";
import { learnerOverview, requireLearner } from "@/lib/queries/learning";
import { uuidSchema } from "@/lib/validation/organization";

export const metadata: Metadata = { title: "Assessment" };

export default async function AttemptPage({ params }: PageProps<"/learn/attempts/[attemptId]">) {
  const { profile } = await requireLearner();
  const { attemptId } = await params;
  if (!uuidSchema.safeParse(attemptId).success) notFound();
  const attempt = await getAttempt(attemptId);
  if (!attempt) notFound();
  if (attempt.status !== "in_progress") redirect(`/learn/attempts/${attempt.id}/result`);
  const assignment = (await learnerOverview(profile.id)).find((a) => a.assignmentId === attempt.assignmentId);

  return (
    <>
      <Link href={`/learn/training/${attempt.assignmentId}`} className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" /> {assignment?.title ?? "Training"}
      </Link>
      <PageHeader
        title={`Assessment — attempt ${attempt.attemptNo}`}
        description={`${attempt.questions.length} questions · pass mark ${attempt.passPercentage}%${attempt.expiresAt ? "" : " · no time limit"}`}
      />
      {attempt.expiresAt && (
        <Alert tone="info" className="mb-4">
          This assessment is timed. When the time runs out, your saved answers are submitted automatically.
        </Alert>
      )}
      <AttemptPlayer attemptId={attempt.id} questions={attempt.questions} expiresAt={attempt.expiresAt} serverNow={attempt.serverNow} />
    </>
  );
}
