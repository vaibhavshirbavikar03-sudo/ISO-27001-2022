import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { LessonContent } from "@/components/content/lesson-content";
import { LessonPlayer } from "@/components/learning/lesson-player";
import { Card, CardBody } from "@/components/ui";
import { activeModule, learnerOverview, requireLearner } from "@/lib/queries/learning";
import { createClient } from "@/lib/supabase/server";
import { safeBlocks } from "@/lib/validation/content";
import { uuidSchema } from "@/lib/validation/organization";

export const metadata: Metadata = { title: "Lesson" };

export default async function LessonPage({ params }: PageProps<"/learn/modules/[moduleId]/lessons/[lessonId]">) {
  const { profile } = await requireLearner();
  const { moduleId, lessonId } = await params;
  if (!uuidSchema.safeParse(moduleId).success || !uuidSchema.safeParse(lessonId).success) notFound();
  const found = activeModule(await learnerOverview(profile.id), moduleId);
  if (!found) notFound();
  const p = found.module.progress;
  const index = p.lessons.findIndex((l) => l.id === lessonId);
  if (index < 0) notFound();
  const lesson = p.lessons[index];
  // Locked lessons send the learner to the lesson they should take next (the database refuses them too).
  if (!lesson.unlocked) redirect(`/learn/modules/${moduleId}/lessons/${p.nextLessonId}`);

  const supabase = await createClient();
  const [{ data: row }, { data: assets }] = await Promise.all([
    supabase.from("training_lessons").select("body").eq("id", lessonId).maybeSingle(),
    supabase.from("training_assets").select("id, lesson_id, kind, file_name, size_bytes").eq("lesson_id", lessonId),
  ]);
  if (!row) notFound();
  const next = p.lessons[index + 1] ?? null;
  const moduleHref = `/learn/modules/${moduleId}`;

  return (
    <div className="mx-auto max-w-3xl">
      <Link href={moduleHref} className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" /> {found.module.title}
      </Link>
      <p className="text-xs font-medium uppercase tracking-wide text-muted">
        Lesson {index + 1} of {p.lessons.length}
      </p>
      <h1 className="mt-1 text-2xl font-semibold text-ink">{lesson.title}</h1>
      <div className="mt-6">
        <LessonPlayer
          key={lessonId}
          lessonId={lessonId}
          minSeconds={lesson.minSeconds}
          initiallyCompleted={lesson.completed}
          moduleHref={moduleHref}
          lessonHref={`${moduleHref}/lessons`}
          nextLessonId={next?.id ?? null}
        >
          <Card>
            <CardBody className="space-y-4">
              <LessonContent blocks={safeBlocks(row.body)} assets={assets ?? []} />
            </CardBody>
          </Card>
        </LessonPlayer>
      </div>
    </div>
  );
}
