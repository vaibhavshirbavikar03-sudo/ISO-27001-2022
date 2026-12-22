import "server-only";
import { notFound } from "next/navigation";
import { requireOrgRole, requireSession, requireSuperAdmin } from "@/lib/auth/guards";
import type { SessionContext } from "@/lib/auth/session";
import { createClient, type ServerClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/organization";

/**
 * Who manages which training content:
 *   platform modules (organization_id IS NULL) → Super Admin, under /admin/content
 *   organization modules                       → that organization's Org Admins, under /org/content
 * The database enforces the same rule (private.can_manage_module); these
 * helpers make pages and actions fail early with a clean 404 / error.
 */
export type ContentScope = { kind: "platform"; basePath: "/admin/content" } | { kind: "organization"; organizationId: string; basePath: "/org/content" };

export const MODULE_COLUMNS =
  "id, organization_id, framework_version_id, title, summary, learning_objectives, estimated_minutes, module_type, ai_assisted, status, published_at, updated_at" as const;

export async function requireContentScope(area: "admin" | "org"): Promise<{ session: SessionContext; scope: ContentScope }> {
  if (area === "admin") {
    const session = await requireSuperAdmin();
    return { session, scope: { kind: "platform", basePath: "/admin/content" } };
  }
  const ctx = await requireOrgRole(["org_admin"]);
  return { session: ctx.session, scope: { kind: "organization", organizationId: ctx.organizationId, basePath: "/org/content" } };
}

function scopeOf(session: SessionContext, organizationId: string | null): ContentScope | null {
  if (organizationId === null) return session.access.kind === "super_admin" ? { kind: "platform", basePath: "/admin/content" } : null;
  const a = session.access;
  if (a.kind === "member" && a.role === "org_admin" && a.membership.organization.id === organizationId) {
    return { kind: "organization", organizationId, basePath: "/org/content" };
  }
  return null;
}

/** Load a module the current page's scope manages, or 404. */
export async function loadManagedModule(supabase: ServerClient, scope: ContentScope, rawId: string) {
  const id = uuidSchema.safeParse(rawId);
  if (!id.success) notFound();
  let q = supabase.from("training_modules").select(MODULE_COLUMNS).eq("id", id.data);
  q = scope.kind === "platform" ? q.is("organization_id", null) : q.eq("organization_id", scope.organizationId);
  const { data } = await q.maybeSingle();
  if (!data) notFound();
  return data;
}

export interface ContentManager {
  session: SessionContext;
  supabase: ServerClient;
  scope: ContentScope;
  module: { id: string; organization_id: string | null; status: string; title: string };
}

/**
 * For server actions: resolve a module id from the request and confirm the
 * signed-in user manages it. Returns null (→ generic error) otherwise.
 */
export async function requireContentManager(rawModuleId: unknown): Promise<ContentManager | null> {
  const session = await requireSession();
  const id = uuidSchema.safeParse(rawModuleId);
  if (!id.success) return null;
  const supabase = await createClient();
  const { data: module } = await supabase.from("training_modules").select("id, organization_id, status, title").eq("id", id.data).maybeSingle();
  if (!module) return null;
  const scope = scopeOf(session, module.organization_id);
  return scope ? { session, supabase, scope, module } : null;
}
