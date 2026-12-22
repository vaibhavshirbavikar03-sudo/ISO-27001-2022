import { expect, test } from "@playwright/test";
import { SEED, expectNotFound, loginAs } from "./helpers";
import { resetRateLimits } from "./global-setup";

test.beforeAll(() => resetRateLimits());

test("org admin sees only their own organization's employees", async ({ browser }) => {
  const page = await loginAs(browser, SEED.northwindAdmin);
  await page.goto("/org/employees");
  await expect(page.getByText(SEED.northwindEmployee)).toBeVisible();
  await expect(page.getByText("contoso.example.test")).toHaveCount(0);
});

test("org admin cannot open another organization's employee or department by ID", async ({ browser }) => {
  const page = await loginAs(browser, SEED.northwindAdmin);
  await page.goto(`/org/employees/${SEED.contosoEmployeeMemberId}`);
  await expectNotFound(page);
  await page.goto(`/org/departments/${SEED.contosoDepartmentId}`);
  await expectNotFound(page);
});

test("searching cannot surface another organization's employees", async ({ browser }) => {
  const page = await loginAs(browser, SEED.northwindAdmin);
  await page.goto("/org/employees?q=contoso");
  await expect(page.getByText("No employees match these filters")).toBeVisible();
});

test("coordinator sees only their department's employees", async ({ browser }) => {
  const page = await loginAs(browser, SEED.northwindCoordinator);
  await page.goto("/coordinator/employees");
  await expect(page.getByText("Priya")).toBeVisible();
  await expect(page.getByText("Rahul Iyer")).toHaveCount(0);
  await expect(page.getByText("Contoso")).toHaveCount(0);
});

test("super admin sees all organizations", async ({ browser }) => {
  const page = await loginAs(browser, SEED.superAdmin);
  await page.goto("/admin/organizations");
  for (const name of ["Northwind Health (Sample)", "Contoso Finance (Sample)"]) {
    await expect(page.getByText(name)).toBeVisible();
  }
});
