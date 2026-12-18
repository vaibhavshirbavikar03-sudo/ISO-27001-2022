import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card, CardHeader, EmptyState, PageHeader, Table, TBody, TD, TH, THead, TR, TrainingStatusBadge } from "@/components/ui";
import { formatDate, formatDateTime } from "@/lib/format";
import { learnerOverview, requireLearner } from "@/lib/queries/learning";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Training history" };

export default async function HistoryPage() {
  const { profile } = await requireLearner();
  const supabase = await createClient();
  const [all, { data: acks }, { data: lessons }] = await Promise.all([
    learnerOverview(profile.id),
    supabase
      .from("module_acknowledgements")
      .select("id, acknowledged_at, statement, module:training_modules(title)")
      .eq("user_id", profile.id)
      .order("acknowledged_at", { ascending: false }),
    supabase
      .from("lesson_progress")
      .select("id, completed_at, seconds_spent, lesson:training_lessons(title), module:training_modules(title)")
      .eq("user_id", profile.id)
      .not("completed_at", "is", null)
      .order("completed_at", { ascending: false })
      .limit(100),
  ]);
  const ordered = [...all].sort((a, b) => (a.assignedOn < b.assignedOn ? 1 : -1));

  return (
    <>
      <PageHeader title="Training history" description="Everything assigned to you, with dates and outcomes." />
      <Card>
        <CardHeader title="Assignments" />
        {ordered.length ? (
          <Table caption="Training history">
            <THead>
              <TR>
                <TH>Training</TH>
                <TH>Assigned</TH>
                <TH>Deadline</TH>
                <TH>Completed</TH>
                <TH>Status</TH>
              </TR>
            </THead>
            <TBody>
              {ordered.map((a) => (
                <TR key={a.id}>
                  <TD>
                    <Link href={`/learn/training/${a.assignmentId}`} className="font-medium text-brand hover:underline">
                      {a.title}
                    </Link>
                  </TD>
                  <TD>{formatDate(a.assignedOn)}</TD>
                  <TD>{formatDate(a.dueOn)}</TD>
                  <TD>{formatDate(a.completedAt)}</TD>
                  <TD>{a.assignmentStatus === "active" ? <TrainingStatusBadge status={a.status} /> : <Badge>Cancelled</Badge>}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        ) : (
          <EmptyState title="No training yet" description="Training assigned to you appears here." />
        )}
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader title="Policy acknowledgements" />
          {acks?.length ? (
            <ul className="divide-y divide-border">
              {acks.map((a) => (
                <li key={a.id} className="px-5 py-3 text-sm">
                  <p className="font-medium text-ink">{a.module?.title ?? "Policy"}</p>
                  <p className="text-xs text-muted">
                    {formatDateTime(a.acknowledged_at)} · “{a.statement}”
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 pb-5 text-sm text-muted">No policies acknowledged yet.</p>
          )}
        </Card>
        <Card className="min-w-0">
          <CardHeader title="Completed lessons" description="Most recent first" />
          {lessons?.length ? (
            <ul className="divide-y divide-border">
              {lessons.map((l) => (
                <li key={l.id} className="flex flex-wrap justify-between gap-x-3 px-5 py-3 text-sm">
                  <span className="min-w-0">
                    <span className="font-medium text-ink">{l.lesson?.title}</span>
                    <span className="block text-xs text-muted">{l.module?.title}</span>
                  </span>
                  <time className="text-xs text-muted" dateTime={l.completed_at ?? undefined}>
                    {formatDateTime(l.completed_at)}
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 pb-5 text-sm text-muted">No lessons completed yet.</p>
          )}
        </Card>
      </div>
    </>
  );
}
