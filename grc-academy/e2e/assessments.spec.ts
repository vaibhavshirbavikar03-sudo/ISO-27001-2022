import { expect, test } from "@playwright/test";
import { rest, tokenFor } from "./api-client";
import { answerAll, sql, submitAttempt } from "./assessment-helpers";
import { expectNotFound, loginAs, SEED } from "./helpers";
import { resetRateLimits } from "./global-setup";

/**
 * Assessment engine end to end: the question bank review flow, and a learner
 * failing, retaking and passing. Priya gets a dedicated practice assignment
 * (module 1 only: three sample questions, two attempts) with its lesson
 * already completed, so this file does not depend on the learning flow.
 */
test.describe.configure({ mode: "serial" });

const PRACTICE = "d5000000-0000-4000-a000-0000000000e2";
const TITLE = "(E2E) Assessment practice";
const ORG = "a0000000-0000-4000-a000-000000000000";
const PRIYA_MEMBER = "a0000000-0000-4000-a000-0000000000a3";
const DRAFT_MODULE = "d1000000-0000-4000-a000-000000000003";
let attemptPath = "";

test.beforeAll(() => {
  resetRateLimits();
  sql(`delete from public.training_assignments where id = '${PRACTICE}'`);
  sql(
    `insert into public.training_assignments (id, organization_id, title, description, framework_id, target_type, assigned_on, due_on, pass_percentage, max_attempts, time_limit_minutes, certificate_enabled, created_by)
     values ('${PRACTICE}', '${ORG}', '${TITLE}', 'Test data.', null, 'individuals', current_date, current_date + 7, 100, 2, 30, false, '0000000a-0000-4000-a000-000000000001');
     insert into public.assignment_modules (assignment_id, organization_id, module_id, sort_order) values ('${PRACTICE}', '${ORG}', 'd1000000-0000-4000-a000-000000000001', 10);
     insert into public.assignment_targets (assignment_id, organization_id, member_id) values ('${PRACTICE}', '${ORG}', '${PRIYA_MEMBER}');
     select private.sync_assignment_members('${PRACTICE}');
     insert into public.lesson_progress (organization_id, member_id, user_id, module_id, lesson_id, seconds_spent, completed_at)
     values ('${ORG}', '${PRIYA_MEMBER}', '0000000a-0000-4000-a000-000000000003', 'd1000000-0000-4000-a000-000000000001', 'd3000000-0000-4000-a000-000000000001', 60, now())
     on conflict (member_id, lesson_id) do update set completed_at = now(), seconds_spent = 60;
     select private.refresh_learner_assignments('${PRIYA_MEMBER}');`,
  );
});

