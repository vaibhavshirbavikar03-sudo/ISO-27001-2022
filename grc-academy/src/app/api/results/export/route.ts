import { NextResponse, type NextRequest } from "next/server";
import { recordAudit } from "@/lib/audit";
import { requireOrgRole } from "@/lib/auth/guards";
import { orgAttempts } from "@/lib/queries/assessments";
import { resultsPdf, resultsXlsx } from "@/lib/reports/export";
import { exportFileName, fileResponse } from "@/lib/reports/response";
import { describeResultsFilters, parseResultsFilters } from "@/lib/reports/results";
import { createClient } from "@/lib/supabase/server";

const ROW_LIMIT = 20000;

/** Assessment results download for Org Admins (Excel or PDF), with the results page's filters. RLS scopes the rows. */
export async function GET(req: NextRequest) {
  const ctx = await requireOrgRole(["org_admin"]);
  const params = Object.fromEntries(req.nextUrl.searchParams.entries());
  const format = params.format === "pdf" ? "pdf" : params.format === "xlsx" ? "xlsx" : null;
  if (!format) return new NextResponse("Unknown format", { status: 400 });
  const filters = parseResultsFilters(params);

  const rows = await orgAttempts(ctx.organizationId, { assignmentId: filters.assignment, outcome: filters.outcome }, ROW_LIMIT + 1);
  if (rows.length > ROW_LIMIT) return new NextResponse("Too many rows for one export. Narrow the filters.", { status: 413 });
  let title: string | undefined;
  if (filters.assignment) {
    const supabase = await createClient();
    const { data } = await supabase.from("training_assignments").select("title").eq("id", filters.assignment).eq("organization_id", ctx.organizationId).maybeSingle();
    title = data?.title;
  }
  const report = {
    organizationName: ctx.membership.organization.name,
    scopeLabel: "Whole organization",
    filtersLabel: describeResultsFilters(filters, title),
    generatedBy: ctx.profile.fullName || ctx.profile.email,
    generatedAt: new Date(),
  };
  const body = format === "xlsx" ? await resultsXlsx(rows, report) : await resultsPdf(rows, report);
  await recordAudit({
    action: "report.exported",
    entityType: "organization",
    entityId: ctx.organizationId,
    organizationId: ctx.organizationId,
    actorUserId: ctx.profile.id,
    metadata: { report: "assessment_results", format, rows: rows.length, filters: report.filtersLabel },
  });
  return fileResponse(body, format, exportFileName("assessment-results", ctx.membership.organization.name, format));
}
