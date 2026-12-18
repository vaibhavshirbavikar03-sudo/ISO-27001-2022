import { expect, test, type Page } from "@playwright/test";
import { resetRateLimits } from "./global-setup";
import { SEED, expectNotFound, loginAs } from "./helpers";

test.beforeAll(() => resetRateLimits());

/**
 * Organization-specific content: an Org Admin authors a policy with a lesson
 * and a PDF, takes it through review, and the file stays private to the
 * organization.
 */
test.describe.configure({ mode: "serial" });

const title = `E2E policy ${Date.now().toString().slice(-8)}`;
let moduleUrl = "";
let assetPath = "";

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count 0/Kids[]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n");
const FAKE_PDF = Buffer.from("<html><script>alert(1)</script></html>");

function acceptDialogs(page: Page) {
  page.on("dialog", (d) => void d.accept());
}

test("org admin authors a policy module with a lesson and a verified file", async ({ browser }) => {
  const page = await loginAs(browser, SEED.northwindAdmin);
  acceptDialogs(page);
  await page.goto("/org/content");
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Type").selectOption({ label: "Policy document" });
  await page.getByLabel("Summary").fill("How we use company systems.");
  await page.getByLabel(/Includes AI-assisted content/).check();
  await page.getByRole("button", { name: "Create module" }).click();
  await expect(page.getByText("Module created as a draft")).toBeVisible();
  moduleUrl = new URL(page.url()).pathname;

  // An empty module cannot be submitted.
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByText("Add at least one lesson before submitting")).toBeVisible();

  await page.getByLabel("New lesson title").fill("Using company systems");
  await page.getByRole("button", { name: "Add lesson" }).click();
  await expect(page.getByLabel("Lesson title")).toHaveValue("Using company systems");

  // Upload a genuine PDF, then try a fake one.
  const fileInput = page.getByLabel("Upload a file");
  await fileInput.setInputFiles({ name: "acceptable-use.pdf", mimeType: "application/pdf", buffer: PDF });
  await page.getByRole("button", { name: "Upload", exact: true }).click();
  await expect(page.getByText("acceptable-use.pdf uploaded.")).toBeVisible();
  const fileLink = page.getByRole("link", { name: "acceptable-use.pdf" });
  await expect(fileLink).toBeVisible();
  assetPath = (await fileLink.getAttribute("href")) ?? "";
  expect(assetPath).toMatch(/^\/api\/assets\/[0-9a-f-]{36}$/);

  await fileInput.setInputFiles({ name: "invoice.pdf", mimeType: "application/pdf", buffer: FAKE_PDF });
  await page.getByRole("button", { name: "Upload", exact: true }).click();
  await expect(page.getByText(/contents do not match its type/)).toBeVisible();
  await expect(page.getByRole("link", { name: "invoice.pdf" })).toHaveCount(0);

  await fileInput.setInputFiles({ name: "tool.exe", mimeType: "application/octet-stream", buffer: Buffer.from("MZ") });
  await page.getByRole("button", { name: "Upload", exact: true }).click();
  await expect(page.getByText("This file type is not allowed")).toBeVisible();

  // Build the lesson from blocks.
  await page.getByLabel("Add a block").selectOption({ label: "Paragraph" });
  await page.getByRole("button", { name: "Add block" }).click();
  await page.getByRole("group", { name: "Block 1: Paragraph" }).getByLabel("Text").fill("Company systems are for business use.");
  await page.getByLabel("Add a block").selectOption({ label: "Key takeaways" });
  await page.getByRole("button", { name: "Add block" }).click();
  await page.getByRole("group", { name: "Block 2: Key takeaways" }).getByLabel("Items").fill("Use approved tools\nReport misuse");
  await page.getByLabel("Add a block").selectOption({ label: "File, image or video" });
  await page.getByRole("button", { name: "Add block" }).click();
  await page.getByRole("group", { name: "Block 3: File, image or video" }).getByLabel("Caption / description").fill("Full policy (PDF)");
  await page.getByRole("button", { name: "Save lesson" }).click();
  await expect(page.getByText("Lesson saved.")).toBeVisible();

  await page.getByRole("link", { name: "Preview" }).click();
  await expect(page.getByText("Company systems are for business use.").filter({ visible: true })).toBeVisible();
  await expect(page.getByText("Report misuse").filter({ visible: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /Full policy \(PDF\)/ }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText("Preview of unpublished content").filter({ visible: true })).toBeVisible();
});

