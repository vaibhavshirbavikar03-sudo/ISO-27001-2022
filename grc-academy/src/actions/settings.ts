"use server";

import { revalidatePath } from "next/cache";
import { errorState, formValues, successState, type ActionState } from "@/lib/action-state";
import { recordAudit } from "@/lib/audit";
import { requireSuperAdmin } from "@/lib/auth/guards";
import { platformSettings } from "@/lib/queries/settings";
import { formatBytes } from "@/lib/content/files";
import { removeAbandonedUploads } from "@/lib/services/storage-cleanup";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors } from "@/lib/validation/auth";
import { platformSettingsSchema } from "@/lib/validation/settings";

/** Super Admin: save application settings. The database re-checks the role. */
export async function updatePlatformSettings(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile } = await requireSuperAdmin();
  const values = formValues(formData);
  const parsed = platformSettingsSchema.safeParse({ ...Object.fromEntries(formData), registrationOpen: formData.get("registrationOpen") === "on" });
  if (!parsed.success) return errorState("Please correct the highlighted fields.", { fieldErrors: fieldErrors(parsed.error), values });

  const before = await platformSettings();
  const s = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_platform_settings", {
    p_registration_open: s.registrationOpen,
    p_support_email: s.supportEmail,
    p_default_pass_percentage: s.defaultPassPercentage,
    p_default_max_attempts: s.defaultMaxAttempts,
    p_default_due_days: s.defaultDueDays,
    p_platform_notice: s.platformNotice,
  });
  if (error) {
    console.error("[settings] update failed", error.code, error.message);
    return errorState("The settings could not be saved.", { values });
  }

  const after = { ...s, supportEmail: s.supportEmail || null, platformNotice: s.platformNotice || null };
  const changed = (Object.keys(after) as (keyof typeof after)[]).filter((k) => after[k] !== before[k]);
  await recordAudit({
    action: "platform_settings.updated",
    entityType: "platform_settings",
    actorUserId: profile.id,
    metadata: { changed, ...Object.fromEntries(changed.map((k) => [k, after[k]])) },
  });
  revalidatePath("/", "layout");
  return successState(changed.length ? "Settings saved." : "No changes to save.");
}

/** Super Admin: remove uploads that were never finalized (see src/lib/services/storage-cleanup.ts). */
export async function cleanUpAbandonedUploads(): Promise<ActionState> {
  const { profile } = await requireSuperAdmin();
  try {
    const { count, bytes } = await removeAbandonedUploads({ userId: profile.id, trigger: "manual" });
    revalidatePath("/admin/settings");
    return successState(count ? `Removed ${count} abandoned upload${count === 1 ? "" : "s"} (${formatBytes(bytes)}).` : "There were no abandoned uploads to remove.");
  } catch (e) {
    console.error("[settings] storage clean-up failed", e instanceof Error ? e.message : e);
    return errorState("The clean-up could not be completed. Please try again.");
  }
}
