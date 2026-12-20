"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { errorState, formValues, successState, type ActionState } from "@/lib/action-state";
import { recordAudit } from "@/lib/audit";
import { requireOrgRole } from "@/lib/auth/guards";
import { dbMessage } from "@/lib/db-errors";
import { createClient } from "@/lib/supabase/server";
import { addTargetsSchema, assignmentFormObject, assignmentSchema, assignmentSettingsSchema } from "@/lib/validation/assignments";
import { fieldErrors } from "@/lib/validation/auth";
import { uuidSchema } from "@/lib/validation/organization";

/**
 * Training assignment actions. Each one re-checks the caller's role here, and
 * the database functions check it again (with RLS on every table), so a
 * forged request cannot assign, change or remind outside the caller's scope.
 */

export async function createAssignment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireOrgRole(["org_admin"]);
  const values = formValues(formData);
  const parsed = assignmentSchema.safeParse(assignmentFormObject(formData));
  if (!parsed.success) return errorState("Please correct the highlighted fields.", { fieldErrors: fieldErrors(parsed.error), values });
  const d = parsed.data;

  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("create_training_assignment", {
    p_org: ctx.organizationId,
    p_title: d.title,
    p_description: d.description,
    p_framework: d.frameworkId as string, // null is accepted by the function
    p_module_ids: d.moduleIds,
    p_target: d.target,
    p_department_ids: d.target === "departments" ? d.departmentIds : [],
    p_member_ids: d.target === "individuals" ? d.memberIds : [],
    p_assigned_on: d.assignedOn,
    p_due_on: d.dueOn,
    p_pass_percentage: d.passPercentage,
    p_max_attempts: d.maxAttempts,
    p_certificate_enabled: d.certificateEnabled,
  });
  if (error || !id) {
    if (error?.code !== "23514") console.error("[assignments] create failed", error?.message);
    return errorState(dbMessage(error, "The assignment could not be created."), { values });
  }
  if (d.timeLimitMinutes !== null) {
    const { error: tlError } = await supabase.from("training_assignments").update({ time_limit_minutes: d.timeLimitMinutes }).eq("id", id);
    if (tlError) console.error("[assignments] time limit failed", tlError.message);
  }

  const { count } = await supabase.from("user_assignments").select("id", { count: "exact", head: true }).eq("assignment_id", id);
  await recordAudit({
    action: "assignment.created",
    entityType: "training_assignment",
    entityId: id,
    organizationId: ctx.organizationId,
    actorUserId: ctx.profile.id,
    metadata: {
      title: d.title,
      target: d.target,
      modules: d.moduleIds.length,
      assignees: count ?? 0,
      assigned_on: d.assignedOn,
      due_on: d.dueOn,
      pass_percentage: d.passPercentage,
      max_attempts: d.maxAttempts,
      time_limit_minutes: d.timeLimitMinutes,
      certificate_enabled: d.certificateEnabled,
    },
  });
  revalidatePath("/org", "layout");
  redirect(`/org/assignments/${id}?created=1`);
}

export async function updateAssignmentSettings(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireOrgRole(["org_admin"]);
  const values = formValues(formData);
  const id = uuidSchema.safeParse(formData.get("id"));
  if (!id.success) return errorState("Invalid request.");
  const parsed = assignmentSettingsSchema.safeParse(assignmentFormObject(formData));
  if (!parsed.success) return errorState("Please correct the highlighted fields.", { fieldErrors: fieldErrors(parsed.error), values });
  const d = parsed.data;

  const supabase = await createClient();
  const { data: before } = await supabase
    .from("training_assignments")
    .select("id, assigned_on, due_on, pass_percentage, max_attempts, time_limit_minutes, certificate_enabled, status")
    .eq("id", id.data)
    .eq("organization_id", ctx.organizationId)
    .maybeSingle();
  if (!before) return errorState("Assignment not found.");
  if (before.status !== "active") return errorState("Cancelled assignments cannot be changed.");
  if (d.dueOn < before.assigned_on) return errorState("Please correct the highlighted fields.", { fieldErrors: { dueOn: "The deadline must be on or after the assignment date." }, values });

  const { data, error } = await supabase
    .from("training_assignments")
    .update({
      title: d.title,
      description: d.description,
      due_on: d.dueOn,
      pass_percentage: d.passPercentage,
      max_attempts: d.maxAttempts,
      time_limit_minutes: d.timeLimitMinutes,
      certificate_enabled: d.certificateEnabled,
    })
    .eq("id", id.data)
    .eq("organization_id", ctx.organizationId)
    .select("id")
    .maybeSingle();
  if (error || !data) {
    console.error("[assignments] update failed", error?.message);
    return errorState(dbMessage(error, "The assignment could not be updated."), { values });
  }

  const changes: Record<string, string | number | boolean> = {};
  if (before.due_on !== d.dueOn) changes.due_on = d.dueOn;
  if (before.pass_percentage !== d.passPercentage) changes.pass_percentage = d.passPercentage;
  if (before.max_attempts !== d.maxAttempts) changes.max_attempts = d.maxAttempts;
  if (before.time_limit_minutes !== d.timeLimitMinutes) changes.time_limit_minutes = d.timeLimitMinutes ?? "none";
  if (before.certificate_enabled !== d.certificateEnabled) changes.certificate_enabled = d.certificateEnabled;
  await recordAudit({
    action: "assignment.updated",
    entityType: "training_assignment",
    entityId: id.data,
    organizationId: ctx.organizationId,
    actorUserId: ctx.profile.id,
    metadata: { title: d.title, ...changes },
  });
  revalidatePath("/org", "layout");
  return successState("Assignment settings saved.");
}

