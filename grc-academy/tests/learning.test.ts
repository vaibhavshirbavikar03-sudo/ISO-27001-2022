import { describe, expect, it } from "vitest";
import { combinedPercent, formatDuration, moduleProgress, orderLessons, secondsRemaining, type LessonRef } from "@/lib/learning/progress";
import { navHref, findNavItem } from "@/lib/navigation";

const L = (id: string, sortOrder: number, moduleId = "m1"): LessonRef => ({ id, moduleId, title: id, sortOrder, minSeconds: 30 });
const lessons = [L("b", 20), L("a", 10), L("c", 20), L("x", 10, "m2")];

describe("moduleProgress", () => {
  it("orders lessons by sort order then id, like the database", () => {
    expect(orderLessons(lessons.filter((l) => l.moduleId === "m1")).map((l) => l.id)).toEqual(["a", "b", "c"]);
  });

  it("unlocks lessons one at a time", () => {
    const p = moduleProgress("m1", false, lessons, new Map([["a", { completed: true, secondsSpent: 40 }]]), false);
    expect(p.lessons.map((l) => [l.id, l.unlocked, l.completed])).toEqual([
      ["a", true, true],
      ["b", true, false],
      ["c", false, false],
    ]);
    expect(p.nextLessonId).toBe("b");
    expect(p.percent).toBe(33);
    expect(p.done).toBe(false);
  });

  it("requires the acknowledgement for policies", () => {
    const all = new Map(["a", "b", "c"].map((id) => [id, { completed: true, secondsSpent: 30 }]));
    const unacked = moduleProgress("m1", true, lessons, all, false);
    expect(unacked.done).toBe(false);
    expect(unacked.nextLessonId).toBeNull();
    expect(unacked.percent).toBe(75);
    expect(moduleProgress("m1", true, lessons, all, true).done).toBe(true);
    expect(moduleProgress("m1", false, lessons, all, false).done).toBe(true);
  });

  it("treats a module without lessons as not done", () => {
    expect(moduleProgress("empty", false, lessons, new Map(), false).done).toBe(false);
  });

  it("weights assignment progress by steps", () => {
    const m1 = moduleProgress("m1", false, lessons, new Map([["a", { completed: true, secondsSpent: 30 }]]), false);
    const m2 = moduleProgress("m2", false, lessons, new Map([["x", { completed: true, secondsSpent: 30 }]]), false);
    expect(combinedPercent([m1, m2])).toBe(50);
    expect(combinedPercent([])).toBe(0);
  });
});

describe("time helpers", () => {
  it("never goes below zero and formats durations", () => {
    expect(secondsRemaining(30, 45)).toBe(0);
    expect(secondsRemaining(90, 15)).toBe(75);
    expect(formatDuration(75)).toBe("1:15");
    expect(formatDuration(9)).toBe("9s");
  });
});

describe("learner navigation", () => {
  it("links coordinators and admins to their own training", () => {
    for (const role of ["org_admin", "coordinator"] as const) {
      const item = findNavItem(role, "my-training");
      expect(item && navHref(role, item)).toBe("/learn/training");
    }
  });
});
