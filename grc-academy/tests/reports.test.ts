// @vitest-environment node
import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import {
  byAssignment,
  byDepartment,
  byEmployee,
  byFramework,
  describeFilters,
  filtersQuery,
  NO_DEPARTMENT,
  ORG_SPECIFIC,
  parseReportFilters,
  reportTitle,
  statusesFor,
  statusSeries,
  summarize,
  type ReportRow,
} from "@/lib/reports/aggregate";
import { describeRegisterFilters, parseRegisterFilters, registerQuery } from "@/lib/reports/register";
import { exportFileName } from "@/lib/reports/response";
import { describeResultsFilters, parseResultsFilters, resultsQuery } from "@/lib/reports/results";
import { normaliseReference } from "@/lib/queries/verify";
import { CERTIFICATE_DISCLAIMER, verificationUrl } from "@/lib/pdf/certificate-text";
import { certificatePdf } from "@/lib/pdf/certificate";
import { registerPdf, registerXlsx, trainingReportPdf, trainingReportXlsx } from "@/lib/reports/export";
import type { Certificate } from "@/lib/queries/certificates";

let n = 0;
function row(over: Partial<ReportRow> = {}): ReportRow {
  n += 1;
  return {
    userAssignmentId: `ua-${n}`,
    assignmentId: "as-1",
    assignmentTitle: "Security basics",
    assignedOn: "2026-11-01",
    dueOn: "2026-12-01",
    frameworkId: "fw-1",
    frameworkName: "ISO/IEC 27001",
    departmentId: "d-1",
    departmentName: "Operations",
    memberId: "m-1",
    employeeName: "Priya Nair",
    employeeEmail: "priya@example.test",
    employeeCode: "E1",
    status: "not_started",
    startedAt: null,
    completedAt: null,
    attempts: 0,
    bestScore: null,
    certificateNo: null,
    certificateStatus: null,
    ...over,
  };
}

const UUID = "a0000000-0000-4000-a000-000000000000";

describe("report aggregates", () => {
  const rows = [
    row({ status: "completed", attempts: 2, bestScore: 80, completedAt: "2026-11-10T10:00:00Z", certificateNo: "GRC-2026-AAAAA-BBBBB", certificateStatus: "valid" }),
    row({ status: "completed", memberId: "m-2", employeeName: "Rahul Iyer", attempts: 1, bestScore: 90, completedAt: "2026-11-12T10:00:00Z", certificateNo: "GRC-2026-CCCCC-DDDDD", certificateStatus: "revoked", departmentId: null, departmentName: null }),
    row({ status: "failed", memberId: "m-3", employeeName: "Asha Rao", attempts: 3, bestScore: 40 }),
    row({ status: "overdue", memberId: "m-3", employeeName: "Asha Rao", assignmentId: "as-2", assignmentTitle: "Privacy", frameworkId: null, frameworkName: null }),
  ];

  it("summarizes statuses, completion, scores and valid certificates", () => {
    const s = summarize(rows);
    expect(s).toMatchObject({ total: 4, completed: 2, failed: 1, overdue: 1, not_started: 0, in_progress: 0 });
    expect(s.completionRate).toBe(50);
    expect(s.assessed).toBe(3);
    expect(s.averageScore).toBe(70);
    expect(s.certificates).toBe(1); // the revoked certificate is not counted
  });

  it("handles an empty set without dividing by zero", () => {
    const s = summarize([]);
    expect(s.total).toBe(0);
    expect(s.completionRate).toBeNull();
    expect(s.averageScore).toBeNull();
  });

  it("does not count attempts without a score as assessed", () => {
    expect(summarize([row({ attempts: 1, bestScore: null, status: "in_progress" })]).assessed).toBe(0);
  });

  it("groups by department, labelling rows without one", () => {
    const g = byDepartment(rows);
    expect(g.map((x) => x.label)).toEqual([NO_DEPARTMENT, "Operations"]);
    expect(g.find((x) => x.key === "none")?.total).toBe(1);
  });

  it("groups by framework, labelling organization-specific training", () => {
    const g = byFramework(rows);
    expect(g.map((x) => [x.label, x.total])).toEqual([
      ["ISO/IEC 27001", 3],
      [ORG_SPECIFIC, 1],
    ]);
  });

  it("groups by assignment", () => {
    expect(byAssignment(rows).map((x) => [x.label, x.total])).toEqual([
      ["Privacy", 1],
      ["Security basics", 3],
    ]);
  });

  it("summarizes each employee with their latest completion", () => {
    const e = byEmployee([...rows, row({ status: "completed", assignmentId: "as-3", completedAt: "2026-11-20T09:00:00Z" })]);
    expect(e.map((x) => x.name)).toEqual(["Asha Rao", "Priya Nair", "Rahul Iyer"]);
    const priya = e.find((x) => x.memberId === "m-1")!;
    expect(priya.total).toBe(2);
    expect(priya.lastCompletedAt).toBe("2026-11-20T09:00:00Z");
    expect(e.find((x) => x.memberId === "m-3")!.lastCompletedAt).toBeNull();
  });

  it("returns chart series in the fixed status order", () => {
    expect(statusSeries(summarize(rows)).map((s) => s.status)).toEqual(["not_started", "in_progress", "completed", "overdue", "failed"]);
  });
});

