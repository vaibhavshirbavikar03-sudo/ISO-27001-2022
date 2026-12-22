import { z } from "zod";

export const QUESTION_TYPES = ["single_choice", "multi_select", "true_false", "scenario"] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];
export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  single_choice: "Multiple choice (one answer)",
  multi_select: "Multiple select (several answers)",
  true_false: "True / False",
  scenario: "Scenario-based",
};
export const QUESTION_STATUS_LABELS: Record<string, string> = { draft: "Draft", approved: "Approved", retired: "Retired" };

const plain = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min, min > 1 ? `${label} must be at least ${min} characters.` : `${label} is required.`)
    .max(max, `${label} must be at most ${max} characters.`)
    .regex(/^[^<>]*$/, `${label} must not contain < or >.`);

export const optionSchema = z.object({ text: plain("Option text", 1, 500), correct: z.boolean() });

/** Mirrors the rules of public.save_question so errors appear next to the field. */
export const questionSchema = z
  .object({
    type: z.enum(QUESTION_TYPES, { message: "Choose a question type." }),
    scenario: plain("Scenario", 0, 2000).default(""),
    prompt: plain("Question", 5, 1000),
    explanation: plain("Explanation", 0, 1000).default(""),
    options: z.array(optionSchema).max(8, "At most 8 options."),
    aiAssisted: z.boolean().default(false),
  })
  .superRefine((q, ctx) => {
    const n = q.options.length;
    const correct = q.options.filter((o) => o.correct).length;
    const issue = (message: string, path = "options") => ctx.addIssue({ code: "custom", path: [path], message });
    if (q.type === "scenario" && !q.scenario) issue("Describe the scenario.", "scenario");
    if (q.type === "true_false" && (n !== 2 || correct !== 1)) issue("A true/false question has exactly two options, one of them correct.");
    if ((q.type === "single_choice" || q.type === "scenario") && (n < 2 || n > 6 || correct !== 1)) issue("Give 2 to 6 options with exactly one correct answer.");
    if (q.type === "multi_select" && (n < 3 || n > 8 || correct < 1 || correct === n))
      issue("Give 3 to 8 options with at least one correct and at least one incorrect answer.");
  });
export type QuestionInput = z.infer<typeof questionSchema>;

/** Read the question form (options arrive as a JSON string). */
export function questionFormObject(formData: FormData): Record<string, unknown> {
  let options: unknown = [];
  try {
    options = JSON.parse(String(formData.get("options") ?? "[]"));
  } catch {
    options = null;
  }
  return {
    type: formData.get("type"),
    scenario: formData.get("type") === "scenario" ? String(formData.get("scenario") ?? "") : "",
    prompt: String(formData.get("prompt") ?? ""),
    explanation: String(formData.get("explanation") ?? ""),
    options,
    aiAssisted: formData.get("aiAssisted") === "on",
  };
}

export const quizSizeSchema = z.coerce
  .number({ message: "Enter a number." })
  .int("Use a whole number.")
  .min(0, "Choose between 0 and 50.")
  .max(50, "Choose between 0 and 50.");

export const timeLimitSchema = z
  .union([z.literal(""), z.coerce.number().int("Use a whole number.").min(5, "Use 5 to 180 minutes.").max(180, "Use 5 to 180 minutes.")])
  .optional()
  .transform((v) => (v === "" || v === undefined ? null : v));

/** Score as shown to people: up to two decimals, no trailing zeros. */
export function formatScore(score: number | string | null | undefined): string {
  if (score === null || score === undefined || score === "") return "—";
  const n = Number(score);
  return `${Number.isInteger(n) ? n : Number(n.toFixed(2))}%`;
}

/** "mm:ss" (or "h:mm:ss") for a countdown; negative values show 0:00. */
export function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** How many questions have at least one option chosen. */
export function answeredCount(questions: { selected: string[] }[]): number {
  return questions.filter((q) => q.selected.length > 0).length;
}

/** Whether a learner may begin (or resume) an assessment, and why not. */
export function assessmentAvailability(a: {
  hasAssessment: boolean;
  lessonsDone: boolean;
  passed: boolean;
  attemptsUsed: number;
  maxAttempts: number;
  openAttemptId: string | null;
  active: boolean;
}): "none" | "locked" | "resume" | "start" | "retake" | "passed" | "exhausted" | "closed" {
  if (!a.hasAssessment) return "none";
  if (a.passed) return "passed";
  if (!a.active) return "closed";
  if (a.openAttemptId) return "resume";
  if (a.attemptsUsed >= a.maxAttempts) return "exhausted";
  if (!a.lessonsDone) return "locked";
  return a.attemptsUsed ? "retake" : "start";
}
