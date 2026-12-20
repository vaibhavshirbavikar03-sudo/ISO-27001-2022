"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from "recharts";
import type { NameType, ValueType } from "recharts/types/component/DefaultTooltipContent";
import { TRAINING_STATUS_LABELS, type TrainingStatus } from "@/lib/validation/assignments";
import { AXIS_TEXT, GRID, STATUS_COLORS, STATUS_ORDER } from "./palette";

export type StatusRow = { label: string } & Record<TrainingStatus, number>;

/** Horizontal stacked bars: training status counts per group (department, framework…). */
export function StatusByGroupChart({ data, groupLabel }: { data: StatusRow[]; groupLabel: string }) {
  const height = Math.max(120, data.length * 38 + 48);
  const longest = Math.max(...data.map((d) => d.label.length), 4);
  return (
    <figure className="m-0">
      <StatusLegend />
      <div style={{ height }} role="img" aria-label={`Training status by ${groupLabel.toLowerCase()}. The table below has the same figures.`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 4 }} barCategoryGap={8}>
            <CartesianGrid horizontal={false} stroke={GRID} />
            <XAxis type="number" allowDecimals={false} tick={{ fill: AXIS_TEXT, fontSize: 12 }} axisLine={false} tickLine={false} />
            <YAxis
              type="category"
              dataKey="label"
              width={Math.min(180, Math.max(72, longest * 7))}
              tick={{ fill: AXIS_TEXT, fontSize: 12 }}
              tickFormatter={(v: string) => (v.length > 26 ? `${v.slice(0, 25)}…` : v)}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip cursor={{ fill: "rgba(148,163,184,0.12)" }} content={(p) => <StatusTooltip {...p} />} />
            {STATUS_ORDER.map((s) => (
              <Bar key={s} dataKey={s} stackId="status" fill={STATUS_COLORS[s]} stroke="#ffffff" strokeWidth={2} name={TRAINING_STATUS_LABELS[s]} isAnimationActive={false} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

export function StatusLegend() {
  return (
    <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-700" aria-label="Legend">
      {STATUS_ORDER.map((s) => (
        <li key={s} className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block size-2.5 rounded-sm" style={{ background: STATUS_COLORS[s] }} />
          {TRAINING_STATUS_LABELS[s]}
        </li>
      ))}
    </ul>
  );
}

function StatusTooltip({ active, payload, label }: TooltipContentProps<ValueType, NameType>) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload as StatusRow;
  const total = STATUS_ORDER.reduce((a, s) => a + row[s], 0);
  return (
    <div className="rounded-md border border-border bg-white px-3 py-2 text-xs shadow-sm">
      <p className="mb-1 font-semibold text-ink">{label}</p>
      <ul className="space-y-0.5">
        {STATUS_ORDER.map((s) => (
          <li key={s} className="flex items-center justify-between gap-4 text-slate-700">
            <span className="flex items-center gap-1.5">
              <span aria-hidden className="inline-block size-2 rounded-sm" style={{ background: STATUS_COLORS[s] }} />
              {TRAINING_STATUS_LABELS[s]}
            </span>
            <span className="tabular-nums text-ink">{row[s]}</span>
          </li>
        ))}
      </ul>
      <p className="mt-1 border-t border-border pt-1 text-muted">Total {total}</p>
    </div>
  );
}
