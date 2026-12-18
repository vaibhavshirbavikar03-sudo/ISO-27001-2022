"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { errorState, formValues, successState, type ActionState } from "@/lib/action-state";
import { recordAudit, type AuditAction } from "@/lib/audit";
import { requireOrgRole } from "@/lib/auth/guards";
import { requireContentManager, type ContentManager } from "@/lib/content/access";
import { checkFileMeta, extensionOf, sanitizeFileName, signatureMatches } from "@/lib/content/files";
import { dbMessage } from "@/lib/db-errors";
import { checkRateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors } from "@/lib/validation/auth";
import { lessonSchema, moduleDetailsSchema, orgModuleSchema, parseBlocks, reviewSchema } from "@/lib/validation/content";
import { uuidSchema } from "@/lib/validation/organization";

const BUCKET = "training-content";
const INVALID = "Please correct the highlighted fields.";
const NOT_FOUND = "This content was not found or you cannot manage it.";

function refresh() {
  revalidatePath("/admin", "layout");
  revalidatePath("/org", "layout");
}

async function audit(m: ContentManager, action: AuditAction, entityType: string, entityId: string, metadata: Record<string, string | number | boolean | null> = {}) {
  await recordAudit({
    action,
    entityType,
    entityId,
    organizationId: m.module.organization_id,
    actorUserId: m.session.profile.id,
    metadata: { module_id: m.module.id, ...metadata },
  });
}

/** Remove stored files; failures are logged (an orphaned private object is harmless, a broken delete is not). */
async function removeObjects(paths: string[]) {
  if (paths.length === 0) return;
  const { error } = await createAdminClient().storage.from(BUCKET).remove(paths);
  if (error) console.error("[content] storage cleanup failed", error.message);
}

// ------------------------------------------------------------------ modules

/** Org Admin: create an organization-specific module (draft). */
export async function createOrgModule(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireOrgRole(["org_admin"]);
  const values = formValues(formData);
  const parsed = orgModuleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState(INVALID, { fieldErrors: fieldErrors(parsed.error), values });
  const d = parsed.data;

  const supabase = await createClient();
  let versionId: string | null = null;
  if (d.frameworkId) {
    const { data: sel } = await supabase
      .from("organization_frameworks")
      .select("framework_version_id")
      .eq("organization_id", ctx.organizationId)
      .eq("framework_id", d.frameworkId)
      .maybeSingle();
    if (!sel) return errorState(INVALID, { fieldErrors: { frameworkId: "Select one of your organization's frameworks." }, values });
    versionId = sel.framework_version_id;
  }
  const { data: last } = await supabase
    .from("training_modules")
    .select("sort_order")
    .eq("organization_id", ctx.organizationId)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { data, error } = await supabase
    .from("training_modules")
    .insert({
      organization_id: ctx.organizationId,
      framework_version_id: versionId,
      title: d.title,
      summary: d.summary,
      learning_objectives: d.learningObjectives,
      estimated_minutes: d.estimatedMinutes,
      module_type: d.moduleType,
      ai_assisted: d.aiAssisted,
      sort_order: (last?.sort_order ?? 0) + 10,
      created_by: ctx.profile.id,
    })
    .select("id")
    .single();
  if (error || !data) {
    console.error("[content] create org module failed", error?.message);
    return errorState(dbMessage(error, "The module could not be created."), { values });
  }
  await recordAudit({
    action: "training_module.created",
    entityType: "training_module",
    entityId: data.id,
    organizationId: ctx.organizationId,
    actorUserId: ctx.profile.id,
    metadata: { title: d.title, type: d.moduleType },
  });
  refresh();
  redirect(`/org/content/${data.id}?created=1`);
}

/** Update a draft module's details (platform or organization). */
export async function updateModuleDetails(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const m = await requireContentManager(formData.get("moduleId"));
  if (!m) return errorState(NOT_FOUND);
  const values = formValues(formData);
  const schema = m.scope.kind === "organization" ? orgModuleSchema : moduleDetailsSchema;
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState(INVALID, { fieldErrors: fieldErrors(parsed.error), values });
  const d = parsed.data;

  const update: {
    title: string;
    summary: string;
    learning_objectives: string[];
    estimated_minutes: number | null;
    module_type: "course" | "policy";
    ai_assisted: boolean;
    framework_version_id?: string | null;
  } = {
    title: d.title,
    summary: d.summary,
    learning_objectives: d.learningObjectives,
    estimated_minutes: d.estimatedMinutes,
    module_type: d.moduleType,
    ai_assisted: d.aiAssisted,
  };
  const frameworkId = "frameworkId" in d ? (d.frameworkId as string | null) : null;
  if (m.scope.kind === "organization") {
    if (frameworkId) {
      const { data: sel } = await m.supabase
        .from("organization_frameworks")
        .select("framework_version_id")
        .eq("organization_id", m.scope.organizationId)
        .eq("framework_id", frameworkId)
        .maybeSingle();
      if (!sel) return errorState(INVALID, { fieldErrors: { frameworkId: "Select one of your organization's frameworks." }, values });
      update.framework_version_id = sel.framework_version_id;
    } else {
      update.framework_version_id = null;
    }
  }

  const { data, error } = await m.supabase.from("training_modules").update(update).eq("id", m.module.id).select("id").maybeSingle();
  if (error || !data) return errorState(dbMessage(error, "The module could not be saved."), { values });
  await audit(m, "training_module.updated", "training_module", m.module.id, { title: d.title });
  refresh();
  return successState("Module details saved.", { values });
}

