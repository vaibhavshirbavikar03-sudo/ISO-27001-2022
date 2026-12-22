"use client";

import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from "recharts";
import type { NameType, ValueType } from "recharts/types/component/DefaultTooltipContent";
import { AXIS_TEXT, GRID, SERIES_BLUE } from "./palette";

export interface CompletionRow {
  label: string;
  rate: number;
  completed: number;
  total: number;
}

/** Horizontal bars of completion % (0–100) with the value at the bar end. */
export function CompletionChart({ data, groupLabel }: { data: CompletionRow[]; groupLabel: string }) {
  const height = Math.max(110, data.length * 34 + 40);
  const longest = Math.max(...data.map((d) => d.label.length), 4);
  return (
    <div style={{ height }} role="img" aria-label={`Completion rate by ${groupLabel.toLowerCase()}. The table below has the same figures.`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 44, bottom: 4, left: 4 }} barCategoryGap={10}>
          <CartesianGrid horizontal={false} stroke={GRID} />
          <XAxis type="number" domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v) => `${v}%`} tick={{ fill: AXIS_TEXT, fontSize: 12 }} axisLine={false} tickLine={false} />
          <YAxis
            type="category"
            dataKey="label"
            width={Math.min(200, Math.max(72, longest * 7))}
            tick={{ fill: AXIS_TEXT, fontSize: 12 }}
            tickFormatter={(v: string) => (v.length > 30 ? `${v.slice(0, 29)}…` : v)}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip cursor={{ fill: "rgba(148,163,184,0.12)" }} content={(p) => <CompletionTooltip {...p} />} />
          <Bar dataKey="rate" fill={SERIES_BLUE} radius={[0, 4, 4, 0]} maxBarSize={22} isAnimationActive={false}>
            <LabelList dataKey="rate" position="right" formatter={(v) => `${v}%`} style={{ fill: "#334155", fontSize: 12 }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function CompletionTooltip({ active, payload, label }: TooltipContentProps<ValueType, NameType>) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload as CompletionRow;
  return (
    <div className="rounded-md border border-border bg-white px-3 py-2 text-xs shadow-sm">
      <p className="font-semibold text-ink">{label}</p>
      <p className="mt-0.5 text-slate-700">
        <span className="tabular-nums text-ink">{row.rate}%</span> complete · {row.completed} of {row.total}
      </p>
    </div>
  );
}
