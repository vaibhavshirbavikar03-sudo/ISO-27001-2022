import { expect, type Browser, type Page } from "@playwright/test";

export const SAMPLE_PASSWORD = "SamplePass123";
export const SEED = {
  superAdmin: "superadmin@example.test",
  northwindAdmin: "admin@northwind.example.test",
  northwindCoordinator: "coordinator@northwind.example.test",
  northwindEmployee: "employee@northwind.example.test",
  contosoAdmin: "admin@contoso.example.test",
  fabrikamAdmin: "admin@fabrikam.example.test",
  contosoEmployeeMemberId: "b0000000-0000-4000-a000-0000000000a3",
  contosoDepartmentId: "b0000000-0000-4000-a000-0000000000d1",
};

const MAILPIT = "http://127.0.0.1:54324";

export function uniqueEmail(prefix: string) {
  return `${prefix}.${Date.now()}.${Math.floor(Math.random() * 1e6)}@example.test`;
}

export async function login(page: Page, email: string, password = SAMPLE_PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

export async function loginAs(browser: Browser, email: string, password = SAMPLE_PASSWORD) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await login(page, email, password);
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  return page;
}

/** Poll Mailpit for the newest email to `to` with a subject containing `subject`; return its /auth/confirm link. */
export async function emailLink(to: string, subject: string): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}" subject:"${subject}"`)}`);
    const body = (await res.json()) as { messages: { ID: string }[] };
    if (body.messages?.length) {
      const msg = (await (await fetch(`${MAILPIT}/api/v1/message/${body.messages[0].ID}`)).json()) as { HTML: string };
      const href = msg.HTML.match(/href="([^"]*\/auth\/confirm[^"]*)"/)?.[1];
      if (href) return href.replace(/&amp;/g, "&");
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No "${subject}" email for ${to}`);
}

export async function expectNotFound(page: Page) {
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
}
