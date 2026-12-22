import { describe, expect, it } from "vitest";
import { departmentSchema, employeeSchema, organizationStatusChangeSchema, sanitizeSearch } from "@/lib/validation/organization";

describe("employeeSchema", () => {
  const valid = { fullName: "Asha Rao", email: "Asha@Example.test", role: "employee", departmentId: "", employeeCode: "", jobTitle: "" };

  it("normalises optional empty values to null and lowercases email", () => {
    const r = employeeSchema.parse(valid);
    expect(r).toMatchObject({ email: "asha@example.test", departmentId: null, employeeCode: null, jobTitle: null });
  });

  it("rejects unknown roles (no super_admin escalation through forms)", () => {
    expect(employeeSchema.safeParse({ ...valid, role: "super_admin" }).success).toBe(false);
  });

  it("rejects non-UUID department ids", () => {
    expect(employeeSchema.safeParse({ ...valid, departmentId: "1 OR 1=1" }).success).toBe(false);
  });

  it("restricts employee codes to safe characters", () => {
    expect(employeeSchema.safeParse({ ...valid, employeeCode: "E-100/2" }).success).toBe(true);
    expect(employeeSchema.safeParse({ ...valid, employeeCode: "<b>" }).success).toBe(false);
  });
});

describe("departmentSchema", () => {
  it("rejects markup in names and descriptions", () => {
    expect(departmentSchema.safeParse({ name: "<img src=x>", description: "" }).success).toBe(false);
    expect(departmentSchema.safeParse({ name: "Finance", description: "<script>" }).success).toBe(false);
  });
});

describe("organizationStatusChangeSchema", () => {
  it("only allows activate/suspend", () => {
    const id = "a0000000-0000-4000-a000-000000000000";
    expect(organizationStatusChangeSchema.safeParse({ organizationId: id, status: "active" }).success).toBe(true);
    expect(organizationStatusChangeSchema.safeParse({ organizationId: id, status: "pending" }).success).toBe(false);
  });
});

describe("sanitizeSearch", () => {
  it("strips PostgREST filter metacharacters", () => {
    expect(sanitizeSearch("a,b),email.ilike.*%")).not.toMatch(/[,()%*.]/);
    expect(sanitizeSearch(undefined)).toBe("");
    expect(sanitizeSearch("x".repeat(500))).toHaveLength(100);
  });
});
