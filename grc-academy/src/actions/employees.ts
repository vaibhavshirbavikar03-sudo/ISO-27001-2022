"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { errorState, formValues, successState, type ActionState } from "@/lib/action-state";
import { recordAudit } from "@/lib/audit";
import { requireOrgRole } from "@/lib/auth/guards";
import { parseCsv, rowsToRecords } from "@/lib/csv";
import { checkRateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { addMember, resendInvitation, setLoginAllowed } from "@/lib/services/members";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors } from "@/lib/validation/auth";
import { MEMBER_ROLES, employeeSchema, employeeUpdateSchema, uuidSchema } from "@/lib/validation/organization";

export async function addEmployee(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireOrgRole(["org_admin"]);
  const values = formValues(formData);
  const parsed = employeeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState("Please correct the highlighted fields.", { fieldErrors: fieldErrors(parsed.error), values });

  if (!(await checkRateLimit(RATE_LIMITS.invite, ctx.organizationId))) {
    return errorState("Invitation limit reached. Please try again later.", { values });
  }

  const result = await addMember(ctx, parsed.data);
  if (!result.ok) {
    return errorState(result.message, { fieldErrors: result.field ? { [result.field]: result.message } : undefined, values });
  }

  await recordAudit({
    action: result.invited ? "member.invited" : "member.added",
    entityType: "organization_member",
    entityId: result.memberId,
    organizationId: ctx.organizationId,
    actorUserId: ctx.profile.id,
    metadata: { email: parsed.data.email, role: parsed.data.role, department_id: parsed.data.departmentId },
  });
  revalidatePath("/org", "layout");
  redirect(`/org/employees?added=${result.invited ? "invited" : "added"}`);
}

export async function updateEmployee(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireOrgRole(["org_admin"]);
  const values = formValues(formData);
  const id = uuidSchema.safeParse(formData.get("id"));
  if (!id.success) return errorState("Invalid request.");
  const parsed = employeeUpdateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState("Please correct the highlighted fields.", { fieldErrors: fieldErrors(parsed.error), values });

  if (id.data === ctx.membership.id && parsed.data.role !== "org_admin") {
    return errorState("You cannot remove your own administrator role.", { fieldErrors: { role: "You cannot change your own role." }, values });
  }

  const supabase = await createClient();
  const { data: before } = await supabase
    .from("organization_members")
    .select("id, user_id, role, department_id, employee_code, job_title")
    .eq("id", id.data)
    .eq("organization_id", ctx.organizationId)
    .maybeSingle();
  if (!before) return errorState("Employee not found.");

  const { error } = await supabase
    .from("organization_members")
    .update({
      role: parsed.data.role,
      department_id: parsed.data.departmentId,
      employee_code: parsed.data.employeeCode,
      job_title: parsed.data.jobTitle,
    })
    .eq("id", id.data)
    .eq("organization_id", ctx.organizationId);

  if (error) {
    if (error.code === "23505") return errorState("This employee ID is already in use.", { fieldErrors: { employeeCode: "Already in use." }, values });
    if (error.code === "23514") return errorState("An organization must keep at least one active administrator.", { values });
    if (error.code === "23503") return errorState("Select a valid department.", { fieldErrors: { departmentId: "Select a valid department." }, values });
    console.error("[employees] update failed", error.message);
    return errorState("The employee could not be updated.", { values });
  }

  const { error: nameError } = await supabase.from("users").update({ full_name: parsed.data.fullName }).eq("id", before.user_id);
  if (nameError) console.error("[employees] name update failed", nameError.message);

  await recordAudit({
    action: "member.updated",
    entityType: "organization_member",
    entityId: id.data,
    organizationId: ctx.organizationId,
    actorUserId: ctx.profile.id,
    metadata: {
      before: { role: before.role, department_id: before.department_id, employee_code: before.employee_code, job_title: before.job_title },
      after: { role: parsed.data.role, department_id: parsed.data.departmentId, employee_code: parsed.data.employeeCode, job_title: parsed.data.jobTitle },
    },
  });
  revalidatePath("/org", "layout");
  return successState("Employee details saved.", { values });
}

const statusChangeSchema = z.object({ id: uuidSchema, status: z.enum(["active", "inactive"]) });

export async function setEmployeeStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireOrgRole(["org_admin"]);
  const parsed = statusChangeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState("Invalid request.");
  if (parsed.data.id === ctx.membership.id) return errorState("You cannot change your own access.");

  const supabase = await createClient();
  const { data: member } = await supabase
    .from("organization_members")
    .select("id, user_id, joined_at")
    .eq("id", parsed.data.id)
    .eq("organization_id", ctx.organizationId)
    .maybeSingle();
  if (!member) return errorState("Employee not found.");

  // Someone who never accepted their invitation returns to "invited".
  const nextStatus = parsed.data.status === "active" && !member.joined_at ? "invited" : parsed.data.status;
  const { error } = await supabase
    .from("organization_members")
    .update({ status: nextStatus })
    .eq("id", member.id)
    .eq("organization_id", ctx.organizationId);
  if (error) {
    if (error.code === "23514") return errorState("An organization must keep at least one active administrator.");
    console.error("[employees] status change failed", error.message);
    return errorState("The employee's access could not be changed.");
  }

  await setLoginAllowed(member.user_id, parsed.data.status === "active");
  await recordAudit({
    action: parsed.data.status === "active" ? "member.reactivated" : "member.deactivated",
    entityType: "organization_member",
    entityId: member.id,
    organizationId: ctx.organizationId,
    actorUserId: ctx.profile.id,
  });
  revalidatePath("/org", "layout");
  return successState(parsed.data.status === "active" ? "Employee access restored." : "Employee deactivated. They can no longer sign in.");
}

