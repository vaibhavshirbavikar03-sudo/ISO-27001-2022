"use server";

import { revalidatePath } from "next/cache";
import { errorState, formValues, successState, type ActionState } from "@/lib/action-state";
import { recordAudit } from "@/lib/audit";
import { requireOrgRole } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors } from "@/lib/validation/auth";
import { departmentSchema, uuidSchema } from "@/lib/validation/organization";

function dbErrorMessage(code: string | undefined): { field?: string; message: string } {
  if (code === "23505") return { field: "name", message: "A department with this name already exists." };
  if (code === "23514") return { field: "coordinatorMemberId", message: "The coordinator must be an active member with the Coordinator role." };
  return { message: "The department could not be saved." };
}

export async function saveDepartment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireOrgRole(["org_admin"]);
  const values = formValues(formData);
  const idRaw = formData.get("id");
  const id = idRaw ? uuidSchema.safeParse(idRaw) : null;
  if (id && !id.success) return errorState("Invalid request.");

  const parsed = departmentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState("Please correct the highlighted fields.", { fieldErrors: fieldErrors(parsed.error), values });

  const row = {
    name: parsed.data.name,
    description: parsed.data.description,
    coordinator_member_id: parsed.data.coordinatorMemberId,
  };
  const supabase = await createClient();
  const result = id
    ? await supabase.from("departments").update(row).eq("id", id.data).eq("organization_id", ctx.organizationId).select("id").maybeSingle()
    : await supabase.from("departments").insert({ ...row, organization_id: ctx.organizationId }).select("id").single();

  if (result.error || !result.data) {
    const { field, message } = dbErrorMessage(result.error?.code);
    if (!field) console.error("[departments] save failed", result.error?.message);
    return errorState(message, { fieldErrors: field ? { [field]: message } : undefined, values });
  }

  await recordAudit({
    action: id ? "department.updated" : "department.created",
    entityType: "department",
    entityId: result.data.id,
    organizationId: ctx.organizationId,
    actorUserId: ctx.profile.id,
    metadata: { name: row.name, coordinator_member_id: row.coordinator_member_id },
  });
  revalidatePath("/org", "layout");
  return successState(id ? "Department updated." : "Department created.");
}

export async function deleteDepartment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireOrgRole(["org_admin"]);
  const id = uuidSchema.safeParse(formData.get("id"));
  if (!id.success) return errorState("Invalid request.");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("departments")
    .delete()
    .eq("id", id.data)
    .eq("organization_id", ctx.organizationId)
    .select("id, name")
    .maybeSingle();
  if (error || !data) {
    console.error("[departments] delete failed", error?.message);
    return errorState("The department could not be deleted.");
  }

  await recordAudit({
    action: "department.deleted",
    entityType: "department",
    entityId: data.id,
    organizationId: ctx.organizationId,
    actorUserId: ctx.profile.id,
    metadata: { name: data.name },
  });
  revalidatePath("/org", "layout");
  return successState(`Department "${data.name}" deleted. Its employees are now unassigned.`);
}
