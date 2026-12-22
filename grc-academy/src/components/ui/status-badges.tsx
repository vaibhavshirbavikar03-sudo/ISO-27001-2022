import { Badge, type BadgeTone } from "./badge";

const ORG: Record<string, { label: string; tone: BadgeTone }> = {
  pending: { label: "Pending approval", tone: "warning" },
  active: { label: "Active", tone: "success" },
  suspended: { label: "Suspended", tone: "danger" },
};
const MEMBER: Record<string, { label: string; tone: BadgeTone }> = {
  invited: { label: "Invited", tone: "info" },
  active: { label: "Active", tone: "success" },
  inactive: { label: "Inactive", tone: "neutral" },
};

export function OrganizationStatusBadge({ status }: { status: string }) {
  const s = ORG[status] ?? { label: status, tone: "neutral" as const };
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

export function MemberStatusBadge({ status }: { status: string }) {
  const s = MEMBER[status] ?? { label: status, tone: "neutral" as const };
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

const CONTENT: Record<string, { label: string; tone: BadgeTone }> = {
  draft: { label: "Draft", tone: "neutral" },
  in_review: { label: "In review", tone: "info" },
  published: { label: "Published", tone: "success" },
  archived: { label: "Archived", tone: "warning" },
};

/** Lifecycle of frameworks, versions and training modules. */
export function ContentStatusBadge({ status }: { status: string }) {
  const s = CONTENT[status] ?? { label: status, tone: "neutral" as const };
  return <Badge tone={s.tone}>{s.label}</Badge>;
}