describe("report filters", () => {
  it("accepts valid dates and ids", () => {
    const f = parseReportFilters({ from: "2026-01-01", to: "2026-06-30", framework: UUID, department: "none" });
    expect(f).toEqual({ from: "2026-01-01", to: "2026-06-30", framework: UUID, department: "none", status: undefined });
    expect(filtersQuery(f)).toBe(`from=2026-01-01&to=2026-06-30&framework=${UUID}&department=none`);
  });

  it("drops invalid values instead of failing", () => {
    expect(parseReportFilters({ from: "yesterday", to: "2026-13-45", framework: "x' or 1=1", department: ["", "y"] })).toEqual({
      from: undefined,
      to: undefined,
      framework: undefined,
      department: undefined,
      status: undefined,
    });
    expect(filtersQuery(parseReportFilters({}))).toBe("");
    expect(parseReportFilters({ status: "deleted" }).status).toBeUndefined();
  });

  it("swaps a reversed date range", () => {
    expect(parseReportFilters({ from: "2026-12-01", to: "2026-01-01" })).toMatchObject({ from: "2026-01-01", to: "2026-12-01" });
  });

  it("describes the filters for exports", () => {
    expect(describeFilters(parseReportFilters({}), {})).toBe("All training");
    expect(describeFilters(parseReportFilters({ from: "2026-01-01", framework: "none", department: UUID }), { department: "Operations" })).toBe(
      `Assigned 2026-01-01 to today · Framework: ${ORG_SPECIFIC} · Department: Operations`,
    );
  });
});

describe("status-filtered reports", () => {
  it("maps pending to not started and in progress", () => {
    expect(statusesFor("pending")).toEqual(["not_started", "in_progress"]);
    expect(statusesFor("overdue")).toEqual(["overdue"]);
  });

  it("names the pending, overdue and overall reports", () => {
    expect(reportTitle(parseReportFilters({ status: "pending" }))).toBe("Pending training report");
    expect(reportTitle(parseReportFilters({ status: "overdue" }))).toBe("Overdue training report");
    expect(reportTitle(parseReportFilters({}))).toBe("Training completion report");
  });

  it("carries the status into export links and descriptions", () => {
    const f = parseReportFilters({ status: "overdue" });
    expect(filtersQuery(f)).toBe("status=overdue");
    expect(describeFilters(f, {})).toBe("Status: Overdue");
  });
});

describe("assessment results filters", () => {
  it("parses, drops invalid values and describes", () => {
    expect(parseResultsFilters({ assignment: UUID, outcome: "failed" })).toEqual({ assignment: UUID, outcome: "failed" });
    expect(parseResultsFilters({ assignment: "1 or 1=1", outcome: "maybe" })).toEqual({ assignment: undefined, outcome: undefined });
    expect(resultsQuery({ assignment: UUID, outcome: "passed" })).toBe(`assignment=${UUID}&outcome=passed`);
    expect(describeResultsFilters({ outcome: "in_progress" })).toBe("Outcome: In progress");
    expect(describeResultsFilters({})).toBe("All attempts");
  });
});

