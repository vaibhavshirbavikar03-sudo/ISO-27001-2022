"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Button, FormField, Input, Select } from "@/components/ui";
import {
  INDUSTRIES,
  ORGANIZATION_SIZES,
  PASSWORD_MIN_LENGTH,
  fieldErrors,
  registerOrganizationSchema,
} from "@/lib/validation/auth";
import { PhaseNotice } from "./phase-notice";

export function RegisterForm() {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [validated, setValidated] = useState(false);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const raw = Object.fromEntries(new FormData(e.currentTarget));
    const parsed = registerOrganizationSchema.safeParse({ ...raw, acceptTerms: raw.acceptTerms === "on" });
    setValidated(parsed.success);
    setErrors(parsed.success ? {} : fieldErrors(parsed.error));
  }

  const err = (k: string) => errors[k];

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      {validated && <PhaseNotice action="Organization registration" />}

      <fieldset className="space-y-4">
        <legend className="mb-1 text-sm font-semibold text-ink">Organization</legend>
        <FormField id="organizationName" label="Organization name" error={err("organizationName")}>
          <Input id="organizationName" name="organizationName" autoComplete="organization" invalid={!!err("organizationName")} />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="industry" label="Industry" error={err("industry")}>
            <Select id="industry" name="industry" defaultValue="" invalid={!!err("industry")}>
              <option value="" disabled>Select…</option>
              {INDUSTRIES.map((i) => (
                <option key={i} value={i}>{i}</option>
              ))}
            </Select>
          </FormField>
          <FormField id="organizationSize" label="Employees" error={err("organizationSize")}>
            <Select id="organizationSize" name="organizationSize" defaultValue="" invalid={!!err("organizationSize")}>
              <option value="" disabled>Select…</option>
              {ORGANIZATION_SIZES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </Select>
          </FormField>
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-1 text-sm font-semibold text-ink">Administrator account</legend>
        <FormField id="fullName" label="Full name" error={err("fullName")}>
          <Input id="fullName" name="fullName" autoComplete="name" invalid={!!err("fullName")} />
        </FormField>
        <FormField id="email" label="Work email" error={err("email")}>
          <Input id="email" name="email" type="email" autoComplete="email" invalid={!!err("email")} />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            id="password"
            label="Password"
            error={err("password")}
            hint={`At least ${PASSWORD_MIN_LENGTH} characters with upper- and lowercase letters and a number.`}
          >
            <Input id="password" name="password" type="password" autoComplete="new-password" invalid={!!err("password")} />
          </FormField>
          <FormField id="confirmPassword" label="Confirm password" error={err("confirmPassword")}>
            <Input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" invalid={!!err("confirmPassword")} />
          </FormField>
        </div>
      </fieldset>

      <div>
        <label className="flex items-start gap-2.5 text-sm text-slate-700">
          <input type="checkbox" name="acceptTerms" className="mt-0.5 size-4 rounded border-slate-300 accent-brand" />
          <span>I agree to the Terms of Service and Privacy Policy, and confirm I am authorized to register this organization.</span>
        </label>
        {err("acceptTerms") && <p role="alert" className="mt-1.5 text-sm text-red-600">{err("acceptTerms")}</p>}
      </div>

      <Button type="submit" className="w-full" size="lg">
        Register organization
      </Button>
      <p className="text-xs text-muted">
        New organizations are reviewed and activated by the platform administrator before training can be assigned.
        Already registered? <Link href="/login" className="font-medium text-brand hover:underline">Sign in</Link>
      </p>
    </form>
  );
}
