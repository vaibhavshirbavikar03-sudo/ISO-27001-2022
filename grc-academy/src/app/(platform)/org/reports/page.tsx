import type { Metadata } from "next";
import { ReportView } from "@/components/reports/report-view";
import { PageHeader } from "@/components/ui";
import { requireOrgRole } from "@/lib/auth/guards";
import { reportFilterOptions, reportRows } from "@/lib/queries/reports";
import { parseReportFilters } from "@/lib/reports/aggregate";

export const metadata: Metadata = { title: "Reports" };

export default async function OrgReportsPage({ searchParams }: PageProps<"/org/reports">) {
  const ctx = await requireOrgRole(["org_admin"]);
  const filters = parseReportFilters(await searchParams);
  const [{ rows, truncated }, options] = await Promise.all([reportRows(ctx.organizationId, filters), reportFilterOptions(ctx.organizationId)]);
  return (
    <>
      <PageHeader title="Reports" description="Training completion, assessment results and certificates by department, framework and employee. Exports use the same filters." />
      <ReportView basePath="/org/reports" rows={rows} truncated={truncated} filters={filters} options={options} />
    </>
  );
}
