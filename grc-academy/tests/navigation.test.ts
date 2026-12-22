import { describe, expect, it } from "vitest";
import { NAVIGATION, allNavItems, findNavItem, isActivePath, navHref } from "@/lib/navigation";
import { ROLES, ROLE_DEFINITIONS, homePathForRole, isRole } from "@/lib/roles";

describe("roles", () => {
  it("defines a unique base path for every role", () => {
    const paths = ROLES.map((r) => ROLE_DEFINITIONS[r].basePath);
    expect(new Set(paths).size).toBe(ROLES.length);
  });

  it("validates role strings", () => {
    expect(isRole("org_admin")).toBe(true);
    expect(isRole("root")).toBe(false);
    expect(isRole(undefined)).toBe(false);
  });

  it("maps each role to its home path", () => {
    expect(homePathForRole("employee")).toBe("/learn");
    expect(homePathForRole("super_admin")).toBe("/admin");
  });
});

describe("navigation", () => {
  it.each(ROLES)("%s has exactly one dashboard entry and unique segments", (role) => {
    const items = allNavItems(role);
    expect(items.filter((i) => i.segment === "")).toHaveLength(1);
    expect(new Set(items.map((i) => i.segment)).size).toBe(items.length);
  });

  it.each(ROLES)("%s segments are URL-safe", (role) => {
    for (const item of allNavItems(role)) {
      expect(item.segment).toMatch(/^[a-z0-9-]*$/);
    }
  });

  it("builds hrefs under the role base path", () => {
    expect(navHref("org_admin", { segment: "" })).toBe("/org");
    expect(navHref("org_admin", { segment: "employees" })).toBe("/org/employees");
  });

  it("finds items by segment and rejects unknown ones", () => {
    expect(findNavItem("employee", "certificates")?.label).toBe("Certificates");
    expect(findNavItem("employee", "organizations")).toBeUndefined();
  });

  it("does not expose platform administration to organization roles", () => {
    for (const role of ["org_admin", "coordinator", "employee"] as const) {
      const segments = NAVIGATION[role].flatMap((s) => s.items.map((i) => i.segment));
      expect(segments).not.toContain("organizations");
      expect(segments).not.toContain("audit-logs");
    }
  });

  it("matches active paths correctly", () => {
    expect(isActivePath("/org", "/org", true)).toBe(true);
    expect(isActivePath("/org/employees", "/org", true)).toBe(false);
    expect(isActivePath("/org/employees/42", "/org/employees", false)).toBe(true);
    expect(isActivePath("/org/employees-archive", "/org/employees", false)).toBe(false);
    expect(isActivePath("/org/employees/", "/org/employees", false)).toBe(true);
  });
});
