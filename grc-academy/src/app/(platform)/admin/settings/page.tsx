import type { Metadata } from "next";
import { MaintenanceCard } from "@/components/settings/maintenance-card";
import { SettingsForm } from "@/components/settings/settings-form";
import { PageHeader } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/auth/guards";
import { formatDateTime } from "@/lib/format";
import { platformSettings } from "@/lib/queries/settings";
import { ABANDONED_AFTER_HOURS, abandonedSummary } from "@/lib/services/storage-cleanup";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireSuperAdmin();
  const [settings, abandoned] = await Promise.all([platformSettings(), abandonedSummary().catch(() => null)]);
  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Settings"
        description={`Application configuration for all organizations. Changes are recorded in the audit log.${settings.updatedAt ? ` Last changed ${formatDateTime(settings.updatedAt)}.` : ""}`}
      />
      <SettingsForm settings={settings} />
      <div className="mt-6">
        <MaintenanceCard abandoned={abandoned} olderThanHours={ABANDONED_AFTER_HOURS} />
      </div>
    </div>
  );
}
