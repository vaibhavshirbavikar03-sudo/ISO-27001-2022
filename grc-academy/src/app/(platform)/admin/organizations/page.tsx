import type { Metadata } from "next";
import Link from "next/link";
import { changeOrganizationStatus } from "@/actions/organizations";
import { ConfirmActionButton } from "@/components/forms/confirm-action-button";
import { Alert, Card, EmptyState, OrganizationStatusBadge, PageHeader, Pagination, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/auth/guards";
import { formatDate, pageParam, stringParam } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { ORGANIZATION_STATUSES, uuidSchema } from "@/lib/validation/organization";

export const metadata: Metadata = { title: "Organizations" };

const PAGE_SIZE = 25;
const FILTERS = [{ value: "", label: "All" }, ...ORGANIZATION_STATUSES.map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) }))];

export default async function OrganizationsPage({ searchParams }: PageProps<"/admin/organizations">) {
  await requireSuperAdmin();
  const sp = await searchParams;
  const status = (ORGANIZATION_STATUSES as readonly string[]).includes(stringParam(sp.status)) ? stringParam(sp.status) : "";
  const page = pageParam(sp.page);

  const supabase = await createClient();
  let query = supabase
    .from("organizations")
    .select("id, name, slug, industry, size_band, status, created_at, activated_at, organization_members(count)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (status) query = query.eq("status", status as (typeof ORGANIZATION_STATUSES)[number]);
  const changedId = uuidSchema.safeParse(stringParam(sp.changed));
  const [{ data, count, error }, changed] = await Promise.all([
    query,
    changedId.success ? supabase.from("organizations").select("name, status").eq("id", changedId.data).maybeSingle() : null,
  ]);
  if (error) throw new Error("Failed to load organizations");

  return (
    <>
      <PageHeader title="Organizations" description="Review registrations, activate organizations and suspend access." />

      {changed?.data && (
        <Alert tone="success" className="mb-4">
          {changed.data.name} is now {changed.data.status}.
        </Alert>
      )}

      <nav aria-label="Filter by status" className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link
            key={f.value}
            href={f.value ? `/admin/organizations?status=${f.value}` : "/admin/organizations"}
            aria-current={status === f.value ? "page" : undefined}
            className={cn(
              "rounded-full px-3 py-1 text-sm font-medium ring-1 ring-inset",
              status === f.value ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50",
            )}
          >
            {f.label}
          </Link>
        ))}
      </nav>

      <Card>
        {data && data.length > 0 ? (
          <>
            <Table caption="Organizations">
              <THead>
                <TR>
                  <TH>Organization</TH>
                  <TH>Industry</TH>
                  <TH>Size</TH>
                  <TH>Members</TH>
                  <TH>Registered</TH>
                  <TH>Status</TH>
                  <TH className="text-right">Actions</TH>
                </TR>
              </THead>
              <TBody>
                {data.map((o) => (
                  <TR key={o.id}>
                    <TD>
                      <p className="font-medium text-ink">{o.name}</p>
                      <p className="text-xs text-muted">{o.slug}</p>
                    </TD>
                    <TD>{o.industry ?? "—"}</TD>
                    <TD>{o.size_band ?? "—"}</TD>
                    <TD className="tabular-nums">{o.organization_members[0]?.count ?? 0}</TD>
                    <TD>{formatDate(o.created_at)}</TD>
                    <TD><OrganizationStatusBadge status={o.status} /></TD>
                    <TD className="text-right">
                      {o.status === "active" ? (
                        <ConfirmActionButton
                          action={changeOrganizationStatus}
                          fields={{ organizationId: o.id, status: "suspended", filter: status }}
                          label="Suspend"
                          variant="secondary"
                          confirm={`Suspend ${o.name}? All its users will lose access to training until it is reactivated.`}
                        />
                      ) : (
                        <ConfirmActionButton
                          action={changeOrganizationStatus}
                          fields={{ organizationId: o.id, status: "active", filter: status }}
                          label={o.status === "pending" ? "Activate" : "Reactivate"}
                          variant="primary"
                          confirm={`Activate ${o.name}?`}
                        />
                      )}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
            <Pagination basePath="/admin/organizations" params={{ status }} page={page} pageSize={PAGE_SIZE} total={count ?? 0} />
          </>
        ) : (
          <EmptyState title="No organizations found" description={status ? "No organizations have this status." : "Registered organizations will appear here."} />
        )}
      </Card>
    </>
  );
}
