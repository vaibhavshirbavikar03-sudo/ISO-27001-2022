"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Button, FormField, Input } from "@/components/ui";
import { fieldErrors, loginSchema } from "@/lib/validation/auth";
import { PhaseNotice } from "./phase-notice";

export function LoginForm() {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [validated, setValidated] = useState(false);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    const parsed = loginSchema.safeParse(data);
    setValidated(parsed.success);
    setErrors(parsed.success ? {} : fieldErrors(parsed.error));
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {validated && <PhaseNotice action="Sign-in" />}
      <FormField id="email" label="Work email" error={errors.email}>
        <Input id="email" name="email" type="email" autoComplete="email" invalid={!!errors.email} aria-describedby={errors.email ? "email-error" : undefined} />
      </FormField>
      <FormField id="password" label="Password" error={errors.password}>
        <Input id="password" name="password" type="password" autoComplete="current-password" invalid={!!errors.password} aria-describedby={errors.password ? "password-error" : undefined} />
      </FormField>
      <div className="flex justify-end">
        <Link href="/forgot-password" className="text-sm font-medium text-brand hover:underline">
          Forgot password?
        </Link>
      </div>
      <Button type="submit" className="w-full" size="lg">
        Sign in
      </Button>
    </form>
  );
}
