"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { errorState, formValues, successState, type ActionState } from "@/lib/action-state";
import { recordAudit } from "@/lib/audit";
import { requireOrgRole, requireSuperAdmin } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors } from "@/lib/validation/auth";
import { organizationProfileSchema, organizationStatusChangeSchema } from "@/lib/validation/organization";

const ORGANIZATION_STATUSES_FILTER = new Set(["pending", "active", "suspended"]);

/** Super Admin: activate or suspend an organization. */
export async function changeOrganizationStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile } = await requireSuperAdmin();
  const parsed = organizationStatusChangeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState("Invalid request.");

  const supabase = await createClient();
  // Runs as the user: the database re-checks super-admin rights.
  const { data, error } = await supabase.rpc("set_organization_status", {
    p_org: parsed.data.organizationId,
    p_status: parsed.data.status,
  });
  if (error || !data) {
    console.error("[org-status] failed", error?.message);
    return errorState("The organization status could not be changed.");
  }

  await recordAudit({
    action: parsed.data.status === "active" ? "organization.activated" : "organization.suspended",
    entityType: "organization",
    entityId: data.id,
    organizationId: data.id,
    actorUserId: profile.id,
    metadata: { name: data.name },
  });
  revalidatePath("/admin", "layout");
  // Page-level notice: the row may leave the current status filter.
  const filter = ORGANIZATION_STATUSES_FILTER.has(String(formData.get("filter"))) ? `status=${formData.get("filter")}&` : "";
  redirect(`/admin/organizations?${filter}changed=${data.id}`);
}

/** Org Admin: update organization profile. */
export async function updateOrganizationProfile(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireOrgRole(["org_admin"]);
  const values = formValues(formData);
  const parsed = organizationProfileSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState("Please correct the highlighted fields.", { fieldErrors: fieldErrors(parsed.error), values });

  const supabase = await createClient();
  const { error } = await supabase
    .from("organizations")
    .update({ name: parsed.data.name, industry: parsed.data.industry, size_band: parsed.data.organizationSize })
    .eq("id", ctx.organizationId);
  if (error) {
    console.error("[org-profile] update failed", error.message);
    return errorState("The profile could not be saved.", { values });
  }

  await recordAudit({
    action: "organization.updated",
    entityType: "organization",
    entityId: ctx.organizationId,
    organizationId: ctx.organizationId,
    actorUserId: ctx.profile.id,
    metadata: parsed.data,
  });
  revalidatePath("/org", "layout");
  return successState("Organization profile saved.", { values });
}