describe("certificate register filters", () => {
  it("parses and round-trips valid values", () => {
    const f = parseRegisterFilters({ from: "2026-01-01", framework: "GDPR", status: "revoked", q: "  priya " });
    expect(f).toEqual({ from: "2026-01-01", to: undefined, framework: "GDPR", status: "revoked", q: "priya" });
    expect(registerQuery(f)).toBe("from=2026-01-01&framework=GDPR&status=revoked&q=priya");
    expect(describeRegisterFilters(f)).toBe('Issued 2026-01-01 to today · Framework: GDPR · Revoked only · Search: "priya"');
  });

  it("drops unknown statuses and over-long searches", () => {
    expect(parseRegisterFilters({ status: "deleted", q: "x".repeat(81) })).toMatchObject({ status: undefined, q: undefined });
    expect(describeRegisterFilters(parseRegisterFilters({}))).toBe("All certificates");
  });
});

describe("certificate references and file names", () => {
  it("normalises references typed or pasted in different forms", () => {
    expect(normaliseReference(" grc-2026-tlve7-q9m4m ")).toBe("GRC2026TLVE7Q9M4M");
    expect(normaliseReference("GRC 2026 TLVE7 Q9M4M")).toBe("GRC2026TLVE7Q9M4M");
    expect(normaliseReference("<script>")).toBe("SCRIPT");
  });

  it("builds a verification URL with the encoded reference", () => {
    expect(verificationUrl("https://academy.example.test/", "GRC-2026-AAAAA-BBBBB")).toBe("https://academy.example.test/verify?ref=GRC-2026-AAAAA-BBBBB");
  });

  it("makes ASCII-only download names", () => {
    expect(exportFileName("training-report", "Zoë & Co. Health (Sample)", "xlsx")).toMatch(/^training-report-zoe-co-health-sample-\d{4}-\d{2}-\d{2}\.xlsx$/);
    expect(exportFileName("certificate-register", "支社", "pdf")).toMatch(/^certificate-register-\d{4}-\d{2}-\d{2}\.pdf$/);
  });
});

const ctx = {
  organizationName: "Zoë Health (Sample)",
  scopeLabel: "Whole organization",
  filtersLabel: "All training",
  generatedBy: "Łukasz Ърмак",
  generatedAt: new Date("2026-12-20T10:00:00Z"),
};

const cert: Certificate = {
  id: "c-1",
  organizationId: "o-1",
  assignmentId: "as-1",
  memberId: "m-1",
  userId: "u-1",
  certificateNo: "GRC-2026-AAAAA-BBBBB",
  holderName: "Zoë Ñandú",
  organizationName: "Zoë Health (Sample)",
  trainingTitle: "Security basics",
  frameworkName: "ISO/IEC 27001",
  frameworkVersion: "2022",
  moduleTitles: ["Intro"],
  scorePercent: 85,
  passPercentage: 70,
  completedAt: "2026-12-01T10:00:00Z",
  issuedAt: "2026-12-01T10:00:00Z",
  status: "valid",
  revokedAt: null,
  revokeReason: null,
};

describe("document generation", () => {
  it("renders a one-page certificate PDF, also when revoked", async () => {
    for (const c of [cert, { ...cert, status: "revoked" as const, revokedAt: "2026-12-02T10:00:00Z", revokeReason: "Issued in error" }]) {
      const bytes = await certificatePdf(c, "https://academy.example.test");
      const doc = await PDFDocument.load(bytes);
      expect(doc.getPageCount()).toBe(1);
      expect(doc.getTitle()).toContain("GRC-2026-AAAAA-BBBBB");
    }
    expect(CERTIFICATE_DISCLAIMER).toMatch(/not a certification of conformity/);
  });

  it("renders multi-page report PDFs", async () => {
    const many = Array.from({ length: 120 }, (_, i) => row({ memberId: `m-${i}`, employeeName: `Employee ${i}` }));
    const doc = await PDFDocument.load(await trainingReportPdf(many, ctx));
    expect(doc.getPageCount()).toBeGreaterThan(2);
    const empty = await PDFDocument.load(await registerPdf([], { ...ctx, filtersLabel: "All certificates" }));
    expect(empty.getPageCount()).toBe(1);
  });

  it("produces Excel workbooks", async () => {
    const zipMagic = (b: Uint8Array) => Buffer.from(b.subarray(0, 2)).toString("latin1");
    expect(zipMagic(await trainingReportXlsx([row({ employeeName: "=HYPERLINK(\"http://x\")" })], ctx))).toBe("PK");
    expect(zipMagic(await registerXlsx([cert], ctx))).toBe("PK");
  });
});
