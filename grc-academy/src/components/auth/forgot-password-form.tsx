"use client";

import { useState, type FormEvent } from "react";
import { Button, FormField, Input } from "@/components/ui";
import { fieldErrors, forgotPasswordSchema } from "@/lib/validation/auth";
import { PhaseNotice } from "./phase-notice";

export function ForgotPasswordForm() {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [validated, setValidated] = useState(false);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = forgotPasswordSchema.safeParse(Object.fromEntries(new FormData(e.currentTarget)));
    setValidated(parsed.success);
    setErrors(parsed.success ? {} : fieldErrors(parsed.error));
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {validated && <PhaseNotice action="Password reset" />}
      <FormField id="email" label="Work email" error={errors.email} hint="If an account exists, we will email a reset link.">
        <Input id="email" name="email" type="email" autoComplete="email" invalid={!!errors.email} />
      </FormField>
      <Button type="submit" className="w-full" size="lg">
        Send reset link
      </Button>
    </form>
  );
}
