import { expect, test, type Page } from "@playwright/test";
import { sql, sqlValue } from "./assessment-helpers";
import { login, loginAs, SEED } from "./helpers";
import { resetRateLimits } from "./global-setup";

/**
 * Phase 9 security testing against the production build: response headers and
 * CSP, session cookies, the role × route access matrix, output encoding of
 * hostile stored data, injection strings, CSRF on server actions, login rate
 * limiting, upload type rules and error responses. Tenant isolation over every
 * table is covered by supabase/tests/08_security.test.sql; direct API abuse by
 * api.spec.ts.
 */
test.describe.configure({ mode: "serial" });

const ORG = "a0000000-0000-4000-a000-000000000000";
const PRIYA_USER = "0000000a-0000-4000-a000-000000000003";
const XSS_TEXT = `Example: <img src=x onerror=window.__xss=1> is an attack`;
const RAHUL = "employee2@northwind.example.test";
const UPLOAD_MODULE = "d1000000-0000-4000-a000-0000000000f9";
const UPLOAD_LESSON = "d3000000-0000-4000-a000-0000000000f9";

function trackCsp(page: Page) {
  const violations: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" && /Content Security Policy/i.test(m.text())) violations.push(m.text());
  });
  return violations;
}

test.beforeAll(() => {
  resetRateLimits();
  sql(`delete from public.training_modules where id = '${UPLOAD_MODULE}'`);
});
test.afterAll(() => {
  sql(`delete from public.training_modules where id = '${UPLOAD_MODULE}'`);
  resetRateLimits();
});

// ---------------------------------------------------------------- headers

test("pages and API responses carry the security headers and CSP", async ({ request }) => {
  for (const path of ["/login", "/verify", "/api/certificates/00000000-0000-4000-a000-000000000000"]) {
    const res = await request.get(path, { maxRedirects: 0 });
    const h = res.headers();
    expect(h["x-frame-options"], path).toBe("DENY");
    expect(h["x-content-type-options"], path).toBe("nosniff");
    expect(h["referrer-policy"], path).toBe("strict-origin-when-cross-origin");
    expect(h["x-powered-by"], path).toBeUndefined();
    const csp = h["content-security-policy"] ?? "";
    for (const d of ["default-src 'self'", "object-src 'none'", "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'"]) expect(csp, path).toContain(d);
    expect(csp, path).not.toContain("unsafe-eval");
  }
});

