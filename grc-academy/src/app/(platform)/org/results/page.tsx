import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card, EmptyState, PageHeader, StatCard, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { ExportLinks } from "@/components/reports/export-links";
import { requireOrgRole } from "@/lib/auth/guards";
import { parseResultsFilters, RESULT_OUTCOMES, resultsQuery, type ResultOutcome } from "@/lib/reports/results";
import { formatDateTime } from "@/lib/format";
import { orgAttempts } from "@/lib/queries/assessments";
import { createClient } from "@/lib/supabase/server";
import { formatScore } from "@/lib/validation/questions";

export const metadata: Metadata = { title: "Assessment results" };

const OUTCOMES = RESULT_OUTCOMES;
type Outcome = ResultOutcome;

export default async function OrgResultsPage({ searchParams }: PageProps<"/org/results">) {
  const ctx = await requireOrgRole(["org_admin"]);
  const sp = await searchParams;
  const filters = parseResultsFilters(sp);
  const assignmentId = filters.assignment ?? "";
  const outcome: Outcome | "" = filters.outcome ?? "";

  const supabase = await createClient();
  const [{ data: assignments }, rows] = await Promise.all([
    supabase.from("training_assignments").select("id, title").eq("organization_id", ctx.organizationId).order("created_at", { ascending: false }).limit(500),
    orgAttempts(ctx.organizationId, { assignmentId: assignmentId || undefined, outcome: outcome || undefined }),
  ]);
  const submitted = rows.filter((r) => r.status !== "in_progress");
  const passed = submitted.filter((r) => r.passed).length;
  const avg = submitted.length ? submitted.reduce((s, r) => s + (r.scorePercent ?? 0), 0) / submitted.length : null;

  return (
    <>
      <PageHeader
        title="Assessment results"
        description="Every assessment attempt in your organization, newest first."
        actions={<ExportLinks base="/api/results/export" query={resultsQuery(filters)} />}
      />
      <form className="mb-4 flex flex-wrap items-end gap-3" method="get">
        <label className="text-sm">
          <span className="mb-1 block font-medium text-slate-700">Assignment</span>
          <select name="assignment" defaultValue={assignmentId} className="h-9 max-w-xs rounded-md border border-slate-300 bg-white px-2 text-sm">
            <option value="">All assignments</option>
            {(assignments ?? []).map((a) => (
              <option key={a.id} value={a.id}>
                {a.title}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium text-slate-700">Outcome</span>
          <select name="outcome" defaultValue={outcome} className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm">
            <option value="">All</option>
            {(Object.keys(OUTCOMES) as Outcome[]).map((k) => (
              <option key={k} value={k}>
                {OUTCOMES[k]}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="h-9 rounded-md border border-border bg-white px-3 text-sm font-medium hover:bg-slate-50">
          Filter
        </button>
      </form>

      <section aria-label="Result statistics" className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Submitted attempts" value={submitted.length} />
        <StatCard label="Passed attempts" value={passed} hint={submitted.length ? `${Math.round((passed / submitted.length) * 100)}% pass rate` : undefined} />
        <StatCard label="Average score" value={avg === null ? null : formatScore(Math.round(avg * 100) / 100)} />
      </section>

      <Card>
        {rows.length ? (
          <Table caption="Assessment attempts">
            <THead>
              <TR>
                <TH>Employee</TH>
                <TH>Training</TH>
                <TH>Submitted</TH>
                <TH>Correct</TH>
                <TH>Score</TH>
                <TH>Result</TH>
              </TR>
            </THead>
            <TBody>
              {rows.map((r) => (
                <TR key={r.id}>
                  <TD>
                    <p className="font-medium text-ink">{r.memberName}</p>
                    <p className="text-xs text-muted">{r.departmentName ?? "Unassigned"}</p>
                  </TD>
                  <TD>
                    <Link href={`/org/assignments/${r.assignmentId}`} className="text-brand hover:underline">
                      {r.assignmentTitle}
                    </Link>
                    <p className="text-xs text-muted">Attempt {r.attemptNo}</p>
                  </TD>
                  <TD>{r.status === "in_progress" ? "—" : formatDateTime(r.submittedAt)}</TD>
                  <TD className="tabular-nums">{r.status === "in_progress" || r.correctCount === null ? "—" : `${r.correctCount} of ${r.totalQuestions}`}</TD>
                  <TD className="tabular-nums">
                    {formatScore(r.scorePercent)}
                    <span className="block text-xs text-muted">pass {r.passPercentage}%</span>
                  </TD>
                  <TD>
                    {r.status === "in_progress" ? (
                      <Badge tone="info">In progress</Badge>
                    ) : (
                      <Badge tone={r.passed ? "success" : "danger"}>
                        {r.passed ? "Pass" : "Fail"}
                        {r.status === "expired" ? " (time out)" : ""}
                      </Badge>
                    )}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        ) : (
          <EmptyState
            title="No attempts found"
            description={assignmentId || outcome ? "Try other filters." : "Results appear here once employees take an assessment."}
          />
        )}
      </Card>
    </>
  );
}
