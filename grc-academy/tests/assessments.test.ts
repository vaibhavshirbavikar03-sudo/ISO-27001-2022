import { describe, expect, it } from "vitest";
import { assignmentSettingsSchema } from "@/lib/validation/assignments";
import {
  answeredCount,
  assessmentAvailability,
  formatCountdown,
  formatScore,
  questionFormObject,
  questionSchema,
  quizSizeSchema,
  timeLimitSchema,
} from "@/lib/validation/questions";

const opts = (...correct: boolean[]) => correct.map((c, i) => ({ text: `Option ${i + 1}`, correct: c }));
const base = { scenario: "", prompt: "Which is right?", explanation: "", aiAssisted: false };

describe("questionSchema mirrors the database rules", () => {
  it("accepts each valid question type", () => {
    expect(questionSchema.safeParse({ ...base, type: "single_choice", options: opts(true, false, false) }).success).toBe(true);
    expect(questionSchema.safeParse({ ...base, type: "true_false", options: opts(false, true) }).success).toBe(true);
    expect(questionSchema.safeParse({ ...base, type: "multi_select", options: opts(true, true, false) }).success).toBe(true);
    expect(questionSchema.safeParse({ ...base, type: "scenario", scenario: "A caller asks…", options: opts(true, false) }).success).toBe(true);
  });

  it("rejects malformed answer sets", () => {
    const bad = (v: object) => questionSchema.safeParse({ ...base, ...v }).success;
    expect(bad({ type: "single_choice", options: opts(true, true) })).toBe(false); // two correct
    expect(bad({ type: "single_choice", options: opts(false, false) })).toBe(false); // none correct
    expect(bad({ type: "single_choice", options: opts(true) })).toBe(false); // one option
    expect(bad({ type: "true_false", options: opts(true, false, false) })).toBe(false);
    expect(bad({ type: "multi_select", options: opts(true, true, true) })).toBe(false); // all correct
    expect(bad({ type: "multi_select", options: opts(true, false) })).toBe(false); // too few
    expect(bad({ type: "scenario", options: opts(true, false) })).toBe(false); // no scenario
  });

  it("rejects markup and over-long text", () => {
    expect(questionSchema.safeParse({ ...base, prompt: "<script>x</script>?", type: "true_false", options: opts(true, false) }).success).toBe(false);
    expect(questionSchema.safeParse({ ...base, prompt: "x".repeat(1001), type: "true_false", options: opts(true, false) }).success).toBe(false);
  });

  it("reads the form, including a broken options field", () => {
    const fd = new FormData();
    fd.set("type", "single_choice");
    fd.set("scenario", "ignored for this type");
    fd.set("prompt", "Pick one");
    fd.set("options", JSON.stringify(opts(true, false)));
    fd.set("aiAssisted", "on");
    expect(questionFormObject(fd)).toMatchObject({ scenario: "", aiAssisted: true, options: opts(true, false) });
    fd.set("options", "{not json");
    expect(questionSchema.safeParse(questionFormObject(fd)).success).toBe(false);
  });
});

describe("assessment settings", () => {
  it("bounds the quiz size and time limit", () => {
    expect(quizSizeSchema.safeParse("0").success).toBe(true);
    expect(quizSizeSchema.safeParse("51").success).toBe(false);
    expect(timeLimitSchema.parse("")).toBeNull();
    expect(timeLimitSchema.parse(undefined)).toBeNull();
    expect(timeLimitSchema.parse("30")).toBe(30);
    expect(timeLimitSchema.safeParse("4").success).toBe(false);
    expect(timeLimitSchema.safeParse("181").success).toBe(false);
  });

  it("includes the time limit in assignment settings", () => {
    const parsed = assignmentSettingsSchema.parse({ title: "Awareness", dueOn: "2027-01-31", passPercentage: "70", maxAttempts: "3", timeLimitMinutes: "20" });
    expect(parsed.timeLimitMinutes).toBe(20);
  });
});

describe("display helpers", () => {
  it("formats scores without trailing zeros", () => {
    expect(formatScore(100)).toBe("100%");
    expect(formatScore("66.67")).toBe("66.67%");
    expect(formatScore(null)).toBe("—");
  });

  it("formats countdowns", () => {
    expect(formatCountdown(65)).toBe("1:05");
    expect(formatCountdown(3725)).toBe("1:02:05");
    expect(formatCountdown(-3)).toBe("0:00");
  });

  it("counts answered questions", () => {
    expect(answeredCount([{ selected: [] }, { selected: ["a"] }, { selected: ["a", "b"] }])).toBe(2);
  });
});

describe("assessmentAvailability", () => {
  const s = { hasAssessment: true, lessonsDone: true, passed: false, attemptsUsed: 0, maxAttempts: 3, openAttemptId: null, active: true };
  it("walks through the learner's states", () => {
    expect(assessmentAvailability({ ...s, hasAssessment: false })).toBe("none");
    expect(assessmentAvailability({ ...s, lessonsDone: false })).toBe("locked");
    expect(assessmentAvailability(s)).toBe("start");
    expect(assessmentAvailability({ ...s, openAttemptId: "x", attemptsUsed: 1 })).toBe("resume");
    expect(assessmentAvailability({ ...s, attemptsUsed: 1 })).toBe("retake");
    expect(assessmentAvailability({ ...s, attemptsUsed: 3 })).toBe("exhausted");
    expect(assessmentAvailability({ ...s, attemptsUsed: 3, passed: true })).toBe("passed");
    expect(assessmentAvailability({ ...s, active: false })).toBe("closed");
  });
});
