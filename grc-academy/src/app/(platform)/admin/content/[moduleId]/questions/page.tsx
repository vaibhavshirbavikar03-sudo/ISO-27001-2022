import type { Metadata } from "next";
import { QuestionBank } from "@/components/assessments/question-bank";
import { requireContentScope } from "@/lib/content/access";
import { stringParam } from "@/lib/format";

export const metadata: Metadata = { title: "Question bank" };

export default async function Page({ params, searchParams }: PageProps<"/admin/content/[moduleId]/questions">) {
  const { scope } = await requireContentScope("admin");
  const [{ moduleId }, sp] = await Promise.all([params, searchParams]);
  return <QuestionBank scope={scope} moduleId={moduleId} saved={stringParam(sp.saved) || undefined} editId={stringParam(sp.edit) || undefined} />;
}
