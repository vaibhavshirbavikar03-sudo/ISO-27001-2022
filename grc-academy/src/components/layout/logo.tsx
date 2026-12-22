import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

export function Logo({ href = "/", inverted = false, className }: { href?: string; inverted?: boolean; className?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2.5", className)} aria-label="GRC Academy home">
      <span
        className={cn(
          "flex size-8 items-center justify-center rounded-md",
          inverted ? "bg-white/10 text-white" : "bg-navy-900 text-white",
        )}
      >
        <ShieldCheck aria-hidden className="size-5" />
      </span>
      <span className={cn("text-base font-semibold tracking-tight", inverted ? "text-white" : "text-navy-900")}>
        GRC Academy
      </span>
    </Link>
  );
}
