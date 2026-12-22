"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { errorState, formValues, successState, type ActionState } from "@/lib/action-state";
import { recordAudit } from "@/lib/audit";
import { requireContentManager } from "@/lib/content/access";
import { dbMessage } from "@/lib/db-errors";
import { fieldErrors } from "@/lib/validation/auth";
import { uuidSchema } from "@/lib/validation/organization";
import { questionFormObject, questionSchema, quizSizeSchema } from "@/lib/validation/questions";

/**
 * Question bank actions. Only the module's manager may call them (Super Admin
 * for platform modules, the organization's Org Admins for its own modules);
 * the database functions check the same rule and the question lifecycle.
 */

export async function saveQuestion(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const mgr = await requireContentManager(formData.get("moduleId"));
  if (!mgr) return errorState("Module not found.");
  const values = formValues(formData);
  const rawId = formData.get("questionId");
  const qid = rawId ? uuidSchema.safeParse(rawId) : null;
  if (qid && !qid.success) return errorState("Invalid request.");

  const parsed = questionSchema.safeParse(questionFormObject(formData));
  if (!parsed.success) return errorState("Please correct the highlighted fields.", { fieldErrors: fieldErrors(parsed.error), values });
  const q = parsed.data;

  const { data: id, error } = await mgr.supabase.rpc("save_question", {
    p_question: (qid?.data ?? null) as string,
    p_module: mgr.module.id,
    p_type: q.type,
    p_scenario: q.scenario,
    p_prompt: q.prompt,
    p_explanation: q.explanation,
    p_options: q.options,
    p_ai_assisted: q.aiAssisted,
  });
  if (error || !id) {
    if (error?.code !== "23514") console.error("[questions] save failed", error?.message);
    return errorState(dbMessage(error, "The question could not be saved."), { values });
  }
  await recordAudit({
    action: qid ? "assessment_question.updated" : "assessment_question.created",
    entityType: "assessment_question",
    entityId: id,
    organizationId: mgr.module.organization_id,
    actorUserId: mgr.session.profile.id,
    metadata: { module_id: mgr.module.id, type: q.type, ai_assisted: q.aiAssisted },
  });
  const base = `${mgr.scope.basePath}/${mgr.module.id}/questions`;
  revalidatePath(base);
  redirect(`${base}?saved=${qid ? "updated" : "created"}`);
}

export async function deleteQuestion(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const mgr = await requireContentManager(formData.get("moduleId"));
  const id = uuidSchema.safeParse(formData.get("questionId"));
  if (!mgr || !id.success) return errorState("Invalid request.");
  const { error } = await mgr.supabase.rpc("delete_question", { p_question: id.data });
  if (error) return errorState(dbMessage(error, "The question could not be deleted."));
  await recordAudit({
    action: "assessment_question.deleted",
    entityType: "assessment_question",
    entityId: id.data,
    organizationId: mgr.module.organization_id,
    actorUserId: mgr.session.profile.id,
    metadata: { module_id: mgr.module.id },
  });
  revalidatePath(`${mgr.scope.basePath}/${mgr.module.id}/questions`);
  return successState("Draft question deleted.");
}

export async function reviewQuestion(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const mgr = await requireContentManager(formData.get("moduleId"));
  const id = uuidSchema.safeParse(formData.get("questionId"));
  const action = formData.get("action");
  if (!mgr || !id.success || (action !== "approve" && action !== "retire")) return errorState("Invalid request.");
  const attested = formData.get("aiAttested") === "on";
  const { error } = await mgr.supabase.rpc("review_question", { p_question: id.data, p_action: action, p_ai_attested: attested });
  if (error) return errorState(dbMessage(error, "The question could not be updated."));
  await recordAudit({
    action: action === "approve" ? "assessment_question.approved" : "assessment_question.retired",
    entityType: "assessment_question",
    entityId: id.data,
    organizationId: mgr.module.organization_id,
    actorUserId: mgr.session.profile.id,
    metadata: { module_id: mgr.module.id, ...(action === "approve" ? { ai_attested: attested } : {}) },
  });
  revalidatePath(`${mgr.scope.basePath}/${mgr.module.id}/questions`);
  return successState(action === "approve" ? "Question approved. It can now appear in assessments." : "Question retired. It no longer appears in new attempts.");
}

export async function setModuleQuiz(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const mgr = await requireContentManager(formData.get("moduleId"));
  if (!mgr) return errorState("Module not found.");
  const n = quizSizeSchema.safeParse(formData.get("questionCount"));
  if (!n.success) return errorState(n.error.issues[0].message, { fieldErrors: { questionCount: n.error.issues[0].message }, values: formValues(formData) });
  const { error } = await mgr.supabase.rpc("set_module_quiz", { p_module: mgr.module.id, p_question_count: n.data });
  if (error) return errorState(dbMessage(error, "The setting could not be saved."));
  await recordAudit({
    action: "training_module.quiz_updated",
    entityType: "training_module",
    entityId: mgr.module.id,
    organizationId: mgr.module.organization_id,
    actorUserId: mgr.session.profile.id,
    metadata: { question_count: n.data },
  });
  revalidatePath(`${mgr.scope.basePath}/${mgr.module.id}/questions`);
  return successState(n.data === 0 ? "This module will not add questions to assessments." : `Assessments draw up to ${n.data} questions from this module.`);
}
