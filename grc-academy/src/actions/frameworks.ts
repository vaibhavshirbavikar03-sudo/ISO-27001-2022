"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { errorState, formValues, successState, type ActionState } from "@/lib/action-state";
import { recordAudit, type AuditAction } from "@/lib/audit";
import { requireSuperAdmin } from "@/lib/auth/guards";
import { dbMessage } from "@/lib/db-errors";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors } from "@/lib/validation/auth";
import {
  categorySchema,
  frameworkSchema,
  frameworkUpdateSchema,
  moduleSchema,
  statusChangeSchema,
  versionSchema,
} from "@/lib/validation/framework";
import { uuidSchema } from "@/lib/validation/organization";

const INVALID = "Please correct the highlighted fields.";

function refresh() {
  revalidatePath("/admin", "layout");
  revalidatePath("/org", "layout");
}

async function audit(actorId: string, action: AuditAction, entityType: string, entityId: string, metadata: Record<string, string | number | boolean | null> = {}) {
  await recordAudit({ action, entityType, entityId, actorUserId: actorId, metadata });
}

// ---------------------------------------------------------------- categories
export async function saveCategory(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile } = await requireSuperAdmin();
  const values = formValues(formData);
  const id = formData.get("id") ? uuidSchema.safeParse(formData.get("id")) : null;
  if (id && !id.success) return errorState("Invalid request.");
  const parsed = categorySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState(INVALID, { fieldErrors: fieldErrors(parsed.error), values });

  const row = { name: parsed.data.name, description: parsed.data.description, sort_order: parsed.data.sortOrder };
  const supabase = await createClient();
  const { data, error } = id
    ? await supabase.from("framework_categories").update(row).eq("id", id.data).select("id").maybeSingle()
    : await supabase.from("framework_categories").insert(row).select("id").single();
  if (error || !data) {
    if (error?.code === "23505") return errorState("A category with this name already exists.", { fieldErrors: { name: "Already exists." }, values });
    console.error("[categories] save failed", error?.message);
    return errorState("The category could not be saved.", { values });
  }
  await audit(profile.id, id ? "framework_category.updated" : "framework_category.created", "framework_category", data.id, { name: row.name });
  refresh();
  return successState(id ? "Category updated." : "Category created.");
}

export async function deleteCategory(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile } = await requireSuperAdmin();
  const id = uuidSchema.safeParse(formData.get("id"));
  if (!id.success) return errorState("Invalid request.");
  const supabase = await createClient();
  const { data, error } = await supabase.from("framework_categories").delete().eq("id", id.data).select("id, name").maybeSingle();
  if (error?.code === "23503") return errorState("This category is used by frameworks. Move them to another category first.");
  if (error || !data) return errorState("The category could not be deleted.");
  await audit(profile.id, "framework_category.deleted", "framework_category", data.id, { name: data.name });
  refresh();
  return successState(`Category "${data.name}" deleted.`);
}

// ---------------------------------------------------------------- frameworks
export async function createFramework(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile } = await requireSuperAdmin();
  const values = formValues(formData);
  const parsed = frameworkSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState(INVALID, { fieldErrors: fieldErrors(parsed.error), values });
  const d = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("frameworks")
    .insert({
      code: d.code,
      name: d.name,
      short_name: d.shortName,
      category_id: d.categoryId,
      issuing_body: d.issuingBody,
      description: d.description,
      created_by: profile.id,
    })
    .select("id")
    .single();
  if (error || !data) {
    if (error?.code === "23505") return errorState("A framework with this code already exists.", { fieldErrors: { code: "Already in use." }, values });
    if (error?.code === "23503") return errorState("Select a valid category.", { fieldErrors: { categoryId: "Select a valid category." }, values });
    console.error("[frameworks] create failed", error?.message);
    return errorState("The framework could not be created.", { values });
  }
  await audit(profile.id, "framework.created", "framework", data.id, { code: d.code, name: d.name });
  refresh();
  redirect(`/admin/frameworks/${data.id}?created=1`);
}

