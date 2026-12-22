"use client";

import { useActionState } from "react";
import { updateOrganizationProfile } from "@/actions/organizations";
import { SelectField, TextField } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialActionState } from "@/lib/action-state";
import { INDUSTRIES, ORGANIZATION_SIZES } from "@/lib/validation/auth";

export function OrganizationProfileForm({
  defaults,
  canEdit,
}: {
  defaults: { name: string; industry: string | null; sizeBand: string | null };
  canEdit: boolean;
}) {
  const [state, action] = useActionState(updateOrganizationProfile, initialActionState);
  return (
    <form action={action} noValidate className="space-y-4">
      <FormMessage state={state} />
      <fieldset disabled={!canEdit} className="space-y-4">
        <TextField name="name" label="Organization name" state={state} defaultValue={defaults.name} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField name="industry" label="Industry" state={state} defaultValue={defaults.industry} options={INDUSTRIES.map((i) => ({ value: i, label: i }))} />
          <SelectField
            name="organizationSize"
            label="Employees"
            state={state}
            defaultValue={defaults.sizeBand}
            options={ORGANIZATION_SIZES.map((s) => ({ value: s, label: s }))}
          />
        </div>
      </fieldset>
      {canEdit && <SubmitButton pendingText="Saving…">Save profile</SubmitButton>}
    </form>
  );
}
