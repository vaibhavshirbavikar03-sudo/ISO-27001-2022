import "server-only";
import { requireOrgRole } from "@/lib/auth/guards";
import { combinedPercent, moduleProgress, type LessonRef, type ModuleProgress } from "@/lib/learning/progress";
import { createClient } from "@/lib/supabase/server";
import { effectiveStatus, todayUtc, type TrainingStatus } from "@/lib/validation/assignments";

/** Roles that can be assigned training and use the learner portal. */
export const LEARNER_ROLES = ["employee", "coordinator", "org_admin"] as const;

export function requireLearner() {
  return requireOrgRole(LEARNER_ROLES);
}

export interface LearnerModule {
  id: string;
  title: string;
  summary: string | null;
  type: string;
  minutes: number | null;
  frameworkName: string | null;
  progress: ModuleProgress;
}

export interface LearnerAssignment {
  /** user_assignments.id */
  id: string;
  assignmentId: string;
  title: string;
  description: string;
  assignedOn: string;
  dueOn: string;
  status: TrainingStatus;
  assignmentStatus: string;
  startedAt: string | null;
  completedAt: string | null;
  passPercentage: number;
  certificateEnabled: boolean;
  modules: LearnerModule[];
  percent: number;
}

/**
 * Everything the learner portal shows for the signed-in user: their released
 * assignments (RLS: own rows only), the modules in each, and their progress.
 */
export async function learnerOverview(userId: string): Promise<LearnerAssignment[]> {
  const supabase = await createClient();
  const { data: rows, error } = await supabase
    .from("user_assignments")
    .select(
      "id, assignment_id, status, started_at, completed_at, assignment:training_assignments!inner(title, description, assigned_on, due_on, status, pass_percentage, certificate_enabled)",
    )
    .eq("user_id", userId)
    .limit(500);
  if (error) throw new Error("Failed to load your training");
  if (!rows?.length) return [];

  const assignmentIds = rows.map((r) => r.assignment_id);
  const { data: links } = await supabase
    .from("assignment_modules")
    .select(
      "assignment_id, module_id, sort_order, module:training_modules(id, title, summary, module_type, estimated_minutes, version:framework_versions(framework:frameworks(name)))",
    )
    .in("assignment_id", assignmentIds)
    .order("sort_order");
  const moduleIds = [...new Set((links ?? []).map((l) => l.module_id))];

  const [{ data: lessons }, { data: progress }, { data: acks }] = moduleIds.length
    ? await Promise.all([
        supabase.from("training_lessons").select("id, module_id, title, sort_order, min_seconds").in("module_id", moduleIds),
        supabase.from("lesson_progress").select("lesson_id, seconds_spent, completed_at").eq("user_id", userId).in("module_id", moduleIds),
        supabase.from("module_acknowledgements").select("module_id").eq("user_id", userId).in("module_id", moduleIds),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }];

  const lessonRefs: LessonRef[] = (lessons ?? []).map((l) => ({
    id: l.id,
    moduleId: l.module_id,
    title: l.title,
    sortOrder: l.sort_order,
    minSeconds: l.min_seconds,
  }));
  const progressMap = new Map((progress ?? []).map((p) => [p.lesson_id, { completed: p.completed_at !== null, secondsSpent: p.seconds_spent }]));
  const acked = new Set((acks ?? []).map((a) => a.module_id));

  const moduleCache = new Map<string, LearnerModule>();
  const today = todayUtc();
  return rows
    .map((r) => {
      const a = r.assignment;
      const modules = (links ?? [])
        .filter((l) => l.assignment_id === r.assignment_id && l.module)
        .map((l) => {
          const cached = moduleCache.get(l.module_id);
          if (cached) return cached;
          const m = l.module!;
          const isPolicy = m.module_type === "policy";
          const lm: LearnerModule = {
            id: m.id,
            title: m.title,
            summary: m.summary,
            type: m.module_type,
            minutes: m.estimated_minutes,
            frameworkName: m.version?.framework?.name ?? null,
            progress: moduleProgress(m.id, isPolicy, lessonRefs, progressMap, acked.has(m.id)),
          };
          moduleCache.set(m.id, lm);
          return lm;
        });
      return {
        id: r.id,
        assignmentId: r.assignment_id,
        title: a.title,
        description: a.description,
        assignedOn: a.assigned_on,
        dueOn: a.due_on,
        status: effectiveStatus(r.status, a.due_on, today),
        assignmentStatus: a.status,
        startedAt: r.started_at,
        completedAt: r.completed_at,
        passPercentage: a.pass_percentage,
        certificateEnabled: a.certificate_enabled,
        modules,
        percent: r.status === "completed" ? 100 : combinedPercent(modules.map((m) => m.progress)),
      };
    })
    .sort((x, y) => (x.dueOn < y.dueOn ? -1 : x.dueOn > y.dueOn ? 1 : x.title.localeCompare(y.title)));
}

/** Active (not cancelled) assignments still to do, soonest deadline first. */
export function pendingAssignments(all: LearnerAssignment[]) {
  return all.filter((a) => a.assignmentStatus === "active" && (a.status === "not_started" || a.status === "in_progress" || a.status === "overdue"));
}

/** The modules the learner may currently take (in an active assignment). */
export function activeModule(all: LearnerAssignment[], moduleId: string) {
  const assignments = all.filter((a) => a.assignmentStatus === "active" && a.modules.some((m) => m.id === moduleId));
  if (!assignments.length) return null;
  const found = assignments[0].modules.find((m) => m.id === moduleId)!;
  return { module: found, assignments };
}