export async function updateFramework(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile } = await requireSuperAdmin();
  const values = formValues(formData);
  const id = uuidSchema.safeParse(formData.get("id"));
  if (!id.success) return errorState("Invalid request.");
  const parsed = frameworkUpdateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState(INVALID, { fieldErrors: fieldErrors(parsed.error), values });
  const d = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("frameworks")
    .update({ name: d.name, short_name: d.shortName, category_id: d.categoryId, issuing_body: d.issuingBody, description: d.description })
    .eq("id", id.data)
    .select("id")
    .maybeSingle();
  if (error || !data) {
    console.error("[frameworks] update failed", error?.message);
    return errorState("The framework could not be saved.", { values });
  }
  await audit(profile.id, "framework.updated", "framework", id.data, { name: d.name });
  refresh();
  return successState("Framework details saved.", { values });
}

const frameworkStatusSchema = statusChangeSchema.extend({ status: z.enum(["draft", "published", "archived"]) });

export async function setFrameworkStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile } = await requireSuperAdmin();
  const parsed = frameworkStatusSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState("Invalid request.");
  const supabase = await createClient();
  const { data, error } = await supabase.from("frameworks").update({ status: parsed.data.status }).eq("id", parsed.data.id).select("id, name").maybeSingle();
  if (error || !data) return errorState(dbMessage(error, "The framework status could not be changed."));
  await audit(profile.id, "framework.status_changed", "framework", data.id, { status: parsed.data.status });
  refresh();
  return successState(`${data.name} is now ${parsed.data.status}.`);
}

// ------------------------------------------------------------------ versions
export async function saveVersion(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile } = await requireSuperAdmin();
  const values = formValues(formData);
  const frameworkId = uuidSchema.safeParse(formData.get("frameworkId"));
  const id = formData.get("id") ? uuidSchema.safeParse(formData.get("id")) : null;
  if (!frameworkId.success || (id && !id.success)) return errorState("Invalid request.");
  const parsed = versionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState(INVALID, { fieldErrors: fieldErrors(parsed.error), values });

  const row = { version_label: parsed.data.versionLabel, published_on: parsed.data.publishedOn, notes: parsed.data.notes };
  const supabase = await createClient();
  const { data, error } = id
    ? await supabase.from("framework_versions").update(row).eq("id", id.data).eq("framework_id", frameworkId.data).select("id").maybeSingle()
    : await supabase.from("framework_versions").insert({ ...row, framework_id: frameworkId.data, created_by: profile.id }).select("id").single();
  if (error || !data) {
    if (error?.code === "23505") return errorState("This framework already has a version with that label.", { fieldErrors: { versionLabel: "Already exists." }, values });
    console.error("[versions] save failed", error?.message);
    return errorState("The version could not be saved.", { values });
  }
  await audit(profile.id, id ? "framework_version.updated" : "framework_version.created", "framework_version", data.id, {
    framework_id: frameworkId.data,
    label: row.version_label,
  });
  refresh();
  return successState(id ? "Version updated." : `Version ${row.version_label} added as a draft.`);
}

const versionStatusSchema = statusChangeSchema.extend({ status: z.enum(["draft", "published", "archived"]) });

export async function setVersionStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile } = await requireSuperAdmin();
  const parsed = versionStatusSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState("Invalid request.");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("framework_versions")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.id)
    .select("id, version_label")
    .maybeSingle();
  if (error || !data) return errorState(dbMessage(error, "The version status could not be changed."));
  await audit(profile.id, "framework_version.status_changed", "framework_version", data.id, { status: parsed.data.status });
  refresh();
  return successState(`Version ${data.version_label} is now ${parsed.data.status}.`);
}

