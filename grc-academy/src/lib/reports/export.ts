import "server-only";
import writeXlsxFile from "write-excel-file/node";
import type { Row } from "write-excel-file/node";
import { formatDate, formatDateTime } from "@/lib/format";
import { tableReport, type TableColumn } from "@/lib/pdf/document";
import type { OrgAttemptRow } from "@/lib/queries/assessments";
import type { Certificate } from "@/lib/queries/certificates";
import { TRAINING_STATUS_LABELS } from "@/lib/validation/assignments";
import { formatScore } from "@/lib/validation/questions";
import {
  byDepartment,
  byEmployee,
  byFramework,
  summarize,
  type EmployeeSummary,
  type GroupSummary,
  type ReportRow,
} from "./aggregate";

/**
 * Excel and PDF versions of the training report, the certificate register
 * and the assessment results report.
 * Both formats are built from the same aggregates as the pages. Spreadsheet
 * cells are typed values (never formulas), so names cannot inject formulas.
 */

export interface ReportContext {
  organizationName: string;
  scopeLabel: string;
  filtersLabel: string;
  generatedBy: string;
  generatedAt: Date;
  /** Document title; defaults to the report's general title. */
  title?: string;
}

const pct = (n: number | null) => (n === null ? "—" : `${n}%`);
const header = (labels: string[]): Row => labels.map((value) => ({ value, fontWeight: "bold" as const }));
const dateCell = (iso: string | null) => (iso ? { value: new Date(iso), type: Date, format: "yyyy-mm-dd" } : null);
const num = (n: number | null) => (n === null ? null : { value: n, type: Number });

const GROUP_HEAD = ["Assigned", "Completed", "In progress", "Not started", "Overdue", "Failed assessment", "Completion %", "Average best score %", "Certificates"];
function groupCells(g: GroupSummary | EmployeeSummary): Row {
  return [
    num(g.total),
    num(g.completed),
    num(g.in_progress),
    num(g.not_started),
    num(g.overdue),
    num(g.failed),
    num(g.completionRate),
    num(g.averageScore),
    num(g.certificates),
  ];
}

export async function trainingReportXlsx(rows: ReportRow[], ctx: ReportContext): Promise<Buffer> {
  const s = summarize(rows);
  const summary: Row[] = [
    [{ value: `GRC Academy · ${ctx.title ?? "Training completion report"}`, fontWeight: "bold" }],
    ["Organization", ctx.organizationName],
    ["Scope", ctx.scopeLabel],
    ["Filters", ctx.filtersLabel],
    ["Generated", `${formatDateTime(ctx.generatedAt)} by ${ctx.generatedBy}`],
    [],
    header(["Measure", "Value"]),
    ["Training assignments", num(s.total)],
    ["Completed", num(s.completed)],
    ["In progress", num(s.in_progress)],
    ["Not started", num(s.not_started)],
    ["Overdue", num(s.overdue)],
    ["Failed assessment", num(s.failed)],
    ["Completion %", num(s.completionRate)],
    ["Learners assessed", num(s.assessed)],
    ["Average best score %", num(s.averageScore)],
    ["Valid certificates", num(s.certificates)],
  ];
  const departments: Row[] = [header(["Department", ...GROUP_HEAD]), ...byDepartment(rows).map((g) => [g.label, ...groupCells(g)])];
  const frameworks: Row[] = [header(["Framework", ...GROUP_HEAD]), ...byFramework(rows).map((g) => [g.label, ...groupCells(g)])];
  const employees: Row[] = [
    header(["Employee", "Email", "Employee ID", "Department", ...GROUP_HEAD, "Last completed"]),
    ...byEmployee(rows).map((e) => [e.name, e.email, e.employeeCode, e.departmentName, ...groupCells(e), dateCell(e.lastCompletedAt)]),
  ];
  const detail: Row[] = [
    header(["Employee", "Email", "Department", "Training", "Framework", "Assigned", "Due", "Status", "Started", "Completed", "Attempts", "Best score %", "Certificate", "Certificate status"]),
    ...rows.map((r) => [
      r.employeeName,
      r.employeeEmail,
      r.departmentName,
      r.assignmentTitle,
      r.frameworkName,
      dateCell(r.assignedOn),
      dateCell(r.dueOn),
      TRAINING_STATUS_LABELS[r.status],
      dateCell(r.startedAt),
      dateCell(r.completedAt),
      num(r.attempts),
      num(r.bestScore),
      r.certificateNo,
      r.certificateStatus === "revoked" ? "Revoked" : r.certificateStatus ? "Valid" : null,
    ]),
  ];
  const wide = (n: number, first = 30) => [{ width: first }, ...Array.from({ length: n }, () => ({ width: 14 }))];
  return writeXlsxFile([
    { sheet: "Summary", data: summary, columns: [{ width: 24 }, { width: 60 }] },
    { sheet: "Departments", data: departments, columns: wide(9), stickyRowsCount: 1 },
    { sheet: "Frameworks", data: frameworks, columns: wide(9, 44), stickyRowsCount: 1 },
    { sheet: "Employees", data: employees, columns: [{ width: 26 }, { width: 32 }, { width: 14 }, { width: 22 }, ...wide(10, 14)], stickyRowsCount: 1 },
    {
      sheet: "Training detail",
      data: detail,
      columns: [{ width: 26 }, { width: 32 }, { width: 22 }, { width: 40 }, { width: 36 }, ...Array.from({ length: 9 }, () => ({ width: 14 })), { width: 22 }],
      stickyRowsCount: 1,
    },
  ]).toBuffer();
}

