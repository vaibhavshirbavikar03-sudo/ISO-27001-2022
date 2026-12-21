import { NextResponse, type NextRequest } from "next/server";
import { recordAudit } from "@/lib/audit";
import { requireOrgRole } from "@/lib/auth/guards";
import { describeFilters, parseReportFilters, reportTitle } from "@/lib/reports/aggregate";
import { trainingReportPdf, trainingReportXlsx } from "@/lib/reports/export";
import { reportFilterOptions, reportRows } from "@/lib/queries/reports";
import { fileResponse, exportFileName } from "@/lib/reports/response";

/**
 * Training report download (Excel or PDF) with the same filters as the report
 * page. Org Admins export their organization; coordinators only their
 * departments — RLS on report_training_rows applies the scope.
 */
export async function GET(req: NextRequest) {
  const ctx = await requireOrgRole(["org_admin", "coordinator"]);
  const params = Object.fromEntries(req.nextUrl.searchParams.entries());
  const format = params.format === "pdf" ? "pdf" : params.format === "xlsx" ? "xlsx" : null;
  if (!format) return new NextResponse("Unknown format", { status: 400 });
  const filters = parseReportFilters(params);

  const [{ rows, truncated }, options] = await Promise.all([reportRows(ctx.organizationId, filters), reportFilterOptions(ctx.organizationId)]);
  if (truncated) return new NextResponse("Too many rows for one export. Narrow the date range or filters.", { status: 413 });
  const report = {
    organizationName: ctx.membership.organization.name,
    scopeLabel: ctx.role === "org_admin" ? "Whole organization" : "Departments you coordinate",
    filtersLabel: describeFilters(filters, {
      framework: options.frameworks.find((f) => f.id === filters.framework)?.name,
      department: options.departments.find((d) => d.id === filters.department)?.name,
    }),
    generatedBy: ctx.profile.fullName || ctx.profile.email,
    generatedAt: new Date(),
    title: reportTitle(filters),
  };
  const body = format === "xlsx" ? await trainingReportXlsx(rows, report) : await trainingReportPdf(rows, report);

  await recordAudit({
    action: "report.exported",
    entityType: "organization",
    entityId: ctx.organizationId,
    organizationId: ctx.organizationId,
    actorUserId: ctx.profile.id,
    metadata: { report: "training", format, rows: rows.length, filters: report.filtersLabel, role: ctx.role },
  });
  return fileResponse(body, format, exportFileName(reportTitle(filters).toLowerCase().replace(/\s+/g, "-"), ctx.membership.organization.name, format));
}