export async function makeVersionCurrent(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile } = await requireSuperAdmin();
  const id = uuidSchema.safeParse(formData.get("id"));
  if (!id.success) return errorState("Invalid request.");
  const supabase = await createClient();
  const { data, error } = await supabase.from("framework_versions").update({ is_current: true }).eq("id", id.data).select("id, version_label").maybeSingle();
  if (error || !data) {
    if (error?.code === "23514") return errorState("Publish this version before making it current.");
    return errorState("The current version could not be changed.");
  }
  await audit(profile.id, "framework_version.made_current", "framework_version", data.id);
  refresh();
  return successState(`Version ${data.version_label} is now the current version.`);
}

// ------------------------------------------------------------------- modules
export async function savePlatformModule(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile } = await requireSuperAdmin();
  const values = formValues(formData);
  const id = formData.get("id") ? uuidSchema.safeParse(formData.get("id")) : null;
  const versionId = formData.get("frameworkVersionId") ? uuidSchema.safeParse(formData.get("frameworkVersionId")) : null;
  if ((id && !id.success) || (!id && !versionId?.success)) return errorState("Invalid request.");
  const parsed = moduleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState(INVALID, { fieldErrors: fieldErrors(parsed.error), values });
  const d = parsed.data;
  const row = { title: d.title, summary: d.summary, learning_objectives: d.learningObjectives, estimated_minutes: d.estimatedMinutes };

  const supabase = await createClient();
  if (id) {
    const { data, error } = await supabase.from("training_modules").update(row).eq("id", id.data).is("organization_id", null).select("id").maybeSingle();
    if (error || !data) {
      if (error?.code !== "23514") console.error("[modules] update failed", error?.message);
      return errorState(dbMessage(error, "The module could not be saved."), { values });
    }
    await audit(profile.id, "training_module.updated", "training_module", data.id, { title: d.title });
    refresh();
    return successState("Module saved.", { values });
  }

  const vId = versionId!.success ? versionId!.data : "";
  const { data: last } = await supabase
    .from("training_modules")
    .select("sort_order")
    .eq("framework_version_id", vId)
    .is("organization_id", null)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { data, error } = await supabase
    .from("training_modules")
    .insert({ ...row, framework_version_id: vId, sort_order: (last?.sort_order ?? 0) + 10, created_by: profile.id })
    .select("id")
    .single();
  if (error || !data) {
    console.error("[modules] create failed", error?.message);
    return errorState("The module could not be created.", { values });
  }
  await audit(profile.id, "training_module.created", "training_module", data.id, { title: d.title, framework_version_id: vId });
  refresh();
  return successState(`Module "${d.title}" added as a draft.`);
}

export async function setModuleStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile } = await requireSuperAdmin();
  const parsed = statusChangeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState("Invalid request.");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("training_modules")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.id)
    .is("organization_id", null)
    .select("id, title")
    .maybeSingle();
  if (error || !data) return errorState(dbMessage(error, "The module status could not be changed."));
  await audit(profile.id, "training_module.status_changed", "training_module", data.id, { status: parsed.data.status });
  refresh();
  return successState(`Module is now ${parsed.data.status.replace("_", " ")}.`);
}

const moveSchema = z.object({ id: uuidSchema, direction: z.enum(["up", "down"]) });

export async function moveModule(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile } = await requireSuperAdmin();
  const parsed = moveSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState("Invalid request.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("move_training_module", { p_module: parsed.data.id, p_direction: parsed.data.direction });
  if (error) return errorState("The module could not be moved.");
  await audit(profile.id, "training_module.reordered", "training_module", parsed.data.id, { direction: parsed.data.direction });
  refresh();
  return successState("Moved.");
}

export async function deleteModule(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile } = await requireSuperAdmin();
  const id = uuidSchema.safeParse(formData.get("id"));
  if (!id.success) return errorState("Invalid request.");
  const supabase = await createClient();
  const { data, error } = await supabase.from("training_modules").delete().eq("id", id.data).is("organization_id", null).select("id, title").maybeSingle();
  if (error || !data) return errorState("Only draft modules can be deleted. Archive published modules instead.");
  await audit(profile.id, "training_module.deleted", "training_module", data.id, { title: data.title });
  refresh();
  return successState(`Module "${data.title}" deleted.`);
}
