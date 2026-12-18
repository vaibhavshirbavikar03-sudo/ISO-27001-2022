import { notFound } from "next/navigation";
import { CalendarClock } from "lucide-react";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { CURRENT_PHASE, allNavItems, findNavItem } from "@/lib/navigation";
import type { Role } from "@/lib/roles";

/**
 * Placeholder for a navigation section whose functionality is delivered in a
 * later phase. It states the phase explicitly rather than showing fake data.
 * Each section is replaced by a real route as its phase is completed.
 */
export function PlannedSection({ role, segment }: { role: Role; segment: string }) {
  const item = findNavItem(role, segment);
  if (!item || item.phase <= CURRENT_PHASE) notFound();

  return (
    <>
      <PageHeader title={item.label} description={item.description} actions={<Badge tone="info">Phase {item.phase}</Badge>} />
      <Card>
        <EmptyState
          icon={<CalendarClock aria-hidden className="size-6" />}
          title={`${item.label} is delivered in Phase ${item.phase}`}
          description="This section is part of the application structure. Its functionality will be built and tested in the scheduled phase."
        />
      </Card>
    </>
  );
}

/** Params for every not-yet-built section of a role, for generateStaticParams. */
export function sectionParams(role: Role): { section: string }[] {
  return allNavItems(role)
    .filter((i) => i.phase > CURRENT_PHASE)
    .map((i) => ({ section: i.segment }));
}
