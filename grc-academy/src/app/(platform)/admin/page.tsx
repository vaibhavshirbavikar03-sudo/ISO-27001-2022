import type { Metadata } from "next";
import { Building2, BookOpen, CircleCheck, Hourglass, Library, Users } from "lucide-react";
import { Card, CardHeader, EmptyState, PageHeader, StatCard } from "@/components/ui";

export const metadata: Metadata = { title: "Platform dashboard" };

const ic = "size-4";

export default function SuperAdminDashboard() {
  return (
    <>
      <PageHeader title="Platform dashboard" description="Organizations, frameworks and training across the platform." />

      <section aria-label="Platform statistics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard label="Total organizations" value={null} icon={<Building2 aria-hidden className={ic} />} />
        <StatCard label="Active organizations" value={null} icon={<CircleCheck aria-hidden className={ic} />} />
        <StatCard label="Awaiting approval" value={null} icon={<Hourglass aria-hidden className={ic} />} />
        <StatCard label="Registered employees" value={null} icon={<Users aria-hidden className={ic} />} />
        <StatCard label="Active frameworks" value={null} icon={<Library aria-hidden className={ic} />} />
        <StatCard label="Training modules" value={null} icon={<BookOpen aria-hidden className={ic} />} />
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Organizations awaiting approval" description="Newly registered organizations to review and activate." />
          <EmptyState title="No pending organizations" description="Registrations appear here once organization onboarding is enabled (Phase 2)." />
        </Card>
        <Card>
          <CardHeader title="Recent audit activity" description="Critical actions across the platform." />
          <EmptyState title="No audit events yet" description="Audit logging starts with authentication and organization management (Phase 2)." />
        </Card>
      </div>
    </>
  );
}
