import Link from "next/link";
import { CompletionChart } from "@/components/charts/completion-chart";
import { StatusByGroupChart } from "@/components/charts/status-by-group-chart";
import { Alert, Card, CardBody, CardHeader, EmptyState, StatCard, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { formatDate, formatNumber } from "@/lib/format";
import {
  byDepartment,
  byEmployee,
  byFramework,
  describeFilters,
  filtersQuery,
  summarize,
  type GroupSummary,
  type ReportFilters,
  type ReportRow,
  REPORT_STATUS_FILTERS,
  type ReportStatusFilter,
} from "@/lib/reports/aggregate";
import { formatScore } from "@/lib/validation/questions";
import { ExportLinks } from "./export-links";

const EMPLOYEE_LIMIT = 300;
const field = "h-9 rounded-md border border-slate-300 bg-white px-2 text-sm";
const pct = (n: number | null) => (n === null ? "—" : `${n}%`);

/**
 * Filters, key figures, charts and department / framework / employee tables
 * for a set of report rows. The same rows feed the Excel and PDF exports.
 */
export function ReportView({
  basePath,
  rows,
  truncated,
  filters,
  options,
}: {
  basePath: string;
  rows: ReportRow[];
  truncated: boolean;
  filters: ReportFilters;
  options: { departments: { id: string; name: string }[]; frameworks: { id: string; name: string }[] };
}) {
  const s = summarize(rows);
  const departments = byDepartment(rows);
  const frameworks = byFramework(rows);
  const employees = byEmployee(rows);
  const query = filtersQuery(filters);
  const label = describeFilters(filters, {
    framework: options.frameworks.find((f) => f.id === filters.framework)?.name,
    department: options.departments.find((d) => d.id === filters.department)?.name,
  });

  return (
    <>
      <form method="get" className="mb-4 flex flex-wrap items-end gap-3" aria-label="Report filters">
        <label className="text-sm">
          <span className="mb-1 block font-medium text-slate-700">Assigned from</span>
          <input type="date" name="from" defaultValue={filters.from} className={field} />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium text-slate-700">Assigned to</span>
          <input type="date" name="to" defaultValue={filters.to} className={field} />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium text-slate-700">Framework</span>
          <select name="framework" defaultValue={filters.framework ?? ""} className={`${field} max-w-xs`}>
            <option value="">All frameworks</option>
            {options.frameworks.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
            <option value="none">Organization-specific</option>
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium text-slate-700">Department</span>
          <select name="department" defaultValue={filters.department ?? ""} className={`${field} max-w-xs`}>
            <option value="">All departments</option>
            {options.departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
            <option value="none">No department</option>
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium text-slate-700">Status</span>
          <select name="status" defaultValue={filters.status ?? ""} className={field}>
            <option value="">All statuses</option>
            {(Object.keys(REPORT_STATUS_FILTERS) as ReportStatusFilter[]).map((k) => (
              <option key={k} value={k}>
                {REPORT_STATUS_FILTERS[k]}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="h-9 rounded-md border border-border bg-white px-3 text-sm font-medium hover:bg-slate-50">
          Apply
        </button>
        {query && (
          <Link href={basePath} className="h-9 px-1 text-sm leading-9 text-muted hover:text-ink">
            Clear
          </Link>
        )}
        <div className="ml-auto">
          <ExportLinks base="/api/reports/export" query={query} />
        </div>
      </form>
      <p className="mb-4 text-sm text-muted">
        {label} · {formatNumber(s.total)} training {s.total === 1 ? "assignment" : "assignments"} for active employees.
      </p>
      {truncated && (
        <Alert tone="warning" className="mb-4">
          This report has more rows than can be shown at once. Narrow the date range or filters.
        </Alert>
      )}

      <section aria-label="Key figures" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Completion" value={pct(s.completionRate)} hint={`${formatNumber(s.completed)} of ${formatNumber(s.total)} completed`} />
        <StatCard label="Pending" value={formatNumber(s.not_started + s.in_progress)} hint={`${formatNumber(s.in_progress)} in progress`} />
        <StatCard label="Overdue" value={formatNumber(s.overdue)} hint="Past deadline, not completed" />
        <StatCard label="Average best score" value={s.averageScore === null ? null : formatScore(s.averageScore)} hint={`${formatNumber(s.assessed)} learners assessed · ${formatNumber(s.failed)} failed`} />
        <StatCard label="Valid certificates" value={formatNumber(s.certificates)} />
      </section>

      {rows.length === 0 ? (
        <Card className="mt-6">
          <EmptyState title="No training matches these filters" description={query ? "Try a wider date range or other filters." : "Reports appear once training is assigned."} />
        </Card>
      ) : (
        <>
          <div className="mt-6 grid gap-6 xl:grid-cols-2">
            <Card className="min-w-0">
              <CardHeader title="Training status by department" />
              <CardBody>
                <StatusByGroupChart groupLabel="Department" data={departments.map((d) => ({ ...d }))} />
              </CardBody>
            </Card>
            <Card className="min-w-0">
              <CardHeader title="Completion by framework" />
              <CardBody>
                <CompletionChart groupLabel="Framework" data={frameworks.map((f) => ({ label: f.label, rate: f.completionRate ?? 0, completed: f.completed, total: f.total }))} />
              </CardBody>
            </Card>
          </div>

          <GroupTable title="Department-wise report" first="Department" groups={departments} />
          <GroupTable title="Framework-wise report" first="Framework" groups={frameworks} />

          <Card className="mt-6 min-w-0">
            <CardHeader
              title="Employee-wise report"
              description={employees.length > EMPLOYEE_LIMIT ? `Showing ${EMPLOYEE_LIMIT} of ${employees.length}. The Excel export has everyone.` : `${employees.length} employees`}
            />
            <Table caption="Employee-wise report">
              <THead>
                <TR>
                  <TH className="pr-3">Employee</TH>
                  <TH className="px-3">Department</TH>
                  <TH className="whitespace-normal px-3 text-right leading-tight">Assigned</TH>
                  <TH className="whitespace-normal px-3 text-right leading-tight">Completed</TH>
                  <TH className="whitespace-normal px-3 text-right leading-tight">Overdue</TH>
                  <TH className="whitespace-normal px-3 text-right leading-tight">Failed</TH>
                  <TH className="whitespace-normal px-3 text-right leading-tight">Avg. score</TH>
                  <TH className="whitespace-normal px-3 text-right leading-tight">Certificates</TH>
                  <TH className="whitespace-normal px-3 leading-tight">Last completed</TH>
                </TR>
              </THead>
              <TBody>
                {employees.slice(0, EMPLOYEE_LIMIT).map((e) => (
                  <TR key={e.memberId}>
                    <TD className="pr-3">
                      <p className="font-medium text-ink">{e.name}</p>
                      <p className="max-w-56 truncate text-xs text-muted" title={e.email}>{e.email}</p>
                    </TD>
                    <TD className="min-w-28 whitespace-normal px-3">{e.departmentName ?? <span className="text-muted">None</span>}</TD>
                    <TD className="px-3 text-right tabular-nums">{e.total}</TD>
                    <TD className="px-3 text-right tabular-nums">{e.completed}</TD>
                    <TD className="px-3 text-right tabular-nums">{e.overdue}</TD>
                    <TD className="px-3 text-right tabular-nums">{e.failed}</TD>
                    <TD className="px-3 text-right tabular-nums">{formatScore(e.averageScore)}</TD>
                    <TD className="px-3 text-right tabular-nums">{e.certificates}</TD>
                    <TD className="whitespace-nowrap px-3">{formatDate(e.lastCompletedAt)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </Card>
        </>
      )}
    </>
  );
}

function GroupTable({ title, first, groups }: { title: string; first: string; groups: GroupSummary[] }) {
  return (
    <Card className="mt-6 min-w-0">
      <CardHeader title={title} />
      <Table caption={title}>
        <THead>
          <TR>
            <TH className="pr-3">{first}</TH>
            <TH className="whitespace-normal px-3 text-right leading-tight">Assigned</TH>
            <TH className="whitespace-normal px-3 text-right leading-tight">Completed</TH>
            <TH className="whitespace-normal px-3 text-right leading-tight">In progress</TH>
            <TH className="whitespace-normal px-3 text-right leading-tight">Not started</TH>
            <TH className="whitespace-normal px-3 text-right leading-tight">Overdue</TH>
            <TH className="whitespace-normal px-3 text-right leading-tight">Failed</TH>
            <TH className="whitespace-normal px-3 text-right leading-tight">Completion</TH>
            <TH className="whitespace-normal px-3 text-right leading-tight">Avg. score</TH>
            <TH className="whitespace-normal px-3 text-right leading-tight">Certificates</TH>
          </TR>
        </THead>
        <TBody>
          {groups.map((g) => (
            <TR key={g.key}>
              <TD className="min-w-36 whitespace-normal pr-3 font-medium text-ink">{g.label}</TD>
              <TD className="px-3 text-right tabular-nums">{g.total}</TD>
              <TD className="px-3 text-right tabular-nums">{g.completed}</TD>
              <TD className="px-3 text-right tabular-nums">{g.in_progress}</TD>
              <TD className="px-3 text-right tabular-nums">{g.not_started}</TD>
              <TD className="px-3 text-right tabular-nums">{g.overdue}</TD>
              <TD className="px-3 text-right tabular-nums">{g.failed}</TD>
              <TD className="px-3 text-right tabular-nums">{pct(g.completionRate)}</TD>
              <TD className="px-3 text-right tabular-nums">{formatScore(g.averageScore)}</TD>
              <TD className="px-3 text-right tabular-nums">{g.certificates}</TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </Card>
  );
}
