import type { Metadata } from "next";
import { LessonWorkspace } from "@/components/content/lesson-workspace";
import { requireContentScope } from "@/lib/content/access";

export const metadata: Metadata = { title: "Lesson" };

export default async function Page({ params }: PageProps<"/admin/content/[moduleId]/lessons/[lessonId]">) {
  const { scope } = await requireContentScope("admin");
  const { moduleId, lessonId } = await params;
  return <LessonWorkspace scope={scope} moduleId={moduleId} lessonId={lessonId} />;
}
