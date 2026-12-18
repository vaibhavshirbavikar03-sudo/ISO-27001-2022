"use client";

import { useActionState } from "react";
import { acknowledgePolicy } from "@/actions/learning";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialActionState } from "@/lib/action-state";
import { ACKNOWLEDGEMENT_STATEMENT } from "@/lib/learning/progress";

export function AcknowledgeForm({ moduleId }: { moduleId: string }) {
  const [state, action] = useActionState(acknowledgePolicy, initialActionState);
  return (
    <form action={action} className="space-y-3">
      <FormMessage state={state} />
      <input type="hidden" name="moduleId" value={moduleId} />
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="confirm" required className="mt-0.5 size-4 rounded border-slate-300" />
        <span className="text-ink">{ACKNOWLEDGEMENT_STATEMENT}</span>
      </label>
      <SubmitButton pendingText="Recording…">Acknowledge policy</SubmitButton>
    </form>
  );
}
