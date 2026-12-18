import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert, Badge, buttonClasses, Card, CardBody, ContentStatusBadge, PageHeader } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { MODULE_TYPE_LABELS, safeBlocks } from "@/lib/validation/content";
import { uuidSchema } from "@/lib/validation/organization";
import { LessonContent } from "./lesson-content";

/**
 * Learner-style rendering of a module. Visibility is decided entirely by RLS:
 * managers see their drafts; everyone else only published content they may see.
 */
export async function ModulePreview({ moduleId, backHref, backLabel }: { moduleId: string; backHref: string; backLabel: string }) {
  const id = uuidSchema.safeParse(moduleId);
  if (!id.success) notFound();
  const supabase = await createClient();
  const { data: m } = await supabase
    .from("training_modules")
    .select("id, title, summary, learning_objectives, estimated_minutes, module_type, ai_assisted, status, organization_id")
    .eq("id", id.data)
    .maybeSingle();
  if (!m) notFound();

  const [{ data: lessons }, { data: assets }] = await Promise.all([
    supabase.from("training_lessons").select("id, title, body, min_seconds").eq("module_id", m.id).order("sort_order").order("id"),
    supabase.from("training_assets").select("id, lesson_id, kind, file_name, size_bytes").eq("module_id", m.id),
  ]);

  return (
    <>
      <PageHeader
        title={m.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Badge>{MODULE_TYPE_LABELS[m.module_type]}</Badge>
            {m.status !== "published" && <ContentStatusBadge status={m.status} />}
            {m.estimated_minutes && <span>About {m.estimated_minutes} minutes</span>}
          </span>
        }
        actions={
          <Link href={backHref} className={buttonClasses("secondary")}>
            {backLabel}
          </Link>
        }
      />
      {m.status !== "published" && (
        <Alert tone="warning" className="mb-4">
          Preview of unpublished content. Learners cannot see it until it is approved.
        </Alert>
      )}
      <div className="mx-auto max-w-3xl space-y-6">
        <Card>
          <CardBody className="space-y-3">
            {m.summary && <p className="text-slate-700">{m.summary}</p>}
            {m.learning_objectives.length > 0 && (
              <div>
                <p className="text-sm font-semibold text-ink">By the end of this module you will be able to:</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-slate-700">
                  {m.learning_objectives.map((o) => (
                    <li key={o}>{o}</li>
                  ))}
                </ul>
              </div>
            )}
            <p className="text-xs text-muted">
              Awareness training only — not an official interpretation of any standard or regulation, and not legal advice.
              {m.ai_assisted &&
                (m.status === "published"
                  ? " Parts of this module were drafted with AI assistance and reviewed by a person before publication."
                  : " Parts of this module were drafted with AI assistance and must be reviewed by a person before publication.")}
            </p>
          </CardBody>
        </Card>
        {(lessons ?? []).map((l, i) => (
          <Card key={l.id} id={`lesson-${l.id}`} className="scroll-mt-20">
            <CardBody className="space-y-4">
              <h2 className="text-lg font-semibold text-ink">
                Lesson {i + 1}: {l.title}
              </h2>
              <LessonContent blocks={safeBlocks(l.body)} assets={(assets ?? []).filter((a) => a.lesson_id === l.id)} />
            </CardBody>
          </Card>
        ))}
        {(lessons ?? []).length === 0 && <Alert tone="info">This module has no lessons yet.</Alert>}
      </div>
    </>
  );
}
