"use server";

import { revalidatePath } from "next/cache";
import { errorState, successState, type ActionState } from "@/lib/action-state";
import { recordAudit } from "@/lib/audit";
import { requireOrgRole } from "@/lib/auth/guards";
import { dbMessage } from "@/lib/db-errors";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/organization";

/** Org Admin revokes a certificate with a reason; the database checks the role and organization. */
export async function revokeCertificate(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireOrgRole(["org_admin"]);
  const id = uuidSchema.safeParse(formData.get("certificateId"));
  if (!id.success) return errorState("Invalid request.");
  const reason = String(formData.get("reason") ?? "").trim();
  if (reason.length < 5 || reason.length > 500)
    return errorState("Give a reason of 5 to 500 characters.", { fieldErrors: { reason: "Give a reason of 5 to 500 characters." }, values: { reason } });
  if (/[<>]/.test(reason)) return errorState("The reason must not contain < or >.", { fieldErrors: { reason: "The reason must not contain < or >." }, values: { reason } });

  const supabase = await createClient();
  const { data: cert } = await supabase.from("certificates").select("certificate_no, holder_name").eq("id", id.data).maybeSingle();
  const { error } = await supabase.rpc("revoke_certificate", { p_certificate: id.data, p_reason: reason });
  if (error) {
    if (error.code !== "23514") console.error("[certificates] revoke failed", error.message);
    return errorState(dbMessage(error, "The certificate could not be revoked."), { values: { reason } });
  }
  await recordAudit({
    action: "certificate.revoked",
    entityType: "certificate",
    entityId: id.data,
    organizationId: ctx.organizationId,
    actorUserId: ctx.profile.id,
    metadata: { certificate_no: cert?.certificate_no ?? null, holder: cert?.holder_name ?? null, reason },
  });
  revalidatePath("/org/certificates");
  return successState("Certificate revoked. Verification now shows it as revoked.");
}
