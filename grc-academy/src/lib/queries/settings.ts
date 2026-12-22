import "server-only";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_SETTINGS, type PlatformSettings } from "@/lib/validation/settings";

/** All settings, for signed-in users (RLS: readable by every authenticated user). */
export async function platformSettings(): Promise<PlatformSettings> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("platform_settings")
    .select("registration_open, support_email, default_pass_percentage, default_max_attempts, default_due_days, platform_notice, updated_at")
    .maybeSingle();
  if (error || !data) {
    if (error) console.error("[settings] read failed", error.message);
    return DEFAULT_SETTINGS;
  }
  return {
    registrationOpen: data.registration_open,
    supportEmail: data.support_email,
    defaultPassPercentage: data.default_pass_percentage,
    defaultMaxAttempts: data.default_max_attempts,
    defaultDueDays: data.default_due_days,
    platformNotice: data.platform_notice,
    updatedAt: data.updated_at,
  };
}

/** The two settings public screens need before sign-in (column grants allow only these to anon). */
export async function publicSettings(): Promise<Pick<PlatformSettings, "registrationOpen" | "supportEmail">> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("platform_settings").select("registration_open, support_email").maybeSingle();
  if (error || !data) {
    if (error) console.error("[settings] public read failed", error.message);
    return { registrationOpen: DEFAULT_SETTINGS.registrationOpen, supportEmail: null };
  }
  return { registrationOpen: data.registration_open, supportEmail: data.support_email };
}
