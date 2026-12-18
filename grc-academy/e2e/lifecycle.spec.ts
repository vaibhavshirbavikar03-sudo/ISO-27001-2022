import { expect, test } from "@playwright/test";
import { SEED, emailLink, login, loginAs, uniqueEmail } from "./helpers";

/**
 * Full organization lifecycle: self-registration → email confirmation →
 * approval → departments → invitation → acceptance → deactivation →
 * password reset → CSV import → audit trail.
 */
test.describe.configure({ mode: "serial" });

const stamp = Date.now();
const orgName = `E2E Org ${stamp}`;
const adminEmail = uniqueEmail("e2e-admin");
const employeeEmail = uniqueEmail("e2e-employee");
const adminPassword = "AdminPassw0rd1";
const employeePassword = "EmployeePassw0rd1";
const employeeNewPassword = "ResetPassw0rd99";

test("a new organization registers and confirms its email", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Organization name").fill(orgName);
  await page.getByLabel("Industry").selectOption("Healthcare");
  await page.getByLabel("Employees").selectOption("51-200");
  await page.getByLabel("Full name").fill("Elena Admin");
  await page.getByLabel("Work email").fill(adminEmail);
  await page.getByLabel("Password", { exact: true }).fill(adminPassword);
  await page.getByLabel("Confirm password").fill(adminPassword);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Register organization" }).click();
  await expect(page.getByText("Check your inbox to confirm your email address.")).toBeVisible();

  // Unconfirmed accounts cannot sign in.
  await login(page, adminEmail, adminPassword);
  await expect(page.getByText("Please confirm your email address")).toBeVisible();

  await page.goto(await emailLink(adminEmail, "Confirm your GRC Academy account"));
  await expect(page).toHaveURL(/\/account\/status$/);
  await expect(page.getByRole("heading", { name: "Your organization is awaiting approval" })).toBeVisible();
});

test("registering the same email again reveals nothing", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Organization name").fill(`${orgName} Duplicate`);
  await page.getByLabel("Industry").selectOption("Other");
  await page.getByLabel("Employees").selectOption("1-50");
  await page.getByLabel("Full name").fill("Someone Else");
  await page.getByLabel("Work email").fill(adminEmail);
  await page.getByLabel("Password", { exact: true }).fill("AnotherPassw0rd");
  await page.getByLabel("Confirm password").fill("AnotherPassw0rd");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Register organization" }).click();
  await expect(page.getByText("Check your inbox to confirm your email address.")).toBeVisible();
});

test("the super admin activates the organization", async ({ browser }) => {
  const page = await loginAs(browser, SEED.superAdmin);
  await page.goto("/admin/organizations?status=pending");
  const row = page.getByRole("row").filter({ hasText: orgName });
  await expect(row).toHaveCount(1); // the duplicate registration created no organization
  page.once("dialog", (d) => d.accept());
  await row.getByRole("button", { name: "Activate" }).click();
  await expect(page.getByText(`${orgName} is now active.`)).toBeVisible();
  await page.goto("/admin/organizations?status=active");
  await expect(page.getByRole("row").filter({ hasText: orgName }).getByText("Active")).toBeVisible();
});

test("the org admin sets up a department and invites an employee", async ({ browser }) => {
  const page = await loginAs(browser, adminEmail, adminPassword);
  await expect(page).toHaveURL(/\/org$/);

  await page.goto("/org/departments");
  await page.getByLabel("Department name").fill("Quality Assurance");
  await page.getByRole("button", { name: "Create department" }).click();
  await expect(page.getByText("Department created.")).toBeVisible();
  await expect(page.getByRole("cell", { name: "Quality Assurance" })).toBeVisible();

  // Duplicate names are rejected with a field error.
  await page.getByLabel("Department name").fill("quality assurance");
  await page.getByRole("button", { name: "Create department" }).click();
  await expect(page.getByText("A department with this name already exists.").first()).toBeVisible();

  await page.goto("/org/employees/new");
  await page.getByLabel("Full name").fill("Omar Employee");
  await page.getByLabel("Work email").fill(employeeEmail);
  await page.getByLabel("Department").selectOption({ label: "Quality Assurance" });
  await page.getByLabel("Employee ID (optional)").fill("QA-001");
  await page.getByRole("button", { name: "Add employee" }).click();
  await expect(page).toHaveURL(/\/org\/employees\?added=invited/);
  const row = page.getByRole("row").filter({ hasText: employeeEmail });
  await expect(row.getByText("Invited")).toBeVisible();

  // Same email again → field error.
  await page.goto("/org/employees/new");
  await page.getByLabel("Full name").fill("Omar Again");
  await page.getByLabel("Work email").fill(employeeEmail);
  await page.getByRole("button", { name: "Add employee" }).click();
  await expect(page.getByText("This person is already a member of your organization.").first()).toBeVisible();

  // An employee of another organization cannot be added.
  await page.getByLabel("Work email").fill(SEED.northwindEmployee);
  await page.getByRole("button", { name: "Add employee" }).click();
  await expect(page.getByText("This email is already registered with another organization").first()).toBeVisible();
});

