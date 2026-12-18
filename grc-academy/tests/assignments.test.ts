import { describe, expect, it } from "vitest";
import {
  addTargetsSchema,
  assignmentFormObject,
  assignmentSchema,
  assignmentSettingsSchema,
  completionRate,
  effectiveStatus,
} from "@/lib/validation/assignments";

const MOD = "d1000000-0000-4000-a000-000000000001";
const DEPT = "a0000000-0000-4000-a000-0000000000d1";

function form(entries: [string, string][]) {
  const fd = new FormData();
  for (const [k, v] of entries) fd.append(k, v);
  return fd;
}

const base: [string, string][] = [
  ["title", "Annual awareness"],
  ["moduleIds", MOD],
  ["target", "organization"],
  ["assignedOn", "2027-01-01"],
  ["dueOn", "2027-01-31"],
  ["passPercentage", "70"],
  ["maxAttempts", "3"],
  ["certificateEnabled", "on"],
];

describe("assignmentSchema", () => {
  it("accepts a complete assignment and reads multi-value fields", () => {
    const r = assignmentSchema.safeParse(assignmentFormObject(form([...base, ["moduleIds", MOD]])));
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.moduleIds).toEqual([MOD]); // de-duplicated
      expect(r.data.certificateEnabled).toBe(true);
      expect(r.data.frameworkId).toBeNull();
      expect(r.data.passPercentage).toBe(70);
    }
  });

  it("requires modules and the chosen kind of target", () => {
    const noModules = assignmentSchema.safeParse(assignmentFormObject(form(base.filter(([k]) => k !== "moduleIds"))));
    expect(noModules.success).toBe(false);
    const depts = assignmentSchema.safeParse(assignmentFormObject(form(base.map(([k, v]) => [k, k === "target" ? "departments" : v]))));
    expect(depts.success).toBe(false);
    if (!depts.success) expect(depts.error.issues[0].path).toEqual(["departmentIds"]);
    const ok = assignmentSchema.safeParse(assignmentFormObject(form([...base.map(([k, v]): [string, string] => [k, k === "target" ? "departments" : v]), ["departmentIds", DEPT]])));
    expect(ok.success).toBe(true);
  });

  it("rejects bad dates, ranges and identifiers", () => {
    const cases: [string, string][] = [
      ["dueOn", "2026-12-31"], // before assignment date
      ["dueOn", "2027-02-30"], // not a real date
      ["passPercentage", "0"],
      ["passPercentage", "101"],
      ["maxAttempts", "11"],
      ["maxAttempts", "1.5"],
      ["title", "<script>"],
      ["target", "everyone"],
      ["moduleIds", "not-a-uuid"],
    ];
    for (const [key, value] of cases) {
      const entries = base.filter(([k]) => k !== key).concat([[key, value]]);
      expect(assignmentSchema.safeParse(assignmentFormObject(form(entries))).success, `${key}=${value}`).toBe(false);
    }
  });

  it("treats an unchecked certificate box as false", () => {
    const r = assignmentSettingsSchema.safeParse(assignmentFormObject(form(base.filter(([k]) => k !== "certificateEnabled"))));
    expect(r.success && r.data.certificateEnabled).toBe(false);
  });
});

describe("addTargetsSchema", () => {
  it("needs at least one department or person", () => {
    expect(addTargetsSchema.safeParse({ departmentIds: [], memberIds: [] }).success).toBe(false);
    expect(addTargetsSchema.safeParse({ departmentIds: [DEPT], memberIds: [] }).success).toBe(true);
  });
});

describe("status helpers", () => {
  it("derives overdue from the deadline, never for finished training", () => {
    expect(effectiveStatus("not_started", "2027-01-01", "2027-01-02")).toBe("overdue");
    expect(effectiveStatus("in_progress", "2027-01-01", "2027-01-02")).toBe("overdue");
    expect(effectiveStatus("in_progress", "2027-01-02", "2027-01-02")).toBe("in_progress");
    expect(effectiveStatus("completed", "2027-01-01", "2027-01-02")).toBe("completed");
    expect(effectiveStatus("failed", "2027-01-01", "2027-01-02")).toBe("failed");
  });

  it("rounds completion down and has no rate without assignees", () => {
    expect(completionRate(0, 0)).toBeNull();
    expect(completionRate(199, 200)).toBe(99);
    expect(completionRate(3, 3)).toBe(100);
  });
});
