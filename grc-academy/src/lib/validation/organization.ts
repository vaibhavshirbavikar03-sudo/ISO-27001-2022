import { z } from "zod";
import { INDUSTRIES, ORGANIZATION_SIZES, emailSchema, nameSchema } from "./auth";

export const MEMBER_ROLES = ["org_admin", "coordinator", "employee"] as const;
export const MEMBER_ROLE_LABELS: Record<(typeof MEMBER_ROLES)[number], string> = {
  org_admin: "Organization Admin",
  coordinator: "Department Coordinator",
  employee: "Employee",
};
export const MEMBER_STATUSES = ["invited", "active", "inactive"] as const;
export const ORGANIZATION_STATUSES = ["pending", "active", "suspended"] as const;

export const uuidSchema = z.uuid("Invalid identifier.");

/** "" from an empty <select> → null. */
const optionalUuid = z
  .union([z.literal(""), z.uuid("Invalid selection.")])
  .optional()
  .transform((v) => (v ? v : null));

/** Optional free text: trimmed, "" → null, no markup or control characters. */
const optionalText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be at most ${max} characters.`)
    .regex(/^[^<>\u0000-\u001f]*$/, `${label} contains invalid characters.`)
    .optional()
    .transform((v) => (v ? v : null));

export const departmentSchema = z.object({
  name: nameSchema("Department name", 100),
  description: optionalText("Description", 500),
  coordinatorMemberId: optionalUuid,
});

export const employeeSchema = z.object({
  fullName: nameSchema("Full name", 100),
  email: emailSchema,
  role: z.enum(MEMBER_ROLES, { message: "Select a role." }),
  departmentId: optionalUuid,
  employeeCode: z
    .string()
    .trim()
    .max(50, "Employee ID must be at most 50 characters.")
    .regex(/^[A-Za-z0-9._\-/]*$/, "Employee ID may contain letters, numbers and . _ - / only.")
    .optional()
    .transform((v) => (v ? v : null)),
  jobTitle: optionalText("Job title", 100),
});

/** Editing an existing employee: email is immutable here (it is the login). */
export const employeeUpdateSchema = employeeSchema.omit({ email: true });

export const organizationProfileSchema = z.object({
  name: nameSchema("Organization name", 120),
  industry: z.enum(INDUSTRIES, { message: "Select an industry." }),
  organizationSize: z.enum(ORGANIZATION_SIZES, { message: "Select the organization size." }),
});

export const organizationStatusChangeSchema = z.object({
  organizationId: uuidSchema,
  status: z.enum(["active", "suspended"]),
});

export type DepartmentInput = z.infer<typeof departmentSchema>;
export type EmployeeInput = z.infer<typeof employeeSchema>;
export type EmployeeUpdateInput = z.infer<typeof employeeUpdateSchema>;

/** Remove characters with special meaning in PostgREST filter strings. */
export function sanitizeSearch(q: unknown): string {
  if (typeof q !== "string") return "";
  return q.replace(/[,()%*\\:"'.]/g, " ").trim().slice(0, 100);
}
