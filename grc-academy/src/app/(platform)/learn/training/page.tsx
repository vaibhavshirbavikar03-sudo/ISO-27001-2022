import type { Metadata } from "next";
import { BookOpen } from "lucide-react";
import { AssignmentCard } from "@/components/learning/assignment-card";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { learnerOverview, pendingAssignments, requireLearner } from "@/lib/queries/learning";

export const metadata: Metadata = { title: "My training" };

export default async function MyTrainingPage() {
  const { profile } = await requireLearner();
  const all = await learnerOverview(profile.id);
  const pending = pendingAssignments(all);
  const completed = all.filter((a) => a.status === "completed" || a.status === "failed");

  return (
    <>
      <PageHeader title="My training" description="Training assigned to you, with deadlines and progress." />
      <section aria-labelledby="pending-heading">
        <h2 id="pending-heading" className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">
          To do ({pending.length})
        </h2>
        {pending.length ? (
          <div className="grid gap-4 md:grid-cols-2">
            {pending.map((a) => (
              <AssignmentCard key={a.id} a={a} />
            ))}
          </div>
        ) : (
          <Card>
            <EmptyState icon={<BookOpen aria-hidden className="size-6" />} title="Nothing to do" description="You have no pending training." />
          </Card>
        )}
      </section>
      {completed.length > 0 && (
        <section aria-labelledby="done-heading" className="mt-8">
          <h2 id="done-heading" className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">
            Completed ({completed.length})
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {completed.map((a) => (
              <AssignmentCard key={a.id} a={a} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
