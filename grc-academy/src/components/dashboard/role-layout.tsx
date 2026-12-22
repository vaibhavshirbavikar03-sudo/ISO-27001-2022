import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { homePathFor, roleOf } from "@/lib/auth/access";
import { requireSession } from "@/lib/auth/guards";
import { unreadNotificationCount } from "@/lib/queries/assignments";
import { platformSettings } from "@/lib/queries/settings";
import type { Role } from "@/lib/roles";

/**
 * Authenticated frame for a role area. The role check runs on the server for
 * every request; a user holding a different role is sent to their own area.
 * Pages and server actions repeat the check (and RLS enforces it in the DB).
 */
async function GuardedShell({ role, allow, children }: { role: Role; allow: readonly Role[]; children: ReactNode }) {
  const { access, profile } = await requireSession();
  const viewerRole = roleOf(access);
  if (!viewerRole || (viewerRole !== role && !allow.includes(viewerRole))) redirect(homePathFor(access));
  const [unread, settings] = await Promise.all([unreadNotificationCount(), platformSettings()]);

  return (
    <AppShell
      role={role}
      viewerRole={viewerRole}
      unread={unread}
      notice={settings.platformNotice}
      user={{
        name: profile.fullName || profile.email,
        email: profile.email,
        organizationName: access.kind === "member" ? access.membership.organization.name : null,
      }}
    >
      {children}
    </AppShell>
  );
}

function ShellFallback() {
  return (
    <div className="min-h-dvh lg:pl-64" aria-busy="true" aria-label="Loading">
      <div className="fixed inset-y-0 left-0 hidden w-64 bg-navy-950 lg:block" />
      <div className="h-16 border-b border-border bg-white" />
      <div className="mx-auto max-w-7xl space-y-4 px-4 py-8 sm:px-6 lg:px-8">
        <div className="h-7 w-56 animate-pulse rounded bg-slate-200" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-lg bg-slate-100" />
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * `allow` lists other roles that may also use this area (the learner portal is
 * open to coordinators and Org Admins who are assigned training themselves).
 */
export function RoleLayout({ role, allow = [], children }: { role: Role; allow?: readonly Role[]; children: ReactNode }) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <GuardedShell role={role} allow={allow}>
        {children}
      </GuardedShell>
    </Suspense>
  );
}
