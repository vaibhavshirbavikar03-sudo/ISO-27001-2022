import { expect, test } from "@playwright/test";
import { sqlValue } from "./assessment-helpers";
import { loginAs, SEED } from "./helpers";

/**
 * Content that learners are still working through cannot be archived or
 * unpublished (database guard, migration 20261221000012): learners would
 * otherwise be unable to finish their training.
 */
const MODULE = "d1000000-0000-4000-a000-000000000001"; // in the sample assignment, learners not finished

test("an assigned module with unfinished learners cannot be archived, and the reason is shown", async ({ browser }) => {
  const page = await loginAs(browser, SEED.superAdmin);
  await page.goto(`/admin/content/${MODULE}`);
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Archive module" }).click();
  await expect(page.getByText(/is used by 1 active training assignment\(s\) that employees have not finished/)).toBeVisible();
  expect(sqlValue(`select status from public.training_modules where id = '${MODULE}'`)).toBe("published");
  await page.context().close();
});
