"use client";

import { useActionState } from "react";
import Link from "next/link";
import { registerOrganization } from "@/actions/auth";
import { SelectField, TextField } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialActionState } from "@/lib/action-state";
import { INDUSTRIES, ORGANIZATION_SIZES, PASSWORD_MIN_LENGTH } from "@/lib/validation/auth";

const industryOptions = INDUSTRIES.map((i) => ({ value: i, label: i }));
const sizeOptions = ORGANIZATION_SIZES.map((s) => ({ value: s, label: s }));

export function RegisterForm() {
  const [state, action] = useActionState(registerOrganization, initialActionState);

  if (state.status === "success") {
    return (
      <div className="space-y-4">
        <FormMessage state={state} />
        <Link href="/login" className="text-sm font-medium text-brand hover:underline">
          Go to sign in
        </Link>
      </div>
    );
  }

  const termsError = state.fieldErrors?.acceptTerms;

  return (
    <form action={action} noValidate className="space-y-6">
      <FormMessage state={state} />

      <fieldset className="space-y-4">
        <legend className="mb-1 text-sm font-semibold text-ink">Organization</legend>
        <TextField name="organizationName" label="Organization name" autoComplete="organization" state={state} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField name="industry" label="Industry" options={industryOptions} state={state} />
          <SelectField name="organizationSize" label="Employees" options={sizeOptions} state={state} />
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-1 text-sm font-semibold text-ink">Administrator account</legend>
        <TextField name="fullName" label="Full name" autoComplete="name" state={state} />
        <TextField name="email" label="Work email" type="email" autoComplete="email" state={state} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            name="password"
            label="Password"
            type="password"
            autoComplete="new-password"
            state={state}
            echo={false}
            hint={`At least ${PASSWORD_MIN_LENGTH} characters with upper- and lowercase letters and a number.`}
          />
          <TextField name="confirmPassword" label="Confirm password" type="password" autoComplete="new-password" state={state} echo={false} />
        </div>
      </fieldset>

      <div>
        <label className="flex items-start gap-2.5 text-sm text-slate-700">
          <input
            type="checkbox"
            name="acceptTerms"
            defaultChecked={state.values?.acceptTerms === "on"}
            aria-describedby={termsError ? "acceptTerms-error" : undefined}
            className="mt-0.5 size-4 rounded border-slate-300 accent-brand"
          />
          <span>I agree to the Terms of Service and Privacy Policy, and confirm I am authorized to register this organization.</span>
        </label>
        {termsError && (
          <p id="acceptTerms-error" role="alert" className="mt-1.5 text-sm text-red-600">
            {termsError}
          </p>
        )}
      </div>

      <SubmitButton className="w-full" size="lg" pendingText="Registering…">
        Register organization
      </SubmitButton>
      <p className="text-xs text-muted">
        New organizations are reviewed and activated by the platform administrator before training can be assigned. Already registered?{" "}
        <Link href="/login" className="font-medium text-brand hover:underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}
