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