test("review: submission locks content; AI-assisted approval needs attestation", async ({ browser }) => {
  const page = await loginAs(browser, SEED.northwindAdmin);
  acceptDialogs(page);
  await page.goto(moduleUrl);
  await page.getByLabel("Note for the reviewer (optional)").fill("Ready for review");
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByRole("button", { name: "Approve and publish" })).toBeVisible();

  // Locked while in review.
  await page.getByRole("link", { name: "Using company systems" }).click();
  await expect(page.getByText("lessons are read-only")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save lesson" })).toHaveCount(0);
  await expect(page.getByLabel("Upload a file")).toHaveCount(0);
  await page.getByRole("link", { name: "Back to module" }).click();

  await page.getByRole("button", { name: "Request changes" }).click();
  await expect(page.getByText("Explain the changes needed in a comment")).toBeVisible();

  await page.getByRole("button", { name: "Approve and publish" }).click();
  await expect(page.getByText("Confirm that the AI-assisted content was reviewed")).toBeVisible();

  await page.getByLabel(/I have reviewed this AI-assisted content/).check();
  await page.getByRole("button", { name: "Approve and publish" }).click();
  await expect(page.getByRole("button", { name: "Archive module" })).toBeVisible();
  const history = page.locator("li").filter({ hasText: "Approved and published" });
  await expect(history).toContainText("AI-assisted content attested as reviewed");
  await expect(page.getByText("Submitted for review", { exact: true })).toBeVisible();
});

test("files are private to the organization", async ({ browser }) => {
  // A Northwind employee may fetch the published file (signed redirect to private storage).
  const employee = await loginAs(browser, SEED.northwindEmployee);
  const ok = await employee.request.get(assetPath, { maxRedirects: 0 });
  expect(ok.status()).toBe(307);
  expect(ok.headers()["location"]).toContain("/storage/v1/object/sign/training-content/");
  expect(ok.headers()["cache-control"]).toContain("no-store");
  const followed = await employee.request.get(assetPath);
  expect(followed.status()).toBe(200);
  expect((await followed.body()).subarray(0, 5).toString()).toBe("%PDF-");

  // Another organization's admin cannot open the module, its preview or its file.
  const other = await loginAs(browser, SEED.contosoAdmin);
  await other.goto(moduleUrl);
  await expectNotFound(other);
  await other.goto(`${moduleUrl}/preview`);
  await expectNotFound(other);
  expect((await other.request.get(assetPath, { maxRedirects: 0 })).status()).toBe(404);

  // Signed out: nothing.
  const anon = await browser.newContext();
  expect((await anon.request.get(`http://localhost:3000${assetPath}`, { maxRedirects: 0 })).status()).toBe(404);
  await anon.close();

  // Super Admins manage platform content only; organization content is not in their workspace.
  const admin = await loginAs(browser, SEED.superAdmin);
  await admin.goto(moduleUrl.replace("/org/", "/admin/"));
  await expectNotFound(admin);
});

test("super admin reviews AI-assisted starter content before it reaches organizations", async ({ browser }) => {
  const admin = await loginAs(browser, SEED.superAdmin);
  await admin.goto("/admin/content?status=draft");
  await expect(admin.getByRole("link", { name: "Data protection essentials (GDPR)" })).toBeVisible();

  // Draft starter modules are not visible to organizations.
  const orgAdmin = await loginAs(browser, SEED.northwindAdmin);
  await orgAdmin.goto("/org/frameworks/f1000000-0000-4000-8000-000000000004");
  await expect(orgAdmin.getByText("Data protection essentials (GDPR)")).toHaveCount(0);
});

test("roles: only the right administrators reach the content workspaces", async ({ browser }) => {
  const orgAdmin = await loginAs(browser, SEED.northwindAdmin);
  await orgAdmin.goto("/admin/content");
  await expect(orgAdmin).toHaveURL(/\/org$/);
  const employee = await loginAs(browser, SEED.northwindEmployee);
  await employee.goto("/org/content");
  await expect(employee).not.toHaveURL(/\/org\/content/);
});