export async function addAssignees(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireOrgRole(["org_admin"]);
  const id = uuidSchema.safeParse(formData.get("id"));
  if (!id.success) return errorState("Invalid request.");
  const parsed = addTargetsSchema.safeParse(assignmentFormObject(formData));
  if (!parsed.success) return errorState(parsed.error.issues[0]?.message ?? "Invalid selection.");

  const supabase = await createClient();
  const { data: added, error } = await supabase.rpc("add_assignment_targets", {
    p_assignment: id.data,
    p_department_ids: parsed.data.departmentIds,
    p_member_ids: parsed.data.memberIds,
  });
  if (error) {
    if (error.code !== "23514") console.error("[assignments] add targets failed", error.message);
    return errorState(dbMessage(error, "People could not be added to this assignment."));
  }
  await recordAudit({
    action: "assignment.assignees_added",
    entityType: "training_assignment",
    entityId: id.data,
    organizationId: ctx.organizationId,
    actorUserId: ctx.profile.id,
    metadata: { departments: parsed.data.departmentIds.length, members: parsed.data.memberIds.length, added: added ?? 0 },
  });
  revalidatePath("/org", "layout");
  return successState(added ? `${added} ${added === 1 ? "person" : "people"} added.` : "Everyone selected was already assigned.");
}

export async function removeAssignee(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireOrgRole(["org_admin"]);
  const id = uuidSchema.safeParse(formData.get("userAssignmentId"));
  if (!id.success) return errorState("Invalid request.");

  const supabase = await createClient();
  const { data: row } = await supabase.from("user_assignments").select("assignment_id, user_id").eq("id", id.data).maybeSingle();
  const { error } = await supabase.rpc("remove_assignee", { p_user_assignment: id.data });
  if (error || !row) {
    if (error?.code !== "23514") console.error("[assignments] remove failed", error?.message);
    return errorState(dbMessage(error, "The person could not be removed."));
  }
  await recordAudit({
    action: "assignment.assignee_removed",
    entityType: "training_assignment",
    entityId: row.assignment_id,
    organizationId: ctx.organizationId,
    actorUserId: ctx.profile.id,
    metadata: { user_id: row.user_id },
  });
  revalidatePath("/org", "layout");
  return successState("Removed from the assignment.");
}

export async function cancelAssignment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireOrgRole(["org_admin"]);
  const id = uuidSchema.safeParse(formData.get("id"));
  if (!id.success) return errorState("Invalid request.");

  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_training_assignment", { p_assignment: id.data });
  if (error) {
    if (error.code !== "23514") console.error("[assignments] cancel failed", error.message);
    return errorState(dbMessage(error, "The assignment could not be cancelled."));
  }
  await recordAudit({
    action: "assignment.cancelled",
    entityType: "training_assignment",
    entityId: id.data,
    organizationId: ctx.organizationId,
    actorUserId: ctx.profile.id,
  });
  revalidatePath("/org", "layout");
  return successState("Assignment cancelled. Assignees have been notified.");
}

/**
 * Remind everyone still pending on an assignment, or one person. Org Admins
 * may remind anyone; coordinators only employees of departments they
 * coordinate (the database enforces this, and throttles to one per 24 hours).
 */
export async function sendReminders(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireOrgRole(["org_admin", "coordinator"]);
  const id = uuidSchema.safeParse(formData.get("id"));
  if (!id.success) return errorState("Invalid request.");
  const memberRaw = formData.get("memberId");
  const member = memberRaw ? uuidSchema.safeParse(memberRaw) : null;
  if (member && !member.success) return errorState("Invalid request.");

  const supabase = await createClient();
  const { data: sent, error } = await supabase.rpc("send_assignment_reminders", {
    p_assignment: id.data,
    p_member_ids: member ? [member.data] : undefined,
  });
  if (error) {
    if (error.code !== "23514") console.error("[assignments] reminders failed", error.message);
    return errorState(dbMessage(error, "Reminders could not be sent."));
  }
  if (sent) {
    await recordAudit({
      action: "assignment.reminded",
      entityType: "training_assignment",
      entityId: id.data,
      organizationId: ctx.organizationId,
      actorUserId: ctx.profile.id,
      metadata: { sent, role: ctx.role, ...(member ? { member_id: member.data } : {}) },
    });
  }
  revalidatePath(ctx.role === "org_admin" ? "/org" : "/coordinator", "layout");
  if (!sent) return successState("No reminders sent: everyone pending was already reminded in the last 24 hours.");
  return successState(`${sent} ${sent === 1 ? "reminder" : "reminders"} sent.`);
}
