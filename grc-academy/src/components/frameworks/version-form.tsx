"use client";

import { useActionState } from "react";
import { saveVersion } from "@/actions/frameworks";
import { TextAreaField, TextField } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialActionState } from "@/lib/action-state";

export function VersionForm({
  frameworkId,
  defaults = {},
}: {
  frameworkId: string;
  defaults?: { id?: string; versionLabel?: string; publishedOn?: string | null; notes?: string | null };
}) {
  const [state, action] = useActionState(saveVersion, initialActionState);
  const idp = defaults.id ? `ver-${defaults.id.slice(0, 8)}-` : "ver-new-";
  return (
    <form action={action} noValidate className="space-y-4">
      <FormMessage state={state} />
      <input type="hidden" name="frameworkId" value={frameworkId} />
      {defaults.id && <input type="hidden" name="id" value={defaults.id} />}
      <TextField id={`${idp}label`} name="versionLabel" label="Version label" state={state} defaultValue={defaults.versionLabel} hint="e.g. 2022, 4.0.1" />
      <TextField id={`${idp}date`} name="publishedOn" type="date" label="Issued on (optional)" state={state} defaultValue={defaults.publishedOn} />
      <TextAreaField id={`${idp}notes`} name="notes" label="Notes (optional)" state={state} defaultValue={defaults.notes} rows={3} />
      <SubmitButton pendingText="Saving…">{defaults.id ? "Save version" : "Add version"}</SubmitButton>
    </form>
  );
}
