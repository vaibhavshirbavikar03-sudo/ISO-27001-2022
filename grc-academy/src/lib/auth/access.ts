import type { Role } from "@/lib/roles";
import { ROLE_DEFINITIONS } from "@/lib/roles";

/**
 * Pure access-resolution logic (no I/O), shared by guards and unit tests.
 * The database (RLS) remains the final authority on every row.
 */

export type OrganizationStatus = "pending" | "active" | "suspended";
export type MemberRole = Exclude<Role, "super_admin">;
export type MemberStatus = "invited" | "active" | "inactive";

export interface MembershipSummary {
  id: string;
  role: MemberRole;
  status: MemberStatus;
  departmentId: string | null;
  organization: { id: string; name: string; status: OrganizationStatus };
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  isSuperAdmin: boolean;
}

export type Access =
  | { kind: "super_admin" }
  | { kind: "member"; role: MemberRole; membership: MembershipSummary }
  | { kind: "org_pending"; membership: MembershipSummary }
  | { kind: "org_suspended"; membership: MembershipSummary }
  | { kind: "invitation_pending"; membership: MembershipSummary }
  | { kind: "no_access" };

/**
 * Decide what a user can do. A super admin always gets the platform area.
 * Otherwise the earliest usable membership wins (multi-organization switching
 * is a future enhancement).
 */
export function resolveAccess(profile: UserProfile, memberships: MembershipSummary[]): Access {
  if (profile.isSuperAdmin) return { kind: "super_admin" };

  const usable = memberships.filter((m) => m.status !== "inactive");
  const active = usable.find((m) => m.status === "active" && m.organization.status === "active");
  if (active) return { kind: "member", role: active.role, membership: active };

  const first = usable[0];
  if (!first) return { kind: "no_access" };
  if (first.status === "invited") return { kind: "invitation_pending", membership: first };
  if (first.organization.status === "pending") return { kind: "org_pending", membership: first };
  if (first.organization.status === "suspended") return { kind: "org_suspended", membership: first };
  return { kind: "no_access" };
}

/** Where a user lands after sign-in. */
export function homePathFor(access: Access): string {
  switch (access.kind) {
    case "super_admin":
      return ROLE_DEFINITIONS.super_admin.basePath;
    case "member":
      return ROLE_DEFINITIONS[access.role].basePath;
    case "invitation_pending":
      return "/account/set-password";
    default:
      return "/account/status";
  }
}

/** The role an access grants within the application, if any. */
export function roleOf(access: Access): Role | null {
  if (access.kind === "super_admin") return "super_admin";
  if (access.kind === "member") return access.role;
  return null;
}

/**
 * Only allow same-origin relative redirects ("/org/employees"), never
 * protocol-relative or absolute URLs (open-redirect protection).
 */
export function safeNextPath(next: unknown, fallback = "/start"): string {
  if (typeof next !== "string" || next.length === 0 || next.length > 512) return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f]/.test(next)) return fallback;
  return next;
}
