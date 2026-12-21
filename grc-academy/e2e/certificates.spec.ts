import { expect, test } from "@playwright/test";
import { rest, tokenFor } from "./api-client";
import { sql, sqlValue } from "./assessment-helpers";
import { loginAs, SEED } from "./helpers";
import { resetRateLimits } from "./global-setup";

/**
 * Certificates, verification and reports end to end. A dedicated assignment
 * (certificates enabled, ISO/IEC 27001) is given to Priya (Clinical
 * Operations) and Rahul (IT) and marked completed in the database, which
 * fires the same trigger as a real completion. The full learner path to a
 * certificate is covered in learning.spec.ts.
 */
test.describe.configure({ mode: "serial" });

const ASSIGNMENT = "d5000000-0000-4000-a000-0000000000e8";
const TITLE = "(E2E) Certificate training";
const ORG = "a0000000-0000-4000-a000-000000000000";
const ISO27001 = "f1000000-0000-4000-8000-000000000001";
const PRIYA_MEMBER = "a0000000-0000-4000-a000-0000000000a3";
const RAHUL_MEMBER = "a0000000-0000-4000-a000-0000000000a4";
const IT_DEPARTMENT = "a0000000-0000-4000-a000-0000000000d2";
const RAHUL = "employee2@northwind.example.test";
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

let rahulCert = { id: "", no: "" };
let priyaCert = { id: "", no: "" };

function certFor(member: string) {
  const [id, no] = sqlValue(`select id || ',' || certificate_no from public.certificates where assignment_id = '${ASSIGNMENT}' and member_id = '${member}'`).split(",");
  return { id, no };
}

