import { expect, test } from "@playwright/test";
import { API, rest, tokenFor } from "./api-client";
import { sql, sqlValue } from "./assessment-helpers";
import { loginAs, SEED } from "./helpers";
import { resetRateLimits } from "./global-setup";

/**
 * Super Admin application settings: each setting changes real behaviour
 * (registration gate, support contact, assignment defaults, platform notice).
 * Settings are restored to their defaults afterwards.
 */
test.describe.configure({ mode: "serial" });

const NOTICE = "(E2E) Planned maintenance on Saturday 06:00–07:00 UTC.";
const RESET = `update public.platform_settings set registration_open = true, support_email = null, default_pass_percentage = 70, default_max_attempts = 3, default_due_days = 30, platform_notice = null`;

test.beforeAll(() => {
  resetRateLimits();
  sql(RESET);
});
test.afterAll(() => sql(RESET));

test("the super admin validates and saves settings", async ({ browser }) => {
  const page = await loginAs(browser, SEED.superAdmin);
  await page.goto("/admin/settings");
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();

  await page.getByLabel("Passing percentage").fill("150");
  await page.getByLabel("Support email (optional)").fill("not-an-email");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Passing percentage must be between 1 and 100.")).toBeVisible();
  await expect(page.getByText("Enter a valid email address or leave it blank.")).toBeVisible();

  await page.getByLabel("Allow self-service registration").uncheck();
  await page.getByLabel("Support email (optional)").fill("support@academy.example.test");
  await page.getByLabel("Passing percentage").fill("80");
  await page.getByLabel("Assessment attempts").fill("2");
  await page.getByLabel("Days to complete").fill("14");
  await page.getByLabel("Notice (optional)").fill(NOTICE);
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Settings saved.")).toBeVisible();
  await expect(page.getByRole("status", { name: "Platform notice" })).toHaveText(NOTICE);

  const audit = sqlValue(`select metadata->>'changed' from public.audit_logs where action = 'platform_settings.updated' order by id desc limit 1`);
  expect(audit).toContain("registrationOpen");
  expect(audit).toContain("platformNotice");
  await page.context().close();
});

test("closed registration is refused, with the support contact shown", async ({ page }) => {
  await page.goto("/register");
  await expect(page.getByText("Registration is closed")).toBeVisible();
  await expect(page.getByRole("link", { name: "support@academy.example.test" })).toHaveAttribute("href", "mailto:support@academy.example.test");
  await expect(page.getByRole("button", { name: "Register organization" })).toHaveCount(0);
});

test("signed-in users see the notice and new assignments use the defaults", async ({ browser }) => {
  const page = await loginAs(browser, SEED.northwindAdmin);
  await expect(page.getByRole("status", { name: "Platform notice" })).toHaveText(NOTICE);
  await page.goto("/org/assignments/new");
  await expect(page.getByLabel("Passing percentage")).toHaveValue("80");
  await expect(page.getByLabel("Assessment attempts allowed")).toHaveValue("2");
  const due = new Date();
  due.setUTCDate(due.getUTCDate() + 14);
  await expect(page.getByLabel("Completion deadline")).toHaveValue(due.toISOString().slice(0, 10));
  await page.context().close();

  const emp = await loginAs(browser, SEED.northwindEmployee);
  await expect(emp.getByRole("status", { name: "Platform notice" })).toBeVisible();
  await emp.context().close();
});

test("only the super admin can change settings, and anonymous callers see only public fields", async ({ browser }) => {
  const admin = await loginAs(browser, SEED.northwindAdmin);
  await admin.goto("/admin/settings");
  await expect(admin).not.toHaveURL(/\/admin\/settings/);
  await admin.context().close();

  const token = await tokenFor(SEED.northwindAdmin);
  const res = await rest(token, "rpc/update_platform_settings", {
    method: "POST",
    body: JSON.stringify({ p_registration_open: true, p_support_email: null, p_default_pass_percentage: 1, p_default_max_attempts: 10, p_default_due_days: 1, p_platform_notice: "hacked" }),
  });
  expect(res.ok).toBe(false);
  const direct = await rest(token, "platform_settings?id=eq.true", { method: "PATCH", body: JSON.stringify({ platform_notice: "hacked" }) });
  expect(direct.ok).toBe(false);
  expect(sqlValue("select platform_notice from public.platform_settings")).toBe(NOTICE);

  const anonAll = await rest(null, "platform_settings?select=*");
  expect(anonAll.ok).toBe(false);
  const anonPublic = await rest(null, "platform_settings?select=registration_open,support_email");
  expect(await anonPublic.json()).toEqual([{ registration_open: false, support_email: "support@academy.example.test" }]);
});

test("the super admin removes abandoned uploads; recent and attached files are kept", async ({ browser, request }) => {
  const secret = process.env.SUPABASE_SECRET_KEY ?? "";
  const folder = "platform/00000000-0000-4000-a000-0000000000e9/00000000-0000-4000-a000-0000000000e9";
  const old = `${folder}/00000000-0000-4000-a000-000000000001.pdf`;
  const fresh = `${folder}/00000000-0000-4000-a000-000000000002.pdf`;
  const object = (path: string) => `${API}/storage/v1/object/training-content/${path}`;
  for (const path of [old, fresh]) {
    const res = await fetch(object(path), {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, apikey: secret, "Content-Type": "application/pdf", "x-upsert": "true" },
      body: "%PDF-1.4\n% abandoned upload (E2E)\n",
    });
    expect(res.ok).toBe(true);
  }
  sql(`update storage.objects set created_at = now() - interval '2 days' where bucket_id = 'training-content' and name = '${old}'`);
  const before = Number(sqlValue("select count(*) from public.abandoned_uploads(24, 10000)"));
  expect(before).toBeGreaterThanOrEqual(1);
  const attached = sqlValue("select count(*) from public.training_assets");

  const page = await loginAs(browser, SEED.superAdmin);
  await page.goto("/admin/settings");
  await expect(page.getByText(`${before} abandoned upload`)).toBeVisible();
  await page.getByRole("button", { name: "Remove abandoned uploads" }).click();
  await expect(page.getByText(`Removed ${before} abandoned upload`)).toBeVisible();
  await expect(page.getByText("No abandoned uploads.")).toBeVisible();

  // The old object is gone from storage (bytes and metadata); the recent one and every attached file remain.
  const gone = await fetch(object(old), { headers: { Authorization: `Bearer ${secret}`, apikey: secret } });
  expect(gone.ok).toBe(false);
  const kept = await fetch(object(fresh), { headers: { Authorization: `Bearer ${secret}`, apikey: secret } });
  expect(kept.ok).toBe(true);
  expect(sqlValue("select count(*) from public.training_assets")).toBe(attached);
  expect(sqlValue(`select count(*) from public.training_assets a where not exists (select 1 from storage.objects o where o.name = a.storage_path)`)).toBe("0");
  expect(sqlValue("select metadata->>'count' from public.audit_logs where action = 'storage.abandoned_removed' order by created_at desc limit 1")).toBe(String(before));
  await page.context().close();

  // Clean up the recent test object.
  await fetch(`${API}/storage/v1/object/training-content`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${secret}`, apikey: secret, "Content-Type": "application/json" },
    body: JSON.stringify({ prefixes: [fresh] }),
  });

  // The scheduled endpoint does not exist unless CRON_SECRET is configured, and never without the secret.
  expect((await request.get("/api/cron/cleanup-uploads")).status()).toBe(404);
  expect((await request.get("/api/cron/cleanup-uploads", { headers: { Authorization: "Bearer guess" } })).status()).toBe(404);
});
