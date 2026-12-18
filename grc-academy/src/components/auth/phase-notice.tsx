import { Alert } from "@/components/ui";

/** Shown after a valid submission while account services are not yet connected. */
export function PhaseNotice({ action }: { action: string }) {
  return (
    <Alert tone="info" title="Details validated">
      {action} is connected to the authentication service in Phase 2. No data has been sent or stored.
    </Alert>
  );
}
