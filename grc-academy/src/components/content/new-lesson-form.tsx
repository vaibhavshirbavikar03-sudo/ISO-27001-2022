"use client";

import { useActionState } from "react";
import { createLesson } from "@/actions/content";
import { TextField } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialActionState } from "@/lib/action-state";

export function NewLessonForm({ moduleId }: { moduleId: string }) {
  const [state, action] = useActionState(createLesson, initialActionState);
  return (
    <form action={action} noValidate className="space-y-3">
      <FormMessage state={state} />
      <input type="hidden" name="moduleId" value={moduleId} />
      <TextField id="new-lesson-title" name="title" label="New lesson title" state={state} />
      <SubmitButton size="sm" pendingText="Adding…">
        Add lesson
      </SubmitButton>
    </form>
  );
}
