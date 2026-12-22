"use client";

import { useActionState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { login } from "@/actions/auth";
import { FormMessage } from "@/components/forms/form-message";
import { TextField } from "@/components/forms/field";
import { SubmitButton } from "@/components/forms/submit-button";
import { Alert } from "@/components/ui";
import { initialActionState } from "@/lib/action-state";

const LINK_MESSAGES: Record<string, string> = {
  link_invalid: "That link is invalid or has expired. Request a new one.",
  signed_out: "You have been signed out.",
};

export function LoginForm() {
  const params = useSearchParams();
  const [state, action] = useActionState(login, initialActionState);
  const notice = LINK_MESSAGES[params.get("message") ?? ""];

  return (
    <form action={action} noValidate className="space-y-4">
      {notice && state.status === "idle" && <Alert tone="warning">{notice}</Alert>}
      <FormMessage state={state} />
      <input type="hidden" name="next" value={params.get("next") ?? ""} />
      <TextField name="email" label="Work email" type="email" autoComplete="email" state={state} />
      <TextField name="password" label="Password" type="password" autoComplete="current-password" state={state} echo={false} />
      <div className="flex justify-end">
        <Link href="/forgot-password" className="text-sm font-medium text-brand hover:underline">
          Forgot password?
        </Link>
      </div>
      <SubmitButton className="w-full" size="lg" pendingText="Signing in…">
        Sign in
      </SubmitButton>
    </form>
  );
}
