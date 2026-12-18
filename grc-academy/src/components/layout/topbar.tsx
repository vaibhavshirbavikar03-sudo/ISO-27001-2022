import Link from "next/link";
import { Bell, LogOut, Menu } from "lucide-react";
import { signOut } from "@/actions/auth";
import { ROLE_DEFINITIONS, type Role } from "@/lib/roles";
import { initials } from "@/lib/utils";

export interface ShellUser {
  name: string;
  email: string;
  organizationName: string | null;
}

export function Topbar({ role, user, unread, onOpenMenu }: { role: Role; user: ShellUser; unread: number; onOpenMenu: () => void }) {
  const label = unread ? `Notifications, ${unread} unread` : "Notifications";
  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center gap-3 border-b border-border bg-white/95 px-4 backdrop-blur sm:px-6">
      <button
        type="button"
        onClick={onOpenMenu}
        className="-ml-1 rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
        aria-label="Open navigation menu"
      >
        <Menu aria-hidden className="size-5" />
      </button>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-ink">
          {user.organizationName ?? (role === "super_admin" ? "Platform administration" : "No organization")}
        </p>
        <p className="truncate text-xs text-muted">{ROLE_DEFINITIONS[role].label}</p>
      </div>

      <Link
        href={`${ROLE_DEFINITIONS[role].basePath}/notifications`}
        className="relative rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
        aria-label={label}
        title={label}
      >
        <Bell aria-hidden className="size-5" />
        {unread > 0 && (
          <span
            aria-hidden
            className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold leading-none text-white"
          >
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </Link>

      <div className="flex items-center gap-3 border-l border-border pl-3">
        <span
          aria-hidden
          className="flex size-8 items-center justify-center rounded-full bg-navy-100 text-xs font-semibold text-navy-800"
        >
          {initials(user.name)}
        </span>
        <div className="hidden min-w-0 sm:block">
          <p className="truncate text-sm font-medium text-ink">{user.name}</p>
          <p className="truncate text-xs text-muted">{user.email}</p>
        </div>
        <form action={signOut}>
          <button
            type="submit"
            className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut aria-hidden className="size-5" />
          </button>
        </form>
      </div>
    </header>
  );
}
