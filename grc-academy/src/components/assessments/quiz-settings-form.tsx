"use client";

import { useActionState } from "react";
import { setModuleQuiz } from "@/actions/questions";
import { TextField } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialActionState } from "@/lib/action-state";

export function QuizSettingsForm({ moduleId, questionCount }: { moduleId: string; questionCount: number }) {
  const [state, action] = useActionState(setModuleQuiz, initialActionState);
  return (
    <form action={action} noValidate className="space-y-3">
      <FormMessage state={state} />
      <input type="hidden" name="moduleId" value={moduleId} />
      <TextField
        name="questionCount"
        type="number"
        label="Questions drawn per assessment"
        state={state}
        defaultValue={String(questionCount)}
        hint="Each attempt picks this many approved questions at random (0 = none from this module)."
      />
      <SubmitButton variant="secondary" pendingText="Saving…">
        Save
      </SubmitButton>
    </form>
  );
}
