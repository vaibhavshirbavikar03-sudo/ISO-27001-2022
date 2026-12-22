"use client";

import { useActionState } from "react";
import { requestPasswordReset } from "@/actions/auth";
import { FormMessage } from "@/components/forms/form-message";
import { TextField } from "@/components/forms/field";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialActionState } from "@/lib/action-state";

export function ForgotPasswordForm() {
  const [state, action] = useActionState(requestPasswordReset, initialActionState);
  if (state.status === "success") return <FormMessage state={state} />;
  return (
    <form action={action} noValidate className="space-y-4">
      <FormMessage state={state} />
      <TextField name="email" label="Work email" type="email" autoComplete="email" state={state} hint="If an account exists, we will email a reset link." />
      <SubmitButton className="w-full" size="lg" pendingText="Sending…">
        Send reset link
      </SubmitButton>
    </form>
  );
}
