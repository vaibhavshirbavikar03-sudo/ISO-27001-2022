import type { Metadata } from "next";
import { Award, BookOpen, CircleCheck } from "lucide-react";
import { Card, CardBody, CardHeader, EmptyState, PageHeader, ProgressBar } from "@/components/ui";
import { requireOrgRole } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "My dashboard" };

export default async function EmployeeDashboard() {
  const { profile, membership } = await requireOrgRole(["employee"]);
  const firstName = profile.fullName.split(/\s+/)[0] || "there";
  return (
    <>
      <PageHeader title={`Welcome, ${firstName}`} description={`Your awareness training at ${membership.organization.name}.`} />

      <Card>
        <CardBody className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-ink">Overall training progress</p>
            <p className="mt-0.5 text-sm text-muted">No training has been assigned to you yet.</p>
          </div>
          <div className="w-full sm:w-64">
            <ProgressBar value={0} label="Overall training progress" />
            <p className="mt-1.5 text-right text-xs text-muted">0 of 0 completed</p>
          </div>
        </CardBody>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Pending training" />
          <EmptyState icon={<BookOpen aria-hidden className="size-6" />} title="Nothing pending" description="Training assigned by your organization will appear here with its due date." />
        </Card>
        <Card>
          <CardHeader title="Completed training" />
          <EmptyState icon={<CircleCheck aria-hidden className="size-6" />} title="No completed training yet" description="Completed courses and assessment scores are listed here." />
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader title="My certificates" />
        <EmptyState icon={<Award aria-hidden className="size-6" />} title="No certificates yet" description="Certificates become available after you pass a training assessment." />
      </Card>
    </>
  );
}
