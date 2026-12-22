/**
 * Application roles. The role a user holds within an organization is stored on
 * `organization_members.role`; Super Admin is a platform flag on `users`.
 *
 * NOTE: these definitions drive UI only. Every server action, route handler and
 * RLS policy performs its own authorization check (Phase 2+).
 */
export const ROLES = ["super_admin", "org_admin", "coordinator", "employee"] as const;

export type Role = (typeof ROLES)[number];

export interface RoleDefinition {
  role: Role;
  label: string;
  /** URL prefix of the role's area in the application. */
  basePath: `/${string}`;
  description: string;
}

export const ROLE_DEFINITIONS: Record<Role, RoleDefinition> = {
  super_admin: {
    role: "super_admin",
    label: "Super Admin",
    basePath: "/admin",
    description: "Platform administration across all organizations.",
  },
  org_admin: {
    role: "org_admin",
    label: "Organization Admin",
    basePath: "/org",
    description: "Manage your organization, employees and training.",
  },
  coordinator: {
    role: "coordinator",
    label: "Department Coordinator",
    basePath: "/coordinator",
    description: "Monitor training for your department.",
  },
  employee: {
    role: "employee",
    label: "Employee",
    basePath: "/learn",
    description: "Complete your assigned awareness training.",
  },
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

/** Home route for a role, used after sign-in. */
export function homePathForRole(role: Role): string {
  return ROLE_DEFINITIONS[role].basePath;
}
