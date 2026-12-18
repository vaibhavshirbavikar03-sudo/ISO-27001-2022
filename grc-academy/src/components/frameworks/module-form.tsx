"use client";

import { useActionState } from "react";
import { savePlatformModule } from "@/actions/frameworks";
import { TextAreaField, TextField } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialActionState } from "@/lib/action-state";

export function ModuleForm({
  frameworkVersionId,
  defaults = {},
}: {
  frameworkVersionId?: string;
  defaults?: { id?: string; title?: string; summary?: string; learningObjectives?: string[]; estimatedMinutes?: number | null };
}) {
  const [state, action] = useActionState(savePlatformModule, initialActionState);
  return (
    <form action={action} noValidate className="space-y-4">
      <FormMessage state={state} />
      {defaults.id ? <input type="hidden" name="id" value={defaults.id} /> : <input type="hidden" name="frameworkVersionId" value={frameworkVersionId} />}
      <TextField name="title" label="Module title" state={state} defaultValue={defaults.title} />
      <TextAreaField name="summary" label="Summary" state={state} defaultValue={defaults.summary} rows={3} />
      <TextAreaField
        name="learningObjectives"
        label="Learning objectives (one per line, up to 12)"
        state={state}
        defaultValue={defaults.learningObjectives?.join("\n")}
        rows={5}
      />
      <TextField
        name="estimatedMinutes"
        type="number"
        label="Estimated minutes (optional)"
        state={state}
        defaultValue={defaults.estimatedMinutes != null ? String(defaults.estimatedMinutes) : ""}
      />
      <SubmitButton pendingText="Saving…">{defaults.id ? "Save module" : "Add module"}</SubmitButton>
    </form>
  );
}
