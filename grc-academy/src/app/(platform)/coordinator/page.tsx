import type { Metadata } from "next";
import { AlarmClock, CircleCheck, Clock, Users } from "lucide-react";
import { Card, CardHeader, EmptyState, PageHeader, StatCard } from "@/components/ui";

export const metadata: Metadata = { title: "Department dashboard" };

const ic = "size-4";

export default function CoordinatorDashboard() {
  return (
    <>
      <PageHeader title="Department dashboard" description="Training progress for employees in your department." />

      <section aria-label="Department statistics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Department employees" value={null} icon={<Users aria-hidden className={ic} />} />
        <StatCard label="Completed" value={null} icon={<CircleCheck aria-hidden className={ic} />} />
        <StatCard label="Pending" value={null} icon={<Clock aria-hidden className={ic} />} />
        <StatCard label="Overdue" value={null} icon={<AlarmClock aria-hidden className={ic} />} />
      </section>

      <Card className="mt-6">
        <CardHeader title="Training status by employee" description="Assigned training, progress and deadlines." />
        <EmptyState title="No assigned training" description="Employees and their assignments appear here once your administrator assigns training." />
      </Card>
    </>
  );
}