/** Delete a draft module and its stored files. */
export async function deleteModule(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const m = await requireContentManager(formData.get("id"));
  if (!m) return errorState(NOT_FOUND);
  const { data: assets } = await m.supabase.from("training_assets").select("storage_path").eq("module_id", m.module.id);
  const { data, error } = await m.supabase.from("training_modules").delete().eq("id", m.module.id).select("id").maybeSingle();
  if (error || !data) return errorState("Only draft modules can be deleted. Archive published modules instead.");
  await removeObjects((assets ?? []).map((a) => a.storage_path));
  await audit(m, "training_module.deleted", "training_module", m.module.id, { title: m.module.title });
  refresh();
  if (formData.get("redirect") === "1") redirect(m.scope.basePath);
  return successState(`Module "${m.module.title}" deleted.`);
}

// ------------------------------------------------------------------- review

const REVIEW_AUDIT: Record<string, AuditAction> = {
  submitted: "training_module.submitted",
  approved: "training_module.approved",
  changes_requested: "training_module.changes_requested",
  archived: "training_module.archived",
  restored: "training_module.restored",
};

const REVIEW_DONE: Record<string, string> = {
  submitted: "Submitted for review. The content is locked until it is approved or returned.",
  approved: "Approved and published.",
  changes_requested: "Returned to draft with your comments.",
  archived: "Archived. It is no longer visible to learners.",
  restored: "Restored to draft. Edit it and submit it for review again.",
};

export async function reviewModule(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = reviewSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState(INVALID, { fieldErrors: fieldErrors(parsed.error), values: formValues(formData) });
  const m = await requireContentManager(parsed.data.moduleId);
  if (!m) return errorState(NOT_FOUND);
  const { action, comment, aiAttested } = parsed.data;

  const { error } = await m.supabase.rpc("review_module", {
    p_module: m.module.id,
    p_action: action,
    p_comment: comment || undefined,
    p_ai_attested: aiAttested,
  });
  if (error) {
    if (error.code !== "23514") console.error("[content] review failed", error.message);
    return errorState(dbMessage(error, "The review action could not be completed."), { values: formValues(formData) });
  }
  await audit(m, REVIEW_AUDIT[action], "training_module", m.module.id, { comment: comment ? comment.slice(0, 200) : null });
  refresh();
  return successState(REVIEW_DONE[action]);
}

// ------------------------------------------------------------------ lessons