const groupColumns = (label: string): TableColumn<GroupSummary>[] => [
  { header: label, width: 5, value: (g) => g.label },
  { header: "Assigned", width: 1.2, align: "right", value: (g) => String(g.total) },
  { header: "Completed", width: 1.3, align: "right", value: (g) => String(g.completed) },
  { header: "In progress", width: 1.3, align: "right", value: (g) => String(g.in_progress) },
  { header: "Not started", width: 1.3, align: "right", value: (g) => String(g.not_started) },
  { header: "Overdue", width: 1.2, align: "right", value: (g) => String(g.overdue) },
  { header: "Failed", width: 1.1, align: "right", value: (g) => String(g.failed) },
  { header: "Completion", width: 1.4, align: "right", value: (g) => pct(g.completionRate) },
  { header: "Avg. score", width: 1.3, align: "right", value: (g) => formatScore(g.averageScore) },
  { header: "Certificates", width: 1.4, align: "right", value: (g) => String(g.certificates) },
];

export async function trainingReportPdf(rows: ReportRow[], ctx: ReportContext): Promise<Uint8Array> {
  const s = summarize(rows);
  return tableReport({
    title: ctx.title ?? "Training completion report",
    subtitle: `${ctx.organizationName} · ${ctx.scopeLabel}`,
    meta: [ctx.filtersLabel, `Generated ${formatDateTime(ctx.generatedAt)} by ${ctx.generatedBy}`],
    figures: [
      { label: "Assignments", value: String(s.total) },
      { label: "Completed", value: String(s.completed) },
      { label: "Overdue", value: String(s.overdue) },
      { label: "Completion", value: pct(s.completionRate) },
      { label: "Average best score", value: formatScore(s.averageScore) },
      { label: "Valid certificates", value: String(s.certificates) },
    ],
    sections: [
      { title: "By department", columns: groupColumns("Department"), rows: byDepartment(rows) },
      { title: "By framework", columns: groupColumns("Framework"), rows: byFramework(rows) },
      {
        title: "By employee",
        columns: [
          { header: "Employee", width: 3.2, value: (e: EmployeeSummary) => e.name },
          { header: "Department", width: 2.4, value: (e: EmployeeSummary) => e.departmentName ?? "—" },
          { header: "Assigned", width: 1.1, align: "right", value: (e: EmployeeSummary) => String(e.total) },
          { header: "Completed", width: 1.2, align: "right", value: (e: EmployeeSummary) => String(e.completed) },
          { header: "Overdue", width: 1.1, align: "right", value: (e: EmployeeSummary) => String(e.overdue) },
          { header: "Failed", width: 1, align: "right", value: (e: EmployeeSummary) => String(e.failed) },
          { header: "Completion", width: 1.3, align: "right", value: (e: EmployeeSummary) => pct(e.completionRate) },
          { header: "Avg. score", width: 1.2, align: "right", value: (e: EmployeeSummary) => formatScore(e.averageScore) },
          { header: "Last completed", width: 1.6, value: (e: EmployeeSummary) => formatDate(e.lastCompletedAt) },
        ],
        rows: byEmployee(rows),
      },
      {
        title: "Training detail",
        columns: [
          { header: "Employee", width: 2.6, value: (r: ReportRow) => r.employeeName },
          { header: "Training", width: 3.6, value: (r: ReportRow) => r.assignmentTitle },
          { header: "Due", width: 1.4, value: (r: ReportRow) => formatDate(r.dueOn) },
          { header: "Status", width: 1.6, value: (r: ReportRow) => TRAINING_STATUS_LABELS[r.status] },
          { header: "Completed", width: 1.4, value: (r: ReportRow) => formatDate(r.completedAt) },
          { header: "Best score", width: 1.2, align: "right", value: (r: ReportRow) => formatScore(r.bestScore) },
          { header: "Certificate", width: 2.4, value: (r: ReportRow) => (r.certificateNo ? `${r.certificateNo}${r.certificateStatus === "revoked" ? " (revoked)" : ""}` : "—") },
        ],
        rows,
      },
    ],
    footer: `GRC Academy · ${ctx.organizationName} · Confidential: contains personal data, share only with authorised staff.`,
  });
}

