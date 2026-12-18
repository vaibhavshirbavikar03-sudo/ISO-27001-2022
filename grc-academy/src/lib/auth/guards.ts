import "server-only";
import { redirect } from "next/navigation";
import { homePathFor, type MemberRole, type MembershipSummary, type UserProfile } from "./access";
import { getSession, type SessionContext } from "./session";

/**
 * Server-side authorization guards. Call at the top of every protected page,
 * layout, server action and route handler. They redirect (never render) when
 * the caller is not allowed, so code after the call can assume access.
 */

export async function requireSession(): Promise<SessionContext> {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}

export async function requireSuperAdmin(): Promise<SessionContext> {
  const session = await requireSession();
  if (session.access.kind !== "super_admin") redirect(homePathFor(session.access));
  return session;
}

export interface OrgContext {
  session: SessionContext;
  profile: UserProfile;
  membership: MembershipSummary;
  organizationId: string;
  role: MemberRole;
}

/** Require an active membership in an active organization with one of `roles`. */
export async function requireOrgRole(roles: readonly MemberRole[]): Promise<OrgContext> {
  const session = await requireSession();
  const { access } = session;
  if (access.kind !== "member" || !roles.includes(access.role)) redirect(homePathFor(access));
  return {
    session,
    profile: session.profile,
    membership: access.membership,
    organizationId: access.membership.organization.id,
    role: access.role,
  };
}
