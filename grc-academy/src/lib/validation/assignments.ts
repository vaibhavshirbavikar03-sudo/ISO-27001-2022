import { z } from "zod";
import { timeLimitSchema } from "./questions";

export const ASSIGNMENT_TARGETS = ["organization", "departments", "individuals"] as const;
export type AssignmentTarget = (typeof ASSIGNMENT_TARGETS)[number];
export const ASSIGNMENT_TARGET_LABELS: Record<AssignmentTarget, string> = {
  organization: "All employees",
  departments: "Selected departments",
  individuals: "Selected employees",
};

/** Displayed training statuses. "overdue" is derived from the deadline, never stored. */
export const TRAINING_STATUSES = ["not_started", "in_progress", "completed", "overdue", "failed"] as const;
export type TrainingStatus = (typeof TRAINING_STATUSES)[number];
export const TRAINING_STATUS_LABELS: Record<TrainingStatus, string> = {
  not_started: "Not Started",
  in_progress: "In Progress",
  completed: "Completed",
  overdue: "Overdue",
  failed: "Failed Assessment",
};

export function isTrainingStatus(value: unknown): value is TrainingStatus {
  return typeof value === "string" && (TRAINING_STATUSES as readonly string[]).includes(value);
}

/** Mirror of public.effective_training_status (UTC dates, as in the database). */
export function effectiveStatus(status: string, dueOn: string, today: string = todayUtc()): TrainingStatus {
  if ((status === "not_started" || status === "in_progress") && dueOn < today) return "overdue";
  return isTrainingStatus(status) ? status : "not_started";
}

export function todayUtc(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** Status counts → completion %, rounded down so 99.6% never shows as 100%. */
export function completionRate(completed: number, total: number): number | null {
  return total > 0 ? Math.floor((completed / total) * 100) : null;
}

const isoDate = (label: string) =>
  z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, `Enter a valid ${label.toLowerCase()}.`)
    .refine((v) => {
      const d = new Date(`${v}T00:00:00Z`);
      return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v);
    }, `Enter a valid ${label.toLowerCase()}.`);

const title = z
  .string()
  .trim()
  .min(3, "Title must be at least 3 characters.")
  .max(150, "Title must be at most 150 characters.")
  .regex(/^[^<>\u0000-\u001f]+$/, "Title contains invalid characters.");
const description = z
  .string()
  .trim()
  .max(1000, "Description must be at most 1000 characters.")
  .regex(/^[^<>]*$/, "Description must not contain < or >.")
  .default("");
const passPercentage = z.coerce
  .number({ message: "Enter a passing percentage." })
  .int("Use a whole number.")
  .min(1, "Passing percentage must be between 1 and 100.")
  .max(100, "Passing percentage must be between 1 and 100.");
const maxAttempts = z.coerce
  .number({ message: "Enter the number of attempts." })
  .int("Use a whole number.")
  .min(1, "Attempts must be between 1 and 10.")
  .max(10, "Attempts must be between 1 and 10.");
const checkbox = z
  .union([z.literal("on"), z.literal("true"), z.literal("")])
  .optional()
  .transform((v) => v === "on" || v === "true");
const uuidList = (max: number, label: string) =>
  z.array(z.uuid("Invalid selection.")).max(max, `Select at most ${max} ${label}.`).transform((ids) => [...new Set(ids)]);

const settings = {
  title,
  description,
  dueOn: isoDate("Deadline"),
  passPercentage,
  maxAttempts,
  timeLimitMinutes: timeLimitSchema,
  certificateEnabled: checkbox,
};

export const assignmentSchema = z
  .object({
    ...settings,
    frameworkId: z
      .union([z.literal(""), z.uuid("Invalid framework.")])
      .optional()
      .transform((v) => v || null),
    moduleIds: uuidList(50, "modules").refine((ids) => ids.length > 0, "Select at least one module."),
    target: z.enum(ASSIGNMENT_TARGETS, { message: "Choose who the training is for." }),
    departmentIds: uuidList(200, "departments"),
    memberIds: uuidList(2000, "employees"),
    assignedOn: isoDate("Assignment date"),
  })
  .superRefine((v, ctx) => {
    if (v.dueOn < v.assignedOn) ctx.addIssue({ code: "custom", path: ["dueOn"], message: "The deadline must be on or after the assignment date." });
    if (v.target === "departments" && v.departmentIds.length === 0)
      ctx.addIssue({ code: "custom", path: ["departmentIds"], message: "Select at least one department." });
    if (v.target === "individuals" && v.memberIds.length === 0)
      ctx.addIssue({ code: "custom", path: ["memberIds"], message: "Select at least one employee." });
  });
export type AssignmentInput = z.infer<typeof assignmentSchema>;

export const assignmentSettingsSchema = z.object(settings);

export const addTargetsSchema = z
  .object({ departmentIds: uuidList(200, "departments"), memberIds: uuidList(2000, "employees") })
  .refine((v) => v.departmentIds.length + v.memberIds.length > 0, { message: "Select at least one department or employee.", path: ["memberIds"] });

/** Read a FormData into the plain object the schemas expect (multi-value fields as arrays). */
export function assignmentFormObject(formData: FormData): Record<string, unknown> {
  const obj: Record<string, unknown> = {};
  for (const key of ["title", "description", "dueOn", "assignedOn", "passPercentage", "maxAttempts", "timeLimitMinutes", "certificateEnabled", "frameworkId", "target"]) {
    const v = formData.get(key);
    if (typeof v === "string") obj[key] = v;
  }
  for (const key of ["moduleIds", "departmentIds", "memberIds"]) {
    obj[key] = formData.getAll(key).filter((v): v is string => typeof v === "string" && v !== "");
  }
  return obj;
}
