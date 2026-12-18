import { expect, test } from "@playwright/test";
import { SAMPLE_PASSWORD, SEED } from "./helpers";

/**
 * Direct calls to the Supabase REST API with a signed-in user's token — what an
 * attacker could do from the browser console. RLS must confine every result.
 */
const API = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

async function tokenFor(email: string) {
  const res = await fetch(`${API}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: SAMPLE_PASSWORD }),
  });
  expect(res.ok).toBe(true);
  return ((await res.json()) as { access_token: string }).access_token;
}

function rest(token: string | null, path: string, init: RequestInit = {}) {
  return fetch(`${API}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: KEY, ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json", Prefer: "return=representation", ...init.headers },
  });
}

test.skip(!KEY, "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY not set");

test("anonymous API callers read nothing", async () => {
  for (const table of ["organizations", "organization_members", "users", "departments", "audit_logs"]) {
    const res = await rest(null, `${table}?select=*`);
    expect([401, 403]).toContain(res.status);
  }
});

test("an employee's token cannot read other tenants or colleagues", async () => {
  const token = await tokenFor(SEED.northwindEmployee);
  const orgs = (await (await rest(token, "organizations?select=name")).json()) as { name: string }[];
  expect(orgs.map((o) => o.name)).toEqual(["Northwind Health (Sample)"]);
  const members = (await (await rest(token, "organization_members?select=id")).json()) as unknown[];
  expect(members).toHaveLength(1);
  const users = (await (await rest(token, "users?select=email")).json()) as { email: string }[];
  expect(users.map((u) => u.email)).toEqual([SEED.northwindEmployee]);
});

test("an employee's token cannot escalate privileges or call server-only functions", async () => {
  const token = await tokenFor(SEED.northwindEmployee);
  const escalate = await rest(token, "users?email=eq.employee@northwind.example.test", { method: "PATCH", body: JSON.stringify({ is_super_admin: true }) });
  expect(escalate.ok).toBe(false);
  const role = await rest(token, "organization_members?id=eq.a0000000-0000-4000-a000-0000000000a3&select=id", { method: "PATCH", body: JSON.stringify({ role: "org_admin" }) });
  expect(await role.json()).toEqual([]);
  for (const fn of ["register_organization", "record_audit", "rate_limit_hit"]) {
    const res = await rest(token, `rpc/${fn}`, { method: "POST", body: "{}" });
    expect(res.ok).toBe(false);
  }
  const status = await rest(token, "rpc/set_organization_status", {
    method: "POST",
    body: JSON.stringify({ p_org: "b0000000-0000-4000-a000-000000000000", p_status: "suspended" }),
  });
  expect(status.ok).toBe(false);
});

test("an org admin's token cannot touch another organization", async () => {
  const token = await tokenFor(SEED.northwindAdmin);
  const members = (await (await rest(token, "organization_members?organization_id=eq.b0000000-0000-4000-a000-000000000000&select=id")).json()) as unknown[];
  expect(members).toEqual([]);
  const insert = await rest(token, "departments", {
    method: "POST",
    body: JSON.stringify({ organization_id: "b0000000-0000-4000-a000-000000000000", name: "Injected" }),
  });
  expect(insert.ok).toBe(false);
  const audit = await rest(token, "audit_logs", { method: "POST", body: JSON.stringify({ action: "auth.login", entity_type: "user" }) });
  expect(audit.ok).toBe(false);
});

test("framework library: only platform admins write, others see published content only", async () => {
  const token = await tokenFor(SEED.northwindAdmin);
  const fw = await rest(token, "frameworks", {
    method: "POST",
    body: JSON.stringify({ code: "INJECTED", name: "Injected", short_name: "Inj", category_id: "f0000000-0000-4000-8000-000000000001" }),
  });
  expect(fw.ok).toBe(false);
  const edit = await rest(token, "frameworks?code=eq.GDPR&select=id", { method: "PATCH", body: JSON.stringify({ name: "Hijacked" }) });
  expect(await edit.json()).toEqual([]);
  const drafts = (await (await rest(token, "training_modules?status=neq.published&select=id")).json()) as unknown[];
  expect(drafts).toEqual([]);
  // Another organization's private module is invisible.
  const contoso = (await (await rest(token, "training_modules?organization_id=eq.b0000000-0000-4000-a000-000000000000&select=id")).json()) as unknown[];
  expect(contoso).toEqual([]);
  // Cannot select a framework on behalf of another organization.
  const sel = await rest(token, "organization_frameworks", {
    method: "POST",
    body: JSON.stringify({
      organization_id: "b0000000-0000-4000-a000-000000000000",
      framework_id: "f1000000-0000-4000-8000-000000000004",
      framework_version_id: "00000000-0000-4000-8000-000000000000",
    }),
  });
  expect(sel.ok).toBe(false);
  // Employees cannot select frameworks for their own organization either.
  const emp = await tokenFor(SEED.northwindEmployee);
  const empSel = await rest(emp, "organization_frameworks?framework_id=eq.f1000000-0000-4000-8000-000000000001", { method: "DELETE" });
  expect(await empSel.json()).toEqual([]);
});

test("training content: no direct storage access, no status changes without review, no cross-tenant reads", async () => {
  const token = await tokenFor(SEED.northwindAdmin);
  // Users have no storage policies: uploads and reads need a server-issued signed URL.
  const upload = await fetch(`${API}/storage/v1/object/training-content/a0000000-0000-4000-a000-000000000000/x.pdf`, {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/pdf" },
    body: "%PDF-1.4",
  });
  expect(upload.ok).toBe(false);
  const list = await fetch(`${API}/storage/v1/object/list/training-content`, {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ prefix: "" }),
  });
  expect(list.ok ? ((await list.json()) as unknown[]).length : 0).toBe(0);

  // Status changes go only through review_module (column privilege revoked).
  const status = await rest(token, "training_modules?id=eq.d1000000-0000-4000-a000-000000000003", { method: "PATCH", body: JSON.stringify({ status: "published" }) });
  expect(status.ok).toBe(false);
  // Cannot review another organization's module.
  const review = await rest(token, "rpc/review_module", { method: "POST", body: JSON.stringify({ p_module: "d2000000-0000-4000-a000-000000000001", p_action: "archived" }) });
  expect(review.ok).toBe(false);
  // Another organization's lessons are invisible; review history is not writable.
  const lessons = (await (await rest(token, "training_lessons?select=id&module_id=eq.d2000000-0000-4000-a000-000000000001")).json()) as unknown[];
  expect(lessons).toEqual([]);
  const forged = await rest(token, "content_reviews", {
    method: "POST",
    body: JSON.stringify({ module_id: "d1000000-0000-4000-a000-000000000003", action: "approved", from_status: "in_review", to_status: "published" }),
  });
  expect(forged.ok).toBe(false);
  // Assets cannot be pointed at another organization's storage folder.
  const asset = await rest(token, "training_assets", {
    method: "POST",
    body: JSON.stringify({
      lesson_id: "d3000000-0000-4000-a000-000000000004",
      kind: "pdf",
      file_name: "x.pdf",
      storage_path: "b0000000-0000-4000-a000-000000000000/d2000000-0000-4000-a000-000000000001/d3000000-0000-4000-a000-000000000004/00000000-0000-4000-a000-000000000000.pdf",
      mime_type: "application/pdf",
      size_bytes: 1,
    }),
  });
  expect(asset.ok).toBe(false);
});
