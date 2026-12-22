"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { errorState, type ActionState } from "@/lib/action-state";
import { recordAudit } from "@/lib/audit";
import { dbMessage } from "@/lib/db-errors";
import { requireLearner } from "@/lib/queries/learning";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/organization";

/**
 * Learner assessment actions. Question selection, shuffling, timing, scoring
 * and the attempt limit all live in the database functions; these only
 * authenticate the caller, validate ids and record the audit trail.
 */

export async function startAssessment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireLearner();
  const id = uuidSchema.safeParse(formData.get("assignmentId"));
  if (!id.success) return errorState("Invalid request.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("start_assessment", { p_assignment: id.data });
  if (error || !data) {
    if (error && error.code !== "23514") console.error("[assessments] start failed", error.message);
    return errorState(dbMessage(error, "The assessment could not be started."));
  }
  await recordAudit({
    action: "assessment.started",
    entityType: "assessment_attempt",
    entityId: data,
    organizationId: ctx.organizationId,
    actorUserId: ctx.profile.id,
    metadata: { assignment_id: id.data },
  });
  revalidatePath("/learn", "layout");
  redirect(`/learn/attempts/${data}`);
}

const answerSchema = z.object({
  attemptId: uuidSchema,
  questionId: uuidSchema,
  selected: z.array(uuidSchema).max(10),
});

export async function saveAnswer(attemptId: string, questionId: string, selected: string[]): Promise<{ ok: boolean; error?: string }> {
  await requireLearner();
  const parsed = answerSchema.safeParse({ attemptId, questionId, selected });
  if (!parsed.success) return { ok: false, error: "Invalid answer." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_attempt_answer", {
    p_attempt: parsed.data.attemptId,
    p_question: parsed.data.questionId,
    p_selected: parsed.data.selected,
  });
  if (error) return { ok: false, error: dbMessage(error, "Your answer could not be saved.") };
  return { ok: true };
}

export async function submitAssessment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireLearner();
  const id = uuidSchema.safeParse(formData.get("attemptId"));
  if (!id.success) return errorState("Invalid request.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_assessment", { p_attempt: id.data });
  if (error || !data) {
    if (error && error.code !== "23514") console.error("[assessments] submit failed", error.message);
    return errorState(dbMessage(error, "The assessment could not be submitted."));
  }
  const d = data as { status: string; score_percent: number; passed: boolean };
  await recordAudit({
    action: "assessment.submitted",
    entityType: "assessment_attempt",
    entityId: id.data,
    organizationId: ctx.organizationId,
    actorUserId: ctx.profile.id,
    metadata: { status: d.status, score_percent: d.score_percent, passed: d.passed },
  });
  revalidatePath("/learn", "layout");
  redirect(`/learn/attempts/${id.data}/result`);
}
