import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type BadgeTone = "neutral" | "info" | "success" | "warning" | "danger";

const tones: Record<BadgeTone, string> = {
  neutral: "bg-slate-100 text-slate-700 ring-slate-200",
  info: "bg-blue-50 text-blue-700 ring-blue-200",
  success: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  warning: "bg-amber-50 text-amber-800 ring-amber-200",
  danger: "bg-red-50 text-red-700 ring-red-200",
};

export function Badge({ tone = "neutral", children, className }: { tone?: BadgeTone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Training status → badge tone mapping, shared by all dashboards. */
export const TRAINING_STATUS = {
  not_started: { label: "Not Started", tone: "neutral" },
  in_progress: { label: "In Progress", tone: "info" },
  completed: { label: "Completed", tone: "success" },
  overdue: { label: "Overdue", tone: "warning" },
  failed: { label: "Failed Assessment", tone: "danger" },
} as const satisfies Record<string, { label: string; tone: BadgeTone }>;

export type TrainingStatus = keyof typeof TRAINING_STATUS;

export function TrainingStatusBadge({ status }: { status: TrainingStatus }) {
  const s = TRAINING_STATUS[status];
  return <Badge tone={s.tone}>{s.label}</Badge>;
}
