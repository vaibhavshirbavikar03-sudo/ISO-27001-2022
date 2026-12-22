import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Building2, CircleCheck, Hourglass, Library, Users } from "lucide-react";
import { Card, CardHeader, EmptyState, OrganizationStatusBadge, PageHeader, StatCard, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/auth/guards";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Platform dashboard" };

const ic = "size-4";

export default async function SuperAdminDashboard() {
  await requireSuperAdmin();
  const supabase = await createClient();

  const count = (q: PromiseLike<{ count: number | null }>) => q.then((r) => r.count ?? 0);
  const [total, active, pending, members, pendingOrgs, audit, frameworks, modules] = await Promise.all([
    count(supabase.from("organizations").select("id", { count: "exact", head: true })),
    count(supabase.from("organizations").select("id", { count: "exact", head: true }).eq("status", "active")),
    count(supabase.from("organizations").select("id", { count: "exact", head: true }).eq("status", "pending")),
    count(supabase.from("organization_members").select("id", { count: "exact", head: true }).neq("status", "inactive")),
    supabase.from("organizations").select("id, name, industry, created_at, status").eq("status", "pending").order("created_at").limit(5),
    supabase.from("audit_logs").select("id, action, actor_email, created_at").order("created_at", { ascending: false }).limit(8),
    count(supabase.from("frameworks").select("id", { count: "exact", head: true }).eq("status", "published")),
    count(supabase.from("training_modules").select("id", { count: "exact", head: true }).is("organization_id", null).eq("status", "published")),
  ]);

  return (
    <>
      <PageHeader title="Platform dashboard" description="Organizations, frameworks and training across the platform." />

      <section aria-label="Platform statistics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard label="Total organizations" value={formatNumber(total)} icon={<Building2 aria-hidden className={ic} />} />
        <StatCard label="Active organizations" value={formatNumber(active)} icon={<CircleCheck aria-hidden className={ic} />} />
        <StatCard label="Awaiting approval" value={formatNumber(pending)} icon={<Hourglass aria-hidden className={ic} />} />
        <StatCard label="Registered employees" value={formatNumber(members)} hint="Active and invited members" icon={<Users aria-hidden className={ic} />} />
        <StatCard label="Published frameworks" value={formatNumber(frameworks)} icon={<Library aria-hidden className={ic} />} />
        <StatCard label="Published modules" value={formatNumber(modules)} hint="Platform module outlines" icon={<BookOpen aria-hidden className={ic} />} />
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Organizations awaiting approval"
            description="Newly registered organizations to review and activate."
            action={<Link href="/admin/organizations?status=pending" className="text-sm font-medium text-brand hover:underline">Review</Link>}
          />
          {pendingOrgs.data?.length ? (
            <Table caption="Organizations awaiting approval">
              <TBody>
                {pendingOrgs.data.map((o) => (
                  <TR key={o.id}>
                    <TD className="font-medium text-ink">{o.name}</TD>
                    <TD>{o.industry ?? "—"}</TD>
                    <TD>{formatDate(o.created_at)}</TD>
                    <TD><OrganizationStatusBadge status={o.status} /></TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          ) : (
            <EmptyState title="No pending organizations" description="New registrations will appear here for approval." />
          )}
        </Card>
        <Card>
          <CardHeader
            title="Recent audit activity"
            description="Critical actions across the platform."
            action={<Link href="/admin/audit-logs" className="text-sm font-medium text-brand hover:underline">View all</Link>}
          />
          {audit.data?.length ? (
            <Table caption="Recent audit activity">
              <THead>
                <TR>
                  <TH>Action</TH>
                  <TH>Actor</TH>
                  <TH>Time</TH>
                </TR>
              </THead>
              <TBody>
                {audit.data.map((a) => (
                  <TR key={a.id}>
                    <TD className="font-mono text-xs">{a.action}</TD>
                    <TD>{a.actor_email ?? "System"}</TD>
                    <TD>{formatDateTime(a.created_at)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          ) : (
            <EmptyState title="No audit events yet" />
          )}
        </Card>
      </div>
    </>
  );
}