test("the invited employee accepts and lands in the learning portal", async ({ page }) => {
  await page.goto(await emailLink(employeeEmail, "You have been invited to GRC Academy"));
  await expect(page).toHaveURL(/\/account\/set-password$/);
  await page.getByLabel("New password", { exact: true }).fill("short");
  await page.getByLabel("Confirm new password").fill("short");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByText(/at least 12 characters/).first()).toBeVisible();

  await page.getByLabel("New password", { exact: true }).fill(employeePassword);
  await page.getByLabel("Confirm new password").fill(employeePassword);
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page).toHaveURL(/\/learn$/);
  await expect(page.getByRole("heading", { name: "Welcome, Omar" })).toBeVisible();
});

test("a deactivated employee cannot sign in until reactivated", async ({ browser }) => {
  const admin = await loginAs(browser, adminEmail, adminPassword);
  await admin.goto(`/org/employees?q=${encodeURIComponent("Omar")}`);
  await expect(admin.getByRole("row").filter({ hasText: employeeEmail }).getByText("Active")).toBeVisible();
  await admin.getByRole("row").filter({ hasText: employeeEmail }).getByRole("link", { name: "Manage" }).click();

  admin.once("dialog", (d) => d.accept());
  await admin.getByRole("button", { name: "Deactivate" }).click();
  await expect(admin.getByText("Employee deactivated.")).toBeVisible();

  const ctx = await browser.newContext();
  const emp = await ctx.newPage();
  await login(emp, employeeEmail, employeePassword);
  await expect(emp.getByText("Your account has been deactivated.")).toBeVisible();

  await admin.reload();
  await admin.getByRole("button", { name: "Reactivate" }).click();
  await expect(admin.getByText("Employee access restored.")).toBeVisible();

  await login(emp, employeeEmail, employeePassword);
  await expect(emp).toHaveURL(/\/learn$/);
});

test("an employee resets a forgotten password", async ({ page }) => {
  await page.goto("/forgot-password");
  await page.getByLabel("Work email").fill(employeeEmail);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText("If an account exists for this email")).toBeVisible();

  await page.goto(await emailLink(employeeEmail, "Reset your GRC Academy password"));
  await page.getByLabel("New password", { exact: true }).fill(employeeNewPassword);
  await page.getByLabel("Confirm new password").fill(employeeNewPassword);
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page).toHaveURL(/\/learn$/);

  await page.getByRole("button", { name: "Sign out" }).click();
  await login(page, employeeEmail, employeePassword);
  await expect(page.getByText("Invalid email or password.")).toBeVisible();
  await login(page, employeeEmail, employeeNewPassword);
  await expect(page).toHaveURL(/\/learn$/);
});

test("the org admin imports employees from CSV", async ({ browser }) => {
  const page = await loginAs(browser, adminEmail, adminPassword);
  await page.goto("/org/employees/import");
  const a = uniqueEmail("csv-a");
  const b = uniqueEmail("csv-b");
  const csv = [
    "full_name,email,department,role,employee_code",
    `CSV Person A,${a},Quality Assurance,employee,QA-101`,
    `"Person, B",${b},,coordinator,QA-102`,
    `Bad Row,not-an-email,,employee,`,
    `Unknown Dept,${uniqueEmail("csv-c")},Marketing,employee,`,
  ].join("\n");
  await page.getByLabel("CSV file").setInputFiles({ name: "employees.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await page.getByRole("button", { name: "Import employees" }).click();
  await expect(page.getByText("2 of 4 employee(s) imported.")).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: a }).getByText("Invited")).toBeVisible();
  await expect(page.getByText("Enter a valid email address.")).toBeVisible();
  await expect(page.getByText('Department "Marketing" does not exist.')).toBeVisible();
});

test("the audit trail records the lifecycle", async ({ browser }) => {
  const page = await loginAs(browser, SEED.superAdmin);
  await page.goto("/admin/audit-logs?group=member");
  for (const action of ["member.invited", "member.deactivated", "member.reactivated", "member.imported"]) {
    await expect(page.getByRole("cell", { name: action }).first()).toBeVisible();
  }
  await page.goto("/admin/audit-logs?group=organization");
  await expect(page.getByRole("row").filter({ hasText: "organization.activated" }).filter({ hasText: orgName }).first()).toBeVisible();
});
