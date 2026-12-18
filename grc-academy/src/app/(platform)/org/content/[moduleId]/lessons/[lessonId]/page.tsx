import type { Metadata } from "next";
import { LessonWorkspace } from "@/components/content/lesson-workspace";
import { requireContentScope } from "@/lib/content/access";

export const metadata: Metadata = { title: "Lesson" };

export default async function Page({ params }: PageProps<"/org/content/[moduleId]/lessons/[lessonId]">) {
  const { scope } = await requireContentScope("org");
  const { moduleId, lessonId } = await params;
  return <LessonWorkspace scope={scope} moduleId={moduleId} lessonId={lessonId} />;
}
