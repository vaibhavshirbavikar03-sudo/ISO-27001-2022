"use client";

import { useActionState } from "react";
import { createFramework, updateFramework } from "@/actions/frameworks";
import { SelectField, TextAreaField, TextField } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialActionState } from "@/lib/action-state";

export interface FrameworkDefaults {
  id?: string;
  code?: string;
  name?: string;
  shortName?: string;
  categoryId?: string;
  issuingBody?: string | null;
  description?: string;
}

export function FrameworkForm({ defaults = {}, categories }: { defaults?: FrameworkDefaults; categories: { value: string; label: string }[] }) {
  const isEdit = Boolean(defaults.id);
  const [state, action] = useActionState(isEdit ? updateFramework : createFramework, initialActionState);
  return (
    <form action={action} noValidate className="space-y-4">
      <FormMessage state={state} />
      {defaults.id && <input type="hidden" name="id" value={defaults.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        {isEdit ? (
          <TextField name="code" label="Code" state={state} defaultValue={defaults.code} disabled hint="The code is permanent." />
        ) : (
          <TextField name="code" label="Code" state={state} hint="Permanent identifier, e.g. ISO27001." />
        )}
        <SelectField name="categoryId" label="Category" state={state} defaultValue={defaults.categoryId} options={categories} />
      </div>
      <TextField name="name" label="Full name" state={state} defaultValue={defaults.name} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="shortName" label="Short name" state={state} defaultValue={defaults.shortName} hint="Shown in lists and badges." />
        <TextField name="issuingBody" label="Issuing body (optional)" state={state} defaultValue={defaults.issuingBody} />
      </div>
      <TextAreaField
        name="description"
        label="Description"
        state={state}
        defaultValue={defaults.description}
        rows={5}
        hint="Write an original overview. Do not copy text from the published standard or regulation."
      />
      <SubmitButton pendingText="Saving…">{isEdit ? "Save details" : "Create framework"}</SubmitButton>
    </form>
  );
}
