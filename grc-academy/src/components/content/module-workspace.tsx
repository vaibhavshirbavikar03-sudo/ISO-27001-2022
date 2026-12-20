import Link from "next/link";
import { deleteLesson, deleteModule, moveLesson } from "@/actions/content";
import { ConfirmActionButton } from "@/components/forms/confirm-action-button";
import { Alert, Badge, buttonClasses, Card, CardBody, CardHeader, ContentStatusBadge, EmptyState, PageHeader } from "@/components/ui";
import { loadManagedModule, type ContentScope } from "@/lib/content/access";
import { formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { MODULE_TYPE_LABELS, REVIEW_ACTION_LABELS } from "@/lib/validation/content";
import { ModuleDetailsForm } from "./module-details-form";
import { NewLessonForm } from "./new-lesson-form";
import { ReviewPanel } from "./review-panel";

const LOCK_NOTICE: Record<string, { tone: "info" | "warning"; text: string }> = {
  in_review: { tone: "info", text: "In review: the content is locked. Approve it to publish, or request changes to return it to draft." },
  published: { tone: "info", text: "Published and visible to learners. Published content is read-only; archive and restore it to draft to revise it." },
  archived: { tone: "warning", text: "Archived: hidden from learners. Restore it to draft to revise and resubmit it." },
};

export async function ModuleWorkspace({ scope, moduleId, created }: { scope: ContentScope; moduleId: string; created?: boolean }) {
  const supabase = await createClient();
  const m = await loadManagedModule(supabase, scope, moduleId);
  const isDraft = m.status === "draft";

  const [{ data: lessons }, { data: reviews }, { data: version }, frameworks] = await Promise.all([
    supabase
      .from("training_lessons")
      .select("id, title, min_seconds, body, sort_order, training_assets(count)")
      .eq("module_id", m.id)
      .order("sort_order")
      .order("id"),
    supabase
      .from("content_reviews")
      .select("id, action, comment, ai_attested, created_at, actor:users(full_name, email)")
      .eq("module_id", m.id)
      .order("created_at", { ascending: false })
      .limit(20),
    m.framework_version_id
      ? supabase.from("framework_versions").select("version_label, framework:frameworks!inner(id, name)").eq("id", m.framework_version_id).maybeSingle()
      : Promise.resolve({ data: null }),
    scope.kind === "organization"
      ? supabase
          .from("organization_frameworks")
          .select("framework_id, framework:frameworks!inner(name)")
          .eq("organization_id", scope.organizationId)
          .then((r) => (r.data ?? []).map((f) => ({ value: f.framework_id, label: f.framework.name })))
      : Promise.resolve(undefined),
  ]);

  const base = `${scope.basePath}/${m.id}`;
  return (
    <>
      <PageHeader
        title={m.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <ContentStatusBadge status={m.status} />
            <Badge>{MODULE_TYPE_LABELS[m.module_type]}</Badge>
            {m.ai_assisted && <Badge tone="info">AI-assisted</Badge>}
            <span>{version ? `${version.framework.name} · version ${version.version_label}` : scope.kind === "organization" ? "Organization module" : "Platform module"}</span>
          </span>
        }
        actions={
          <>
            <Link href={scope.basePath} className={buttonClasses("secondary")}>
              Back to content
            </Link>
            <Link href={`${base}/preview`} className={buttonClasses("secondary")}>
              Preview
            </Link>
            <Link href={`${base}/questions`} className={buttonClasses("secondary")}>
              Questions
            </Link>
          </>
        }
      />

      {created && (
        <Alert tone="success" className="mb-4">
          Module created as a draft. Add lessons, then submit it for review.
        </Alert>
      )}
      {LOCK_NOTICE[m.status] && (
        <Alert tone={LOCK_NOTICE[m.status].tone} className="mb-4">
          {LOCK_NOTICE[m.status].text}
        </Alert>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader title="Lessons" description="Learners take lessons in this order." />
            {lessons && lessons.length > 0 ? (
              <ol className="divide-y divide-border">
                {lessons.map((l, i) => (
                  <li key={l.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className="font-medium">
                        <span className="mr-1 text-muted tabular-nums">{i + 1}.</span>
                        <Link href={`${base}/lessons/${l.id}`} className="text-brand hover:underline">
                          {l.title}
                        </Link>
                      </p>
                      <p className="mt-0.5 text-xs text-muted">
                        {Array.isArray(l.body) ? l.body.length : 0} block(s) · {l.training_assets[0]?.count ?? 0} file(s) · at least {l.min_seconds}s
                      </p>
                    </div>
                    {isDraft && (
                      <div className="flex shrink-0 flex-wrap items-start gap-2">
                        {i > 0 && <ConfirmActionButton action={moveLesson} fields={{ moduleId: m.id, lessonId: l.id, direction: "up" }} label="Move up" variant="ghost" />}
                        {i < lessons.length - 1 && (
                          <ConfirmActionButton action={moveLesson} fields={{ moduleId: m.id, lessonId: l.id, direction: "down" }} label="Move down" variant="ghost" />
                        )}
                        <ConfirmActionButton
                          action={deleteLesson}
                          fields={{ moduleId: m.id, lessonId: l.id }}
                          label="Delete"
                          variant="ghost"
                          confirm={`Delete the lesson "${l.title}" and its files?`}
                        />
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            ) : (
              <EmptyState title="No lessons yet" description={isDraft ? "Add the first lesson below." : "This module has no lessons."} />
            )}
            {isDraft && (
              <CardBody className="border-t border-border">
                <NewLessonForm moduleId={m.id} />
              </CardBody>
            )}
          </Card>

          <Card>
            <CardHeader title="Module details" />
            <CardBody>
              {isDraft ? (
                <ModuleDetailsForm
                  frameworks={frameworks}
                  defaults={{
                    id: m.id,
                    title: m.title,
                    summary: m.summary,
                    learningObjectives: m.learning_objectives,
                    estimatedMinutes: m.estimated_minutes,
                    moduleType: m.module_type,
                    aiAssisted: m.ai_assisted,
                    frameworkId: version?.framework.id ?? null,
                  }}
                />
              ) : (
                <div className="space-y-3 text-sm text-slate-700">
                  {m.summary && <p>{m.summary}</p>}
                  {m.learning_objectives.length > 0 && (
                    <ul className="list-disc space-y-0.5 pl-5">
                      {m.learning_objectives.map((o) => (
                        <li key={o}>{o}</li>
                      ))}
                    </ul>
                  )}
                  {m.estimated_minutes && <p className="text-xs text-muted">Estimated {m.estimated_minutes} minutes.</p>}
                </div>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader title="Review and publishing" description="Content reaches learners only after it is reviewed and approved." />
            <CardBody>
              <ReviewPanel moduleId={m.id} status={m.status} aiAssisted={m.ai_assisted} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Review history" />
            {reviews && reviews.length > 0 ? (
              <ol className="divide-y divide-border">
                {reviews.map((r) => (
                  <li key={r.id} className="px-5 py-3 text-sm">
                    <p className="font-medium text-ink">{REVIEW_ACTION_LABELS[r.action]}</p>
                    <p className="text-xs text-muted">
                      {r.actor ? r.actor.full_name || r.actor.email : "System"} · {formatDateTime(r.created_at)}
                      {r.ai_attested ? " · AI-assisted content attested as reviewed" : ""}
                    </p>
                    {r.comment && <p className="mt-1 whitespace-pre-line text-slate-700">{r.comment}</p>}
                  </li>
                ))}
              </ol>
            ) : (
              <EmptyState title="No review activity yet" />
            )}
          </Card>
          {isDraft && (
            <Card>
              <CardHeader title="Delete module" description="Deletes the draft, its lessons and its files." />
              <CardBody>
                <ConfirmActionButton
                  action={deleteModule}
                  fields={{ id: m.id, redirect: "1" }}
                  label="Delete module"
                  variant="danger"
                  className="items-start"
                  confirm={`Delete "${m.title}", its lessons and files? This cannot be undone.`}
                />
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
