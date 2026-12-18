"use server";

import { revalidatePath } from "next/cache";
import { errorState, successState, type ActionState } from "@/lib/action-state";
import { requireSession } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/organization";

/** Mark one notification (field "id") or all of the caller's notifications as read. RLS limits both to the caller's own rows. */
export async function markNotificationsRead(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const raw = formData.get("id");
  const id = raw ? uuidSchema.safeParse(raw) : null;
  if (id && !id.success) return errorState("Invalid request.");

  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_notifications_read", { p_ids: id ? [id.data] : undefined });
  if (error) {
    console.error("[notifications] mark read failed", error.message);
    return errorState("Notifications could not be updated.");
  }
  revalidatePath("/", "layout");
  return successState(id ? "Marked as read." : "All notifications marked as read.");
}
