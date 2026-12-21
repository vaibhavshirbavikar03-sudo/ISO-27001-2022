"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { errorState, formValues, successState, type ActionState } from "@/lib/action-state";
import { recordAudit } from "@/lib/audit";
import { publicSettings } from "@/lib/queries/settings";
import { homePathFor, safeNextPath } from "@/lib/auth/access";
import { getSession, loadSessionContext } from "@/lib/auth/session";
import { publicEnv } from "@/lib/env";
import { checkRateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  fieldErrors,
  forgotPasswordSchema,
  loginSchema,
  passwordSchema,
  registerOrganizationSchema,
} from "@/lib/validation/auth";

const TOO_MANY = "Too many attempts. Please wait a few minutes and try again.";

export async function login(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = formValues(formData, ["password"]);
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState("Please correct the highlighted fields.", { fieldErrors: fieldErrors(parsed.error), values });

  if (!(await checkRateLimit(RATE_LIMITS.login, parsed.data.email))) return errorState(TOO_MANY, { values });

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error || !data.user) {
    if (error?.code === "email_not_confirmed") {
      return errorState("Please confirm your email address using the link we sent you, then sign in.", { values });
    }
    if (error?.code === "user_banned") {
      return errorState("Your account has been deactivated. Contact your organization administrator.", { values });
    }
    // Generic message: do not reveal whether the email exists.
    return errorState("Invalid email or password.", { values });
  }

  await recordAudit({ action: "auth.login", entityType: "user", entityId: data.user.id, actorUserId: data.user.id });
  const context = await loadSessionContext(supabase, data.user.id);
  const home = context ? homePathFor(context.access) : "/account/status";
  redirect(safeNextPath(formData.get("next"), home));
}

export async function registerOrganization(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = formValues(formData, ["password", "confirmPassword"]);
  const raw = Object.fromEntries(formData);
  const parsed = registerOrganizationSchema.safeParse({ ...raw, acceptTerms: raw.acceptTerms === "on" });
  if (!parsed.success) return errorState("Please correct the highlighted fields.", { fieldErrors: fieldErrors(parsed.error), values });

  if (!(await checkRateLimit(RATE_LIMITS.register))) return errorState(TOO_MANY, { values });
  if (!(await publicSettings()).registrationOpen) return errorState("Registration of new organizations is currently closed.", { values });

  const input = parsed.data;
  const done = successState(
    "Check your inbox to confirm your email address. Your organization will be reviewed by the platform administrator before training can be assigned.",
  );

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      data: { full_name: input.fullName },
      emailRedirectTo: `${publicEnv().appUrl}/start`,
    },
  });

  if (error) {
    // Respond exactly as for a new account so registered emails cannot be enumerated.
    if (error.code === "user_already_exists" || error.code === "email_exists") return done;
    if (error.code === "weak_password") {
      return errorState("Please choose a stronger password.", { fieldErrors: { password: error.message }, values });
    }
    console.error("[register] sign-up failed", error.code, error.message);
    return errorState("Registration could not be completed. Please try again later.", { values });
  }

  // Supabase returns an obfuscated user with no identities when the email is
  // already registered. Respond identically so accounts cannot be enumerated.
  if (!data.user || (data.user.identities?.length ?? 0) === 0) return done;

  const admin = createAdminClient();
  const { data: orgId, error: orgError } = await admin.rpc("register_organization", {
    p_user_id: data.user.id,
    p_name: input.organizationName,
    p_industry: input.industry,
    p_size_band: input.organizationSize,
  });

  if (orgError || !orgId) {
    console.error("[register] organization creation failed", orgError?.message);
    await admin.auth.admin.deleteUser(data.user.id);
    return errorState("Registration could not be completed. Please try again later.", { values });
  }

  await recordAudit({
    action: "organization.registered",
    entityType: "organization",
    entityId: orgId,
    organizationId: orgId,
    actorUserId: data.user.id,
    metadata: { name: input.organizationName, industry: input.industry },
  });

  return done;
}

export async function requestPasswordReset(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = formValues(formData);
  const parsed = forgotPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState("Please correct the highlighted fields.", { fieldErrors: fieldErrors(parsed.error), values });

  if (!(await checkRateLimit(RATE_LIMITS.passwordReset, parsed.data.email))) return errorState(TOO_MANY, { values });

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${publicEnv().appUrl}/account/set-password`,
  });
  if (error) console.error("[reset] request failed", error.code, error.message);

  // Same response whether or not the account exists.
  return successState("If an account exists for this email, a password reset link is on its way.");
}

const setPasswordSchema = z
  .object({ password: passwordSchema, confirmPassword: z.string() })
  .refine((d) => d.password === d.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match." });

export async function setPassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!session) redirect("/login");

  const parsed = setPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState("Please correct the highlighted fields.", { fieldErrors: fieldErrors(parsed.error) });

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") {
      return errorState("Choose a password different from your current one.", { fieldErrors: { password: "Choose a new password." } });
    }
    if (error.code === "weak_password") return errorState("Please choose a stronger password.", { fieldErrors: { password: error.message } });
    console.error("[set-password] failed", error.code, error.message);
    return errorState("Your password could not be updated. The link may have expired — request a new one.");
  }

  // Invited members become active once they have set a password.
  await supabase.rpc("accept_my_invitations");
  await recordAudit({ action: "auth.password_changed", entityType: "user", entityId: session.profile.id, actorUserId: session.profile.id });

  const context = await loadSessionContext(supabase, session.profile.id);
  redirect(context ? homePathFor(context.access) : "/account/status");
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  await supabase.auth.signOut();
  if (user) await recordAudit({ action: "auth.logout", entityType: "user", entityId: user.id, actorUserId: user.id });
  redirect("/login");
}
