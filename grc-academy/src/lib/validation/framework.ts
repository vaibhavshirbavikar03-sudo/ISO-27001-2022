import { z } from "zod";
import { uuidSchema } from "./organization";

export const CONTENT_STATUSES = ["draft", "in_review", "published", "archived"] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];

const noMarkup = (label: string) => z.string().regex(/^[^<>]*$/, `${label} must not contain < or >.`);
const noControl = /^[^<>\u0000-\u001f]*$/;

const optionalText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be at most ${max} characters.`)
    .pipe(noMarkup(label))
    .optional()
    .transform((v) => (v ? v : null));

export const categorySchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(80, "Name must be at most 80 characters.").regex(noControl, "Name contains invalid characters."),
  description: optionalText("Description", 300),
  sortOrder: z.coerce.number().int("Enter a whole number.").min(0).max(10_000).default(0),
});

export const frameworkSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9][A-Z0-9_-]{1,31}$/, "Use 2–32 capital letters, digits, - or _ (e.g. ISO27001)."),
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(150).regex(noControl, "Name contains invalid characters."),
  shortName: z.string().trim().min(2, "Short name must be at least 2 characters.").max(40).regex(noControl, "Short name contains invalid characters."),
  categoryId: uuidSchema.describe("category"),
  issuingBody: optionalText("Issuing body", 150),
  description: z.string().trim().max(2000, "Description must be at most 2000 characters.").pipe(noMarkup("Description")),
});

/** Code is the stable identifier: editable only at creation. */
export const frameworkUpdateSchema = frameworkSchema.omit({ code: true });

export const versionSchema = z.object({
  versionLabel: z.string().trim().min(1, "Enter a version label.").max(60).regex(noControl, "Version label contains invalid characters."),
  publishedOn: z
    .union([z.literal(""), z.iso.date("Enter a valid date.")])
    .optional()
    .transform((v) => (v ? v : null)),
  notes: optionalText("Notes", 1000),
});

/** Objectives arrive as one per line. */
export const objectivesSchema = z
  .string()
  .max(4000)
  .transform((v) =>
    v
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean),
  )
  .pipe(
    z
      .array(
        z
          .string()
          .min(3, "Each objective must be at least 3 characters.")
          .max(300, "Each objective must be at most 300 characters.")
          .regex(/^[^<>]*$/, "Objectives must not contain < or >."),
      )
      .max(12, "Add at most 12 learning objectives."),
  );

export const moduleSchema = z.object({
  title: z.string().trim().min(3, "Title must be at least 3 characters.").max(150).regex(noControl, "Title contains invalid characters."),
  summary: z.string().trim().max(1000, "Summary must be at most 1000 characters.").pipe(noMarkup("Summary")),
  learningObjectives: objectivesSchema,
  estimatedMinutes: z
    .union([z.literal(""), z.coerce.number().int("Enter whole minutes.").min(1, "At least 1 minute.").max(600, "At most 600 minutes.")])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
});

export const statusChangeSchema = z.object({
  id: uuidSchema,
  status: z.enum(CONTENT_STATUSES),
});

export const CONTENT_STATUS_LABELS: Record<ContentStatus, string> = {
  draft: "Draft",
  in_review: "In review",
  published: "Published",
  archived: "Archived",
};
