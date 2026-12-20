import type { Metadata } from "next";
import { ReportView } from "@/components/reports/report-view";
import { Alert, PageHeader } from "@/components/ui";
import { requireOrgRole } from "@/lib/auth/guards";
import { coordinatedDepartments } from "@/lib/queries/coordinator";
import { reportRows } from "@/lib/queries/reports";
import { parseReportFilters } from "@/lib/reports/aggregate";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Reports" };

/** Department-level reports: RLS limits the rows to employees of the coordinated departments. */
export default async function CoordinatorReportsPage({ searchParams }: PageProps<"/coordinator/reports">) {
  const ctx = await requireOrgRole(["coordinator"]);
  const filters = parseReportFilters(await searchParams);
  const supabase = await createClient();
  const [departments, { rows, truncated }, { data: fw }] = await Promise.all([
    coordinatedDepartments(ctx.organizationId, ctx.membership.id),
    reportRows(ctx.organizationId, filters),
    supabase.from("training_assignments").select("framework:frameworks(id, name)").eq("organization_id", ctx.organizationId).not("framework_id", "is", null).limit(1000),
  ]);
  const frameworks = new Map<string, string>();
  for (const a of fw ?? []) if (a.framework) frameworks.set(a.framework.id, a.framework.name);
  return (
    <>
      <PageHeader
        title="Department reports"
        description={departments.length ? `Training in ${departments.map((d) => d.name).join(", ")}. Exports use the same filters.` : "Training in your departments."}
      />
      {departments.length === 0 && (
        <Alert tone="info" className="mb-4">
          You do not coordinate a department yet, so there is nothing to report. Ask your organization administrator to assign you.
        </Alert>
      )}
      <ReportView
        basePath="/coordinator/reports"
        rows={rows}
        truncated={truncated}
        filters={filters}
        options={{
          departments: departments.map((d) => ({ id: d.id, name: d.name })),
          frameworks: [...frameworks.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)),
        }}
      />
    </>
  );
}