export async function resendInvite(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireOrgRole(["org_admin"]);
  const id = uuidSchema.safeParse(formData.get("id"));
  if (!id.success) return errorState("Invalid request.");
  if (!(await checkRateLimit(RATE_LIMITS.invite, ctx.organizationId))) return errorState("Invitation limit reached. Please try again later.");

  const supabase = await createClient();
  const { data: member } = await supabase
    .from("organization_members")
    .select("id, status, user:users!organization_members_user_id_fkey(email)")
    .eq("id", id.data)
    .eq("organization_id", ctx.organizationId)
    .maybeSingle();
  if (!member || member.status !== "invited" || !member.user) return errorState("Only pending invitations can be re-sent.");

  if (!(await resendInvitation(member.user.email))) return errorState("The invitation could not be re-sent. Please try again later.");
  await recordAudit({
    action: "member.invite_resent",
    entityType: "organization_member",
    entityId: member.id,
    organizationId: ctx.organizationId,
    actorUserId: ctx.profile.id,
  });
  return successState(`Invitation re-sent to ${member.user.email}.`);
}

// ------------------------------------------------------------------ import --
export interface ImportRowResult {
  line: number;
  email: string;
  outcome: "invited" | "added" | "error";
  message?: string;
}
export interface ImportState extends ActionState {
  results?: ImportRowResult[];
}

const MAX_IMPORT_ROWS = 500;
const MAX_IMPORT_BYTES = 256 * 1024;

const ROLE_ALIASES: Record<string, (typeof MEMBER_ROLES)[number]> = {
  "": "employee",
  employee: "employee",
  coordinator: "coordinator",
  "department coordinator": "coordinator",
  org_admin: "org_admin",
  admin: "org_admin",
  "organization admin": "org_admin",
};

export async function importEmployees(_prev: ImportState, formData: FormData): Promise<ImportState> {
  const ctx = await requireOrgRole(["org_admin"]);
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return errorState("Choose a CSV file to upload.");
  if (file.size > MAX_IMPORT_BYTES) return errorState("The file is larger than 256 KB.");
  if (!/\.csv$/i.test(file.name)) return errorState("Upload a .csv file.");

  const text = await file.text();
  if (text.includes("\u0000")) return errorState("The file does not look like a CSV text file.");

  const { records, error } = rowsToRecords(parseCsv(text), ["full_name", "email"]);
  if (error) return errorState(error);
  if (records.length === 0) return errorState("The file has no employee rows.");
  if (records.length > MAX_IMPORT_ROWS) return errorState(`Import at most ${MAX_IMPORT_ROWS} employees per file.`);

  const supabase = await createClient();
  const { data: departments } = await supabase.from("departments").select("id, name").eq("organization_id", ctx.organizationId);
  const deptByName = new Map((departments ?? []).map((d) => [d.name.toLowerCase(), d.id]));

  const results: ImportRowResult[] = [];
  const seen = new Set<string>();

  for (const [index, rec] of records.entries()) {
    const line = index + 2; // header is line 1
    const email = (rec.email ?? "").toLowerCase();
    const fail = (message: string) => results.push({ line, email, outcome: "error", message });

    const role = ROLE_ALIASES[(rec.role ?? "").toLowerCase()];
    if (!role) {
      fail("Unknown role. Use employee, coordinator or admin.");
      continue;
    }
    const deptName = (rec.department ?? "").trim();
    const departmentId = deptName ? deptByName.get(deptName.toLowerCase()) : "";
    if (departmentId === undefined) {
      fail(`Department "${deptName}" does not exist.`);
      continue;
    }

    const parsed = employeeSchema.safeParse({
      fullName: rec.full_name,
      email: rec.email,
      role,
      departmentId,
      employeeCode: rec.employee_code ?? rec.employee_id ?? "",
      jobTitle: rec.job_title ?? "",
    });
    if (!parsed.success) {
      fail(Object.values(fieldErrors(parsed.error))[0]);
      continue;
    }
    if (seen.has(parsed.data.email)) {
      fail("Duplicate email in this file.");
      continue;
    }
    seen.add(parsed.data.email);

    if (!(await checkRateLimit(RATE_LIMITS.invite, ctx.organizationId))) {
      fail("Invitation limit reached; row not processed.");
      continue;
    }

    const result = await addMember(ctx, parsed.data);
    if (!result.ok) {
      fail(result.message);
      continue;
    }
    results.push({ line, email: parsed.data.email, outcome: result.invited ? "invited" : "added" });
  }

  const ok = results.filter((r) => r.outcome !== "error").length;
  await recordAudit({
    action: "member.imported",
    entityType: "organization",
    entityId: ctx.organizationId,
    organizationId: ctx.organizationId,
    actorUserId: ctx.profile.id,
    metadata: { file: file.name.slice(0, 100), rows: records.length, succeeded: ok, failed: records.length - ok },
  });
  revalidatePath("/org", "layout");

  return {
    status: ok > 0 ? "success" : "error",
    message: `${ok} of ${records.length} employee(s) imported.`,
    results,
  };
}
