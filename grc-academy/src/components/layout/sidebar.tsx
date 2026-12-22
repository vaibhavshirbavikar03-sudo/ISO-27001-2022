"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAVIGATION, isActivePath, navHref } from "@/lib/navigation";
import { ROLE_DEFINITIONS, type Role } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { ArrowLeft } from "lucide-react";
import { Logo } from "./logo";
import { NavIcon } from "./nav-icon";

export function Sidebar({ role, viewerRole = role, onNavigate }: { role: Role; viewerRole?: Role; onNavigate?: () => void }) {
  const pathname = usePathname();
  const roleDef = ROLE_DEFINITIONS[role];
  const viewerDef = ROLE_DEFINITIONS[viewerRole];

  return (
    <div className="flex h-full flex-col bg-navy-950 text-navy-100">
      <div className="flex h-16 shrink-0 items-center px-5">
        <Logo href={roleDef.basePath} inverted />
      </div>

      <nav aria-label={`${roleDef.label} navigation`} className="flex-1 overflow-y-auto px-3 pb-6">
        {viewerRole !== role && (
          <Link
            href={viewerDef.basePath}
            onClick={onNavigate}
            className="mt-2 flex items-center gap-2 rounded-md border border-white/10 px-3 py-2 text-sm font-medium text-navy-100 hover:bg-white/5"
          >
            <ArrowLeft aria-hidden className="size-4" /> Back to {viewerDef.label} area
          </Link>
        )}
        {NAVIGATION[role].map((section, i) => (
          <div key={section.title ?? i} className="mt-5 first:mt-2">
            {section.title && (
              <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-navy-400">
                {section.title}
              </p>
            )}
            <ul className="space-y-0.5">
              {section.items.map((item) => {
                const href = navHref(role, item);
                const active = isActivePath(pathname, href, item.segment === "");
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                        active ? "bg-white/10 text-white" : "text-navy-200 hover:bg-white/5 hover:text-white",
                      )}
                    >
                      <NavIcon name={item.icon} className={cn("size-4 shrink-0", active ? "text-white" : "text-navy-400")} />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-white/10 px-5 py-4">
        <p className="text-xs font-medium text-navy-300">{viewerRole === role ? roleDef.label : `${viewerDef.label} · My training`}</p>
        <p className="mt-0.5 text-xs text-navy-400">{roleDef.description}</p>
      </div>
    </div>
  );
}
