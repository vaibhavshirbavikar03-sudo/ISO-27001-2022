import type { Metadata } from "next";
import Link from "next/link";
import { buttonClasses, Card, ContentStatusBadge, EmptyState, PageHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/auth/guards";
import { formatDate, stringParam } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { CONTENT_STATUS_LABELS } from "@/lib/validation/framework";
import { uuidSchema } from "@/lib/validation/organization";

export const metadata: Metadata = { title: "Framework library" };

const STATUSES = ["draft", "published", "archived"] as const;

export default async function FrameworkLibraryPage({ searchParams }: PageProps<"/admin/frameworks">) {
  await requireSuperAdmin();
  const sp = await searchParams;
  const status = (STATUSES as readonly string[]).includes(stringParam(sp.status)) ? (stringParam(sp.status) as (typeof STATUSES)[number]) : "";
  const category = uuidSchema.safeParse(stringParam(sp.category));

  const supabase = await createClient();
  let query = supabase
    .from("frameworks")
    .select(
      "id, code, name, short_name, status, updated_at, category:framework_categories!inner(id, name, sort_order), versions:framework_versions(version_label, is_current), organization_frameworks(count)",
    )
    .order("name");
  if (status) query = query.eq("status", status);
  if (category.success) query = query.eq("category_id", category.data);
  const [{ data, error }, { data: categories }] = await Promise.all([query, supabase.from("framework_categories").select("id, name").order("sort_order").order("name")]);
  if (error) throw new Error("Failed to load frameworks");

  const filterHref = (s: string, c?: string) => {
    const p = new URLSearchParams();
    if (s) p.set("status", s);
    if (c) p.set("category", c);
    const q = p.toString();
    return q ? `/admin/frameworks?${q}` : "/admin/frameworks";
  };
  const chip = (active: boolean) =>
    cn(
      "rounded-full px-3 py-1 text-sm font-medium ring-1 ring-inset",
      active ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50",
    );
  const categoryId = category.success ? category.data : "";

  return (
    <>
      <PageHeader
        title="Framework library"
        description="Frameworks, versions and module outlines available to organizations. Only published items are visible outside the platform team."
        actions={
          <>
            <Link href="/admin/frameworks/categories" className={buttonClasses("secondary")}>Categories</Link>
            <Link href="/admin/frameworks/new" className={buttonClasses("primary")}>New framework</Link>
          </>
        }
      />

      <div className="mb-4 space-y-2">
        <nav aria-label="Filter by status" className="flex flex-wrap gap-2">
          {["", ...STATUSES].map((s) => (
            <Link key={s} href={filterHref(s, categoryId)} aria-current={status === s ? "page" : undefined} className={chip(status === s)}>
              {s ? CONTENT_STATUS_LABELS[s as (typeof STATUSES)[number]] : "All statuses"}
            </Link>
          ))}
        </nav>
        <nav aria-label="Filter by category" className="flex flex-wrap gap-2">
          <Link href={filterHref(status)} aria-current={!categoryId ? "page" : undefined} className={chip(!categoryId)}>
            All categories
          </Link>
          {categories?.map((c) => (
            <Link key={c.id} href={filterHref(status, c.id)} aria-current={categoryId === c.id ? "page" : undefined} className={chip(categoryId === c.id)}>
              {c.name}
            </Link>
          ))}
        </nav>
      </div>

      <Card>
        {data && data.length > 0 ? (
          <Table caption="Frameworks">
            <THead>
              <TR>
                <TH>Framework</TH>
                <TH>Category</TH>
                <TH>Current version</TH>
                <TH className="text-right">Organizations</TH>
                <TH>Updated</TH>
                <TH>Status</TH>
              </TR>
            </THead>
            <TBody>
              {data.map((f) => (
                <TR key={f.id}>
                  <TD className="whitespace-normal">
                    <Link href={`/admin/frameworks/${f.id}`} className="font-medium text-brand hover:underline">
                      {f.name}
                    </Link>
                    <p className="text-xs text-muted">{f.code}</p>
                  </TD>
                  <TD>{f.category.name}</TD>
                  <TD>{f.versions.find((v) => v.is_current)?.version_label ?? <span className="text-muted">None</span>}</TD>
                  <TD className="text-right tabular-nums">{f.organization_frameworks[0]?.count ?? 0}</TD>
                  <TD>{formatDate(f.updated_at)}</TD>
                  <TD><ContentStatusBadge status={f.status} /></TD>
                </TR>
              ))}
            </TBody>
          </Table>
        ) : (
          <EmptyState title="No frameworks found" description={status || categoryId ? "No frameworks match these filters." : "Create the first framework."} />
        )}
      </Card>
    </>
  );
}
