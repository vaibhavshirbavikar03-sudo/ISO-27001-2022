import { NextResponse, type NextRequest } from "next/server";
import { recordAudit } from "@/lib/audit";
import { requireOrgRole } from "@/lib/auth/guards";
import { certificateRegister } from "@/lib/queries/certificates";
import { registerPdf, registerXlsx } from "@/lib/reports/export";
import { describeRegisterFilters, parseRegisterFilters } from "@/lib/reports/register";
import { exportFileName, fileResponse } from "@/lib/reports/response";

/** Certificate register download for Org Admins (Excel or PDF), with the page's filters. */
export async function GET(req: NextRequest) {
  const ctx = await requireOrgRole(["org_admin"]);
  const params = Object.fromEntries(req.nextUrl.searchParams.entries());
  const format = params.format === "pdf" ? "pdf" : params.format === "xlsx" ? "xlsx" : null;
  if (!format) return new NextResponse("Unknown format", { status: 400 });
  const filters = parseRegisterFilters(params);
  const certs = await certificateRegister(ctx.organizationId, filters, 20000);
  const report = {
    organizationName: ctx.membership.organization.name,
    scopeLabel: "Whole organization",
    filtersLabel: describeRegisterFilters(filters),
    generatedBy: ctx.profile.fullName || ctx.profile.email,
    generatedAt: new Date(),
  };
  const body = format === "xlsx" ? await registerXlsx(certs, report) : await registerPdf(certs, report);
  await recordAudit({
    action: "report.exported",
    entityType: "organization",
    entityId: ctx.organizationId,
    organizationId: ctx.organizationId,
    actorUserId: ctx.profile.id,
    metadata: { report: "certificate_register", format, rows: certs.length, filters: report.filtersLabel },
  });
  return fileResponse(body, format, exportFileName("certificate-register", ctx.membership.organization.name, format));
}
