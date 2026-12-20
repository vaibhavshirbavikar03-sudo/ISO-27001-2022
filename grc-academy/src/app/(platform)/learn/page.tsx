import type { Metadata } from "next";
import Link from "next/link";
import { Award, BookOpen, CircleCheck } from "lucide-react";
import { AssignmentCard } from "@/components/learning/assignment-card";
import { buttonClasses, Card, CardBody, CardHeader, EmptyState, PageHeader, ProgressBar } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { myCertificates } from "@/lib/queries/certificates";
import { learnerOverview, pendingAssignments, requireLearner } from "@/lib/queries/learning";
import { completionRate } from "@/lib/validation/assignments";

export const metadata: Metadata = { title: "My dashboard" };

export default async function EmployeeDashboard() {
  const { profile, membership } = await requireLearner();
  const firstName = profile.fullName.split(/\s+/)[0] || "there";
  const [overview, certificates] = await Promise.all([learnerOverview(profile.id), myCertificates(profile.id)]);
  const all = overview.filter((a) => a.assignmentStatus === "active");
  const pending = pendingAssignments(all);
  const done = all.filter((a) => a.status === "completed");
  const rate = completionRate(done.length, all.length);

  // The next lesson to take: first incomplete module of the most urgent assignment.
  const next = pending
    .flatMap((a) => a.modules.filter((m) => !m.progress.done).map((m) => ({ a, m })))
    .find(({ m }) => m.progress.nextLessonId || m.progress.isPolicy);
  const nextHref = next
    ? next.m.progress.nextLessonId
      ? `/learn/modules/${next.m.id}/lessons/${next.m.progress.nextLessonId}`
      : `/learn/modules/${next.m.id}`
    : null;

  return (
    <>
      <PageHeader title={`Welcome, ${firstName}`} description={`Your awareness training at ${membership.organization.name}.`} />

      <Card>
        <CardBody className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink">Overall training progress</p>
            <p className="mt-0.5 text-sm text-muted">
              {!all.length
                ? "No training has been assigned to you yet."
                : next
                  ? `Up next: ${next.m.title} (due ${formatDate(next.a.dueOn)})`
                  : "You're up to date."}
            </p>
            {nextHref && (
              <Link href={nextHref} className={`${buttonClasses("primary", "sm")} mt-3`}>
                Continue learning
              </Link>
            )}
          </div>
          <div className="w-full sm:w-64">
            <ProgressBar value={rate ?? 0} label="Overall training progress" />
            <p className="mt-1.5 text-right text-xs text-muted">
              {done.length} of {all.length} completed
            </p>
          </div>
        </CardBody>
      </Card>

      <section aria-labelledby="pending-heading" className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="pending-heading" className="text-sm font-semibold uppercase tracking-wide text-muted">
            Pending training
          </h2>
          <Link href="/learn/training" className="text-sm font-medium text-brand hover:underline">
            All training
          </Link>
        </div>
        {pending.length ? (
          <div className="grid gap-4 md:grid-cols-2">
            {pending.slice(0, 4).map((a) => (
              <AssignmentCard key={a.id} a={a} />
            ))}
          </div>
        ) : (
          <Card>
            <EmptyState icon={<BookOpen aria-hidden className="size-6" />} title="Nothing pending" description="Training assigned by your organization will appear here with its due date." />
          </Card>
        )}
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader title="Completed training" action={<Link href="/learn/history" className="text-sm font-medium text-brand hover:underline">History</Link>} />
          {done.length ? (
            <ul className="divide-y divide-border">
              {done.slice(0, 5).map((a) => (
                <li key={a.id} className="flex justify-between gap-3 px-5 py-3 text-sm">
                  <span className="font-medium text-ink">{a.title}</span>
                  <span className="shrink-0 text-muted">{formatDate(a.completedAt)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={<CircleCheck aria-hidden className="size-6" />} title="No completed training yet" description="Completed training is listed here." />
          )}
        </Card>
        <Card className="min-w-0">
          <CardHeader
            title="My certificates"
            action={certificates.length ? <Link href="/learn/certificates" className="text-sm font-medium text-brand hover:underline">All certificates</Link> : undefined}
          />
          {certificates.length ? (
            <ul className="divide-y divide-border">
              {certificates.slice(0, 5).map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-5 py-3 text-sm">
                  <span className="min-w-0">
                    <span className="block font-medium text-ink">{c.trainingTitle}</span>
                    <span className="block font-mono text-xs text-muted">
                      {c.certificateNo}
                      {c.status === "revoked" ? " · revoked" : ""}
                    </span>
                  </span>
                  <a href={`/api/certificates/${c.id}`} className="shrink-0 text-sm font-medium text-brand hover:underline">
                    Download
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={<Award aria-hidden className="size-6" />}
              title="No certificates yet"
              description="Completing training that offers a certificate (including passing its assessment) issues one here."
            />
          )}
        </Card>
      </div>
    </>
  );
}