test("pages render without CSP violations, including charts and the verifier", async ({ browser }) => {
  const page = await loginAs(browser, SEED.northwindAdmin);
  const violations = trackCsp(page);
  for (const path of ["/org", "/org/reports", "/org/certificates", "/org/employees", "/org/content"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
  }
  await page.goto("/verify?ref=GRC-2026-AAAAA-AAAAA");
  await expect(page.getByText("No certificate found")).toBeVisible();
  expect(violations).toEqual([]);
  await page.context().close();
});

// ---------------------------------------------------------------- sessions

test("session cookies are HttpOnly and SameSite=Lax, and a forged cookie is not accepted", async ({ browser }) => {
  const page = await loginAs(browser, RAHUL);
  const cookies = (await page.context().cookies()).filter((c) => c.name.startsWith("sb-"));
  expect(cookies.length).toBeGreaterThan(0);
  for (const c of cookies) {
    expect(c.httpOnly, c.name).toBe(true);
    expect(c.sameSite, c.name).toBe("Lax");
  }
  // Script cannot read the session.
  expect(await page.evaluate(() => document.cookie)).not.toContain("sb-");

  // Tampering with the token logs the user out instead of trusting it.
  const ctx = page.context();
  await ctx.clearCookies();
  await ctx.addCookies(cookies.map((c) => ({ ...c, value: `${c.value.slice(0, -8)}AAAAAAAA` })));
  await page.goto("/learn");
  await expect(page).toHaveURL(/\/login\?next=%2Flearn/);
  await ctx.close();
});

test("repeated failed sign-ins are rate limited", async ({ page }) => {
  resetRateLimits();
  for (let i = 0; i < 10; i++) {
    await login(page, "nobody@example.test", `WrongPassword${i}`);
    await expect(page.getByText("Invalid email or password.")).toBeVisible();
  }
  await login(page, "nobody@example.test", "WrongPassword-final");
  await expect(page.getByText(/Too many attempts/)).toBeVisible();
  resetRateLimits();
});

test("password reset does not reveal whether an account exists", async ({ page }) => {
  const messages: string[] = [];
  for (const email of ["employee@northwind.example.test", "no-such-user@example.test"]) {
    await page.goto("/forgot-password");
    await page.getByLabel("Work email").fill(email);
    await page.getByRole("button", { name: /reset link/i }).click();
    const alert = page.getByRole("status").or(page.getByRole("alert")).first();
    await expect(alert).toBeVisible();
    messages.push(await alert.innerText());
  }
  expect(messages[0]).toBe(messages[1]);
});

// ---------------------------------------------------------------- role matrix

const AREAS = { super_admin: "/admin", org_admin: "/org", coordinator: "/coordinator", employee: "/learn" } as const;
const ROUTES = {
  "/admin": ["/admin", "/admin/organizations", "/admin/settings", "/admin/audit-logs", "/admin/content", "/admin/questions"],
  "/org": ["/org", "/org/employees", "/org/reports", "/org/certificates", "/org/results", "/org/assignments/new", "/org/profile"],
  "/coordinator": ["/coordinator", "/coordinator/reports", "/coordinator/employees", "/coordinator/training"],
  "/learn": ["/learn", "/learn/certificates", "/learn/history"],
};
const USERS = {
  super_admin: SEED.superAdmin,
  org_admin: SEED.northwindAdmin,
  coordinator: SEED.northwindCoordinator,
  employee: SEED.northwindEmployee,
} as const;
/** Areas each role may open besides its own: admins and coordinators also take training. */
const ALSO_ALLOWED: Record<keyof typeof USERS, string[]> = { super_admin: [], org_admin: ["/learn"], coordinator: ["/learn"], employee: [] };

for (const role of Object.keys(USERS) as (keyof typeof USERS)[]) {
  test(`role matrix: ${role} reaches only its own areas`, async ({ browser }) => {
    const page = await loginAs(browser, USERS[role]);
    for (const [area, paths] of Object.entries(ROUTES)) {
      const allowed = area === AREAS[role] || ALSO_ALLOWED[role].includes(area);
      for (const path of paths) {
        await page.goto(path);
        // The role check streams a redirect after the static shell, so wait for navigation to settle.
        if (allowed) {
          await page.waitForLoadState("networkidle");
          expect(new URL(page.url()).pathname, `${role} → ${path}`).toBe(path);
        } else {
          await page.waitForURL((u) => !u.pathname.startsWith(area), { timeout: 10_000 });
          await expect(page.getByRole("main")).not.toContainText("Something went wrong");
        }
      }
    }
    await page.context().close();
  });
}

test("role matrix: export and download endpoints refuse other roles", async ({ browser }) => {
  const cases: [keyof typeof USERS, string, boolean][] = [
    ["employee", "/api/reports/export?format=xlsx", false],
    ["employee", "/api/certificates/export?format=xlsx", false],
    ["employee", "/api/results/export?format=xlsx", false],
    ["coordinator", "/api/reports/export?format=xlsx", true],
    ["coordinator", "/api/certificates/export?format=xlsx", false],
    ["coordinator", "/api/results/export?format=xlsx", false],
    ["super_admin", "/api/reports/export?format=xlsx", false],
    ["org_admin", "/api/results/export?format=pdf", true],
  ];
  for (const role of ["employee", "coordinator", "super_admin", "org_admin"] as const) {
    const page = await loginAs(browser, USERS[role]);
    for (const [r, url, ok] of cases.filter((c) => c[0] === role)) {
      const res = await page.request.get(url, { maxRedirects: 0 });
      expect(res.status() === 200, `${r} ${url} → ${res.status()}`).toBe(ok);
    }
    await page.context().close();
  }
  const anon = await browser.newContext();
  for (const url of ["/api/reports/export?format=xlsx", "/api/results/export?format=xlsx", "/api/certificates/export?format=pdf"]) {
    expect((await anon.request.get(url, { maxRedirects: 0 })).status(), url).toBe(307);
  }
  await anon.close();
});

// ---------------------------------------------------------------- output encoding and injection

test("markup is refused in names and never rendered from stored content", async ({ browser }) => {
  // Names: input validation and a database CHECK both refuse markup.
  expect(() => sql(`update public.users set full_name = 'Priya <img src=x> Nair' where id = '${PRIYA_USER}'`)).toThrow();

  // Lesson text is stored as JSON blocks. A hostile block inserted directly (as if
  // it had bypassed form validation) is re-validated when rendered and dropped.
  sql(
    `insert into public.training_modules (id, organization_id, title, summary, module_type, created_by) values ('${UPLOAD_MODULE}', '${ORG}', '(E2E) Upload rules', 'Test data.', 'policy', '0000000a-0000-4000-a000-000000000001');
     insert into public.training_lessons (id, module_id, organization_id, title, body) values ('${UPLOAD_LESSON}', '${UPLOAD_MODULE}', '${ORG}', 'Files', '[{"type":"paragraph","text":"${XSS_TEXT}"}]'::jsonb);`,
  );
  const page = await loginAs(browser, SEED.northwindAdmin);
  page.on("dialog", (d) => void d.dismiss());
  await page.goto(`/org/content/${UPLOAD_MODULE}/preview`);
  await expect(page.getByRole("heading", { name: "Lesson 1: Files" })).toBeVisible();
  await expect(page.getByText("This lesson has no content yet.")).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  expect(await page.locator("img[src='x']").count()).toBe(0);
  await page.context().close();
});

test("reflected parameters are escaped and injection strings are harmless", async ({ browser }) => {
  const anon = await browser.newPage();
  anon.on("dialog", (d) => void d.dismiss());
  await anon.goto(`/verify?ref=${encodeURIComponent("<script>window.__xss=1</script>")}`);
  await expect(anon.getByText("Check the certificate ID")).toBeVisible();
  expect(await anon.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  await anon.goto(`/verify?ref=${encodeURIComponent("GRC-2026-AAAAA-AAAA' OR '1'='1")}`);
  await expect(anon.getByText(/Check the certificate ID|No certificate found/)).toBeVisible();
  await anon.goto(`/login?next=${encodeURIComponent("javascript:alert(1)")}`);
  await expect(anon.getByRole("button", { name: "Sign in" })).toBeVisible();
  await anon.close();

  const page = await loginAs(browser, SEED.northwindAdmin);
  page.on("dialog", (d) => void d.dismiss());
  const total = sqlValue(`select count(*) from public.organization_members where organization_id = '${ORG}'`);
  for (const q of ["' OR 1=1 --", "%' OR '1'='1", "\"><script>window.__xss=1</script>", "*,users(*)", "a)or(id.neq.0"]) {
    await page.goto(`/org/employees?q=${encodeURIComponent(q)}`);
    await expect(page.getByRole("heading", { name: "Employees" })).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss), q).toBeUndefined();
    await expect(page.getByText("Contoso")).toHaveCount(0);
    await page.goto(`/org/certificates?q=${encodeURIComponent(q)}`);
    await expect(page.getByRole("heading", { name: "Certificate register" })).toBeVisible();
    const res = await page.request.get(`/api/reports/export?format=xlsx&framework=${encodeURIComponent(q)}&from=${encodeURIComponent(q)}`);
    expect(res.status(), q).toBe(200);
  }
  expect(sqlValue(`select count(*) from public.organization_members where organization_id = '${ORG}'`)).toBe(total);
  await page.context().close();
});