// ------------------------------------------------------------ certificate register

export async function registerXlsx(certs: Certificate[], ctx: ReportContext): Promise<Buffer> {
  const data: Row[] = [
    [{ value: "GRC Academy certificate register", fontWeight: "bold" }],
    ["Organization", ctx.organizationName],
    ["Filters", ctx.filtersLabel],
    ["Generated", `${formatDateTime(ctx.generatedAt)} by ${ctx.generatedBy}`],
    [],
    header(["Certificate ID", "Holder", "Training", "Framework", "Version", "Completed", "Issued", "Score %", "Status", "Revoked", "Revocation reason"]),
    ...certs.map((c) => [
      c.certificateNo,
      c.holderName,
      c.trainingTitle,
      c.frameworkName,
      c.frameworkVersion,
      dateCell(c.completedAt),
      dateCell(c.issuedAt),
      num(c.scorePercent),
      c.status === "valid" ? "Valid" : "Revoked",
      dateCell(c.revokedAt),
      c.revokeReason,
    ]),
  ];
  return writeXlsxFile([
    {
      sheet: "Certificates",
      data,
      columns: [{ width: 24 }, { width: 26 }, { width: 40 }, { width: 36 }, { width: 10 }, { width: 13 }, { width: 13 }, { width: 9 }, { width: 10 }, { width: 13 }, { width: 40 }],
    },
  ]).toBuffer();
}

export async function registerPdf(certs: Certificate[], ctx: ReportContext): Promise<Uint8Array> {
  return tableReport({
    title: "Certificate register",
    subtitle: ctx.organizationName,
    meta: [ctx.filtersLabel, `Generated ${formatDateTime(ctx.generatedAt)} by ${ctx.generatedBy}`],
    figures: [
      { label: "Certificates", value: String(certs.length) },
      { label: "Valid", value: String(certs.filter((c) => c.status === "valid").length) },
      { label: "Revoked", value: String(certs.filter((c) => c.status === "revoked").length) },
    ],
    sections: [
      {
        title: "Issued certificates",
        columns: [
          { header: "Certificate ID", width: 2.4, value: (c: Certificate) => c.certificateNo },
          { header: "Holder", width: 2.4, value: (c: Certificate) => c.holderName },
          { header: "Training", width: 3.6, value: (c: Certificate) => c.trainingTitle },
          { header: "Framework", width: 2.6, value: (c: Certificate) => c.frameworkName ?? "Organization-specific" },
          { header: "Issued", width: 1.4, value: (c: Certificate) => formatDate(c.issuedAt) },
          { header: "Score", width: 1, align: "right", value: (c: Certificate) => formatScore(c.scorePercent) },
          { header: "Status", width: 1.2, value: (c: Certificate) => (c.status === "valid" ? "Valid" : "Revoked") },
        ],
        rows: certs,
        empty: "No certificates match these filters.",
      },
    ],
    footer: `GRC Academy · ${ctx.organizationName} · Confidential: contains personal data, share only with authorised staff.`,
  });
}

// ------------------------------------------------------------ assessment results

