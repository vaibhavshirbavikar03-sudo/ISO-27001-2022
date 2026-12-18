import "server-only";
import type { OrgContext } from "@/lib/auth/guards";
import { publicEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { EmployeeInput } from "@/lib/validation/organization";

export type AddMemberResult =
  | { ok: true; memberId: string; userId: string; invited: boolean }
  | { ok: false; message: string; field?: keyof EmployeeInput };

const PG_UNIQUE_VIOLATION = "23505";

/**
 * Add a person to the caller's organization.
 *  - New email → Supabase sends an invitation; membership starts as "invited".
 *  - Existing account with no other active organization → added as "active".
 *  - Existing account in another organization → rejected (one organization per user for now).
 *
 * The organization is always taken from the authenticated context, never from input.
 * Caller must have passed requireOrgRole(["org_admin"]).
 */
export async function addMember(ctx: OrgContext, input: EmployeeInput): Promise<AddMemberResult> {
  const admin = createAdminClient();
  const orgId = ctx.organizationId;

  if (input.departmentId) {
    // Read through the user's RLS-scoped client: a department from another org is invisible.
    const supabase = await createClient();
    const { data: dept } = await supabase
      .from("departments")
      .select("id")
      .eq("id", input.departmentId)
      .eq("organization_id", orgId)
      .maybeSingle();
    if (!dept) return { ok: false, field: "departmentId", message: "Select a valid department." };
  }

  const { data: existing } = await admin.from("users").select("id").eq("email", input.email).maybeSingle();

  let userId: string;
  let invited: boolean;

  if (existing) {
    const { data: memberships } = await admin
      .from("organization_members")
      .select("organization_id, status")
      .eq("user_id", existing.id);
    if (memberships?.some((m) => m.organization_id === orgId)) {
      return { ok: false, field: "email", message: "This person is already a member of your organization." };
    }
    if (memberships?.some((m) => m.status !== "inactive")) {
      return {
        ok: false,
        field: "email",
        message: "This email is already registered with another organization on GRC Academy.",
      };
    }
    userId = existing.id;
    invited = false;
  } else {
    const { data, error } = await admin.auth.admin.inviteUserByEmail(input.email, {
      data: { full_name: input.fullName },
      redirectTo: `${publicEnv().appUrl}/account/set-password`,
    });
    if (error || !data.user) {
      console.error("[members] invite failed", error?.message);
      return { ok: false, message: "The invitation could not be sent. Please try again." };
    }
    userId = data.user.id;
    invited = true;
  }

  const { data: member, error: insertError } = await admin
    .from("organization_members")
    .insert({
      organization_id: orgId,
      user_id: userId,
      role: input.role,
      department_id: input.departmentId,
      employee_code: input.employeeCode,
      job_title: input.jobTitle,
      status: invited ? "invited" : "active",
      invited_by: ctx.profile.id,
      invited_at: invited ? new Date().toISOString() : null,
      joined_at: invited ? null : new Date().toISOString(),
    })
    .select("id")
    .single();

  if (insertError || !member) {
    // Roll back the auth user we just created so the email can be retried.
    if (invited) await admin.auth.admin.deleteUser(userId);
    if (insertError?.code === PG_UNIQUE_VIOLATION && insertError.message.includes("code")) {
      return { ok: false, field: "employeeCode", message: "This employee ID is already in use." };
    }
    console.error("[members] membership insert failed", insertError?.message);
    return { ok: false, message: "The employee could not be added. Please try again." };
  }

  if (!invited) await setLoginAllowed(userId, true);

  return { ok: true, memberId: member.id, userId, invited };
}

/**
 * Block or restore sign-in for a user. Only blocks when the user has no other
 * active membership and is not a platform administrator.
 */
export async function setLoginAllowed(userId: string, allowed: boolean): Promise<void> {
  const admin = createAdminClient();
  if (!allowed) {
    const [{ data: profile }, { data: others }] = await Promise.all([
      admin.from("users").select("is_super_admin").eq("id", userId).maybeSingle(),
      admin.from("organization_members").select("id").eq("user_id", userId).neq("status", "inactive"),
    ]);
    if (profile?.is_super_admin || (others && others.length > 0)) return;
  }
  const { error } = await admin.auth.admin.updateUserById(userId, { ban_duration: allowed ? "none" : "876000h" });
  if (error) console.error("[members] could not update sign-in access", error.message);
}

/** Re-send the invitation email for a member who has not yet accepted. */
export async function resendInvitation(email: string): Promise<boolean> {
  const admin = createAdminClient();
  const { error } = await admin.auth.admin.inviteUserByEmail(email, {
    redirectTo: `${publicEnv().appUrl}/account/set-password`,
  });
  if (error) console.error("[members] resend invite failed", error.message);
  return !error;
}
