"use server";

import { revalidatePath } from "next/cache";
import { errorState, successState, type ActionState } from "@/lib/action-state";
import { recordAudit } from "@/lib/audit";
import { requireOrgRole } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/organization";

/** Org Admin: add a published framework at its current version, or move an existing selection to the current version. */
export async function selectFramework(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireOrgRole(["org_admin"]);
  const frameworkId = uuidSchema.safeParse(formData.get("frameworkId"));
  if (!frameworkId.success) return errorState("Invalid request.");

  const supabase = await createClient();
  const { data: version } = await supabase
    .from("framework_versions")
    .select("id, version_label, framework:frameworks!inner(name)")
    .eq("framework_id", frameworkId.data)
    .eq("is_current", true)
    .maybeSingle();
  if (!version) return errorState("This framework is not available.");

  const { data: existing } = await supabase
    .from("organization_frameworks")
    .select("framework_version_id")
    .eq("organization_id", ctx.organizationId)
    .eq("framework_id", frameworkId.data)
    .maybeSingle();
  if (existing?.framework_version_id === version.id) return successState(`${version.framework.name} is already selected.`);

  // Only framework_version_id is updatable (column grant), so no upsert.
  const { error } = existing
    ? await supabase
        .from("organization_frameworks")
        .update({ framework_version_id: version.id })
        .eq("organization_id", ctx.organizationId)
        .eq("framework_id", frameworkId.data)
    : await supabase.from("organization_frameworks").insert({
        organization_id: ctx.organizationId,
        framework_id: frameworkId.data,
        framework_version_id: version.id,
        selected_by: ctx.profile.id,
      });
  if (error) {
    console.error("[org-frameworks] select failed", error.message);
    return errorState("The framework could not be added.");
  }
  await recordAudit({
    action: existing ? "organization_framework.version_changed" : "organization_framework.selected",
    entityType: "framework",
    entityId: frameworkId.data,
    organizationId: ctx.organizationId,
    actorUserId: ctx.profile.id,
    metadata: { framework: version.framework.name, version: version.version_label },
  });
  revalidatePath("/org", "layout");
  return successState(
    existing
      ? `${version.framework.name} updated to version ${version.version_label}.`
      : `${version.framework.name} (${version.version_label}) added to your organization.`,
  );
}

/** Org Admin: remove a framework from the organization. */
export async function removeFramework(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireOrgRole(["org_admin"]);
  const frameworkId = uuidSchema.safeParse(formData.get("frameworkId"));
  if (!frameworkId.success) return errorState("Invalid request.");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organization_frameworks")
    .delete()
    .eq("organization_id", ctx.organizationId)
    .eq("framework_id", frameworkId.data)
    .select("framework_id")
    .maybeSingle();
  if (error || !data) return errorState("The framework could not be removed.");
  await recordAudit({
    action: "organization_framework.removed",
    entityType: "framework",
    entityId: frameworkId.data,
    organizationId: ctx.organizationId,
    actorUserId: ctx.profile.id,
  });
  revalidatePath("/org", "layout");
  return successState("Framework removed from your organization.");
}
