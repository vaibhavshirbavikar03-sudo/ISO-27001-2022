import "server-only";
import { chunk, fetchRows } from "@/lib/supabase/paginate";
import { createClient } from "@/lib/supabase/server";
import { completionRate } from "@/lib/validation/assignments";

/** Status counts as returned by the *_summary views. */
export interface StatusCounts {
  total: number;
  not_started: number;
  in_progress: number;
  completed: number;
  overdue: number;
  failed: number;
}

export const EMPTY_COUNTS: StatusCounts = { total: 0, not_started: 0, in_progress: 0, completed: 0, overdue: 0, failed: 0 };

export function addCounts(rows: readonly Partial<StatusCounts>[]): StatusCounts {
  const out = { ...EMPTY_COUNTS };
  for (const r of rows) {
    for (const k of Object.keys(out) as (keyof StatusCounts)[]) out[k] += r[k] ?? 0;
  }
  return out;
}

export function pendingOf(c: StatusCounts): number {
  return c.not_started + c.in_progress;
}

export function rateOf(c: StatusCounts): number | null {
  return completionRate(c.completed, c.total);
}

const SUMMARY = "total, not_started, in_progress, completed, overdue, failed";

/**
 * Assignments visible to the caller with status counts. RLS scopes both the
 * assignments and the counted rows (Org Admin: organization; coordinator:
 * their departments' employees only).
 */
export async function assignmentsWithCounts(organizationId: string, opts: { includeCancelled?: boolean } = {}) {
  const supabase = await createClient();
  let query = supabase
    .from("training_assignments")
    .select("id, title, target_type, assigned_on, due_on, status, pass_percentage, certificate_enabled, created_at, framework:frameworks(name, code)")
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (!opts.includeCancelled) query = query.eq("status", "active");
  const [{ data: assignments, error }, { data: summaries }] = await Promise.all([
    query,
    supabase.from("assignment_summary").select(`assignment_id, ${SUMMARY}`).eq("organization_id", organizationId).limit(1000),
  ]);
  if (error) throw new Error("Failed to load assignments");
  const byId = new Map((summaries ?? []).map((s) => [s.assignment_id, s]));
  return (assignments ?? []).map((a) => {
    const s = byId.get(a.id);
    return { ...a, counts: s ? addCounts([s as Partial<StatusCounts>]) : { ...EMPTY_COUNTS } };
  });
}

/** Organization-wide (or, for coordinators, department-wide) totals per department. */
export async function departmentSummaries(organizationId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("department_training_summary").select(`department_id, ${SUMMARY}`).eq("organization_id", organizationId);
  return (data ?? []).map((d) => ({ departmentId: d.department_id, counts: addCounts([d as Partial<StatusCounts>]) }));
}

export async function frameworkSummaries(organizationId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("framework_training_summary").select(`framework_id, ${SUMMARY}`).eq("organization_id", organizationId);
  return (data ?? []).map((d) => ({ frameworkId: d.framework_id, counts: addCounts([d as Partial<StatusCounts>]) }));
}

/** Largest organization size the assignment detail view reads in full. */
const ASSIGNEE_LIMIT = 20000;

/** Assignee rows for one assignment, with names and departments (RLS-scoped). */
export async function assignmentAssignees(assignmentId: string) {
  const supabase = await createClient();
  const { data, error } = await fetchRows(
    (from, to) =>
      supabase
        .from("assignment_progress")
        .select("id, member_id, user_id, status, effective_status, started_at, completed_at, last_reminded_at, created_at")
        .eq("assignment_id", assignmentId)
        .order("created_at")
        .order("id")
        .range(from, to),
    ASSIGNEE_LIMIT,
  );
  if (error) throw new Error("Failed to load assignees");
  const rows = data;
  if (!rows.length) return [];
  const [memberPages, { data: results }] = await Promise.all([
    Promise.all(
      chunk(rows.map((r) => r.member_id as string)).map((ids) =>
        supabase
          .from("organization_members")
          .select("id, status, employee_code, user:users!organization_members_user_id_fkey(full_name, email), department:departments!organization_members_department_fkey(id, name)")
          .in("id", ids),
      ),
    ),
    fetchRows(
      (from, to) =>
        supabase
          .from("assessment_results")
          .select("user_assignment_id, attempts, best_score")
          .eq("assignment_id", assignmentId)
          .order("user_assignment_id")
          .range(from, to),
      ASSIGNEE_LIMIT,
    ),
  ]);
  const members = memberPages.flatMap((p) => p.data ?? []);
  const byId = new Map((members ?? []).map((m) => [m.id, m]));
  const scores = new Map((results ?? []).map((r) => [r.user_assignment_id, r]));
  return rows
    .map((r) => {
      const m = byId.get(r.member_id as string);
      return {
        id: r.id as string,
        memberId: r.member_id as string,
        status: r.status as string,
        effectiveStatus: (r.effective_status as string) ?? "not_started",
        startedAt: r.started_at,
        completedAt: r.completed_at,
        lastRemindedAt: r.last_reminded_at,
        name: m?.user?.full_name || m?.user?.email || "Unknown",
        email: m?.user?.email ?? "",
        memberStatus: m?.status ?? "inactive",
        department: m?.department?.name ?? null,
        departmentId: m?.department?.id ?? null,
        attempts: scores.get(r.id as string)?.attempts ?? 0,
        bestScore: scores.get(r.id as string)?.best_score ?? null,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Modules of an assignment in order. */
export async function assignmentModules(assignmentId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("assignment_modules")
    .select("module_id, sort_order, module:training_modules(id, title, module_type, estimated_minutes, organization_id)")
    .eq("assignment_id", assignmentId)
    .order("sort_order");
  return (data ?? []).map((r) => ({ id: r.module_id, title: r.module?.title ?? "Module no longer available", type: r.module?.module_type ?? "course", minutes: r.module?.estimated_minutes ?? null, custom: Boolean(r.module?.organization_id) }));
}

/** Count of the caller's unread notifications (RLS: own rows only). */
export async function unreadNotificationCount(): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  return count ?? 0;
}
