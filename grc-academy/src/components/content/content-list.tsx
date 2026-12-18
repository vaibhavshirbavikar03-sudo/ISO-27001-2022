import Link from "next/link";
import { Badge, Card, ContentStatusBadge, EmptyState, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CONTENT_STATUS_LABELS, CONTENT_STATUSES, type ContentStatus } from "@/lib/validation/framework";
import { MODULE_TYPE_LABELS } from "@/lib/validation/content";

export interface ContentRow {
  id: string;
  title: string;
  status: ContentStatus;
  module_type: "course" | "policy";
  ai_assisted: boolean;
  updated_at: string;
  lessons: number;
  context: string | null;
}

export function StatusFilter({ basePath, status, counts }: { basePath: string; status: string; counts: Record<string, number> }) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const options = [{ value: "", label: "All", count: total }, ...CONTENT_STATUSES.map((s) => ({ value: s, label: CONTENT_STATUS_LABELS[s], count: counts[s] ?? 0 }))];
  return (
    <nav aria-label="Filter by status" className="mb-4 flex flex-wrap gap-2">
      {options.map((o) => (
        <Link
          key={o.value}
          href={o.value ? `${basePath}?status=${o.value}` : basePath}
          aria-current={status === o.value ? "page" : undefined}
          className={cn(
            "rounded-full px-3 py-1 text-sm font-medium ring-1 ring-inset",
            status === o.value ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50",
          )}
        >
          {o.label} <span className="tabular-nums opacity-70">{o.count}</span>
        </Link>
      ))}
    </nav>
  );
}

export function ContentTable({ rows, basePath, contextLabel, empty }: { rows: ContentRow[]; basePath: string; contextLabel: string; empty: string }) {
  return (
    <Card>
      {rows.length > 0 ? (
        <Table caption="Training modules">
          <THead>
            <TR>
              <TH>Module</TH>
              <TH>{contextLabel}</TH>
              <TH className="text-right">Lessons</TH>
              <TH>Updated</TH>
              <TH>Status</TH>
            </TR>
          </THead>
          <TBody>
            {rows.map((r) => (
              <TR key={r.id}>
                <TD className="whitespace-normal">
                  <Link href={`${basePath}/${r.id}`} className="font-medium text-brand hover:underline">
                    {r.title}
                  </Link>
                  <p className="mt-0.5 flex flex-wrap gap-1">
                    <Badge>{MODULE_TYPE_LABELS[r.module_type]}</Badge>
                    {r.ai_assisted && <Badge tone="info">AI-assisted</Badge>}
                  </p>
                </TD>
                <TD className="whitespace-normal">{r.context ?? "—"}</TD>
                <TD className="text-right tabular-nums">{r.lessons}</TD>
                <TD>{formatDate(r.updated_at)}</TD>
                <TD>
                  <ContentStatusBadge status={r.status} />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      ) : (
        <EmptyState title="No modules found" description={empty} />
      )}
    </Card>
  );
}
