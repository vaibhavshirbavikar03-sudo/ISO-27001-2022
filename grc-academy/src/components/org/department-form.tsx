"use client";

import { useActionState } from "react";
import { saveDepartment } from "@/actions/departments";
import { SelectField, TextAreaField, TextField } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialActionState } from "@/lib/action-state";

export interface DepartmentDefaults {
  id?: string;
  name?: string;
  description?: string | null;
  coordinatorMemberId?: string | null;
}

export function DepartmentForm({
  defaults = {},
  coordinators,
}: {
  defaults?: DepartmentDefaults;
  coordinators: { value: string; label: string }[];
}) {
  const [state, action] = useActionState(saveDepartment, initialActionState);
  const isEdit = Boolean(defaults.id);

  return (
    <form action={action} noValidate className="space-y-4">
      <FormMessage state={state} />
      {defaults.id && <input type="hidden" name="id" value={defaults.id} />}
      <TextField name="name" label="Department name" state={state} defaultValue={defaults.name} />
      <TextAreaField name="description" label="Description (optional)" state={state} defaultValue={defaults.description} rows={2} />
      <SelectField
        name="coordinatorMemberId"
        label="Coordinator (optional)"
        state={state}
        defaultValue={defaults.coordinatorMemberId}
        options={coordinators}
        placeholder="No coordinator"
        allowEmpty
        hint={coordinators.length === 0 ? "Give an employee the Department Coordinator role to assign them here." : undefined}
      />
      <SubmitButton pendingText="Saving…">{isEdit ? "Save changes" : "Create department"}</SubmitButton>
    </form>
  );
}
