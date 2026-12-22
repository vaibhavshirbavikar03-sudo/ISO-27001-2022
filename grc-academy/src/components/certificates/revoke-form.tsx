"use client";

import { useActionState } from "react";
import { revokeCertificate } from "@/actions/certificates";
import { TextAreaField } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialActionState } from "@/lib/action-state";

/** Revocation behind a disclosure: a reason is required and the action is confirmed. */
export function RevokeCertificateForm({ certificateId, certificateNo }: { certificateId: string; certificateNo: string }) {
  const [state, action] = useActionState(revokeCertificate, initialActionState);
  if (state.status === "success") return <FormMessage state={state} />;
  return (
    <details className="group text-left">
      <summary className="cursor-pointer list-none text-sm font-medium text-red-700 hover:underline">Revoke</summary>
      <form
        action={action}
        noValidate
        className="mt-2 w-72 max-w-full space-y-2"
        onSubmit={(e) => {
          if (!window.confirm(`Revoke certificate ${certificateNo}? Verification will show it as revoked. This cannot be undone.`)) e.preventDefault();
        }}
      >
        <FormMessage state={state} />
        <input type="hidden" name="certificateId" value={certificateId} />
        <TextAreaField name="reason" id={`reason-${certificateId}`} label="Reason" state={state} rows={2} hint="Recorded in the audit log." />
        <SubmitButton size="sm" variant="danger" pendingText="Revoking…">
          Revoke certificate
        </SubmitButton>
      </form>
    </details>
  );
}
