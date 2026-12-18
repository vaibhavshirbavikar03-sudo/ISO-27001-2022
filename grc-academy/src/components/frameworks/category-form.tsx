"use client";

import { useActionState } from "react";
import { saveCategory } from "@/actions/frameworks";
import { TextAreaField, TextField } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialActionState } from "@/lib/action-state";

export function CategoryForm({ defaults = {} }: { defaults?: { id?: string; name?: string; description?: string | null; sortOrder?: number } }) {
  const [state, action] = useActionState(saveCategory, initialActionState);
  const idp = defaults.id ? `cat-${defaults.id.slice(0, 8)}-` : "cat-new-";
  return (
    <form action={action} noValidate className="space-y-4">
      <FormMessage state={state} />
      {defaults.id && <input type="hidden" name="id" value={defaults.id} />}
      <TextField id={`${idp}name`} name="name" label="Category name" state={state} defaultValue={defaults.name} />
      <TextAreaField id={`${idp}description`} name="description" label="Description (optional)" state={state} defaultValue={defaults.description} rows={2} />
      <TextField
        id={`${idp}sort`}
        name="sortOrder"
        type="number"
        label="Display order"
        hint="Lower numbers are listed first."
        state={state}
        defaultValue={String(defaults.sortOrder ?? 0)}
      />
      <SubmitButton pendingText="Saving…">{defaults.id ? "Save category" : "Create category"}</SubmitButton>
    </form>
  );
}
