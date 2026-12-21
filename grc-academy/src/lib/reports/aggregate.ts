import { z } from "zod";
import { completionRate, TRAINING_STATUSES, type TrainingStatus } from "@/lib/validation/assignments";

/**
 * Report calculations shared by the report pages, dashboards and the Excel/PDF
 * exports, so every view of the same filters shows the same numbers. Input
 * rows come from the report_training_rows view (already scoped by RLS).
 */

export interface ReportRow {
  userAssignmentId: string;
  assignmentId: string;
  assignmentTitle: string;
  assignedOn: string;
  dueOn: string;
  frameworkId: string | null;
  frameworkName: string | null;
  departmentId: string | null;
  departmentName: string | null;
  memberId: string;
  employeeName: string;
  employeeEmail: string;
  employeeCode: string | null;
  status: TrainingStatus;
  startedAt: string | null;
  completedAt: string | null;
  attempts: number;
  bestScore: number | null;
  certificateNo: string | null;
  certificateStatus: "valid" | "revoked" | null;
}

export type StatusTally = Record<TrainingStatus, number> & { total: number };

export interface Summary extends StatusTally {
  completionRate: number | null;
  /** Learners who sat at least one assessment. */
  assessed: number;
  /** Mean of each assessed learner's best score. */
  averageScore: number | null;
  certificates: number;
}

export interface GroupSummary extends Summary {
  key: string;
  label: string;
}

export interface EmployeeSummary extends Summary {
  memberId: string;
  name: string;
  email: string;
  employeeCode: string | null;
  departmentName: string | null;
  lastCompletedAt: string | null;
}

export const NO_DEPARTMENT = "No department";
export const ORG_SPECIFIC = "Organization-specific";

function emptyTally(): StatusTally {
  return { total: 0, not_started: 0, in_progress: 0, completed: 0, overdue: 0, failed: 0 };
}

export function summarize(rows: readonly ReportRow[]): Summary {
  const t = emptyTally();
  let scoreSum = 0;
  let assessed = 0;
  let certificates = 0;
  for (const r of rows) {
    t.total += 1;
    t[r.status] += 1;
    if (r.attempts > 0 && r.bestScore !== null) {
      assessed += 1;
      scoreSum += r.bestScore;
    }
    if (r.certificateNo && r.certificateStatus === "valid") certificates += 1;
  }
  return {
    ...t,
    completionRate: completionRate(t.completed, t.total),
    assessed,
    averageScore: assessed ? round2(scoreSum / assessed) : null,
    certificates,
  };
}

function groupBy(rows: readonly ReportRow[], keyOf: (r: ReportRow) => [string, string]): GroupSummary[] {
  const groups = new Map<string, { label: string; rows: ReportRow[] }>();
  for (const r of rows) {
    const [key, label] = keyOf(r);
    const g = groups.get(key) ?? { label, rows: [] };
    g.rows.push(r);
    groups.set(key, g);
  }
  return [...groups.entries()]
    .map(([key, g]) => ({ key, label: g.label, ...summarize(g.rows) }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export function byDepartment(rows: readonly ReportRow[]): GroupSummary[] {
  return groupBy(rows, (r) => [r.departmentId ?? "none", r.departmentName ?? NO_DEPARTMENT]);
}

export function byFramework(rows: readonly ReportRow[]): GroupSummary[] {
  return groupBy(rows, (r) => [r.frameworkId ?? "none", r.frameworkName ?? ORG_SPECIFIC]);
}

export function byAssignment(rows: readonly ReportRow[]): GroupSummary[] {
  return groupBy(rows, (r) => [r.assignmentId, r.assignmentTitle]);
}

export function byEmployee(rows: readonly ReportRow[]): EmployeeSummary[] {
  const groups = new Map<string, ReportRow[]>();
  for (const r of rows) groups.set(r.memberId, [...(groups.get(r.memberId) ?? []), r]);
  return [...groups.entries()]
    .map(([memberId, rs]) => {
      const first = rs[0];
      const completed = rs.map((r) => r.completedAt).filter((d): d is string => !!d).sort();
      return {
        memberId,
        name: first.employeeName,
        email: first.employeeEmail,
        employeeCode: first.employeeCode,
        departmentName: first.departmentName,
        lastCompletedAt: completed.at(-1) ?? null,
        ...summarize(rs),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Rows for a status chart, in the fixed status order. */
export function statusSeries(t: StatusTally): { status: TrainingStatus; count: number }[] {
  return TRAINING_STATUSES.map((s) => ({ status: s, count: t[s] }));
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// ---------------------------------------------------------------- filters

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => !Number.isNaN(Date.parse(s)));
const optionalId = z.union([z.literal("none"), z.uuid()]).optional().catch(undefined);

/** Status filter: one status, or "pending" (not started or in progress). */
export const REPORT_STATUS_FILTERS = {
  pending: "Pending (not started or in progress)",
  not_started: "Not started",
  in_progress: "In progress",
  overdue: "Overdue",
  completed: "Completed",
  failed: "Failed assessment",
} as const;
export type ReportStatusFilter = keyof typeof REPORT_STATUS_FILTERS;
const statusFilter = z.enum(Object.keys(REPORT_STATUS_FILTERS) as [ReportStatusFilter, ...ReportStatusFilter[]]).optional().catch(undefined);

/** The statuses a status filter selects. */
export function statusesFor(f: ReportStatusFilter): TrainingStatus[] {
  return f === "pending" ? ["not_started", "in_progress"] : [f];
}

/** Report filters from search params. Invalid values are dropped, not errors. */
export const reportFiltersSchema = z
  .object({
    from: isoDate.optional().catch(undefined),
    to: isoDate.optional().catch(undefined),
    framework: optionalId,
    department: optionalId,
    status: statusFilter,
  })
  .transform((f) => (f.from && f.to && f.from > f.to ? { ...f, from: f.to, to: f.from } : f));
export type ReportFilters = z.infer<typeof reportFiltersSchema>;

export function parseReportFilters(params: Record<string, string | string[] | undefined>): ReportFilters {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
  return reportFiltersSchema.parse({
    from: one(params.from),
    to: one(params.to),
    framework: one(params.framework),
    department: one(params.department),
    status: one(params.status),
  });
}

/** The same filters as a query string, for export links. */
export function filtersQuery(f: ReportFilters): string {
  const p = new URLSearchParams();
  for (const k of ["from", "to", "framework", "department", "status"] as const) if (f[k]) p.set(k, f[k]!);
  return p.toString();
}

/** Title for exports: the pending and overdue reports are the status-filtered training report. */
export function reportTitle(f: ReportFilters): string {
  switch (f.status) {
    case "pending":
    case "not_started":
    case "in_progress":
      return "Pending training report";
    case "overdue":
      return "Overdue training report";
    case "completed":
      return "Completed training report";
    case "failed":
      return "Failed assessment report";
    default:
      return "Training completion report";
  }
}

export function describeFilters(f: ReportFilters, names: { framework?: string; department?: string }): string {
  const parts: string[] = [];
  if (f.from || f.to) parts.push(`Assigned ${f.from ?? "any date"} to ${f.to ?? "today"}`);
  if (f.framework) parts.push(`Framework: ${f.framework === "none" ? ORG_SPECIFIC : (names.framework ?? "selected")}`);
  if (f.department) parts.push(`Department: ${f.department === "none" ? NO_DEPARTMENT : (names.department ?? "selected")}`);
  if (f.status) parts.push(`Status: ${REPORT_STATUS_FILTERS[f.status]}`);
  return parts.length ? parts.join(" · ") : "All training";
}
