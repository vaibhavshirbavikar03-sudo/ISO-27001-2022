"use client";

import { useActionState } from "react";
import { setPassword } from "@/actions/auth";
import { TextField } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialActionState } from "@/lib/action-state";
import { PASSWORD_MIN_LENGTH } from "@/lib/validation/auth";

export function SetPasswordForm() {
  const [state, action] = useActionState(setPassword, initialActionState);
  return (
    <form action={action} noValidate className="space-y-4">
      <FormMessage state={state} />
      <TextField
        name="password"
        label="New password"
        type="password"
        autoComplete="new-password"
        state={state}
        echo={false}
        hint={`At least ${PASSWORD_MIN_LENGTH} characters with upper- and lowercase letters and a number.`}
      />
      <TextField name="confirmPassword" label="Confirm new password" type="password" autoComplete="new-password" state={state} echo={false} />
      <SubmitButton className="w-full" size="lg" pendingText="Saving…">
        Save password
      </SubmitButton>
    </form>
  );
}
