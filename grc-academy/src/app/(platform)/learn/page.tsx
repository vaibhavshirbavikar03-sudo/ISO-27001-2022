import type { Metadata } from "next";
import { Award, BookOpen, CircleCheck } from "lucide-react";
import { Card, CardBody, CardHeader, EmptyState, PageHeader, ProgressBar, Table, TBody, TD, TH, THead, TR, TrainingStatusBadge } from "@/components/ui";
import { requireOrgRole } from "@/lib/auth/guards";
import { formatDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { completionRate, isTrainingStatus } from "@/lib/validation/assignments";

export const metadata: Metadata = { title: "My dashboard" };

export default async function EmployeeDashboard() {
  const { profile, membership } = await requireOrgRole(["employee"]);
  const firstName = profile.fullName.split(/\s+/)[0] || "there";
  const supabase = await createClient();
  // RLS: the employee's own, released assignments only.
  const { data } = await supabase
    .from("assignment_progress")
    .select("id, title, due_on, effective_status, completed_at, assignment_status")
    .eq("user_id", profile.id)
    .eq("assignment_status", "active")
    .order("due_on");
  const rows = data ?? [];
  const pending = rows.filter((r) => r.effective_status !== "completed" && r.effective_status !== "failed");
  const done = rows.filter((r) => r.effective_status === "completed");
  const rate = completionRate(done.length, rows.length);

  return (
    <>
      <PageHeader title={`Welcome, ${firstName}`} description={`Your awareness training at ${membership.organization.name}.`} />

      <Card>
        <CardBody className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-ink">Overall training progress</p>
            <p className="mt-0.5 text-sm text-muted">
              {rows.length ? `${pending.length} pending · lessons open in the learning portal (Phase 6).` : "No training has been assigned to you yet."}
            </p>
          </div>
          <div className="w-full sm:w-64">
            <ProgressBar value={rate ?? 0} label="Overall training progress" />
            <p className="mt-1.5 text-right text-xs text-muted">
              {done.length} of {rows.length} completed
            </p>
          </div>
        </CardBody>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader title="Pending training" />
          {pending.length ? (
            <Table caption="Pending training">
              <THead>
                <TR>
                  <TH>Training</TH>
                  <TH>Due</TH>
                  <TH>Status</TH>
                </TR>
              </THead>
              <TBody>
                {pending.map((r) => (
                  <TR key={r.id}>
                    <TD className="font-medium text-ink">{r.title}</TD>
                    <TD>{formatDate(r.due_on)}</TD>
                    <TD>
                      <TrainingStatusBadge status={isTrainingStatus(r.effective_status) ? r.effective_status : "not_started"} />
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          ) : (
            <EmptyState icon={<BookOpen aria-hidden className="size-6" />} title="Nothing pending" description="Training assigned by your organization will appear here with its due date." />
          )}
        </Card>
        <Card className="min-w-0">
          <CardHeader title="Completed training" />
          {done.length ? (
            <ul className="divide-y divide-border">
              {done.map((r) => (
                <li key={r.id} className="flex justify-between gap-3 px-5 py-3 text-sm">
                  <span className="font-medium text-ink">{r.title}</span>
                  <span className="text-muted">{formatDate(r.completed_at)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={<CircleCheck aria-hidden className="size-6" />} title="No completed training yet" description="Completed courses and assessment scores are listed here." />
          )}
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader title="My certificates" />
        <EmptyState icon={<Award aria-hidden className="size-6" />} title="No certificates yet" description="Certificates become available after you pass a training assessment." />
      </Card>
    </>
  );
}
