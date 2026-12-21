import "server-only";
import { fetchRows } from "@/lib/supabase/paginate";
import { createClient } from "@/lib/supabase/server";
import type { QuestionType } from "@/lib/validation/questions";

/** The signed-in learner's assessment state per assignment (no question content). */
export interface LearnerAssessment {
  userAssignmentId: string;
  assignmentId: string;
  hasAssessment: boolean;
  questionCount: number;
  timeLimitMinutes: number | null;
  passPercentage: number;
  maxAttempts: number;
  attemptsUsed: number;
  bestScore: number | null;
  passed: boolean;
  openAttemptId: string | null;
  openExpiresAt: string | null;
}

export async function myAssessments(): Promise<Map<string, LearnerAssessment>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_assessments");
  if (error) throw new Error("Failed to load your assessments");
  return new Map(
    (data ?? []).map((r) => [
      r.assignment_id,
      {
        userAssignmentId: r.user_assignment_id,
        assignmentId: r.assignment_id,
        hasAssessment: r.has_assessment,
        questionCount: r.question_count,
        timeLimitMinutes: r.time_limit_minutes,
        passPercentage: r.pass_percentage,
        maxAttempts: r.max_attempts,
        attemptsUsed: r.attempts_used,
        bestScore: r.best_score === null ? null : Number(r.best_score),
        passed: r.passed,
        openAttemptId: r.open_attempt_id,
        openExpiresAt: r.open_expires_at,
      },
    ]),
  );
}

export interface AttemptSummary {
  id: string;
  assignmentId: string;
  assignmentTitle: string;
  attemptNo: number;
  status: "in_progress" | "submitted" | "expired";
  startedAt: string;
  submittedAt: string | null;
  totalQuestions: number | null;
  correctCount: number | null;
  scorePercent: number | null;
  passPercentage: number;
  passed: boolean | null;
}

/** The learner's own attempts (RLS: own rows), newest first. */
export async function myAttempts(userId: string): Promise<AttemptSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("assessment_attempts")
    .select(
      "id, assignment_id, attempt_no, status, started_at, submitted_at, total_questions, correct_count, score_percent, pass_percentage, passed, assignment:training_assignments(title)",
    )
    .eq("user_id", userId)
    .order("started_at", { ascending: false })
    .limit(200);
  if (error) throw new Error("Failed to load your attempts");
  return (data ?? []).map(toSummary);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toSummary(r: any): AttemptSummary {
  return {
    id: r.id,
    assignmentId: r.assignment_id,
    assignmentTitle: r.assignment?.title ?? "Training",
    attemptNo: r.attempt_no,
    status: r.status,
    startedAt: r.started_at,
    submittedAt: r.submitted_at,
    totalQuestions: r.total_questions,
    correctCount: r.correct_count,
    scorePercent: r.score_percent === null ? null : Number(r.score_percent),
    passPercentage: r.pass_percentage,
    passed: r.passed,
  };
}

export interface AttemptQuestion {
  id: string;
  position: number;
  type: QuestionType;
  scenario: string | null;
  prompt: string;
  selected: string[];
  options: { id: string; text: string }[];
}

export interface AttemptView {
  id: string;
  assignmentId: string;
  status: "in_progress" | "submitted" | "expired";
  attemptNo: number;
  expiresAt: string | null;
  serverNow: string;
  passPercentage: number;
  questions: AttemptQuestion[];
}

/** An attempt for answering. The database never includes answer keys here. */
export async function getAttempt(attemptId: string): Promise<AttemptView | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_attempt", { p_attempt: attemptId });
  if (error || !data) return null;
  const d = data as Record<string, unknown>;
  return {
    id: d.id as string,
    assignmentId: d.assignment_id as string,
    status: d.status as AttemptView["status"],
    attemptNo: d.attempt_no as number,
    expiresAt: (d.expires_at as string | null) ?? null,
    serverNow: d.server_now as string,
    passPercentage: d.pass_percentage as number,
    questions: ((d.questions as AttemptQuestion[]) ?? []).map((q) => ({ ...q, selected: q.selected ?? [] })),
  };
}

