import type { Metadata } from "next";
import Link from "next/link";
import { RevokeCertificateForm } from "@/components/certificates/revoke-form";
import { ExportLinks } from "@/components/reports/export-links";
import { Badge, Card, EmptyState, PageHeader, StatCard, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { requireOrgRole } from "@/lib/auth/guards";
import { formatDate } from "@/lib/format";
import { certificateRegister } from "@/lib/queries/certificates";
import { describeRegisterFilters, parseRegisterFilters, registerQuery } from "@/lib/reports/register";
import { fetchRows } from "@/lib/supabase/paginate";
import { createClient } from "@/lib/supabase/server";
import { formatScore } from "@/lib/validation/questions";

export const metadata: Metadata = { title: "Certificates" };

const PAGE_LIMIT = 500;
const field = "h-9 rounded-md border border-slate-300 bg-white px-2 text-sm";

export default async function CertificateRegisterPage({ searchParams }: PageProps<"/org/certificates">) {
  const ctx = await requireOrgRole(["org_admin"]);
  const filters = parseRegisterFilters(await searchParams);
  const supabase = await createClient();
  const [certs, { data: names }] = await Promise.all([
    certificateRegister(ctx.organizationId, filters, PAGE_LIMIT + 1),
    fetchRows(
      (from, to) =>
        supabase.from("certificates").select("framework_name").eq("organization_id", ctx.organizationId).not("framework_name", "is", null).order("id").range(from, to),
      50000,
    ),
  ]);
  const frameworks = [...new Set((names ?? []).map((n) => n.framework_name!))].sort();
  const shown = certs.slice(0, PAGE_LIMIT);
  const query = registerQuery(filters);

  return (
    <>
      <PageHeader
        title="Certificate register"
        description="Every certificate issued to your employees. Anyone holding a certificate ID can check it on the public verification page."
        actions={<ExportLinks base="/api/certificates/export" query={query} />}
      />
      <form method="get" className="mb-4 flex flex-wrap items-end gap-3" aria-label="Filter certificates">
        <label className="text-sm">
          <span className="mb-1 block font-medium text-slate-700">Search</span>
          <input name="q" defaultValue={filters.q} placeholder="Name or certificate ID" maxLength={80} className={`${field} w-56`} />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium text-slate-700">Issued from</span>
          <input type="date" name="from" defaultValue={filters.from} className={field} />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium text-slate-700">Issued to</span>
          <input type="date" name="to" defaultValue={filters.to} className={field} />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium text-slate-700">Framework</span>
          <select name="framework" defaultValue={filters.framework ?? ""} className={`${field} max-w-xs`}>
            <option value="">All frameworks</option>
            {frameworks.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium text-slate-700">Status</span>
          <select name="status" defaultValue={filters.status ?? ""} className={field}>
            <option value="">All</option>
            <option value="valid">Valid</option>
            <option value="revoked">Revoked</option>
          </select>
        </label>
        <button type="submit" className="h-9 rounded-md border border-border bg-white px-3 text-sm font-medium hover:bg-slate-50">
          Filter
        </button>
        {query && (
          <Link href="/org/certificates" className="h-9 px-1 text-sm leading-9 text-muted hover:text-ink">
            Clear
          </Link>
        )}
      </form>

      <section aria-label="Certificate statistics" className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Certificates" value={shown.length} hint={describeRegisterFilters(filters)} />
        <StatCard label="Valid" value={shown.filter((c) => c.status === "valid").length} />
        <StatCard label="Revoked" value={shown.filter((c) => c.status === "revoked").length} />
      </section>

      <Card className="min-w-0">
        {shown.length ? (
          <Table caption="Certificate register">
            <THead>
              <TR>
                <TH>Certificate ID</TH>
                <TH>Holder</TH>
                <TH>Training</TH>
                <TH>Issued</TH>
                <TH>Score</TH>
                <TH>Status</TH>
                <TH className="text-right">
                  <span className="sr-only">Actions</span>
                </TH>
              </TR>
            </THead>
            <TBody>
              {shown.map((c) => (
                <TR key={c.id}>
                  <TD className="whitespace-nowrap font-mono text-xs">{c.certificateNo}</TD>
                  <TD className="font-medium text-ink">{c.holderName}</TD>
                  <TD>
                    <p>{c.trainingTitle}</p>
                    {c.frameworkName && <p className="text-xs text-muted">{c.frameworkName}</p>}
                  </TD>
                  <TD className="whitespace-nowrap">{formatDate(c.issuedAt)}</TD>
                  <TD className="tabular-nums">{formatScore(c.scorePercent)}</TD>
                  <TD>
                    {c.status === "valid" ? (
                      <Badge tone="success">Valid</Badge>
                    ) : (
                      <span title={c.revokeReason ?? undefined}>
                        <Badge tone="danger">Revoked</Badge>
                        <span className="mt-1 block text-xs text-muted">{formatDate(c.revokedAt)}</span>
                      </span>
                    )}
                  </TD>
                  <TD className="text-right">
                    <div className="flex flex-col items-end gap-1.5">
                      <a href={`/api/certificates/${c.id}`} className="text-sm font-medium text-brand hover:underline">
                        Download
                      </a>
                      {c.status === "valid" && <RevokeCertificateForm certificateId={c.id} certificateNo={c.certificateNo} />}
                    </div>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        ) : (
          <EmptyState
            title={query ? "No certificates match these filters" : "No certificates issued yet"}
            description={query ? "Try other filters." : "Certificates are issued automatically when employees complete training that has certificates enabled."}
          />
        )}
        {certs.length > PAGE_LIMIT && <p className="border-t border-border px-5 py-3 text-xs text-muted">Showing the newest {PAGE_LIMIT}. Narrow the filters or export the full register.</p>}
      </Card>
    </>
  );
}