test.beforeAll(() => {
  resetRateLimits();
  sql(`delete from public.training_assignments where id = '${ASSIGNMENT}'`);
  sql(`delete from public.notifications where title like '%${TITLE}%'`);
  sql(
    `insert into public.training_assignments (id, organization_id, title, description, framework_id, target_type, assigned_on, due_on, pass_percentage, max_attempts, certificate_enabled, created_by)
     values ('${ASSIGNMENT}', '${ORG}', '${TITLE}', 'Test data.', '${ISO27001}', 'individuals', current_date, current_date + 14, 70, 3, true, '0000000a-0000-4000-a000-000000000001');
     insert into public.assignment_modules (assignment_id, organization_id, module_id, sort_order) values ('${ASSIGNMENT}', '${ORG}', 'd1000000-0000-4000-a000-000000000001', 10);
     insert into public.assignment_targets (assignment_id, organization_id, member_id) values ('${ASSIGNMENT}', '${ORG}', '${PRIYA_MEMBER}'), ('${ASSIGNMENT}', '${ORG}', '${RAHUL_MEMBER}');
     select private.sync_assignment_members('${ASSIGNMENT}');
     update public.user_assignments set status = 'completed', started_at = now(), completed_at = now() where assignment_id = '${ASSIGNMENT}';`,
  );
  rahulCert = certFor(RAHUL_MEMBER);
  priyaCert = certFor(PRIYA_MEMBER);
  expect(rahulCert.no).toMatch(/^GRC-\d{4}-[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$/);
  expect(priyaCert.no).not.toBe(rahulCert.no);
});

test("the employee is notified, sees the certificate and downloads the PDF", async ({ browser }) => {
  const page = await loginAs(browser, RAHUL);
  await page.goto("/learn/notifications");
  await expect(page.getByText(`Certificate issued: ${TITLE}`)).toBeVisible();

  await page.goto("/learn/certificates");
  const card = page.getByRole("listitem").filter({ hasText: TITLE });
  await expect(card.getByText(rahulCert.no)).toBeVisible();
  await expect(card.getByText("Valid", { exact: true })).toBeVisible();
  await expect(card.getByText("ISO/IEC 27001 Information Security Management Systems")).toBeVisible();

  const href = await card.getByRole("link", { name: "Download PDF" }).getAttribute("href");
  const res = await page.request.get(href!);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("application/pdf");
  expect(res.headers()["content-disposition"]).toContain(`certificate-${rahulCert.no}.pdf`);
  expect(res.headers()["cache-control"]).toContain("no-store");
  expect((await res.body()).subarray(0, 5).toString()).toBe("%PDF-");

  // Another employee's certificate is not downloadable, even in the same organization.
  expect((await page.request.get(`/api/certificates/${priyaCert.id}`)).status()).toBe(404);

  await card.getByRole("link", { name: "Verification page" }).click();
  await expect(page).toHaveURL(new RegExp(`/verify\\?ref=${rahulCert.no}`));
  await expect(page.getByText("Valid certificate")).toBeVisible();
  await page.context().close();
});

test("anyone can verify a certificate ID without signing in", async ({ page }) => {
  await page.goto("/verify");
  // Lower case and spaces are accepted.
  await page.getByLabel("Certificate ID").fill(` ${rahulCert.no.toLowerCase().replace(/-/g, " ")} `);
  await page.getByRole("button", { name: "Verify" }).click();
  const result = page.getByRole("region", { name: "Verification result" });
  await expect(result.getByText("Valid certificate")).toBeVisible();
  await expect(result.getByText("Rahul Iyer")).toBeVisible();
  await expect(result.getByText("Northwind Health (Sample)")).toBeVisible();
  await expect(result.getByText(TITLE)).toBeVisible();
  // Only what is needed to confirm authenticity: no email or score.
  await expect(result.getByText(/@northwind/)).toHaveCount(0);

  await page.goto("/verify?ref=hello");
  await expect(page.getByText("Check the certificate ID")).toBeVisible();
  await page.goto("/verify?ref=GRC-2026-AAAAA-AAAAA");
  await expect(page.getByText("No certificate found")).toBeVisible();
});

test("the org admin filters the register and revokes a certificate with a reason", async ({ browser }) => {
  const page = await loginAs(browser, SEED.northwindAdmin);
  await page.goto("/org/certificates");
  await page.getByLabel("Search").fill("Priya");
  await page.getByRole("button", { name: "Filter" }).click();
  await expect(page).toHaveURL(/q=Priya/);
  const table = page.getByRole("table", { name: "Certificate register" });
  await expect(table.getByText(priyaCert.no)).toBeVisible();
  await expect(table.getByText("Rahul Iyer")).toHaveCount(0);

  const row = table.getByRole("row").filter({ hasText: priyaCert.no });
  await row.getByText("Revoke", { exact: true }).click();
  page.on("dialog", (d) => void d.accept());
  await row.getByLabel("Reason").fill("no");
  await row.getByRole("button", { name: "Revoke certificate" }).click();
  await expect(row.getByText("Give a reason of 5 to 500 characters.").first()).toBeVisible();
  await row.getByLabel("Reason").fill("Completion recorded in error.");
  await row.getByRole("button", { name: "Revoke certificate" }).click();
  await expect(row.getByText("Revoked", { exact: true })).toBeVisible();

  await page.goto("/org/certificates?status=revoked");
  await expect(page.getByRole("table", { name: "Certificate register" }).getByText(priyaCert.no)).toBeVisible();
  await page.goto("/org/certificates?status=valid");
  await expect(page.getByText(priyaCert.no)).toHaveCount(0);
  await expect(page.getByText(rahulCert.no)).toBeVisible();

  const xlsx = await page.request.get("/api/certificates/export?format=xlsx&status=revoked");
  expect(xlsx.headers()["content-type"]).toBe(XLSX);
  expect(xlsx.headers()["content-disposition"]).toMatch(/certificate-register-northwind-health-sample-\d{4}-\d{2}-\d{2}\.xlsx/);
  const pdf = await page.request.get("/api/certificates/export?format=pdf");
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect(sqlValue(`select count(*) from public.audit_logs where action = 'certificate.revoked' and entity_id = '${priyaCert.id}'`)).toBe("1");
  await page.context().close();

  // Verification and the holder's own page show the revocation.
  const anon = await browser.newPage();
  await anon.goto(`/verify?ref=${priyaCert.no}`);
  await expect(anon.getByText("Revoked certificate")).toBeVisible();
  await anon.close();
  const priya = await loginAs(browser, SEED.northwindEmployee);
  await priya.goto("/learn/certificates");
  const card = priya.getByRole("listitem").filter({ hasText: TITLE });
  await expect(card.getByText("Revoked", { exact: true })).toBeVisible();
  await priya.context().close();
});

test("reports filter by department and export the same scope", async ({ browser }) => {
  const page = await loginAs(browser, SEED.northwindAdmin);
  await page.goto("/org/reports");
  await expect(page.getByRole("table", { name: "Department-wise report" })).toBeVisible();
  await expect(page.getByRole("table", { name: "Framework-wise report" })).toBeVisible();
  await page.getByRole("combobox", { name: "Department" }).selectOption(IT_DEPARTMENT);
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page).toHaveURL(new RegExp(`department=${IT_DEPARTMENT}`));
  await expect(page.getByText(/Department: Information Technology/)).toBeVisible();
  const employees = page.getByRole("table", { name: "Employee-wise report" });
  await expect(employees.getByText("Rahul Iyer")).toBeVisible();
  await expect(employees.getByText("Priya Nair")).toHaveCount(0);

  const excel = page.getByRole("link", { name: "Export Excel" });
  expect(await excel.getAttribute("href")).toContain(`department=${IT_DEPARTMENT}`);
  const xlsx = await page.request.get((await excel.getAttribute("href"))!);
  expect(xlsx.status()).toBe(200);
  expect(xlsx.headers()["content-type"]).toBe(XLSX);
  expect((await xlsx.body()).subarray(0, 2).toString()).toBe("PK");
  const pdf = await page.request.get((await page.getByRole("link", { name: "Export PDF" }).getAttribute("href"))!);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect((await page.request.get("/api/reports/export?format=csv")).status()).toBe(400);

  // Pending and overdue reports are the status-filtered report.
  await page.goto("/org/reports");
  await page.getByRole("combobox", { name: "Status" }).selectOption("pending");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page).toHaveURL(/status=pending/);
  await expect(page.getByText(/Status: Pending/)).toBeVisible();
  const pendingPdf = await page.request.get((await page.getByRole("link", { name: "Export PDF" }).getAttribute("href"))!);
  expect(pendingPdf.headers()["content-disposition"]).toContain("pending-training-report-");

  // Assessment results export.
  await page.goto("/org/results?outcome=passed");
  const results = await page.request.get((await page.getByRole("link", { name: "Export Excel" }).getAttribute("href"))!);
  expect(results.status()).toBe(200);
  expect(results.headers()["content-type"]).toBe(XLSX);
  expect(results.headers()["content-disposition"]).toContain("assessment-results-");
  await page.context().close();
});

