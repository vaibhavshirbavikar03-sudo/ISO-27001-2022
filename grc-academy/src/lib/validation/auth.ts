import { z } from "zod";

/**
 * Authentication schemas. Shared by client forms (instant feedback) and,
 * from Phase 2, by server actions (authoritative validation).
 */

export const PASSWORD_MIN_LENGTH = 12;

export const emailSchema = z
  .string()
  .trim()
  .min(1, "Email is required.")
  .max(254, "Email is too long.")
  .pipe(z.email("Enter a valid email address."))
  .transform((v) => v.toLowerCase());

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`)
  .max(128, "Password must be at most 128 characters.")
  .regex(/[a-z]/, "Password must include a lowercase letter.")
  .regex(/[A-Z]/, "Password must include an uppercase letter.")
  .regex(/[0-9]/, "Password must include a number.");

export const loginSchema = z.object({
  email: emailSchema,
  // Do not apply the strength policy on login: it would leak policy details
  // and lock out accounts created under an older policy.
  password: z.string().min(1, "Password is required.").max(128),
});

export const INDUSTRIES = [
  "Banking & Financial Services",
  "Healthcare",
  "Information Technology",
  "Manufacturing",
  "Government & Public Sector",
  "Education",
  "Retail & E-commerce",
  "Telecommunications",
  "Professional Services",
  "Other",
] as const;

export const ORGANIZATION_SIZES = ["1-50", "51-200", "201-1000", "1001-5000", "5000+"] as const;

export const nameSchema = (label: string, max: number) =>
  z
    .string()
    .trim()
    .min(2, `${label} must be at least 2 characters.`)
    .max(max, `${label} must be at most ${max} characters.`)
    // Disallow markup/control characters in display names.
    .regex(/^[^<>\u0000-\u001f]+$/, `${label} contains invalid characters.`);

export const registerOrganizationSchema = z
  .object({
    organizationName: nameSchema("Organization name", 120),
    industry: z.enum(INDUSTRIES, { message: "Select an industry." }),
    organizationSize: z.enum(ORGANIZATION_SIZES, { message: "Select the organization size." }),
    fullName: nameSchema("Full name", 100),
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
    acceptTerms: z.literal(true, { message: "You must accept the terms to continue." }),
  })
  .refine((d) => d.password === d.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export const forgotPasswordSchema = z.object({ email: emailSchema });

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterOrganizationInput = z.infer<typeof registerOrganizationSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

/** Flatten zod issues into a { field: firstMessage } map for form display. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}