// ---------------------------------------------------------------- CSRF

test("server actions refuse requests from another origin", async ({ browser }) => {
  const page = await loginAs(browser, SEED.northwindAdmin);
  await page.goto("/org/departments");
  const name = `E2E CSRF ${Date.now()}`;
  // Capture a genuine server-action request without letting it through.
  let captured: { url: string; headers: Record<string, string>; body: Buffer } | null = null;
  await page.route("**/org/departments", async (route) => {
    const req = route.request();
    if (req.method() === "POST" && req.headers()["next-action"]) {
      captured = { url: req.url(), headers: await req.allHeaders(), body: req.postDataBuffer() ?? Buffer.alloc(0) };
      await route.abort();
    } else await route.continue();
  });
  await page.getByLabel("Department name").fill(name);
  await page.getByRole("button", { name: "Create department" }).click();
  await expect.poll(() => captured !== null).toBe(true);
  await page.unroute("**/org/departments");
  const c = captured!;
  const strip = (h: Record<string, string>) => Object.fromEntries(Object.entries(h).filter(([k]) => !k.startsWith(":") && !["cookie", "content-length", "host"].includes(k)));

  const forged = await page.request.post(c.url, { headers: { ...strip(c.headers), origin: "https://attacker.example.test" }, data: c.body });
  expect(forged.status()).toBeGreaterThanOrEqual(400);
  expect(sqlValue(`select count(*) from public.departments where name = '${name}'`)).toBe("0");

  // Control: the same request from the app's own origin works.
  const genuine = await page.request.post(c.url, { headers: strip(c.headers), data: c.body });
  expect(genuine.status()).toBe(200);
  expect(sqlValue(`select count(*) from public.departments where name = '${name}'`)).toBe("1");
  sql(`delete from public.departments where name = '${name}'`);
  await page.context().close();
});

