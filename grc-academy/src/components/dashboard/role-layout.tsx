import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";
import type { ShellUser } from "@/components/layout/topbar";
import type { Role } from "@/lib/roles";

/**
 * PHASE 1 ONLY: a clearly-labelled placeholder identity so the shell can be
 * reviewed. Phase 2 replaces this with the authenticated user resolved on the
 * server, and access to each role area is enforced by proxy + server guards.
 */
const PREVIEW_USER: Record<Role, ShellUser> = {
  super_admin: { name: "Preview User", email: "preview@example.invalid", organizationName: null },
  org_admin: { name: "Preview User", email: "preview@example.invalid", organizationName: "Sample Organization (preview)" },
  coordinator: { name: "Preview User", email: "preview@example.invalid", organizationName: "Sample Organization (preview)" },
  employee: { name: "Preview User", email: "preview@example.invalid", organizationName: "Sample Organization (preview)" },
};

function PreviewBanner() {
  return (
    <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs font-medium text-amber-900 sm:px-6">
      Preview mode — sign-in, organization data and access control are connected in Phase 2.
    </div>
  );
}

export function RoleLayout({ role, children }: { role: Role; children: ReactNode }) {
  return (
    <AppShell role={role} user={PREVIEW_USER[role]} banner={<PreviewBanner />}>
      {children}
    </AppShell>
  );
}