test("a content admin writes, approves and retires questions with an AI attestation", async ({ browser }) => {
  const page = await loginAs(browser, SEED.superAdmin);
  await page.goto(`/admin/content/${DRAFT_MODULE}`);
  await page.getByRole("link", { name: "Questions" }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/content/${DRAFT_MODULE}/questions`));

  await page.getByLabel("Question type").selectOption("true_false");
  await page.getByLabel("Question", { exact: true }).fill("(E2E) Phishing emails can imitate trusted senders.");
  await page.getByLabel("Explanation (optional)").fill("Attackers copy names and logos.");
  await page.getByLabel("Drafted with AI assistance").check();
  await page.getByRole("button", { name: "Add draft question" }).click();
  await expect(page).toHaveURL(/saved=created/);

  const card = page.locator("li", { hasText: "(E2E) Phishing emails can imitate trusted senders." }).first();
  await expect(card.getByText("Draft", { exact: true })).toBeVisible();
  await expect(card.getByText("AI-assisted", { exact: true })).toBeVisible();
  // AI-assisted content needs an explicit human review attestation.
  await card.getByRole("button", { name: "Approve" }).click();
  await expect(card.getByText(/Confirm that you have reviewed this AI-assisted question/)).toBeVisible();
  await card.getByLabel(/I reviewed this AI-assisted question/).check();
  await card.getByRole("button", { name: "Approve" }).click();
  await expect(card.getByText("Approved", { exact: true })).toBeVisible();

  page.once("dialog", (d) => void d.accept());
  await card.getByRole("button", { name: "Retire" }).click();
  await expect(card.getByText("Retired", { exact: true })).toBeVisible();
  await page.context().close();
});

test("an employee fails, sees no answer key, retakes and passes", async ({ browser }) => {
  test.setTimeout(60_000);
  const page = await loginAs(browser, SEED.northwindEmployee);
  await page.goto(`/learn/training/${PRACTICE}`);
  await expect(page.getByRole("heading", { name: "Final assessment" })).toBeVisible();
  await expect(page.getByText("0 of 2", { exact: true })).toBeVisible();
  await expect(page.getByText("30 min", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Take assessment" }).click();
  await page.waitForURL(/\/learn\/attempts\/[0-9a-f-]+$/);
  attemptPath = new URL(page.url()).pathname;
  await expect(page.getByRole("timer")).toBeVisible();

  // Nothing in the page — markup or data — reveals the answers before submission.
  const html = await page.content();
  expect(html).not.toContain("is_correct");
  expect(html).not.toContain("Legitimate support staff never need your password");

  await answerAll(page, false);
  // A reload keeps the saved answers.
  await page.reload();
  await expect(page.getByText(/3\/3/)).toBeVisible();
  await submitAttempt(page);
  await expect(page.getByText("Not passed")).toBeVisible();
  await expect(page.getByText("You have 1 attempt left.", { exact: false })).toBeVisible();
  await expect(page.getByText("Incorrect", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Legitimate support staff never need your password")).toHaveCount(0);

  await page.getByRole("button", { name: "Retake assessment" }).click();
  await page.waitForURL(/\/learn\/attempts\/[0-9a-f-]+$/);
  expect(new URL(page.url()).pathname).not.toBe(attemptPath);
  await answerAll(page, true);
  await submitAttempt(page);
  await expect(page.getByText("Passed", { exact: true })).toBeVisible();
  await expect(page.getByText("Legitimate support staff never need your password. Report the call.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Retake assessment" })).toHaveCount(0);

  await page.goto(`/learn/training/${PRACTICE}`);
  await expect(page.getByText(/You completed this training on/)).toBeVisible();
  await page.goto("/learn/assessments");
  const row = page.getByRole("row", { name: new RegExp(TITLE.replace(/[()]/g, "\\$&")) }).first();
  await expect(row.getByText("Passed")).toBeVisible();
  await expect(page.getByRole("table", { name: "Attempt history" }).getByText("Fail")).toBeVisible();
  await page.goto("/learn/notifications");
  await expect(page.getByText(/Assessment passed/).first()).toBeVisible();
  await page.context().close();
});

test("the org admin sees results; other tenants cannot open the attempt", async ({ browser }) => {
  const admin = await loginAs(browser, SEED.northwindAdmin);
  await admin.goto(`/org/results?assignment=${PRACTICE}`);
  const table = admin.getByRole("table", { name: "Assessment attempts" });
  await expect(table.getByRole("row", { name: /Priya Nair/ })).toHaveCount(2);
  await admin.goto(`/org/results?assignment=${PRACTICE}&outcome=passed`);
  await expect(table.getByRole("row", { name: /Priya Nair/ })).toHaveCount(1);
  await admin.goto(`/org/assignments/${PRACTICE}`);
  await expect(admin.getByRole("row", { name: /Priya Nair/ }).getByText("100%")).toBeVisible();
  // An admin cannot open an employee's attempt in the learner area.
  await admin.goto(attemptPath);
  await expectNotFound(admin);
  await admin.context().close();

  const other = await loginAs(browser, SEED.contosoAdmin);
  await other.goto(attemptPath);
  await expectNotFound(other);
  await other.goto(`${attemptPath}/result`);
  await expectNotFound(other);
  await other.goto("/org/results");
  await expect(other.getByText(TITLE)).toHaveCount(0);
  await other.context().close();
});

test("through the API, attempts are confined to the learner, their managers and their organization", async () => {
  const priya = await tokenFor(SEED.northwindEmployee);
  const own = (await (await rest(priya, `assessment_attempts?assignment_id=eq.${PRACTICE}&select=id,passed`)).json()) as { passed: boolean }[];
  expect(own).toHaveLength(2);
  // A finished attempt's answers cannot be changed, and a new attempt cannot start after passing.
  const restart = await rest(priya, "rpc/start_assessment", { method: "POST", body: JSON.stringify({ p_assignment: PRACTICE }) });
  expect(restart.ok).toBe(false);

  const rahul = await tokenFor("employee2@northwind.example.test");
  expect(await (await rest(rahul, `assessment_attempts?assignment_id=eq.${PRACTICE}&select=id`)).json()).toEqual([]);
  const result = await rest(rahul, "rpc/get_attempt_result", { method: "POST", body: JSON.stringify({ p_attempt: attemptPath.split("/").pop() }) });
  expect(result.ok).toBe(false);

  const contoso = await tokenFor(SEED.contosoAdmin);
  expect(await (await rest(contoso, `assessment_attempts?assignment_id=eq.${PRACTICE}&select=id`)).json()).toEqual([]);
  expect(await (await rest(contoso, `assessment_results?assignment_id=eq.${PRACTICE}&select=user_id`)).json()).toEqual([]);
});
