"use server";

import { revalidatePath } from "next/cache";
import { errorState, successState, type ActionState } from "@/lib/action-state";
import { recordAudit } from "@/lib/audit";
import { ACKNOWLEDGEMENT_STATEMENT } from "@/lib/learning/progress";
import { dbMessage } from "@/lib/db-errors";
import { requireLearner } from "@/lib/queries/learning";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/organization";

/**
 * Learner progress actions. The database functions decide everything that
 * matters — whether the lesson is assigned and unlocked, how much time has
 * really been spent, and whether it may be completed — so these only
 * authenticate the caller and pass the lesson id through.
 */

export interface LessonState {
  ok: boolean;
  secondsSpent?: number;
  minSeconds?: number;
  completed?: boolean;
  nextLessonId?: string | null;
  error?: string;
}

const invalid: LessonState = { ok: false, error: "Invalid lesson." };

export async function startLesson(lessonId: string): Promise<LessonState> {
  await requireLearner();
  const id = uuidSchema.safeParse(lessonId);
  if (!id.success) return invalid;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("start_lesson", { p_lesson: id.data });
  if (error || !data) return { ok: false, error: dbMessage(error, "This lesson could not be opened.") };
  const d = data as { seconds_spent: number; min_seconds: number; completed: boolean };
  return { ok: true, secondsSpent: d.seconds_spent, minSeconds: d.min_seconds, completed: d.completed };
}

export async function recordLessonTime(lessonId: string): Promise<LessonState> {
  await requireLearner();
  const id = uuidSchema.safeParse(lessonId);
  if (!id.success) return invalid;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("record_lesson_time", { p_lesson: id.data });
  if (error || data == null) return { ok: false, error: dbMessage(error, "Your reading time could not be saved.") };
  return { ok: true, secondsSpent: data };
}

export async function completeLesson(lessonId: string): Promise<LessonState> {
  await requireLearner();
  const id = uuidSchema.safeParse(lessonId);
  if (!id.success) return invalid;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("complete_lesson", { p_lesson: id.data });
  if (error || !data) return { ok: false, error: dbMessage(error, "The lesson could not be completed.") };
  revalidatePath("/learn", "layout");
  return { ok: true, completed: true, nextLessonId: (data as { next_lesson_id: string | null }).next_lesson_id };
}

export async function acknowledgePolicy(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireLearner();
  const id = uuidSchema.safeParse(formData.get("moduleId"));
  if (!id.success) return errorState("Invalid request.");
  if (formData.get("confirm") !== "on") return errorState("Tick the box to confirm you have read and understood the policy.");

  const supabase = await createClient();
  const { error } = await supabase.rpc("acknowledge_policy", { p_module: id.data, p_statement: ACKNOWLEDGEMENT_STATEMENT });
  if (error) {
    if (error.code !== "23514") console.error("[learning] acknowledge failed", error.message);
    return errorState(dbMessage(error, "Your acknowledgement could not be recorded."));
  }
  await recordAudit({
    action: "policy.acknowledged",
    entityType: "training_module",
    entityId: id.data,
    organizationId: ctx.organizationId,
    actorUserId: ctx.profile.id,
    metadata: { statement: ACKNOWLEDGEMENT_STATEMENT },
  });
  revalidatePath("/learn", "layout");
  return successState("Acknowledgement recorded.");
}
