import { describe, expect, it } from "vitest";
import { homePathFor, resolveAccess, roleOf, safeNextPath, type MembershipSummary, type UserProfile } from "@/lib/auth/access";
import { isProtectedPath } from "@/lib/supabase/proxy";

const profile: UserProfile = { id: "u1", email: "a@example.test", fullName: "A", isSuperAdmin: false };
const member = (over: Partial<MembershipSummary> & { orgStatus?: "pending" | "active" | "suspended" } = {}): MembershipSummary => ({
  id: over.id ?? "m1",
  role: over.role ?? "employee",
  status: over.status ?? "active",
  departmentId: null,
  organization: { id: "o1", name: "Org", status: over.orgStatus ?? "active" },
});

describe("resolveAccess", () => {
  it("grants the platform area to super admins regardless of memberships", () => {
    expect(resolveAccess({ ...profile, isSuperAdmin: true }, [])).toEqual({ kind: "super_admin" });
  });

  it("grants the member's role in an active organization", () => {
    const access = resolveAccess(profile, [member({ role: "coordinator" })]);
    expect(access.kind).toBe("member");
    expect(roleOf(access)).toBe("coordinator");
    expect(homePathFor(access)).toBe("/coordinator");
  });

  it.each([
    ["pending", "org_pending", "/account/status"],
    ["suspended", "org_suspended", "/account/status"],
  ] as const)("routes members of a %s organization to the status page", (orgStatus, kind, path) => {
    const access = resolveAccess(profile, [member({ orgStatus })]);
    expect(access.kind).toBe(kind);
    expect(roleOf(access)).toBeNull();
    expect(homePathFor(access)).toBe(path);
  });

  it("sends invited members to set their password", () => {
    const access = resolveAccess(profile, [member({ status: "invited" })]);
    expect(access.kind).toBe("invitation_pending");
    expect(homePathFor(access)).toBe("/account/set-password");
  });

  it("denies access to deactivated members and users without memberships", () => {
    expect(resolveAccess(profile, [member({ status: "inactive" })]).kind).toBe("no_access");
    expect(resolveAccess(profile, []).kind).toBe("no_access");
  });

  it("prefers an active membership over an inactive or pending one", () => {
    const access = resolveAccess(profile, [member({ id: "old", status: "inactive" }), member({ id: "new", role: "org_admin" })]);
    expect(access.kind === "member" && access.membership.id).toBe("new");
  });
});

describe("safeNextPath (open-redirect protection)", () => {
  it.each(["/org", "/org/employees?q=a", "/learn#top"])("allows relative path %s", (p) => {
    expect(safeNextPath(p)).toBe(p);
  });

  it.each(["https://evil.example", "//evil.example", "/\\\\evil.example", "javascript:alert(1)", "", "/a\nb", null, 42])(
    "rejects %s",
    (p) => {
      expect(safeNextPath(p, "/fallback")).toBe("/fallback");
    },
  );
});

describe("isProtectedPath", () => {
  it.each(["/admin", "/org/employees", "/learn", "/coordinator/x", "/account/status", "/start"])("protects %s", (p) => {
    expect(isProtectedPath(p)).toBe(true);
  });
  it.each(["/", "/login", "/register", "/verify", "/organization", "/learning"])("leaves %s public", (p) => {
    expect(isProtectedPath(p)).toBe(false);
  });
});
