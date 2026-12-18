/** Standard result shape for form server actions (used with useActionState). */
export interface ActionState {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
  /** Submitted non-secret values, echoed back so forms keep input after errors. */
  values?: Record<string, string>;
}

export const initialActionState: ActionState = { status: "idle" };

export function errorState(message: string, extra: Partial<ActionState> = {}): ActionState {
  return { status: "error", message, ...extra };
}

export function successState(message: string, extra: Partial<ActionState> = {}): ActionState {
  return { status: "success", message, ...extra };
}

/** Extract string fields from FormData, dropping secrets for echo-back. */
export function formValues(formData: FormData, omit: string[] = []): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of formData.entries()) {
    if (typeof v === "string" && !omit.includes(k) && !k.startsWith("$ACTION")) out[k] = v;
  }
  return out;
}
