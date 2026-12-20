"use client";

import { useActionState } from "react";
import { reviewQuestion } from "@/actions/questions";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialActionState } from "@/lib/action-state";

/** Approve (with AI attestation when needed) or retire a question. */
export function QuestionReview({ moduleId, questionId, action, aiAssisted }: { moduleId: string; questionId: string; action: "approve" | "retire"; aiAssisted: boolean }) {
  const [state, formAction] = useActionState(reviewQuestion, initialActionState);
  return (
    <form
      action={formAction}
      className="flex flex-wrap items-center justify-end gap-2"
      onSubmit={(e) => {
        if (action === "retire" && !window.confirm("Retire this question? It will no longer appear in new attempts. This cannot be undone.")) e.preventDefault();
      }}
    >
      <input type="hidden" name="moduleId" value={moduleId} />
      <input type="hidden" name="questionId" value={questionId} />
      <input type="hidden" name="action" value={action} />
      {action === "approve" && aiAssisted && (
        <label className="flex items-center gap-2 text-xs text-slate-700">
          <input type="checkbox" name="aiAttested" className="size-4 rounded border-slate-300" />I reviewed this AI-assisted question
        </label>
      )}
      <SubmitButton size="sm" variant={action === "approve" ? "primary" : "ghost"}>
        {action === "approve" ? "Approve" : "Retire"}
      </SubmitButton>
      {state.status !== "idle" && state.message && (
        <span role="status" className={`w-full text-right text-xs ${state.status === "error" ? "text-red-600" : "text-emerald-700"}`}>
          {state.message}
        </span>
      )}
    </form>
  );
}
