import type { Metadata } from "next";
import Link from "next/link";
import { Card, ContentStatusBadge, EmptyState, PageHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Question bank" };

/** Platform question bank by module: counts per status and the number drawn per assessment. */
export default async function QuestionBankOverview() {
  await requireSuperAdmin();
  const supabase = await createClient();
  const [{ data: modules }, { data: questions }, { data: settings }] = await Promise.all([
    supabase
      .from("training_modules")
      .select("id, title, status, version:framework_versions(version_label, framework:frameworks(name))")
      .is("organization_id", null)
      .neq("status", "archived")
      .order("title"),
    supabase.from("assessment_questions").select("module_id, status").is("organization_id", null),
    supabase.from("module_quiz_settings").select("module_id, question_count").is("organization_id", null),
  ]);
  const count = (moduleId: string, status: string) => (questions ?? []).filter((q) => q.module_id === moduleId && q.status === status).length;
  const size = new Map((settings ?? []).map((s) => [s.module_id, s.question_count]));
  const rows = (modules ?? []).sort((a, b) => (a.version?.framework?.name ?? "").localeCompare(b.version?.framework?.name ?? "") || a.title.localeCompare(b.title));

  return (
    <>
      <PageHeader title="Question bank" description="Assessment questions for platform modules. Only approved questions are used in assessments." />
      <Card>
        {rows.length ? (
          <Table caption="Platform question bank by module">
            <THead>
              <TR>
                <TH>Module</TH>
                <TH>Framework</TH>
                <TH>Module status</TH>
                <TH className="text-right">Approved</TH>
                <TH className="text-right">Draft</TH>
                <TH className="text-right">Drawn per attempt</TH>
              </TR>
            </THead>
            <TBody>
              {rows.map((m) => (
                <TR key={m.id}>
                  <TD>
                    <Link href={`/admin/content/${m.id}/questions`} className="font-medium text-brand hover:underline">
                      {m.title}
                    </Link>
                  </TD>
                  <TD className="text-sm">{m.version?.framework?.name ?? "—"}</TD>
                  <TD>
                    <ContentStatusBadge status={m.status} />
                  </TD>
                  <TD className="text-right tabular-nums">{count(m.id, "approved")}</TD>
                  <TD className={`text-right tabular-nums ${count(m.id, "draft") ? "font-medium text-amber-800" : ""}`}>{count(m.id, "draft")}</TD>
                  <TD className="text-right tabular-nums">{Math.min(size.get(m.id) ?? 10, count(m.id, "approved"))}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        ) : (
          <EmptyState title="No platform modules" description="Create modules under Training Content first." />
        )}
      </Card>
    </>
  );
}
