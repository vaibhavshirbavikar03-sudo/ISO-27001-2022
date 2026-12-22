import { z } from "zod";
import { moduleSchema } from "./framework";
import { uuidSchema } from "./organization";

/**
 * Lesson bodies are lists of typed blocks. Only these types exist, text is
 * plain (React escapes it on render) and no HTML is ever stored.
 */
export const BLOCK_TYPES = ["heading", "paragraph", "list", "example", "scenario", "takeaways", "note", "asset"] as const;
export type BlockType = (typeof BLOCK_TYPES)[number];

export const BLOCK_LABELS: Record<BlockType, string> = {
  heading: "Heading",
  paragraph: "Paragraph",
  list: "Bulleted list",
  example: "Practical example",
  scenario: "Real-world scenario",
  takeaways: "Key takeaways",
  note: "Note",
  asset: "File, image or video",
};

const text = (max: number, label = "Text") =>
  z.string().trim().min(1, `${label} is required.`).max(max, `${label} must be at most ${max} characters.`).regex(/^[^<>]*$/, `${label} must not contain < or >.`);
const optionalText = (max: number, label: string) =>
  z.string().trim().max(max, `${label} must be at most ${max} characters.`).regex(/^[^<>]*$/, `${label} must not contain < or >.`).optional();
const items = z.array(text(300, "Each item")).min(1, "Add at least one item.").max(20, "At most 20 items.");

export const blockSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("heading"), text: text(150, "Heading") }),
  z.object({ type: z.literal("paragraph"), text: text(4000, "Paragraph") }),
  z.object({ type: z.literal("list"), items }),
  z.object({ type: z.literal("example"), title: optionalText(150, "Title"), text: text(3000, "Example") }),
  z.object({ type: z.literal("scenario"), title: optionalText(150, "Title"), text: text(3000, "Scenario") }),
  z.object({ type: z.literal("takeaways"), items }),
  z.object({ type: z.literal("note"), text: text(1000, "Note") }),
  z.object({ type: z.literal("asset"), assetId: uuidSchema, caption: optionalText(300, "Caption") }),
]);
export type LessonBlock = z.infer<typeof blockSchema>;

export const blocksSchema = z.array(blockSchema).max(60, "A lesson can have at most 60 blocks.");

/** Parse the editor's JSON payload; returns a readable error for the first problem. */
export function parseBlocks(raw: unknown): { ok: true; blocks: LessonBlock[] } | { ok: false; error: string } {
  let data: unknown;
  try {
    data = typeof raw === "string" ? JSON.parse(raw || "[]") : raw;
  } catch {
    return { ok: false, error: "The lesson content could not be read." };
  }
  const parsed = blocksSchema.safeParse(data);
  if (parsed.success) return { ok: true, blocks: parsed.data };
  const issue = parsed.error.issues[0];
  const index = typeof issue.path[0] === "number" ? issue.path[0] + 1 : null;
  return { ok: false, error: index ? `Block ${index}: ${issue.message}` : issue.message };
}

/** Narrow unknown stored JSON to renderable blocks, dropping anything invalid. */
export function safeBlocks(raw: unknown): LessonBlock[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((b) => {
    const r = blockSchema.safeParse(b);
    return r.success ? [r.data] : [];
  });
}

export const lessonSchema = z.object({
  title: z.string().trim().min(3, "Title must be at least 3 characters.").max(150).regex(/^[^<>\u0000-\u001f]*$/, "Title contains invalid characters."),
  minSeconds: z.coerce.number().int("Enter whole seconds.").min(0, "Cannot be negative.").max(3600, "At most 3600 seconds (1 hour)."),
});

export const MODULE_TYPES = ["course", "policy"] as const;
export const MODULE_TYPE_LABELS: Record<(typeof MODULE_TYPES)[number], string> = {
  course: "Training course",
  policy: "Policy document",
};

const checkbox = z
  .union([z.literal("on"), z.literal("true"), z.literal("")])
  .optional()
  .transform((v) => v === "on" || v === "true");

/** Module details (both platform and organization modules). */
export const moduleDetailsSchema = moduleSchema.extend({
  moduleType: z.enum(MODULE_TYPES).default("course"),
  aiAssisted: checkbox,
});

/** Organization modules may optionally relate to one of the organization's frameworks. */
export const orgModuleSchema = moduleDetailsSchema.extend({
  frameworkId: z.union([z.literal(""), uuidSchema]).optional().transform((v) => v || null),
});

export const REVIEW_ACTIONS = ["submitted", "approved", "changes_requested", "archived", "restored"] as const;
export type ReviewAction = (typeof REVIEW_ACTIONS)[number];

export const REVIEW_ACTION_LABELS: Record<ReviewAction, string> = {
  submitted: "Submitted for review",
  approved: "Approved and published",
  changes_requested: "Changes requested",
  archived: "Archived",
  restored: "Restored to draft",
};

export const reviewSchema = z.object({
  moduleId: uuidSchema,
  action: z.enum(REVIEW_ACTIONS),
  comment: z.string().trim().max(1000, "Comments must be at most 1000 characters.").regex(/^[^<>]*$/, "Comments must not contain < or >.").optional(),
  aiAttested: checkbox,
});
