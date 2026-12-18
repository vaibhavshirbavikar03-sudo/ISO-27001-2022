import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteAsset, deleteLesson } from "@/actions/content";
import { ConfirmActionButton } from "@/components/forms/confirm-action-button";
import { Alert, buttonClasses, Card, CardBody, CardHeader, ContentStatusBadge, EmptyState, PageHeader } from "@/components/ui";
import { loadManagedModule, type ContentScope } from "@/lib/content/access";
import { ASSET_KIND_LABELS, formatBytes } from "@/lib/content/files";
import { createClient } from "@/lib/supabase/server";
import { safeBlocks } from "@/lib/validation/content";
import { uuidSchema } from "@/lib/validation/organization";
import { FileUploader } from "./file-uploader";
import { assetHref, LessonContent } from "./lesson-content";
import { LessonForm } from "./lesson-form";

export async function LessonWorkspace({ scope, moduleId, lessonId }: { scope: ContentScope; moduleId: string; lessonId: string }) {
  const supabase = await createClient();
  const m = await loadManagedModule(supabase, scope, moduleId);
  const id = uuidSchema.safeParse(lessonId);
  if (!id.success) notFound();

  const [{ data: lesson }, { data: assets }] = await Promise.all([
    supabase.from("training_lessons").select("id, title, body, min_seconds").eq("id", id.data).eq("module_id", m.id).maybeSingle(),
    supabase.from("training_assets").select("id, kind, file_name, size_bytes, created_at").eq("lesson_id", id.data).order("created_at"),
  ]);
  if (!lesson) notFound();

  const isDraft = m.status === "draft";
  const blocks = safeBlocks(lesson.body);
  const files = assets ?? [];
  const moduleHref = `${scope.basePath}/${m.id}`;

  return (
    <>
      <PageHeader
        title={lesson.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            Lesson in <Link href={moduleHref} className="font-medium text-brand hover:underline">{m.title}</Link>
            <ContentStatusBadge status={m.status} />
          </span>
        }
        actions={
          <>
            <Link href={moduleHref} className={buttonClasses("secondary")}>
              Back to module
            </Link>
            <Link href={`${moduleHref}/preview#lesson-${lesson.id}`} className={buttonClasses("secondary")}>
              Preview
            </Link>
          </>
        }
      />
      {!isDraft && (
        <Alert tone="info" className="mb-4">
          This module is {m.status.replace("_", " ")}, so its lessons are read-only.
        </Alert>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card>
          <CardHeader title={isDraft ? "Edit lesson" : "Lesson content"} />
          <CardBody>
            {isDraft ? (
              <LessonForm moduleId={m.id} lesson={{ id: lesson.id, title: lesson.title, min_seconds: lesson.min_seconds, blocks }} assets={files} />
            ) : (
              <LessonContent blocks={blocks} assets={files} />
            )}
          </CardBody>
        </Card>

        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader title="Files" description="Attach documents, presentations, videos and images, then place them with a file block." />
            {files.length > 0 ? (
              <ul className="divide-y divide-border">
                {files.map((f) => (
                  <li key={f.id} className="flex items-start justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <a href={assetHref(f.id)} target="_blank" rel="noopener noreferrer" className="block truncate text-sm font-medium text-brand hover:underline">
                        {f.file_name}
                      </a>
                      <p className="text-xs text-muted">
                        {ASSET_KIND_LABELS[f.kind]} · {formatBytes(f.size_bytes)}
                      </p>
                    </div>
                    {isDraft && (
                      <ConfirmActionButton
                        action={deleteAsset}
                        fields={{ moduleId: m.id, assetId: f.id }}
                        label="Delete"
                        variant="ghost"
                        confirm={`Delete ${f.file_name}? Blocks that show it are removed too.`}
                      />
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No files" />
            )}
            {isDraft && (
              <CardBody className="border-t border-border">
                <FileUploader moduleId={m.id} lessonId={lesson.id} />
              </CardBody>
            )}
          </Card>
          {isDraft && (
            <Card>
              <CardHeader title="Delete lesson" />
              <CardBody>
                <ConfirmActionButton
                  action={deleteLesson}
                  fields={{ moduleId: m.id, lessonId: lesson.id, redirect: "1" }}
                  label="Delete lesson"
                  variant="danger"
                  className="items-start"
                  confirm={`Delete "${lesson.title}" and its files?`}
                />
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
