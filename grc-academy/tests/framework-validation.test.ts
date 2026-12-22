import { describe, expect, it } from "vitest";
import { categorySchema, frameworkSchema, frameworkUpdateSchema, moduleSchema, objectivesSchema, statusChangeSchema, versionSchema } from "@/lib/validation/framework";

const CAT = "f0000000-0000-4000-8000-000000000001";

describe("frameworkSchema", () => {
  const base = { code: "iso27001", name: "ISO/IEC 27001", shortName: "ISO 27001", categoryId: CAT, issuingBody: "", description: "Overview" };
  it("uppercases the code and nulls empty optional fields", () => {
    const r = frameworkSchema.parse(base);
    expect(r.code).toBe("ISO27001");
    expect(r.issuingBody).toBeNull();
  });
  it("rejects malformed codes", () => {
    for (const code of ["A", "ISO 27001", "-ISO", "X".repeat(33), "ISO<1>"]) {
      expect(frameworkSchema.safeParse({ ...base, code }).success).toBe(false);
    }
  });
  it("rejects markup in the description and a missing category", () => {
    expect(frameworkSchema.safeParse({ ...base, description: "<script>" }).success).toBe(false);
    expect(frameworkSchema.safeParse({ ...base, categoryId: "nope" }).success).toBe(false);
  });
  it("update schema ignores the code", () => {
    const r = frameworkUpdateSchema.parse({ ...base, code: "!!" });
    expect(r).not.toHaveProperty("code");
  });
});

describe("versionSchema", () => {
  it("accepts an empty or ISO date", () => {
    expect(versionSchema.parse({ versionLabel: "2022", publishedOn: "" }).publishedOn).toBeNull();
    expect(versionSchema.parse({ versionLabel: "2022", publishedOn: "2022-10-25" }).publishedOn).toBe("2022-10-25");
  });
  it("rejects invalid dates and empty labels", () => {
    expect(versionSchema.safeParse({ versionLabel: "2022", publishedOn: "25/10/2022" }).success).toBe(false);
    expect(versionSchema.safeParse({ versionLabel: "  " }).success).toBe(false);
  });
});

describe("objectivesSchema", () => {
  it("splits lines and drops blanks", () => {
    expect(objectivesSchema.parse("Explain CIA\n\n  Report incidents  \r\n")).toEqual(["Explain CIA", "Report incidents"]);
  });
  it("limits count, length and markup", () => {
    expect(objectivesSchema.safeParse(Array.from({ length: 13 }, (_, i) => `Objective ${i}`).join("\n")).success).toBe(false);
    expect(objectivesSchema.safeParse("ab").success).toBe(false);
    expect(objectivesSchema.safeParse("Use <b>tags</b>").success).toBe(false);
  });
});

describe("moduleSchema", () => {
  it("coerces minutes and allows blank", () => {
    expect(moduleSchema.parse({ title: "Intro", summary: "", learningObjectives: "", estimatedMinutes: "15" }).estimatedMinutes).toBe(15);
    expect(moduleSchema.parse({ title: "Intro", summary: "", learningObjectives: "", estimatedMinutes: "" }).estimatedMinutes).toBeNull();
  });
  it("rejects out-of-range minutes", () => {
    expect(moduleSchema.safeParse({ title: "Intro", summary: "", learningObjectives: "", estimatedMinutes: "601" }).success).toBe(false);
    expect(moduleSchema.safeParse({ title: "Intro", summary: "", learningObjectives: "", estimatedMinutes: "0" }).success).toBe(false);
  });
});

describe("categorySchema and statusChangeSchema", () => {
  it("defaults sort order", () => {
    expect(categorySchema.parse({ name: "Privacy" }).sortOrder).toBe(0);
  });
  it("only accepts known statuses", () => {
    expect(statusChangeSchema.safeParse({ id: CAT, status: "published" }).success).toBe(true);
    expect(statusChangeSchema.safeParse({ id: CAT, status: "deleted" }).success).toBe(false);
  });
});
