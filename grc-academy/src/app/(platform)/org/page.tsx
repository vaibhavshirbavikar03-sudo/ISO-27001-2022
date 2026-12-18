import type { Metadata } from "next";
import { AlarmClock, CircleCheck, Clock, Percent, Users } from "lucide-react";
import { Card, CardHeader, EmptyState, PageHeader, StatCard } from "@/components/ui";

export const metadata: Metadata = { title: "Organization dashboard" };

const ic = "size-4";

export default function OrgAdminDashboard() {
  return (
    <>
      <PageHeader title="Organization dashboard" description="Training completion and assessment performance for your organization." />

      <section aria-label="Training statistics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Total employees" value={null} icon={<Users aria-hidden className={ic} />} />
        <StatCard label="Completed training" value={null} icon={<CircleCheck aria-hidden className={ic} />} />
        <StatCard label="Pending training" value={null} icon={<Clock aria-hidden className={ic} />} />
        <StatCard label="Overdue training" value={null} icon={<AlarmClock aria-hidden className={ic} />} />
        <StatCard label="Overall completion" value={null} icon={<Percent aria-hidden className={ic} />} />
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Framework-wise completion" />
          <EmptyState title="No training assigned yet" description="Completion by framework appears once frameworks are selected and training is assigned." />
        </Card>
        <Card>
          <CardHeader title="Department-wise completion" />
          <EmptyState title="No departments yet" description="Create departments and add employees to see completion by department." />
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader title="Assessment performance" description="Average scores and pass rates." />
        <EmptyState title="No assessment attempts yet" description="Results appear after employees complete assessments." />
      </Card>
    </>
  );
}
