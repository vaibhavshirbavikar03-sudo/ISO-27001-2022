import { expect, test, type Page } from "@playwright/test";
import { SEED, expectNotFound, loginAs } from "./helpers";
import { resetRateLimits } from "./global-setup";

test.beforeAll(() => resetRateLimits());

/**
 * Full framework lifecycle: a Super Admin creates a framework, adds and
 * publishes a version, reviews and publishes a module, publishes the
 * framework; an Org Admin then finds it in the catalog and selects it.
 */
test.describe.configure({ mode: "serial" });

const code = `E2E${Date.now().toString().slice(-8)}`;
const name = `E2E Test Framework ${code}`;
let frameworkUrl = "";

const acceptingDialogs = new WeakSet<Page>();

/** Click a row/page action, accepting its confirmation prompt if it has one. */
async function confirmClick(page: Page, label: string | RegExp) {
  if (!acceptingDialogs.has(page)) {
    page.on("dialog", (d) => void d.accept());
    acceptingDialogs.add(page);
  }
  await page.getByRole("button", { name: label, exact: typeof label === "string" }).first().click();
}

test("super admin creates a framework with a version and a reviewed module", async ({ browser }) => {
  const page = await loginAs(browser, SEED.superAdmin);
  await page.goto("/admin/frameworks/new");
  await page.getByLabel("Code").fill(code.toLowerCase());
  await page.getByLabel("Category").selectOption({ label: "Information Security" });
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Short name").fill(code);
  await page.getByLabel("Description").fill("An end-to-end test framework.");
  await page.getByRole("button", { name: "Create framework" }).click();
  await expect(page.getByText("Framework created as a draft")).toBeVisible();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  frameworkUrl = new URL(page.url()).pathname;

  // Publishing without a current version is refused by the database.
  await confirmClick(page, "Publish framework");
  await expect(page.getByText(/current version/i).first()).toBeVisible();

  await page.getByLabel("Version label").fill("1.0");
  await page.getByRole("button", { name: "Add version" }).click();
  await expect(page.getByText("Version 1.0 added as a draft.")).toBeVisible();
  await page.reload();

  const versions = page.getByRole("table", { name: "Versions" });
  await confirmClick(page, "Publish");
  await expect(versions.getByRole("button", { name: "Make current" })).toBeVisible();
  await confirmClick(page, "Make current");
  await expect(versions.getByText("Current", { exact: true })).toBeVisible();
  await expect(page.getByText("This framework has no current version")).toHaveCount(0);

  await page.getByLabel("Module title").fill("E2E module");
  await page.getByLabel("Summary").fill("Module summary.");
  await page.getByLabel(/Learning objectives/).fill("Explain the purpose\nIdentify the owner");
  await page.getByRole("button", { name: "Add module" }).click();
  await expect(page.getByText('Module "E2E module" added as a draft.')).toBeVisible();
  await page.reload();

  // Review happens in the content workspace; a module needs a lesson first.
  await page.getByRole("link", { name: "E2E module" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "E2E module" })).toBeVisible();
  await page.getByLabel("New lesson title").fill("E2E lesson");
  await page.getByRole("button", { name: "Add lesson" }).click();
  await expect(page.getByLabel("Lesson title")).toHaveValue("E2E lesson");
  await page.getByRole("link", { name: "Back to module" }).click();
  await confirmClick(page, "Submit for review");
  await expect(page.getByRole("button", { name: "Approve and publish" })).toBeVisible();
  await confirmClick(page, "Approve and publish");
  await expect(page.getByRole("button", { name: "Archive module" })).toBeVisible();

  await page.goto(frameworkUrl);
  await expect(page.locator("li").filter({ hasText: "E2E module" }).getByText("Published")).toBeVisible();
  await confirmClick(page, "Publish framework");
  await expect(page.getByRole("button", { name: "Archive framework" })).toBeVisible();
});

test("draft frameworks are hidden from organizations; published ones can be selected", async ({ browser }) => {
  const page = await loginAs(browser, SEED.contosoAdmin);
  await page.goto("/org/frameworks");
  await expect(page.getByRole("link", { name })).toBeVisible();
  await expect(page.getByText("Contoso acceptable use policy")).toHaveCount(0);

  const item = page.getByRole("listitem").filter({ has: page.getByRole("link", { name }) });
  await item.getByRole("button", { name: "Select" }).click();
  await expect(item.getByRole("button", { name: "Remove" })).toBeVisible();
  await expect(item.getByText("Selected", { exact: true })).toBeVisible();

  await page.getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  // The previous route stays mounted (hidden), so match visible elements only.
  await expect(page.getByText("E2E module").filter({ visible: true })).toBeVisible();
  await expect(page.getByText("Identify the owner").filter({ visible: true })).toBeVisible();
  await expect(page.getByText("Selected", { exact: true }).filter({ visible: true })).toBeVisible();

  // Northwind does not see Contoso's selection.
  const northwind = await loginAs(browser, SEED.northwindAdmin);
  await northwind.goto("/org/frameworks");
  const nwItem = northwind.getByRole("listitem").filter({ has: northwind.getByRole("link", { name }) });
  await expect(nwItem.getByRole("button", { name: "Select" })).toBeVisible();
});

test("archived frameworks disappear from the organization catalog", async ({ browser }) => {
  const admin = await loginAs(browser, SEED.superAdmin);
  await admin.goto(frameworkUrl);
  await confirmClick(admin, "Archive framework");
  await expect(admin.getByRole("button", { name: "Publish framework" })).toBeVisible();

  const page = await loginAs(browser, SEED.contosoAdmin);
  await page.goto("/org/frameworks");
  await expect(page.getByRole("link", { name })).toHaveCount(0);
  await page.goto(frameworkUrl.replace("/admin/", "/org/"));
  await expectNotFound(page);
});

test("only super admins can open the library editor; only org admins the catalog", async ({ browser }) => {
  const orgAdmin = await loginAs(browser, SEED.northwindAdmin);
  await orgAdmin.goto("/admin/frameworks");
  await expect(orgAdmin).toHaveURL(/\/org$/);
  const employee = await loginAs(browser, SEED.northwindEmployee);
  await employee.goto("/org/frameworks");
  await expect(employee).not.toHaveURL(/\/org\/frameworks/);
});
