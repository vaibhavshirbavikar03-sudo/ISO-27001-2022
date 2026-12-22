"use client";

import { useActionState } from "react";
import type { ActionState } from "@/lib/action-state";
import { initialActionState } from "@/lib/action-state";
import { cn } from "@/lib/utils";
import { SubmitButton } from "./submit-button";

/**
 * A one-click form for row actions (activate, deactivate, delete…), with a
 * browser confirmation prompt and inline result message.
 */
export function ConfirmActionButton({
  action,
  fields,
  label,
  confirm,
  variant = "secondary",
  className,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  fields: Record<string, string>;
  label: string;
  confirm?: string;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  className?: string;
}) {
  const [state, formAction] = useActionState(action, initialActionState);
  return (
    <form
      action={formAction}
      className={cn("inline-flex flex-col items-end gap-1", className)}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <SubmitButton size="sm" variant={variant}>
        {label}
      </SubmitButton>
      {state.status !== "idle" && state.message && (
        <span role="status" className={cn("max-w-56 text-right text-xs", state.status === "error" ? "text-red-600" : "text-emerald-700")}>
          {state.message}
        </span>
      )}
    </form>
  );
}
