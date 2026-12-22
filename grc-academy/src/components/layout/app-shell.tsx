"use client";

import { useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Info, X } from "lucide-react";
import type { Role } from "@/lib/roles";
import { Sidebar } from "./sidebar";
import { Topbar, type ShellUser } from "./topbar";

/**
 * Authenticated application frame: fixed sidebar on desktop, slide-over drawer
 * on mobile, sticky top bar. The drawer closes automatically on navigation
 * because its open state is keyed to the path it was opened on.
 */
export function AppShell({
  role,
  user,
  viewerRole = role,
  unread = 0,
  notice = null,
  children,
}: {
  role: Role;
  /** The signed-in user's own role, when it differs from the area's (`role`). */
  viewerRole?: Role;
  user: ShellUser;
  unread?: number;
  /** Platform-wide notice set by the Super Admin in Settings. */
  notice?: string | null;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const mobileOpen = openedAt === pathname;
  const close = () => setOpenedAt(null);

  return (
    <div className="min-h-dvh">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">
        <Sidebar role={role} viewerRole={viewerRole} />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div className="absolute inset-0 bg-slate-900/50" onClick={close} aria-hidden />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85%] shadow-xl">
            <Sidebar role={role} viewerRole={viewerRole} onNavigate={close} />
            <button
              type="button"
              onClick={close}
              className="absolute right-3 top-4 rounded-md p-1.5 text-navy-200 hover:bg-white/10"
              aria-label="Close navigation menu"
            >
              <X aria-hidden className="size-5" />
            </button>
          </div>
        </div>
      )}

      <div className="flex min-h-dvh min-w-0 flex-col lg:pl-64">
        <Topbar role={viewerRole} user={user} unread={unread} onOpenMenu={() => setOpenedAt(pathname)} />
        {notice && (
          <div role="status" aria-label="Platform notice" className="flex items-start gap-2 border-b border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-900 sm:px-6 lg:px-8">
            <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
            <p className="min-w-0 break-words">{notice}</p>
          </div>
        )}
        <main id="main" className="mx-auto w-full min-w-0 max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
