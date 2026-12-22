import { Alert } from "@/components/ui";
import type { ActionState } from "@/lib/action-state";

/** Top-of-form result message for a server action. */
export function FormMessage({ state }: { state: ActionState }) {
  if (state.status === "idle" || !state.message) return null;
  return <Alert tone={state.status === "success" ? "success" : "danger"}>{state.message}</Alert>;
}
