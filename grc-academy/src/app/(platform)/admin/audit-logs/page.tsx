import type { Metadata } from "next";
import { Card, EmptyState, PageHeader, Pagination, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/auth/guards";
import { formatDateTime, pageParam, stringParam } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Audit logs" };

const PAGE_SIZE = 50;
const ACTION_GROUPS = ["auth", "organization", "department", "member"] as const;

export default async function AuditLogsPage({ searchParams }: PageProps<"/admin/audit-logs">) {
  await requireSuperAdmin();
  const sp = await searchParams;
  const group = (ACTION_GROUPS as readonly string[]).includes(stringParam(sp.group)) ? stringParam(sp.group) : "";
  const page = pageParam(sp.page);

  const supabase = await createClient();
  let query = supabase
    .from("audit_logs")
    .select("id, action, entity_type, entity_id, actor_email, organization_id, ip_address, metadata, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (group) query = query.like("action", `${group}.%`);
  const [{ data, count, error }, { data: orgs }] = await Promise.all([query, supabase.from("organizations").select("id, name")]);
  if (error) throw new Error("Failed to load audit logs");
  const orgName = new Map((orgs ?? []).map((o) => [o.id, o.name]));

  return (
    <>
      <PageHeader title="Audit logs" description="Append-only record of security-relevant actions. Times shown in UTC." />
      <form className="mb-4 flex items-end gap-2" method="get">
        <label className="text-sm">
          <span className="mb-1 block font-medium text-slate-700">Category</span>
          <select name="group" defaultValue={group} className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm">
            <option value="">All</option>
            {ACTION_GROUPS.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>
        </label>
        <button type="submit" className="h-9 rounded-md border border-border bg-white px-3 text-sm font-medium hover:bg-slate-50">Filter</button>
      </form>
      <Card>
        {data && data.length > 0 ? (
          <>
            <Table caption="Audit log entries">
              <THead>
                <TR>
                  <TH>Time</TH>
                  <TH>Action</TH>
                  <TH>Actor</TH>
                  <TH>Organization</TH>
                  <TH>IP address</TH>
                  <TH>Details</TH>
                </TR>
              </THead>
              <TBody>
                {data.map((a) => (
                  <TR key={a.id}>
                    <TD>{formatDateTime(a.created_at)}</TD>
                    <TD className="font-mono text-xs">{a.action}</TD>
                    <TD>{a.actor_email ?? "System"}</TD>
                    <TD>{a.organization_id ? (orgName.get(a.organization_id) ?? a.organization_id) : "Platform"}</TD>
                    <TD className="font-mono text-xs">{(a.ip_address as string | null) ?? "—"}</TD>
                    <TD className="max-w-xs truncate font-mono text-xs" title={JSON.stringify(a.metadata)}>
                      {Object.keys(a.metadata as object).length ? JSON.stringify(a.metadata) : "—"}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
            <Pagination basePath="/admin/audit-logs" params={{ group }} page={page} pageSize={PAGE_SIZE} total={count ?? 0} />
          </>
        ) : (
          <EmptyState title="No audit events" />
        )}
      </Card>
    </>
  );
}