export async function createLesson(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const m = await requireContentManager(formData.get("moduleId"));
  if (!m) return errorState(NOT_FOUND);
  const values = formValues(formData);
  const parsed = lessonSchema.pick({ title: true }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState(INVALID, { fieldErrors: fieldErrors(parsed.error), values });

  const { data: last } = await m.supabase
    .from("training_lessons")
    .select("sort_order")
    .eq("module_id", m.module.id)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { data, error } = await m.supabase
    .from("training_lessons")
    .insert({ module_id: m.module.id, title: parsed.data.title, sort_order: (last?.sort_order ?? 0) + 10, created_by: m.session.profile.id })
    .select("id")
    .single();
  if (error || !data) return errorState(dbMessage(error, "The lesson could not be created."), { values });
  await audit(m, "training_lesson.created", "training_lesson", data.id, { title: parsed.data.title });
  refresh();
  redirect(`${m.scope.basePath}/${m.module.id}/lessons/${data.id}`);
}

export async function saveLesson(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const m = await requireContentManager(formData.get("moduleId"));
  const lessonId = uuidSchema.safeParse(formData.get("lessonId"));
  if (!m || !lessonId.success) return errorState(NOT_FOUND);
  const values = formValues(formData);
  const parsed = lessonSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState(INVALID, { fieldErrors: fieldErrors(parsed.error), values });
  const body = parseBlocks(formData.get("body"));
  if (!body.ok) return errorState(body.error, { fieldErrors: { body: body.error }, values });

  // Asset blocks may only reference this lesson's own files.
  const assetIds = body.blocks.flatMap((b) => (b.type === "asset" ? [b.assetId] : []));
  if (assetIds.length) {
    const { data: owned } = await m.supabase.from("training_assets").select("id").eq("lesson_id", lessonId.data).in("id", assetIds);
    const ownedIds = new Set((owned ?? []).map((a) => a.id));
    if (assetIds.some((id) => !ownedIds.has(id))) return errorState("A file block refers to a file that is not attached to this lesson.", { values });
  }

  const { data, error } = await m.supabase
    .from("training_lessons")
    .update({ title: parsed.data.title, min_seconds: parsed.data.minSeconds, body: body.blocks })
    .eq("id", lessonId.data)
    .eq("module_id", m.module.id)
    .select("id")
    .maybeSingle();
  if (error || !data) return errorState(dbMessage(error, "The lesson could not be saved."), { values });
  await audit(m, "training_lesson.updated", "training_lesson", data.id, { title: parsed.data.title, blocks: body.blocks.length });
  refresh();
  return successState("Lesson saved.", { values });
}

const moveSchema = z.object({ lessonId: uuidSchema, direction: z.enum(["up", "down"]) });

export async function moveLesson(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const m = await requireContentManager(formData.get("moduleId"));
  const parsed = moveSchema.safeParse(Object.fromEntries(formData));
  if (!m || !parsed.success) return errorState(NOT_FOUND);
  const { error } = await m.supabase.rpc("move_training_lesson", { p_lesson: parsed.data.lessonId, p_direction: parsed.data.direction });
  if (error) return errorState(dbMessage(error, "The lesson could not be moved."));
  await audit(m, "training_lesson.reordered", "training_lesson", parsed.data.lessonId, { direction: parsed.data.direction });
  refresh();
  return successState("Moved.");
}

export async function deleteLesson(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const m = await requireContentManager(formData.get("moduleId"));
  const lessonId = uuidSchema.safeParse(formData.get("lessonId"));
  if (!m || !lessonId.success) return errorState(NOT_FOUND);
  const { data: assets } = await m.supabase.from("training_assets").select("storage_path").eq("lesson_id", lessonId.data);
  const { data, error } = await m.supabase.from("training_lessons").delete().eq("id", lessonId.data).eq("module_id", m.module.id).select("id, title").maybeSingle();
  if (error || !data) return errorState(dbMessage(error, "The lesson could not be deleted."));
  await removeObjects((assets ?? []).map((a) => a.storage_path));
  await audit(m, "training_lesson.deleted", "training_lesson", data.id, { title: data.title });
  refresh();
  if (formData.get("redirect") === "1") redirect(`${m.scope.basePath}/${m.module.id}`);
  return successState(`Lesson "${data.title}" deleted.`);
}

// -------------------------------------------------------------------- files

export type UploadTicket = { ok: true; path: string; token: string } | { ok: false; error: string };

const prepareSchema = z.object({
  moduleId: uuidSchema,
  lessonId: uuidSchema,
  fileName: z.string().min(1).max(500),
  size: z.number().int().positive(),
});

/**
 * Step 1 of an upload: authorize, validate the file's name/type/size and issue
 * a one-time signed upload URL for a server-chosen, random object path. The
 * browser then sends the bytes straight to private storage.
 */
export async function prepareUpload(input: z.input<typeof prepareSchema>): Promise<UploadTicket> {
  const parsed = prepareSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid upload request." };
  const m = await requireContentManager(parsed.data.moduleId);
  if (!m) return { ok: false, error: NOT_FOUND };
  if (m.module.status !== "draft") return { ok: false, error: "Files can only be added while the module is a draft." };
  const { data: lesson } = await m.supabase.from("training_lessons").select("id").eq("id", parsed.data.lessonId).eq("module_id", m.module.id).maybeSingle();
  if (!lesson) return { ok: false, error: NOT_FOUND };

  const name = sanitizeFileName(parsed.data.fileName);
  const check = checkFileMeta(name, parsed.data.size);
  if (!check.ok) return { ok: false, error: check.error };
  if (!(await checkRateLimit(RATE_LIMITS.upload, m.session.profile.id))) return { ok: false, error: "Too many uploads. Please try again later." };

  const path = `${m.module.organization_id ?? "platform"}/${m.module.id}/${lesson.id}/${randomUUID()}.${check.ext}`;
  const { data, error } = await createAdminClient().storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) {
    console.error("[content] signed upload url failed", error?.message);
    return { ok: false, error: "The upload could not be started." };
  }
  return { ok: true, path: data.path, token: data.token };
}

