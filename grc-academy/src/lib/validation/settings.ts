import { z } from "zod";

const intIn = (min: number, max: number, label: string) =>
  z.coerce
    .number({ error: `Enter a whole number for ${label}.` })
    .int(`Enter a whole number for ${label}.`)
    .min(min, `${label} must be between ${min} and ${max}.`)
    .max(max, `${label} must be between ${min} and ${max}.`);

/** Super Admin application settings form. Mirrors the database checks. */
export const platformSettingsSchema = z.object({
  registrationOpen: z.boolean(),
  supportEmail: z
    .string()
    .trim()
    .max(254)
    .refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email address or leave it blank."),
  defaultPassPercentage: intIn(1, 100, "Passing percentage"),
  defaultMaxAttempts: intIn(1, 10, "Attempts"),
  defaultDueDays: intIn(1, 365, "Days to complete"),
  platformNotice: z
    .string()
    .trim()
    .max(300, "Keep the notice to 300 characters.")
    .refine((v) => !/[<>]/.test(v), "The notice must not contain < or >."),
});
export type PlatformSettingsInput = z.infer<typeof platformSettingsSchema>;

export interface PlatformSettings {
  registrationOpen: boolean;
  supportEmail: string | null;
  defaultPassPercentage: number;
  defaultMaxAttempts: number;
  defaultDueDays: number;
  platformNotice: string | null;
  updatedAt: string | null;
}

/** Used when the settings row cannot be read (it always exists after migration). */
export const DEFAULT_SETTINGS: PlatformSettings = {
  registrationOpen: true,
  supportEmail: null,
  defaultPassPercentage: 70,
  defaultMaxAttempts: 3,
  defaultDueDays: 30,
  platformNotice: null,
  updatedAt: null,
};
