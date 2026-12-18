import type { Metadata } from "next";
import { OrganizationProfileForm } from "@/components/org/organization-profile-form";
import { Card, CardBody, CardHeader, OrganizationStatusBadge, PageHeader } from "@/components/ui";
import { requireOrgRole } from "@/lib/auth/guards";
import { formatDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Organization profile" };

export default async function OrgProfilePage() {
  const ctx = await requireOrgRole(["org_admin"]);
  const supabase = await createClient();
  const { data: org } = await supabase
    .from("organizations")
    .select("name, slug, industry, size_band, status, created_at, activated_at")
    .eq("id", ctx.organizationId)
    .single();
  if (!org) throw new Error("Organization not found");

  return (
    <>
      <PageHeader title="Organization profile" />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader title="Details" />
          <CardBody>
            <OrganizationProfileForm canEdit defaults={{ name: org.name, industry: org.industry, sizeBand: org.size_band }} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Account" />
          <CardBody>
            <dl className="grid grid-cols-2 gap-y-2 text-sm">
              <dt className="text-muted">Status</dt>
              <dd><OrganizationStatusBadge status={org.status} /></dd>
              <dt className="text-muted">Workspace ID</dt>
              <dd className="font-mono text-xs">{org.slug}</dd>
              <dt className="text-muted">Registered</dt>
              <dd>{formatDate(org.created_at)}</dd>
              <dt className="text-muted">Activated</dt>
              <dd>{formatDate(org.activated_at)}</dd>
            </dl>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