const attemptResult = (r: OrgAttemptRow) => (r.status === "in_progress" ? "In progress" : `${r.passed ? "Pass" : "Fail"}${r.status === "expired" ? " (time out)" : ""}`);

function attemptFigures(rows: OrgAttemptRow[]) {
  const submitted = rows.filter((r) => r.status !== "in_progress");
  const passed = submitted.filter((r) => r.passed).length;
  const avg = submitted.length ? Math.round((submitted.reduce((a, r) => a + (r.scorePercent ?? 0), 0) / submitted.length) * 100) / 100 : null;
  return { submitted: submitted.length, passed, passRate: submitted.length ? Math.round((passed / submitted.length) * 100) : null, avg };
}

export async function resultsXlsx(rows: OrgAttemptRow[], ctx: ReportContext): Promise<Buffer> {
  const f = attemptFigures(rows);
  const data: Row[] = [
    [{ value: "GRC Academy · Assessment results report", fontWeight: "bold" }],
    ["Organization", ctx.organizationName],
    ["Filters", ctx.filtersLabel],
    ["Generated", `${formatDateTime(ctx.generatedAt)} by ${ctx.generatedBy}`],
    ["Submitted attempts", f.submitted],
    ["Passed attempts", f.passed],
    ["Pass rate %", num(f.passRate)],
    ["Average score %", num(f.avg)],
    [],
    header(["Employee", "Department", "Training", "Attempt", "Started", "Submitted", "Correct", "Questions", "Score %", "Pass mark %", "Result"]),
    ...rows.map((r) => [
      r.memberName,
      r.departmentName,
      r.assignmentTitle,
      r.attemptNo,
      dateCell(r.startedAt),
      dateCell(r.submittedAt),
      num(r.correctCount),
      num(r.totalQuestions),
      num(r.scorePercent),
      r.passPercentage,
      attemptResult(r),
    ]),
  ];
  return writeXlsxFile([
    {
      sheet: "Assessment results",
      data,
      columns: [{ width: 26 }, { width: 24 }, { width: 40 }, { width: 9 }, { width: 13 }, { width: 13 }, { width: 9 }, { width: 10 }, { width: 9 }, { width: 11 }, { width: 16 }],
    },
  ]).toBuffer();
}

export async function resultsPdf(rows: OrgAttemptRow[], ctx: ReportContext): Promise<Uint8Array> {
  const f = attemptFigures(rows);
  return tableReport({
    title: "Assessment results report",
    subtitle: ctx.organizationName,
    meta: [ctx.filtersLabel, `Generated ${formatDateTime(ctx.generatedAt)} by ${ctx.generatedBy}`],
    figures: [
      { label: "Submitted attempts", value: String(f.submitted) },
      { label: "Passed", value: String(f.passed) },
      { label: "Pass rate", value: pct(f.passRate) },
      { label: "Average score", value: f.avg === null ? "—" : formatScore(f.avg) },
    ],
    sections: [
      {
        title: "Attempts",
        columns: [
          { header: "Employee", width: 2.4, value: (r: OrgAttemptRow) => r.memberName },
          { header: "Department", width: 2, value: (r: OrgAttemptRow) => r.departmentName ?? "—" },
          { header: "Training", width: 3.4, value: (r: OrgAttemptRow) => r.assignmentTitle },
          { header: "Attempt", width: 0.9, align: "right", value: (r: OrgAttemptRow) => String(r.attemptNo) },
          { header: "Submitted", width: 1.5, value: (r: OrgAttemptRow) => (r.submittedAt ? formatDate(r.submittedAt) : "—") },
          { header: "Correct", width: 1.1, align: "right", value: (r: OrgAttemptRow) => (r.correctCount === null ? "—" : `${r.correctCount}/${r.totalQuestions}`) },
          { header: "Score", width: 1, align: "right", value: (r: OrgAttemptRow) => formatScore(r.scorePercent) },
          { header: "Pass mark", width: 1.1, align: "right", value: (r: OrgAttemptRow) => `${r.passPercentage}%` },
          { header: "Result", width: 1.4, value: attemptResult },
        ],
        rows,
        empty: "No attempts match these filters.",
      },
    ],
    footer: `GRC Academy · ${ctx.organizationName} · Confidential: contains personal data, share only with authorised staff.`,
  });
}