test("coordinators see only their departments; employees cannot open reports", async ({ browser }) => {
  const page = await loginAs(browser, SEED.northwindCoordinator);
  await page.goto("/coordinator/reports");
  const employees = page.getByRole("table", { name: "Employee-wise report" });
  await expect(employees.getByText("Priya Nair")).toBeVisible();
  await expect(employees.getByText("Rahul Iyer")).toHaveCount(0);
  const xlsx = await page.request.get("/api/reports/export?format=xlsx");
  expect(xlsx.headers()["content-type"]).toBe(XLSX);
  // The register and its export are for org admins only.
  expect((await page.request.get("/api/certificates/export?format=xlsx", { maxRedirects: 0 })).status()).toBe(307);
  expect((await page.request.get("/api/results/export?format=xlsx", { maxRedirects: 0 })).status()).toBe(307);
  await page.goto("/org/certificates");
  await expect(page).not.toHaveURL(/\/org\/certificates/);
  await page.context().close();

  const emp = await loginAs(browser, RAHUL);
  expect((await emp.request.get("/api/reports/export?format=pdf", { maxRedirects: 0 })).status()).toBe(307);
  await emp.goto("/org/reports");
  await expect(emp).not.toHaveURL(/\/org\/reports/);
  await emp.context().close();
});

test("other organizations cannot see or download the certificates", async ({ browser }) => {
  const page = await loginAs(browser, SEED.contosoAdmin);
  expect((await page.request.get(`/api/certificates/${rahulCert.id}`)).status()).toBe(404);
  await page.goto(`/org/certificates?q=${rahulCert.no}`);
  await expect(page.getByText("No certificates match these filters")).toBeVisible();
  await page.goto("/org/reports");
  await expect(page.getByText("Rahul Iyer")).toHaveCount(0);
  await page.context().close();
});

test("through the API, certificates cannot be listed anonymously, forged or revoked by employees", async () => {
  const anon = await rest(null, "certificates?select=certificate_no");
  expect(anon.ok ? await anon.json() : []).toEqual([]);
  const anonReport = await rest(null, "report_training_rows?select=employee_email");
  expect(anonReport.ok ? await anonReport.json() : []).toEqual([]);

  const rahul = await tokenFor(RAHUL);
  const own = (await (await rest(rahul, `certificates?select=certificate_no&assignment_id=eq.${ASSIGNMENT}`)).json()) as { certificate_no: string }[];
  expect(own.map((c) => c.certificate_no)).toEqual([rahulCert.no]);

  const revoke = await rest(rahul, "rpc/revoke_certificate", { method: "POST", body: JSON.stringify({ p_certificate: rahulCert.id, p_reason: "Trying to revoke" }) });
  expect(revoke.ok).toBe(false);
  const edit = await rest(rahul, `certificates?id=eq.${rahulCert.id}`, { method: "PATCH", body: JSON.stringify({ score_percent: 100 }) });
  expect(edit.ok).toBe(false);
  const forge = await rest(rahul, "certificates", { method: "POST", body: JSON.stringify({ certificate_no: "GRC-2026-AAAAA-AAAAA" }) });
  expect(forge.ok).toBe(false);

  const contoso = await tokenFor(SEED.contosoAdmin);
  const cross = await rest(contoso, "rpc/revoke_certificate", { method: "POST", body: JSON.stringify({ p_certificate: rahulCert.id, p_reason: "Cross-tenant attempt" }) });
  expect(cross.ok).toBe(false);
  expect(sqlValue(`select status from public.certificates where id = '${rahulCert.id}'`)).toBe("valid");
});