export interface ResultQuestion {
  id: string;
  position: number;
  type: QuestionType;
  scenario: string | null;
  prompt: string;
  is_correct: boolean;
  explanation: string | null;
  options: { id: string; text: string; selected: boolean; correct: boolean | null }[];
}

export interface AttemptResult {
  id: string;
  assignmentId: string;
  status: "submitted" | "expired";
  attemptNo: number;
  attemptsUsed: number;
  maxAttempts: number;
  startedAt: string;
  submittedAt: string | null;
  totalQuestions: number;
  correctCount: number;
  scorePercent: number;
  passPercentage: number;
  passed: boolean;
  answersRevealed: boolean;
  questions: ResultQuestion[];
}

export async function getAttemptResult(attemptId: string): Promise<AttemptResult | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_attempt_result", { p_attempt: attemptId });
  if (error || !data) return null;
  const d = data as Record<string, unknown>;
  return {
    id: d.id as string,
    assignmentId: d.assignment_id as string,
    status: d.status as AttemptResult["status"],
    attemptNo: d.attempt_no as number,
    attemptsUsed: d.attempts_used as number,
    maxAttempts: d.max_attempts as number,
    startedAt: d.started_at as string,
    submittedAt: (d.submitted_at as string | null) ?? null,
    totalQuestions: (d.total_questions as number) ?? 0,
    correctCount: (d.correct_count as number) ?? 0,
    scorePercent: Number(d.score_percent ?? 0),
    passPercentage: d.pass_percentage as number,
    passed: Boolean(d.passed),
    answersRevealed: Boolean(d.answers_revealed),
    questions: (d.questions as ResultQuestion[]) ?? [],
  };
}

export interface OrgAttemptRow extends AttemptSummary {
  memberName: string;
  departmentName: string | null;
}

/** Attempts visible to an org admin or coordinator (RLS scopes the rows). */
export async function orgAttempts(
  organizationId: string,
  filters: { assignmentId?: string; outcome?: "passed" | "failed" | "in_progress" },
  limit = 500,
): Promise<OrgAttemptRow[]> {
  const supabase = await createClient();
  const { data, error } = await fetchRows((from, to) => {
  let q = supabase
    .from("assessment_attempts")
    .select(
      "id, assignment_id, attempt_no, status, started_at, submitted_at, total_questions, correct_count, score_percent, pass_percentage, passed, assignment:training_assignments!inner(title, organization_id), member:organization_members(user:users!organization_members_user_id_fkey(full_name, email), department:departments!organization_members_department_fkey(name))",
    )
    .eq("assignment.organization_id", organizationId)
    .order("started_at", { ascending: false })
    .order("id")
    .range(from, to);
  if (filters.assignmentId) q = q.eq("assignment_id", filters.assignmentId);
  if (filters.outcome === "passed") q = q.eq("passed", true);
  if (filters.outcome === "failed") q = q.eq("passed", false);
  if (filters.outcome === "in_progress") q = q.eq("status", "in_progress");
  return q;
  }, limit);
  if (error) throw new Error("Failed to load assessment results");
  return (data ?? []).map((r) => ({
    ...toSummary(r),
    memberName: r.member?.user?.full_name || r.member?.user?.email || "Former member",
    departmentName: r.member?.department?.name ?? null,
  }));
}

/** Best score per user_assignment, for assignee tables. */
export async function bestScores(assignmentId: string): Promise<Map<string, { best: number | null; attempts: number; passed: boolean }>> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("assessment_results")
    .select("user_assignment_id, attempts, best_score, passed")
    .eq("assignment_id", assignmentId);
  return new Map(
    (data ?? []).map((r) => [
      r.user_assignment_id!,
      { best: r.best_score === null ? null : Number(r.best_score), attempts: r.attempts ?? 0, passed: Boolean(r.passed) },
    ]),
  );
}
