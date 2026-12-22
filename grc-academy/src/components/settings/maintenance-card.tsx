"use client";

import { useActionState } from "react";
import { cleanUpAbandonedUploads } from "@/actions/settings";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { Card, CardBody, CardHeader } from "@/components/ui";
import { initialActionState } from "@/lib/action-state";
import { formatBytes } from "@/lib/content/files";

export function MaintenanceCard({ abandoned, olderThanHours }: { abandoned: { count: number; bytes: number } | null; olderThanHours: number }) {
  const [state, action] = useActionState(cleanUpAbandonedUploads, initialActionState);
  return (
    <Card>
      <CardHeader
        title="Storage maintenance"
        description={`Uploads that were started but never completed are kept in private storage without being attached to any lesson. Those older than ${olderThanHours} hours can be removed. Files attached to lessons are never affected.`}
      />
      <CardBody>
        <form action={action} className="space-y-3">
          <FormMessage state={state} />
          <p className="text-sm text-ink">
            {abandoned === null
              ? "The number of abandoned uploads could not be read."
              : abandoned.count === 0
                ? "No abandoned uploads."
                : `${abandoned.count} abandoned upload${abandoned.count === 1 ? "" : "s"} (${formatBytes(abandoned.bytes)}).`}
          </p>
          <SubmitButton pendingText="Removing…" variant="secondary">
            Remove abandoned uploads
          </SubmitButton>
        </form>
      </CardBody>
    </Card>
  );
}