// ---------------------------------------------------------------- uploads

test("uploads accept only allow-listed types", async ({ browser }) => {
  // Uses the draft module created by the output-encoding test above.
  const page = await loginAs(browser, SEED.northwindAdmin);
  await page.goto(`/org/content/${UPLOAD_MODULE}/lessons/${UPLOAD_LESSON}`);
  const input = page.getByLabel("Upload a file");
  for (const [name, mimeType, body] of [
    ["diagram.svg", "image/svg+xml", `<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>`],
    ["page.html", "text/html", "<script>alert(1)</script>"],
    ["policy.pdf.exe", "application/octet-stream", "MZ"],
    ["macro.docm", "application/vnd.ms-word.document.macroEnabled.12", "PK"],
    ["script.js", "text/javascript", "alert(1)"],
  ] as const) {
    await input.setInputFiles({ name, mimeType, buffer: Buffer.from(body) });
    await page.getByRole("button", { name: "Upload", exact: true }).click();
    await expect(page.getByText("This file type is not allowed"), name).toBeVisible();
  }
  expect(sqlValue(`select count(*) from public.training_assets where module_id = '${UPLOAD_MODULE}'`)).toBe("0");
  expect(sqlValue(`select count(*) from storage.objects where name like '${ORG}/${UPLOAD_MODULE}/%'`)).toBe("0");
  await page.context().close();
});

// ---------------------------------------------------------------- errors

test("errors do not leak internals", async ({ request }) => {
  const missing = await request.get("/this-page-does-not-exist");
  expect(missing.status()).toBe(404);
  const html = await missing.text();
  expect(html).not.toMatch(/at \w+ \(|node_modules|supabase\.co|postgres|stack/i);
  for (const url of ["/api/certificates/not-a-uuid", "/api/assets/not-a-uuid", "/api/certificates/00000000-0000-4000-a000-000000000000"]) {
    const res = await request.get(url);
    expect(res.status(), url).toBe(404);
    expect(await res.text(), url).toBe("Not found");
  }
});

test("health endpoint reports readiness without revealing internals", async ({ request }) => {
  const res = await request.get("/api/health");
  expect(res.status()).toBe(200);
  expect(res.headers()["cache-control"]).toContain("no-store");
  expect(res.headers()["set-cookie"]).toBeUndefined(); // not routed through the session proxy
  const body = await res.json();
  expect(Object.keys(body).sort()).toEqual(["database", "responseMs", "status"]);
  expect(body).toMatchObject({ status: "ok", database: "ok" });
});
