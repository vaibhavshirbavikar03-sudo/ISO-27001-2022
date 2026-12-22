"use client";

import { useActionState, useState } from "react";
import { updateAssignmentSettings } from "@/actions/assignments";
import { TextAreaField, TextField } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialActionState } from "@/lib/action-state";

export interface AssignmentSettings {
  id: string;
  title: string;
  description: string;
  dueOn: string;
  passPercentage: number;
  maxAttempts: number;
  timeLimitMinutes: number | null;
  certificateEnabled: boolean;
}

export function AssignmentSettingsForm({ settings }: { settings: AssignmentSettings }) {
  const [state, action] = useActionState(updateAssignmentSettings, initialActionState);
  const [certificate, setCertificate] = useState(settings.certificateEnabled);
  return (
    <form action={action} noValidate className="space-y-4">
      <FormMessage state={state} />
      <input type="hidden" name="id" value={settings.id} />
      <TextField name="title" label="Title" state={state} defaultValue={settings.title} />
      <TextAreaField name="description" label="Instructions for employees" state={state} defaultValue={settings.description} rows={2} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <TextField name="dueOn" type="date" label="Deadline" state={state} defaultValue={settings.dueOn} />
        <TextField name="passPercentage" type="number" label="Passing %" state={state} defaultValue={String(settings.passPercentage)} />
        <TextField name="maxAttempts" type="number" label="Attempts allowed" state={state} defaultValue={String(settings.maxAttempts)} />
        <TextField
          name="timeLimitMinutes"
          type="number"
          label="Time limit (minutes)"
          state={state}
          defaultValue={settings.timeLimitMinutes ? String(settings.timeLimitMinutes) : ""}
          hint="Blank for none."
        />
      </div>
      <p className="-mt-2 text-xs text-muted">Moving the deadline later re-sends due-soon and overdue notices.</p>
      <label className="flex items-center gap-3 text-sm">
        <input type="checkbox" name="certificateEnabled" checked={certificate} onChange={(e) => setCertificate(e.target.checked)} className="size-4 rounded border-slate-300" />
        <span className="font-medium text-ink">Issue a certificate on completion</span>
      </label>
      <SubmitButton pendingText="Saving…" variant="secondary">
        Save settings
      </SubmitButton>
    </form>
  );
}
