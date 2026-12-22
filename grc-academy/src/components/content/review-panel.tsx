"use client";

import { useActionState, useId } from "react";
import { reviewModule } from "@/actions/content";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { FormField, Textarea } from "@/components/ui";
import { initialActionState } from "@/lib/action-state";
import type { ReviewAction } from "@/lib/validation/content";

function ReviewForm({
  moduleId,
  action,
  label,
  variant = "secondary",
  comment,
  attest,
  confirm,
}: {
  moduleId: string;
  action: ReviewAction;
  label: string;
  variant?: "primary" | "secondary" | "danger";
  comment?: { label: string; required?: boolean };
  attest?: boolean;
  confirm?: string;
}) {
  const [state, formAction] = useActionState(reviewModule, initialActionState);
  const id = useId();
  return (
    <form
      action={formAction}
      noValidate
      className="space-y-3"
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      <FormMessage state={state} />
      <input type="hidden" name="moduleId" value={moduleId} />
      <input type="hidden" name="action" value={action} />
      {comment && (
        <FormField id={`${id}-comment`} label={comment.label} error={state.fieldErrors?.comment}>
          <Textarea id={`${id}-comment`} name="comment" rows={2} required={comment.required} defaultValue={state.values?.comment ?? ""} />
        </FormField>
      )}
      {attest && (
        <label className="flex items-start gap-2 text-sm text-slate-700">
          <input type="checkbox" name="aiAttested" className="mt-0.5 size-4 rounded border-slate-300" />
          <span>
            I have reviewed this AI-assisted content for accuracy and suitability. It is awareness material, not an official interpretation or legal
            advice.
          </span>
        </label>
      )}
      <SubmitButton variant={variant} size="sm">
        {label}
      </SubmitButton>
    </form>
  );
}

/** Review actions available for the module's current status. */
export function ReviewPanel({ moduleId, status, aiAssisted }: { moduleId: string; status: string; aiAssisted: boolean }) {
  switch (status) {
    case "draft":
      return (
        <ReviewForm
          moduleId={moduleId}
          action="submitted"
          label="Submit for review"
          variant="primary"
          comment={{ label: "Note for the reviewer (optional)" }}
          confirm="Submit this module for review? It will be locked for editing until it is approved or returned."
        />
      );
    case "in_review":
      return (
        <div className="space-y-6">
          <ReviewForm
            moduleId={moduleId}
            action="approved"
            label="Approve and publish"
            variant="primary"
            comment={{ label: "Approval note (optional)" }}
            attest={aiAssisted}
            confirm="Publish this module? Learners in its audience will be able to see it."
          />
          <div className="border-t border-border pt-4">
            <ReviewForm moduleId={moduleId} action="changes_requested" label="Request changes" comment={{ label: "Changes needed", required: true }} />
          </div>
        </div>
      );
    case "published":
      return (
        <ReviewForm
          moduleId={moduleId}
          action="archived"
          label="Archive module"
          comment={{ label: "Reason (optional)" }}
          confirm="Archive this module? Learners will no longer see it. To revise it, restore it to draft afterwards."
        />
      );
    case "archived":
      return <ReviewForm moduleId={moduleId} action="restored" label="Restore to draft" comment={{ label: "Reason (optional)" }} />;
    default:
      return null;
  }
}
