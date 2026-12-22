"use client";

import { useActionState } from "react";
import { startAssessment } from "@/actions/assessments";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialActionState } from "@/lib/action-state";

export function StartAssessmentForm({ assignmentId, label }: { assignmentId: string; label: string }) {
  const [state, action] = useActionState(startAssessment, initialActionState);
  return (
    <form action={action} className="space-y-2">
      <FormMessage state={state} />
      <input type="hidden" name="assignmentId" value={assignmentId} />
      <SubmitButton pendingText="Preparing…">{label}</SubmitButton>
    </form>
  );
}
