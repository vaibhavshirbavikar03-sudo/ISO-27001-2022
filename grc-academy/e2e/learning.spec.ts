import { expect, test } from "@playwright/test";
import { answerAll, sql, submitAttempt } from "./assessment-helpers";
import { SEED, expectNotFound, loginAs } from "./helpers";
import { resetRateLimits } from "./global-setup";

/**
 * Learner portal end to end, as Rahul (Northwind, IT): take the sample
 * assignment's two modules lesson by lesson, then pass its final assessment. The server-measured minimum time
 * is shortened for this run (5 s and 0 s) and restored afterwards.
 */
test.describe.configure({ mode: "serial" });

const SAMPLE = "d5000000-0000-4000-a000-000000000001";
const MOD1 = "d1000000-0000-4000-a000-000000000001";
const MOD2 = "d1000000-0000-4000-a000-000000000002";
const LESSON1 = "d3000000-0000-4000-a000-000000000001";
const LESSON2 = "d3000000-0000-4000-a000-000000000002";
const RAHUL = "employee2@northwind.example.test";

test.beforeAll(() => {
  resetRateLimits();
  // replica mode: published lessons are otherwise frozen by a trigger.
  sql(`update public.training_lessons set min_seconds = case id when '${LESSON1}' then 5 else 0 end where id in ('${LESSON1}', '${LESSON2}')`, true);
});
test.afterAll(() => {
  sql(`update public.training_lessons set min_seconds = 30 where id in ('${LESSON1}', '${LESSON2}')`, true);
});

test("an employee completes assigned training lesson by lesson and passes the assessment", async ({ browser }) => {
  test.setTimeout(90_000);
  const page = await loginAs(browser, RAHUL);
  await expect(page.getByText("Up next: (Sample) Why information security matters")).toBeVisible();
  await page.getByRole("link", { name: "Continue learning" }).click();

  await expect(page).toHaveURL(new RegExp(`/learn/modules/${MOD1}/lessons/${LESSON1}`));
  await expect(page.getByRole("heading", { name: "(Sample) What information security means" })).toBeVisible();
  const complete = page.getByRole("button", { name: "Complete lesson" });
  await expect(complete).toBeDisabled();
  await expect(page.getByText(/Keep reading: \d+s remaining/)).toBeVisible();
  // Enabled only after the server-checked minimum time (5 s here).
  await expect(complete).toBeEnabled({ timeout: 20_000 });
  await complete.click();
  await expect(page).toHaveURL(new RegExp(`/learn/modules/${MOD1}\\?done=1`));
  await expect(page.getByText("Module complete. Well done.")).toBeVisible();

  await page.goto(`/learn/training/${SAMPLE}`);
  await expect(page.getByText("In Progress").first()).toBeVisible();
  await page.getByRole("link", { name: "Start" }).click();
  await expect(page).toHaveURL(new RegExp(`/learn/modules/${MOD2}/lessons/${LESSON2}`));
  await page.getByRole("button", { name: "Complete lesson" }).click();
  await expect(page.getByText("Module complete. Well done.")).toBeVisible();

  // Lessons done: the final assessment (six sample questions) is now the last step.
  await page.goto(`/learn/training/${SAMPLE}`);
  await expect(page.getByText(/You completed this training on/)).toHaveCount(0);
  await page.getByRole("button", { name: "Take assessment" }).click();
  await page.waitForURL(/\/learn\/attempts\/[0-9a-f-]+$/);
  await expect(page.getByRole("group")).toHaveCount(6);
  await answerAll(page, true);
  await submitAttempt(page);
  await expect(page.getByText("Passed", { exact: true })).toBeVisible();

  await page.goto(`/learn/training/${SAMPLE}`);
  await expect(page.getByText(/You completed this training on/)).toBeVisible();
  await page.goto("/learn/history");
  await expect(page.getByRole("row", { name: /Information security awareness/ }).getByText("Completed")).toBeVisible();
  await expect(page.getByText("(Sample) Sharing files safely")).toBeVisible();

  // Passing completed the training, which issued a certificate with the score.
  await page.goto("/learn/certificates");
  const cert = page.getByRole("listitem").filter({ hasText: "(Sample) Information security awareness" });
  await expect(cert.getByText(/^GRC-\d{4}-[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$/)).toBeVisible();
  await expect(cert.getByText("100%")).toBeVisible();
  await page.context().close();
});

test("completion is visible to the org admin", async ({ browser }) => {
  const page = await loginAs(browser, SEED.northwindAdmin);
  await page.goto(`/org/assignments/${SAMPLE}`);
  const row = page.getByRole("row", { name: /Rahul Iyer/ });
  await expect(row.getByText("Completed")).toBeVisible();
  await expect(row.getByText("100%")).toBeVisible();
  await page.context().close();
});

test("unassigned and other organizations' modules cannot be opened", async ({ browser }) => {
  const page = await loginAs(browser, SEED.northwindEmployee);
  await page.goto("/learn/modules/d1000000-0000-4000-a000-000000000003"); // draft, not assigned
  await expectNotFound(page);
  await page.goto("/learn/modules/d2000000-0000-4000-a000-000000000001/lessons/d3000000-0000-4000-a000-000000000004"); // Contoso
  await expectNotFound(page);
  await page.context().close();
});

test("coordinators and admins take their own training in the learner area", async ({ browser }) => {
  const page = await loginAs(browser, SEED.northwindCoordinator);
  await page.getByRole("link", { name: "My Training" }).first().click();
  await expect(page).toHaveURL(/\/learn\/training$/);
  await expect(page.getByRole("link", { name: "(Sample) Information security awareness" })).toBeVisible();
  await page.getByRole("link", { name: "Back to Department Coordinator area" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/coordinator$/);
  await page.context().close();
});
