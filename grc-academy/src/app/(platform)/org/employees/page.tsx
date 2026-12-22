import type { Metadata } from "next";
import Link from "next/link";
import { Upload, UserPlus } from "lucide-react";
import {
  Alert,
  Badge,
  buttonClasses,
  Card,
  EmptyState,
  MemberStatusBadge,
  PageHeader,
  Pagination,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from "@/components/ui";
import { requireOrgRole } from "@/lib/auth/guards";
import { formatDate, pageParam, stringParam } from "@/lib/format";
import { departmentOptions } from "@/lib/queries/organization";
import { createClient } from "@/lib/supabase/server";
import { MEMBER_ROLES, MEMBER_ROLE_LABELS, MEMBER_STATUSES, sanitizeSearch } from "@/lib/validation/organization";

export const metadata: Metadata = { title: "Employees" };

const PAGE_SIZE = 25;

export default async function EmployeesPage({ searchParams }: PageProps<"/org/employees">) {
  const ctx = await requireOrgRole(["org_admin"]);
  const sp = await searchParams;
  const q = sanitizeSearch(stringParam(sp.q));
  const status = (MEMBER_STATUSES as readonly string[]).includes(stringParam(sp.status)) ? (stringParam(sp.status) as (typeof MEMBER_STATUSES)[number]) : "";
  const role = (MEMBER_ROLES as readonly string[]).includes(stringParam(sp.role)) ? (stringParam(sp.role) as (typeof MEMBER_ROLES)[number]) : "";
  const departments = await departmentOptions(ctx.organizationId);
  const dept = departments.some((d) => d.value === stringParam(sp.department)) ? stringParam(sp.department) : "";
  const page = pageParam(sp.page);
  const added = stringParam(sp.added);

  const supabase = await createClient();
  let query = supabase
    .from("organization_members")
    .select(
      "id, role, status, employee_code, job_title, created_at, user:users!organization_members_user_id_fkey!inner(full_name, email), department:departments!organization_members_department_fkey(name)",
      { count: "exact" },
    )
    .eq("organization_id", ctx.organizationId)
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (q) query = query.or(`full_name.ilike.%${q}%,email.ilike.%${q}%`, { referencedTable: "users" });
  if (status) query = query.eq("status", status);
  if (role) query = query.eq("role", role);
  if (dept) query = query.eq("department_id", dept);
  const { data, count, error } = await query;
  if (error) throw new Error("Failed to load employees");

  const filtered = Boolean(q || status || role || dept);

  return (
    <>
      <PageHeader
        title="Employees"
        description="Invite employees, assign departments and roles, and manage access."
        actions={
          <>
            <Link href="/org/employees/import" className={buttonClasses("secondary")}>
              <Upload aria-hidden className="size-4" /> Import CSV
            </Link>
            <Link href="/org/employees/new" className={buttonClasses("primary")}>
              <UserPlus aria-hidden className="size-4" /> Add employee
            </Link>
          </>
        }
      />

      {added && (
        <Alert tone="success" className="mb-4">
          {added === "invited" ? "Invitation sent. The employee will appear as Invited until they set their password." : "Employee added."}
        </Alert>
      )}

      <form method="get" className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))_auto]">
        <label className="sr-only" htmlFor="q">Search</label>
        <input id="q" name="q" defaultValue={q} placeholder="Search name or email" className="h-10 rounded-md border border-slate-300 bg-white px-3 text-sm" />
        <label className="sr-only" htmlFor="department">Department</label>
        <select id="department" name="department" defaultValue={dept} className="h-10 rounded-md border border-slate-300 bg-white px-2 text-sm">
          <option value="">All departments</option>
          {departments.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
        </select>
        <label className="sr-only" htmlFor="role">Role</label>
        <select id="role" name="role" defaultValue={role} className="h-10 rounded-md border border-slate-300 bg-white px-2 text-sm">
          <option value="">All roles</option>
          {MEMBER_ROLES.map((r) => <option key={r} value={r}>{MEMBER_ROLE_LABELS[r]}</option>)}
        </select>
        <label className="sr-only" htmlFor="status">Status</label>
        <select id="status" name="status" defaultValue={status} className="h-10 rounded-md border border-slate-300 bg-white px-2 text-sm">
          <option value="">All statuses</option>
          {MEMBER_STATUSES.map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
        </select>
        <button type="submit" className={buttonClasses("secondary")}>Apply</button>
      </form>

      <Card>
        {data && data.length > 0 ? (
          <>
            <Table caption="Employees">
              <THead>
                <TR>
                  <TH>Name</TH>
                  <TH>Department</TH>
                  <TH>Role</TH>
                  <TH>Employee ID</TH>
                  <TH>Added</TH>
                  <TH>Status</TH>
                  <TH className="text-right"><span className="sr-only">Actions</span></TH>
                </TR>
              </THead>
              <TBody>
                {data.map((m) => (
                  <TR key={m.id}>
                    <TD>
                      <p className="font-medium text-ink">{m.user.full_name || "—"}</p>
                      <p className="text-xs text-muted">{m.user.email}</p>
                    </TD>
                    <TD>{m.department?.name ?? <span className="text-muted">Unassigned</span>}</TD>
                    <TD>{m.role === "employee" ? MEMBER_ROLE_LABELS[m.role] : <Badge tone="info">{MEMBER_ROLE_LABELS[m.role]}</Badge>}</TD>
                    <TD className="font-mono text-xs">{m.employee_code ?? "—"}</TD>
                    <TD>{formatDate(m.created_at)}</TD>
                    <TD><MemberStatusBadge status={m.status} /></TD>
                    <TD className="text-right">
                      <Link href={`/org/employees/${m.id}`} className="text-sm font-medium text-brand hover:underline">Manage</Link>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
            <Pagination basePath="/org/employees" params={{ q, status, role, department: dept }} page={page} pageSize={PAGE_SIZE} total={count ?? 0} />
          </>
        ) : (
          <EmptyState
            title={filtered ? "No employees match these filters" : "No employees yet"}
            description={filtered ? "Try a different search or filter." : "Add employees one by one or import a CSV file."}
          />
        )}
      </Card>
    </>
  );
}
