import type { Metadata } from "next";
import Link from "next/link";
import { AlarmClock, CircleCheck, Clock, Users } from "lucide-react";
import { Alert, Card, CardHeader, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { requireOrgRole } from "@/lib/auth/guards";
import { formatNumber } from "@/lib/format";
import { coordinatedDepartments } from "@/lib/queries/coordinator";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Department dashboard" };

const ic = "size-4";

export default async function CoordinatorDashboard() {
  const ctx = await requireOrgRole(["coordinator"]);
  const departments = await coordinatedDepartments(ctx.organizationId, ctx.membership.id);
  let employees = 0;
  if (departments.length) {
    const supabase = await createClient();
    const { count } = await supabase
      .from("organization_members")
      .select("id", { count: "exact", head: true })
      .in("department_id", departments.map((d) => d.id))
      .neq("status", "inactive")
      .neq("id", ctx.membership.id);
    employees = count ?? 0;
  }

  return (
    <>
      <PageHeader
        title="Department dashboard"
        description={departments.length ? `Coordinating: ${departments.map((d) => d.name).join(", ")}` : "Training progress for employees in your department."}
      />
      {departments.length === 0 && (
        <Alert tone="info" className="mb-6">
          You are not yet assigned to coordinate a department. Your organization administrator can assign you from the Departments page.
        </Alert>
      )}

      <section aria-label="Department statistics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Department employees" value={formatNumber(employees)} icon={<Users aria-hidden className={ic} />} />
        <StatCard label="Completed" value={null} hint="From Phase 5" icon={<CircleCheck aria-hidden className={ic} />} />
        <StatCard label="Pending" value={null} hint="From Phase 5" icon={<Clock aria-hidden className={ic} />} />
        <StatCard label="Overdue" value={null} hint="From Phase 5" icon={<AlarmClock aria-hidden className={ic} />} />
      </section>

      <Card className="mt-6">
        <CardHeader
          title="Training status by employee"
          description="Assigned training, progress and deadlines."
          action={<Link href="/coordinator/employees" className="text-sm font-medium text-brand hover:underline">View employees</Link>}
        />
        <EmptyState title="No assigned training" description="Training progress appears here once your administrator assigns training (Phase 5)." />
      </Card>
    </>
  );
}
