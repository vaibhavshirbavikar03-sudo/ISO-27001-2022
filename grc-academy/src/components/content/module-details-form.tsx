"use client";

import { useActionState } from "react";
import { createOrgModule, updateModuleDetails } from "@/actions/content";
import { SelectField, TextAreaField, TextField } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialActionState, type ActionState } from "@/lib/action-state";
import { MODULE_TYPE_LABELS, MODULE_TYPES } from "@/lib/validation/content";

export interface ModuleDetails {
  id?: string;
  title?: string;
  summary?: string;
  learningObjectives?: string[];
  estimatedMinutes?: number | null;
  moduleType?: string;
  aiAssisted?: boolean;
  frameworkId?: string | null;
}

const TYPE_OPTIONS = MODULE_TYPES.map((t) => ({ value: t, label: MODULE_TYPE_LABELS[t] }));

function AiCheckbox({ state, defaultChecked }: { state: ActionState; defaultChecked?: boolean }) {
  const checked = state.values ? state.values.aiAssisted === "on" : defaultChecked;
  return (
    <label className="flex items-start gap-2 text-sm text-slate-700">
      <input key={String(checked)} type="checkbox" name="aiAssisted" defaultChecked={checked} className="mt-0.5 size-4 rounded border-slate-300" />
      <span>
        <span className="font-medium">Includes AI-assisted content.</span> It must be reviewed by a person before publishing, and learners see that
        it was AI-assisted.
      </span>
    </label>
  );
}

/**
 * Module details. `frameworks` is given for organization modules (optional link
 * to one of the organization's selected frameworks); platform modules belong to
 * the framework version they were created under.
 */
export function ModuleDetailsForm({ defaults = {}, frameworks }: { defaults?: ModuleDetails; frameworks?: { value: string; label: string }[] }) {
  const isEdit = Boolean(defaults.id);
  const [state, action] = useActionState(isEdit ? updateModuleDetails : createOrgModule, initialActionState);
  return (
    <form action={action} noValidate className="space-y-4">
      <FormMessage state={state} />
      {defaults.id && <input type="hidden" name="moduleId" value={defaults.id} />}
      <TextField name="title" label="Title" state={state} defaultValue={defaults.title} />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField name="moduleType" label="Type" state={state} defaultValue={defaults.moduleType ?? "course"} options={TYPE_OPTIONS} />
        <TextField
          name="estimatedMinutes"
          type="number"
          label="Estimated minutes (optional)"
          state={state}
          defaultValue={defaults.estimatedMinutes != null ? String(defaults.estimatedMinutes) : ""}
        />
      </div>
      {frameworks && (
        <SelectField
          name="frameworkId"
          label="Related framework (optional)"
          state={state}
          defaultValue={defaults.frameworkId ?? ""}
          options={frameworks}
          placeholder="None"
          allowEmpty
          hint={frameworks.length === 0 ? "Select frameworks for your organization to link modules to them." : undefined}
        />
      )}
      <TextAreaField name="summary" label="Summary" state={state} defaultValue={defaults.summary} rows={3} />
      <TextAreaField
        name="learningObjectives"
        label="Learning objectives (one per line, up to 12)"
        state={state}
        defaultValue={defaults.learningObjectives?.join("\n")}
        rows={4}
      />
      <AiCheckbox state={state} defaultChecked={defaults.aiAssisted} />
      <SubmitButton pendingText="Saving…">{isEdit ? "Save details" : "Create module"}</SubmitButton>
    </form>
  );
}
