import type { ReactNode } from "react";
import { Card } from "./card";

/**
 * KPI tile. `value` is null until real data exists — rendered as an em dash
 * rather than an invented number.
 */
export function StatCard({ label, value, hint, icon }: { label: string; value: ReactNode | null; hint?: ReactNode; icon?: ReactNode }) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-muted">{label}</p>
        {icon && <span className="text-slate-400">{icon}</span>}
      </div>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-ink">{value ?? "—"}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </Card>
  );
}
