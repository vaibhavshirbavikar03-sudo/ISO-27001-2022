"use client";

import { useActionState } from "react";
import { updatePlatformSettings } from "@/actions/settings";
import { TextAreaField, TextField } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { Card, CardBody, CardHeader } from "@/components/ui";
import { initialActionState } from "@/lib/action-state";
import type { PlatformSettings } from "@/lib/validation/settings";

export function SettingsForm({ settings }: { settings: PlatformSettings }) {
  const [state, action] = useActionState(updatePlatformSettings, initialActionState);
  const registrationOpen = state.values ? state.values.registrationOpen === "on" : settings.registrationOpen;
  return (
    <form action={action} noValidate className="space-y-6">
      <FormMessage state={state} />
      <Card>
        <CardHeader title="Organization registration" description="Whether new organizations can register themselves. Registrations always wait for your approval." />
        <CardBody>
          <label className="flex items-start gap-3">
            <input type="checkbox" name="registrationOpen" defaultChecked={registrationOpen} className="mt-0.5 size-4 rounded border-slate-300" />
            <span className="text-sm">
              <span className="font-medium text-ink">Allow self-service registration</span>
              <span className="block text-muted">When off, the registration page explains that registration is closed and no new organizations can be created.</span>
            </span>
          </label>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Support contact" description="Shown to people who cannot sign in, are awaiting approval or are suspended." />
        <CardBody>
          <TextField name="supportEmail" type="email" label="Support email (optional)" state={state} defaultValue={settings.supportEmail} hint="Leave blank to hide the contact line." />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Assignment defaults" description="Pre-filled on new training assignments. Organization admins can change them per assignment." />
        <CardBody className="grid gap-4 sm:grid-cols-3">
          <TextField name="defaultPassPercentage" type="number" label="Passing percentage" state={state} defaultValue={String(settings.defaultPassPercentage)} hint="1 to 100." />
          <TextField name="defaultMaxAttempts" type="number" label="Assessment attempts" state={state} defaultValue={String(settings.defaultMaxAttempts)} hint="1 to 10." />
          <TextField name="defaultDueDays" type="number" label="Days to complete" state={state} defaultValue={String(settings.defaultDueDays)} hint="Deadline offset, 1 to 365 days." />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Platform notice" description="A short message shown at the top of every signed-in page, for example planned maintenance." />
        <CardBody>
          <TextAreaField name="platformNotice" label="Notice (optional)" state={state} defaultValue={settings.platformNotice} rows={2} hint="Plain text, up to 300 characters. Leave blank to hide." />
        </CardBody>
      </Card>

      <div className="flex justify-end">
        <SubmitButton pendingText="Saving…">Save settings</SubmitButton>
      </div>
    </form>
  );
}
