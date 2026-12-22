import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2, Circle, Lock, PlayCircle } from "lucide-react";
import { AcknowledgeForm } from "@/components/learning/acknowledge-form";
import { Alert, Badge, buttonClasses, Card, CardBody, CardHeader, PageHeader, ProgressBar } from "@/components/ui";
import { formatDate, stringParam } from "@/lib/format";
import { formatDuration } from "@/lib/learning/progress";
import { activeModule, learnerOverview, requireLearner } from "@/lib/queries/learning";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/organization";

export const metadata: Metadata = { title: "Module" };

export default async function LearnerModulePage({ params, searchParams }: PageProps<"/learn/modules/[moduleId]">) {
  const { profile } = await requireLearner();
  const { moduleId } = await params;
  if (!uuidSchema.safeParse(moduleId).success) notFound();
  const sp = await searchParams;
  const found = activeModule(await learnerOverview(profile.id), moduleId);
  if (!found) notFound();
  const { module: m, assignments } = found;
  const p = m.progress;

  const supabase = await createClient();
  const { data: details } = await supabase
    .from("training_modules")
    .select("learning_objectives, ai_assisted")
    .eq("id", moduleId)
    .maybeSingle();
  const allLessonsDone = p.lessons.length > 0 && p.completedLessons === p.lessons.length;
  const back = assignments[0];

  return (
    <>
      <Link href={`/learn/training/${back.assignmentId}`} className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" /> {back.title}
      </Link>
      <PageHeader
        title={m.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {m.type === "policy" && <Badge>Policy</Badge>}
            {m.frameworkName && <span>{m.frameworkName}</span>}
            {m.minutes ? <span>About {m.minutes} minutes</span> : null}
            <span>Due {formatDate(back.dueOn)}</span>
          </span>
        }
        actions={
          p.nextLessonId ? (
            <Link href={`/learn/modules/${m.id}/lessons/${p.nextLessonId}`} className={buttonClasses("primary")}>
              {p.lessons.some((l) => l.started) ? "Continue" : "Start"}
            </Link>
          ) : undefined
        }
      />

      {stringParam(sp.done) && p.done && <Alert tone="success" className="mb-4">Module complete. Well done.</Alert>}
      {stringParam(sp.done) && allLessonsDone && p.isPolicy && !p.acknowledged && (
        <Alert tone="info" className="mb-4">You have read every section. Acknowledge the policy below to finish this module.</Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader title="Lessons" description={`${p.completedLessons} of ${p.lessons.length} complete`} />
            <ol className="divide-y divide-border">
              {p.lessons.map((l, i) => {
                const href = `/learn/modules/${m.id}/lessons/${l.id}`;
                const Icon = l.completed ? CheckCircle2 : !l.unlocked ? Lock : l.started ? PlayCircle : Circle;
                return (
                  <li key={l.id} className="flex items-center gap-3 px-5 py-3">
                    <Icon aria-hidden className={`size-5 shrink-0 ${l.completed ? "text-emerald-600" : l.unlocked ? "text-brand" : "text-slate-300"}`} />
                    <div className="min-w-0 flex-1">
                      {l.unlocked ? (
                        <Link href={href} className="text-sm font-medium text-ink hover:text-brand hover:underline">
                          {i + 1}. {l.title}
                        </Link>
                      ) : (
                        <span className="text-sm text-muted">
                          {i + 1}. {l.title}
                        </span>
                      )}
                      <p className="text-xs text-muted">
                        {l.completed ? "Completed" : !l.unlocked ? "Complete the previous lesson to unlock" : l.started ? "In progress" : "Not started"}
                        {l.minSeconds > 0 && !l.completed ? ` · at least ${formatDuration(l.minSeconds)}` : ""}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </Card>

          {p.isPolicy && (
            <Card>
              <CardHeader title="Policy acknowledgement" />
              <CardBody>
                {p.acknowledged ? (
                  <p className="flex items-center gap-2 text-sm font-medium text-emerald-700">
                    <CheckCircle2 aria-hidden className="size-4" /> You have acknowledged this policy.
                  </p>
                ) : allLessonsDone ? (
                  <AcknowledgeForm moduleId={m.id} />
                ) : (
                  <p className="text-sm text-muted">Read every section of the policy, then confirm here that you have read and understood it.</p>
                )}
              </CardBody>
            </Card>
          )}
        </div>

        <div className="min-w-0 space-y-6">
          <Card>
            <CardBody className="space-y-3">
              <div className="flex items-center gap-3">
                <ProgressBar value={p.percent} label="Module progress" />
                <span className="w-10 text-right text-sm tabular-nums text-muted">{p.percent}%</span>
              </div>
              {m.summary && <p className="text-sm text-slate-700">{m.summary}</p>}
              {details?.learning_objectives?.length ? (
                <div>
                  <p className="text-sm font-semibold text-ink">You will be able to:</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-slate-700">
                    {details.learning_objectives.map((o) => (
                      <li key={o}>{o}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <p className="text-xs text-muted">
                Awareness training only — not an official interpretation of any standard or regulation, and not legal advice.
                {details?.ai_assisted && " Parts of this module were drafted with AI assistance and reviewed by a person before publication."}
              </p>
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