const finalizeSchema = z.object({
  moduleId: uuidSchema,
  lessonId: uuidSchema,
  path: z.string().regex(/^(platform|[0-9a-f-]{36})\/[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.[a-z0-9]{2,5}$/),
  fileName: z.string().min(1).max(500),
});

/**
 * Step 2: verify what actually arrived in storage (size, and the first bytes
 * against the declared type) before recording it. Anything that fails is
 * deleted.
 */
export async function finalizeUpload(input: z.input<typeof finalizeSchema>): Promise<ActionState> {
  const parsed = finalizeSchema.safeParse(input);
  if (!parsed.success) return errorState("Invalid upload.");
  const m = await requireContentManager(parsed.data.moduleId);
  if (!m) return errorState(NOT_FOUND);
  const { path, lessonId } = parsed.data;
  const expectedPrefix = `${m.module.organization_id ?? "platform"}/${m.module.id}/${lessonId}/`;
  if (!path.startsWith(expectedPrefix)) return errorState("Invalid upload.");

  const admin = createAdminClient().storage.from(BUCKET);
  const reject = async (message: string, reason: string) => {
    await removeObjects([path]);
    await audit(m, "training_asset.rejected", "training_lesson", lessonId, { reason });
    return errorState(message);
  };

  const folder = path.slice(0, path.lastIndexOf("/"));
  const objectName = path.slice(path.lastIndexOf("/") + 1);
  const { data: listed } = await admin.list(folder, { search: objectName, limit: 1 });
  const object = listed?.find((o) => o.name === objectName);
  if (!object) return errorState("The uploaded file was not found. Please try again.");
  const size = Number(object.metadata?.size ?? 0);
  const storedMime = String(object.metadata?.mimetype ?? "");

  const name = sanitizeFileName(parsed.data.fileName);
  const ext = extensionOf(path);
  const check = checkFileMeta(`x.${ext}`, size);
  if (!check.ok) return reject(check.error, "size_or_type");
  if (extensionOf(name) !== ext && !(["jpg", "jpeg"].includes(ext) && ["jpg", "jpeg"].includes(extensionOf(name)))) return reject("Invalid upload.", "name_mismatch");
  if (storedMime !== check.rule.mime) return reject("The file's content type does not match its extension.", "mime_mismatch");

  // Read only the first bytes to check the file signature.
  const { data: signed } = await admin.createSignedUrl(path, 60);
  let head = new Uint8Array();
  if (signed?.signedUrl) {
    const res = await fetch(signed.signedUrl, { headers: { Range: "bytes=0-63" } });
    if (res.ok) head = new Uint8Array(await res.arrayBuffer()).slice(0, 64);
  }
  if (!signatureMatches(ext, head)) return reject("The file's contents do not match its type. Only genuine PDF, PowerPoint, Word, video and image files are accepted.", "signature_mismatch");

  const { data, error } = await m.supabase
    .from("training_assets")
    .insert({
      lesson_id: lessonId,
      module_id: m.module.id,
      kind: check.rule.kind,
      file_name: name,
      storage_path: path,
      mime_type: check.rule.mime,
      size_bytes: size,
      uploaded_by: m.session.profile.id,
    })
    .select("id")
    .single();
  if (error || !data) {
    await removeObjects([path]);
    return errorState(dbMessage(error, "The file could not be attached."));
  }
  await audit(m, "training_asset.uploaded", "training_asset", data.id, { file_name: name, kind: check.rule.kind, size });
  refresh();
  return successState(`${name} uploaded.`);
}

export async function deleteAsset(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const m = await requireContentManager(formData.get("moduleId"));
  const assetId = uuidSchema.safeParse(formData.get("assetId"));
  if (!m || !assetId.success) return errorState(NOT_FOUND);
  const { data, error } = await m.supabase
    .from("training_assets")
    .delete()
    .eq("id", assetId.data)
    .eq("module_id", m.module.id)
    .select("id, file_name, storage_path, lesson_id")
    .maybeSingle();
  if (error || !data) return errorState(dbMessage(error, "The file could not be deleted."));

  // Drop blocks that pointed at the deleted file.
  const { data: lesson } = await m.supabase.from("training_lessons").select("body").eq("id", data.lesson_id).maybeSingle();
  if (Array.isArray(lesson?.body)) {
    const body = lesson.body.filter((b) => !(b && typeof b === "object" && !Array.isArray(b) && b.type === "asset" && b.assetId === data.id));
    if (body.length !== lesson.body.length) await m.supabase.from("training_lessons").update({ body }).eq("id", data.lesson_id);
  }
  await removeObjects([data.storage_path]);
  await audit(m, "training_asset.deleted", "training_asset", data.id, { file_name: data.file_name });
  refresh();
  return successState(`${data.file_name} deleted.`);
}
