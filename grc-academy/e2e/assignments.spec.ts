import { expect, test, type Page } from "@playwright/test";
import { SEED, expectNotFound, loginAs } from "./helpers";
import { resetRateLimits } from "./global-setup";

test.beforeAll(() => resetRateLimits());
test.describe.configure({ mode: "serial" });

/**
 * Assignment engine end to end: an Org Admin assigns training to one employee,
 * the employee is notified, the admin and the department coordinator send
 * reminders (throttled), settings are edited, another organization cannot see
 * it, and cancelling notifies the assignee.
 */
const title = `E2E assignment ${Date.now().toString().slice(-6)}`;
let assignmentPath = "";

const acceptingDialogs = new WeakSet<Page>();
async function confirmClick(page: Page, name: string) {
  if (!acceptingDialogs.has(page)) {
    page.on("dialog", (d) => void d.accept());
    acceptingDialogs.add(page);
  }
  await page.getByRole("button", { name, exact: true }).filter({ visible: true }).first().click();
}

test("org admin assigns a module to one employee", async ({ browser }) => {
  const page = await loginAs(browser, SEED.northwindAdmin);
  await page.goto("/org/assignments");
  await expect(page.getByRole("link", { name: "(Sample) Information security awareness" })).toBeVisible();
  await page.getByRole("link", { name: "New assignment" }).first().click();
  await expect(page.getByRole("heading", { name: "New assignment" })).toBeVisible();

  await page.getByLabel("Assignment title").fill(title);
  // Server-side validation: modules and people are required.
  await page.getByLabel("Selected employees").check();
  await page.getByRole("button", { name: "Assign training" }).click();
  await expect(page.getByText("Select at least one module.")).toBeVisible();
  await expect(page.getByText("Select at least one employee.")).toBeVisible();

  await page.getByLabel("Framework").selectOption({ label: "ISO/IEC 27001 Information Security Management Systems" });
  await page.getByLabel("(Sample) Why information security matters").check();
  await page.getByLabel("Search employees").fill("employee@northwind");
  await page.getByLabel(/Priya Nair/).check();
  await expect(page.getByText("1 person will be assigned")).toBeVisible();
  await page.getByLabel("Passing percentage").fill("80");
  await page.getByRole("button", { name: "Assign training" }).click();

  await page.waitForURL(/\/org\/assignments\/[0-9a-f-]{36}/);
  assignmentPath = new URL(page.url()).pathname;
  await expect(page.getByText("Training assigned to 1 person. They have been notified.")).toBeVisible();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  const table = page.getByRole("table", { name: "Assignees and training status" });
  await expect(table.getByText("Priya Nair")).toBeVisible();
  await expect(table.getByText("Not Started")).toBeVisible();
  await expect(page.getByText("Assignment created")).toBeVisible();

  // Remind: once, then throttled.
  await confirmClick(page, "Remind all pending");
  await expect(page.getByText("1 reminder sent.")).toBeVisible();
  await page.reload();
  await confirmClick(page, "Remind all pending");
  await expect(page.getByText(/No reminders sent/)).toBeVisible();

  // Edit settings.
  await page.getByLabel("Attempts allowed").fill("2");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Assignment settings saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Settings changed")).toBeVisible();
  await expect(page.getByLabel("Attempts allowed")).toHaveValue("2");
  await page.context().close();
});

test("the employee is notified and sees the training on their dashboard", async ({ browser }) => {
  const page = await loginAs(browser, SEED.northwindEmployee);
  await expect(page.getByRole("link", { name: /Notifications, \d+ unread/ })).toBeVisible();
  await expect(page.getByRole("table", { name: "Pending training" }).getByText(title)).toBeVisible();
  await page.getByRole("link", { name: /Notifications/ }).click();
  await expect(page.getByText(`New training assigned: ${title}`)).toBeVisible();
  await expect(page.getByText(`Reminder: ${title}`)).toBeVisible();
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(page.getByText("You're all caught up.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Notifications", exact: true })).toBeVisible();
  await page.context().close();
});

test("the coordinator sees only their department and reminders stay throttled", async ({ browser }) => {
  const page = await loginAs(browser, SEED.northwindCoordinator);
  await expect(page.getByRole("link", { name: title })).toBeVisible();
  await page.goto("/coordinator/training");
  await page.getByRole("link", { name: "(Sample) Information security awareness" }).click();
  const table = page.getByRole("table", { name: "Assignees and training status" });
  await expect(table.getByText("Priya Nair")).toBeVisible();
  // Rahul Iyer works in IT, which this coordinator does not coordinate.
  await expect(table.getByText("Rahul Iyer")).toHaveCount(0);

  await page.goto("/coordinator/training");
  await page.getByRole("link", { name: title }).click();
  await confirmClick(page, "Remind department");
  await expect(page.getByText(/No reminders sent/)).toBeVisible();
  // Coordinators cannot open the admin assignment pages.
  await page.goto(assignmentPath);
  await expect(page).toHaveURL(/\/coordinator$/);
  await page.context().close();
});

test("another organization cannot see the assignment", async ({ browser }) => {
  const page = await loginAs(browser, SEED.contosoAdmin);
  await page.goto("/org/assignments");
  await expect(page.getByText(title)).toHaveCount(0);
  await expect(page.getByText("(Sample) Information security awareness")).toHaveCount(0);
  await page.goto(assignmentPath);
  await expectNotFound(page);
  await page.goto(`/coordinator/training/${assignmentPath.split("/").pop()}`);
  await expect(page).toHaveURL(/\/org$/);
  await page.context().close();
});

test("cancelling notifies the assignee and freezes the assignment", async ({ browser }) => {
  const admin = await loginAs(browser, SEED.northwindAdmin);
  await admin.goto(assignmentPath);
  await confirmClick(admin, "Cancel assignment");
  await expect(admin.getByText(/^Cancelled /)).toBeVisible();
  await expect(admin.getByRole("button", { name: "Save settings" })).toHaveCount(0);
  await admin.goto("/org/assignments");
  await expect(admin.getByText(title)).toHaveCount(0);
  await admin.goto("/org/assignments?view=all");
  await expect(admin.getByRole("link", { name: title })).toBeVisible();
  await admin.context().close();

  const emp = await loginAs(browser, SEED.northwindEmployee);
  await emp.goto("/learn/notifications");
  await expect(emp.getByText(`Training cancelled: ${title}`)).toBeVisible();
  await emp.goto("/learn");
  await expect(emp.getByText(title)).toHaveCount(0);
  await emp.context().close();
});
