"use client";

import { useActionState, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { saveAnswer, submitAssessment } from "@/actions/assessments";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { Alert, Badge, Card } from "@/components/ui";
import { initialActionState } from "@/lib/action-state";
import type { AttemptQuestion } from "@/lib/queries/assessments";
import { answeredCount, formatCountdown, QUESTION_TYPE_LABELS } from "@/lib/validation/questions";

type SaveState = "idle" | "saving" | "saved" | "error";

const noopSubscribe = () => () => {};
/** False during server render and hydration, true once React handles input. */
function useHydrated() {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}

/**
 * Answers are saved to the server as they are chosen, so a refresh or a
 * dropped connection loses nothing. The page holds no answer keys: scoring
 * happens only in the database after submission.
 */
export function AttemptPlayer({
  attemptId,
  questions,
  expiresAt,
  serverNow,
}: {
  attemptId: string;
  questions: AttemptQuestion[];
  expiresAt: string | null;
  serverNow: string;
}) {
  const [answers, setAnswers] = useState<Record<string, string[]>>(() => Object.fromEntries(questions.map((q) => [q.id, q.selected])));
  const [saveState, setSaveState] = useState<Record<string, SaveState>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number | null>(() =>
    expiresAt ? (new Date(expiresAt).getTime() - new Date(serverNow).getTime()) / 1000 : null,
  );
  const [state, action] = useActionState(submitAssessment, initialActionState);
  const formRef = useRef<HTMLFormElement>(null);
  const autoSubmitted = useRef(false);
  const hydrated = useHydrated();

  // Countdown measured against the server clock at page load.
  useEffect(() => {
    if (!expiresAt) return;
    const skew = new Date(serverNow).getTime() - Date.now();
    const end = new Date(expiresAt).getTime();
    const tick = () => {
      const left = (end - (Date.now() + skew)) / 1000;
      setRemaining(left);
      if (left <= 0 && !autoSubmitted.current) {
        autoSubmitted.current = true;
        formRef.current?.requestSubmit();
      }
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [expiresAt, serverNow]);

  async function choose(q: AttemptQuestion, optionId: string, checked: boolean) {
    const single = q.type !== "multi_select";
    const current = answers[q.id] ?? [];
    const next = single ? [optionId] : checked ? [...new Set([...current, optionId])] : current.filter((x) => x !== optionId);
    setAnswers((a) => ({ ...a, [q.id]: next }));
    setSaveState((s) => ({ ...s, [q.id]: "saving" }));
    const res = await saveAnswer(attemptId, q.id, next);
    setSaveState((s) => ({ ...s, [q.id]: res.ok ? "saved" : "error" }));
    setSaveError(res.ok ? null : (res.error ?? "Your answer could not be saved."));
  }

  const answered = answeredCount(questions.map((q) => ({ selected: answers[q.id] ?? [] })));
  const unanswered = questions.length - answered;
  const lowTime = remaining !== null && remaining < 60;

  return (
    <div className="space-y-5">
      <div className="sticky top-0 z-10 -mx-1 flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-white px-4 py-3">
        <p className="text-sm text-ink" aria-live="polite">
          <span className="font-semibold tabular-nums">
            {answered}/{questions.length}
          </span>{" "}
          answered
        </p>
        {remaining !== null && (
          <p className={`text-sm tabular-nums ${lowTime ? "font-semibold text-red-700" : "text-ink"}`} role="timer" aria-label="Time remaining">
            Time left {formatCountdown(remaining)}
          </p>
        )}
      </div>
      {saveError && <Alert tone="danger">{saveError}</Alert>}

      <ol className="space-y-4">
        {questions.map((q, i) => {
          const multi = q.type === "multi_select";
          const s = saveState[q.id];
          return (
            <li key={q.id}>
              <Card className="p-5">
                <fieldset>
                  <legend className="w-full">
                    <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span className="font-medium uppercase tracking-wide">Question {i + 1}</span>
                      <Badge>{QUESTION_TYPE_LABELS[q.type]}</Badge>
                      {multi && <span>Select all that apply.</span>}
                    </span>
                    {q.scenario && <span className="mt-3 block whitespace-pre-line rounded-md bg-slate-50 p-3 text-sm text-slate-700">{q.scenario}</span>}
                    <span className="mt-3 block whitespace-pre-line font-medium text-ink">{q.prompt}</span>
                  </legend>
                  <div className="mt-3 space-y-2">
                    {q.options.map((o) => {
                      const checked = (answers[q.id] ?? []).includes(o.id);
                      return (
                        <label
                          key={o.id}
                          className={`flex cursor-pointer items-start gap-3 rounded-md border px-3 py-2 text-sm ${checked ? "border-brand bg-blue-50" : "border-border"}`}
                        >
                          <input
                            type={multi ? "checkbox" : "radio"}
                            name={`attempt-${attemptId}-q-${q.id}`}
                            value={o.id}
                            checked={checked}
                            disabled={!hydrated}
                            onChange={(e) => choose(q, o.id, e.target.checked)}
                            className="mt-0.5 size-4"
                          />
                          <span className="text-ink">{o.text}</span>
                        </label>
                      );
                    })}
                  </div>
                  <p className="mt-2 h-4 text-xs text-muted" aria-live="polite">
                    {s === "saving" ? "Saving…" : s === "saved" ? "Saved" : s === "error" ? "Not saved" : ""}
                  </p>
                </fieldset>
              </Card>
            </li>
          );
        })}
      </ol>

      <Card className="p-5">
        <form
          ref={formRef}
          action={action}
          onSubmit={(e) => {
            if (autoSubmitted.current) return;
            const msg = unanswered
              ? `${unanswered} question${unanswered === 1 ? " is" : "s are"} unanswered and will be marked incorrect. Submit anyway?`
              : "Submit your answers? You cannot change them afterwards.";
            if (!window.confirm(msg)) e.preventDefault();
          }}
          className="space-y-3"
        >
          <FormMessage state={state} />
          <input type="hidden" name="attemptId" value={attemptId} />
          <p className="text-sm text-muted">
            Answers are saved as you go. Submit when you are ready — each question is marked correct only if every option you chose is right.
          </p>
          <SubmitButton pendingText="Submitting…">Submit assessment</SubmitButton>
        </form>
      </Card>
    </div>
  );
}
