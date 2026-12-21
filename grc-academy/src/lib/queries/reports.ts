import "server-only";
import { statusesFor, type ReportFilters, type ReportRow } from "@/lib/reports/aggregate";
import { fetchRows } from "@/lib/supabase/paginate";
import { createClient } from "@/lib/supabase/server";
import { isTrainingStatus } from "@/lib/validation/assignments";

/** Hard cap so one request cannot pull an unbounded table. */
export const REPORT_ROW_LIMIT = 20000;

/**
 * Report rows for the caller's organization. RLS on the view limits Org Admins
 * to their organization and coordinators to their departments' employees.
 */
export async function reportRows(organizationId: string, f: ReportFilters): Promise<{ rows: ReportRow[]; truncated: boolean }> {
  const supabase = await createClient();
  const { data, error } = await fetchRows((from, to) => {
  let q = supabase
    .from("report_training_rows")
    .select(
      "user_assignment_id, assignment_id, assignment_title, assigned_on, due_on, framework_id, framework_name, department_id, department_name, member_id, employee_name, employee_email, employee_code, effective_status, started_at, completed_at, attempts, best_score, certificate_no, certificate_status",
    )
    .eq("organization_id", organizationId)
    .order("assigned_on", { ascending: false })
    .order("user_assignment_id")
    .range(from, to);
  if (f.from) q = q.gte("assigned_on", f.from);
  if (f.to) q = q.lte("assigned_on", f.to);
  if (f.framework === "none") q = q.is("framework_id", null);
  else if (f.framework) q = q.eq("framework_id", f.framework);
  if (f.department === "none") q = q.is("department_id", null);
  else if (f.department) q = q.eq("department_id", f.department);
  if (f.status) q = q.in("effective_status", statusesFor(f.status));
  return q;
  }, REPORT_ROW_LIMIT + 1);
  if (error) throw new Error("Failed to load report data");
  const all = data ?? [];
  return {
    truncated: all.length > REPORT_ROW_LIMIT,
    rows: all.slice(0, REPORT_ROW_LIMIT).map((r) => ({
      userAssignmentId: r.user_assignment_id!,
      assignmentId: r.assignment_id!,
      assignmentTitle: r.assignment_title!,
      assignedOn: r.assigned_on!,
      dueOn: r.due_on!,
      frameworkId: r.framework_id,
      frameworkName: r.framework_name,
      departmentId: r.department_id,
      departmentName: r.department_name,
      memberId: r.member_id!,
      employeeName: r.employee_name ?? "Unknown",
      employeeEmail: r.employee_email ?? "",
      employeeCode: r.employee_code,
      status: isTrainingStatus(r.effective_status) ? r.effective_status : "not_started",
      startedAt: r.started_at,
      completedAt: r.completed_at,
      attempts: r.attempts ?? 0,
      bestScore: r.best_score === null ? null : Number(r.best_score),
      certificateNo: r.certificate_no,
      certificateStatus: r.certificate_status,
    })),
  };
}

/** Filter choices: frameworks the organization uses and departments the caller can see. */
export async function reportFilterOptions(organizationId: string) {
  const supabase = await createClient();
  const [{ data: departments }, { data: frameworks }] = await Promise.all([
    supabase.from("departments").select("id, name").eq("organization_id", organizationId).order("name"),
    supabase.from("training_assignments").select("framework:frameworks(id, name)").eq("organization_id", organizationId).not("framework_id", "is", null).limit(1000),
  ]);
  const fw = new Map<string, string>();
  for (const a of frameworks ?? []) if (a.framework) fw.set(a.framework.id, a.framework.name);
  return {
    departments: departments ?? [],
    frameworks: [...fw.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)),
  };
}
