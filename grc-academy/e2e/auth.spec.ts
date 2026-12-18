import { expect, test } from "@playwright/test";
import { SEED, login, loginAs } from "./helpers";

test("unauthenticated users are sent to sign-in with a return path", async ({ page }) => {
  await page.goto("/org/employees");
  await expect(page).toHaveURL(/\/login\?next=%2Forg%2Femployees/);
});

test("wrong credentials show a generic error", async ({ page }) => {
  await login(page, SEED.northwindAdmin, "WrongPassword123");
  await expect(page.getByText("Invalid email or password.")).toBeVisible();
  await login(page, "nobody@example.test", "WrongPassword123");
  await expect(page.getByText("Invalid email or password.")).toBeVisible();
});

for (const [email, path, heading] of [
  [SEED.superAdmin, "/admin", "Platform dashboard"],
  [SEED.northwindAdmin, "/org", "Organization dashboard"],
  [SEED.northwindCoordinator, "/coordinator", "Department dashboard"],
  [SEED.northwindEmployee, "/learn", "Welcome, Priya"],
] as const) {
  test(`${email} lands in ${path}`, async ({ browser }) => {
    const page = await loginAs(browser, email);
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.getByRole("heading", { level: 1 })).toContainText(heading);
  });
}

test("users cannot open another role's area", async ({ browser }) => {
  const page = await loginAs(browser, SEED.northwindEmployee);
  for (const path of ["/org", "/org/employees", "/admin/organizations", "/coordinator"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/learn$/);
  }
  const admin = await loginAs(browser, SEED.northwindAdmin);
  await admin.goto("/admin/audit-logs");
  await expect(admin).toHaveURL(/\/org$/);
});

test("signed-in users are redirected away from the login page", async ({ browser }) => {
  const page = await loginAs(browser, SEED.northwindAdmin);
  await page.goto("/login");
  await expect(page).toHaveURL(/\/org$/);
});

test("pending organization admin sees the approval notice", async ({ browser }) => {
  const page = await loginAs(browser, SEED.fabrikamAdmin);
  await expect(page).toHaveURL(/\/account\/status$/);
  await expect(page.getByRole("heading", { name: "Your organization is awaiting approval" })).toBeVisible();
});

test("open redirects via ?next= are rejected", async ({ page }) => {
  await page.goto("/login?next=//evil.example.com/phish");
  await page.getByLabel("Work email").fill(SEED.northwindAdmin);
  await page.getByLabel("Password", { exact: true }).fill("SamplePass123");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/localhost:3000\/org$/);
});

test("sign out ends the session", async ({ browser }) => {
  const page = await loginAs(browser, SEED.northwindAdmin);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/org");
  await expect(page).toHaveURL(/\/login\?next=/);
});
