import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Circle } from "lucide-react";
import { deleteQuestion } from "@/actions/questions";
import { ConfirmActionButton } from "@/components/forms/confirm-action-button";
import { Alert, Badge, buttonClasses, Card, CardBody, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { loadManagedModule, type ContentScope } from "@/lib/content/access";
import { createClient } from "@/lib/supabase/server";
import { QUESTION_STATUS_LABELS, QUESTION_TYPE_LABELS, type QuestionType } from "@/lib/validation/questions";
import { uuidSchema } from "@/lib/validation/organization";
import { QuestionForm, type QuestionDraft } from "./question-form";
import { QuestionReview } from "./question-review";
import { QuizSettingsForm } from "./quiz-settings-form";

const STATUS_TONE = { draft: "neutral", approved: "success", retired: "warning" } as const;

/**
 * A module's question bank: quiz size, questions with their answer keys, and
 * the draft → approved → retired workflow. Readable only by the module's
 * managers (RLS), who are also the only ones allowed to write.
 */
export async function QuestionBank({ scope, moduleId, saved, editId }: { scope: ContentScope; moduleId: string; saved?: string; editId?: string }) {
  const supabase = await createClient();
  const m = await loadManagedModule(supabase, scope, moduleId);
  const [{ data: questions }, { data: settings }] = await Promise.all([
    supabase
      .from("assessment_questions")
      .select("id, type, scenario, prompt, explanation, status, ai_assisted, approved_at, options:assessment_options(id, text, is_correct, sort_order)")
      .eq("module_id", m.id)
      .order("created_at"),
    supabase.from("module_quiz_settings").select("question_count").eq("module_id", m.id).maybeSingle(),
  ]);
  const all = questions ?? [];
  const approved = all.filter((q) => q.status === "approved").length;
  const questionCount = settings?.question_count ?? 10;
  const base = `${scope.basePath}/${m.id}`;

  let editing: QuestionDraft | undefined;
  if (editId) {
    if (!uuidSchema.safeParse(editId).success) notFound();
    const q = all.find((x) => x.id === editId && x.status === "draft");
    if (!q) notFound();
    editing = {
      id: q.id,
      type: q.type as QuestionType,
      scenario: q.scenario ?? "",
      prompt: q.prompt,
      explanation: q.explanation ?? "",
      options: [...q.options].sort((a, b) => a.sort_order - b.sort_order).map((o) => ({ text: o.text, correct: o.is_correct })),
      aiAssisted: q.ai_assisted,
    };
  }

  return (
    <>
      <PageHeader
        title={`Questions: ${m.title}`}
        description={`${approved} approved · ${all.filter((q) => q.status === "draft").length} draft · assessments draw up to ${questionCount} from this module`}
        actions={
          <Link href={base} className={buttonClasses("secondary")}>
            Back to module
          </Link>
        }
      />
      {saved && <Alert tone="success" className="mb-4">{saved === "updated" ? "Draft question saved." : "Draft question added. Approve it to use it in assessments."}</Alert>}
      <Alert tone="info" className="mb-6">
        Only approved questions appear in assessments, and approved questions cannot be edited — retire one and add a new question to change it.
        Write original questions; do not copy text from published standards.
      </Alert>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:items-start">
        <Card className="min-w-0">
          <CardHeader title="Question bank" />
          {all.length ? (
            <ol className="divide-y divide-border">
              {all.map((q, i) => (
                <li key={q.id} className="space-y-3 px-5 py-4">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-medium tabular-nums text-muted">{i + 1}.</span>
                    <Badge tone={STATUS_TONE[q.status]}>{QUESTION_STATUS_LABELS[q.status]}</Badge>
                    <Badge>{QUESTION_TYPE_LABELS[q.type as QuestionType]}</Badge>
                    {q.ai_assisted && <Badge tone="info">AI-assisted</Badge>}
                  </div>
                  {q.scenario && <p className="rounded-md bg-slate-50 px-3 py-2 text-sm text-slate-700">{q.scenario}</p>}
                  <p className="font-medium text-ink">{q.prompt}</p>
                  <ul className="space-y-1 text-sm">
                    {[...q.options]
                      .sort((a, b) => a.sort_order - b.sort_order)
                      .map((o) => (
                        <li key={o.id} className={`flex items-start gap-2 ${o.is_correct ? "font-medium text-emerald-800" : "text-slate-700"}`}>
                          {o.is_correct ? <CheckCircle2 aria-label="Correct" className="mt-0.5 size-4 shrink-0" /> : <Circle aria-hidden className="mt-0.5 size-4 shrink-0 text-slate-300" />}
                          {o.text}
                        </li>
                      ))}
                  </ul>
                  {q.explanation && <p className="text-xs text-muted">Explanation: {q.explanation}</p>}
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {q.status === "draft" && (
                      <>
                        <Link href={`${base}/questions?edit=${q.id}`} className={buttonClasses("ghost", "sm")}>
                          Edit
                        </Link>
                        <ConfirmActionButton action={deleteQuestion} fields={{ moduleId: m.id, questionId: q.id }} label="Delete" variant="ghost" confirm="Delete this draft question?" />
                        <QuestionReview moduleId={m.id} questionId={q.id} action="approve" aiAssisted={q.ai_assisted} />
                      </>
                    )}
                    {q.status === "approved" && <QuestionReview moduleId={m.id} questionId={q.id} action="retire" aiAssisted={false} />}
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <EmptyState title="No questions yet" description="Add questions so that training using this module ends with an assessment." />
          )}
        </Card>

        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader title={editing ? "Edit draft question" : "Add a question"} />
            <CardBody>
              <QuestionForm key={editing?.id ?? "new"} moduleId={m.id} initial={editing} />
              {editing && (
                <Link href={`${base}/questions`} className="mt-3 inline-block text-sm text-muted hover:text-ink">
                  Cancel editing
                </Link>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Assessment size" />
            <CardBody>
              <QuizSettingsForm moduleId={m.id} questionCount={questionCount} />
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
