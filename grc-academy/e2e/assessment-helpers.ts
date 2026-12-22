import { execSync } from "node:child_process";
import { expect, type Page } from "@playwright/test";

/** Run SQL against the LOCAL database (refuses anything else). */
export function sql(statement: string, replica = false) {
  const db = process.env.DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
  if (!/127\.0\.0\.1|localhost/.test(db)) throw new Error("E2E tests must run against a local database.");
  const prefix = replica ? "set session_replication_role = replica; " : "";
  execSync(`psql "${db}" -X -q -v ON_ERROR_STOP=1 -c "${prefix}${statement.replace(/"/g, '\\"')}"`, { stdio: "inherit" });
}

/** Seeded sample questions: a distinctive part of the prompt → the correct option(s), and one wrong option. */
const KEY: { prompt: RegExp; correct: string[]; wrong: string }[] = [
  { prompt: /available only to people authorised/, correct: ["Confidentiality"], wrong: "Availability" },
  { prompt: /Locking your screen/, correct: ["True"], wrong: "False" },
  { prompt: /What should you do\?/, correct: ["Refuse and report the call"], wrong: "Email the password instead" },
  { prompt: /safe ways to share a work file/, correct: ["The approved file-sharing tool", "A link restricted to named colleagues"], wrong: "A personal USB drive" },
  { prompt: /stranger emails asking for a customer list/, correct: ["Do not send it and report the request"], wrong: "Send only the first page" },
  { prompt: /forward confidential files to your personal email/, correct: ["False"], wrong: "True" },
];

/** Answer every question on the attempt page, correctly or not, waiting for each autosave. */
export async function answerAll(page: Page, correctly: boolean) {
  const groups = page.getByRole("group");
  const n = await groups.count();
  expect(n).toBeGreaterThan(0);
  for (let i = 0; i < n; i++) {
    const group = groups.nth(i);
    const text = (await group.locator("legend").innerText()).replace(/\s+/g, " ");
    const entry = KEY.find((k) => k.prompt.test(text));
    if (!entry) throw new Error(`Unknown question: ${text}`);
    for (const option of correctly ? entry.correct : [entry.wrong]) {
      await group.getByLabel(option, { exact: true }).check();
      await expect(group.getByText("Saving…")).toHaveCount(0);
      await expect(group.getByText("Saved", { exact: true })).toBeVisible();
    }
  }
}

/** Submit the attempt, accepting the confirmation dialog. */
export async function submitAttempt(page: Page) {
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Submit assessment" }).click();
  await page.waitForURL(/\/result$/);
}

/** Run a query against the LOCAL database and return the first column of the first row. */
export function sqlValue(query: string): string {
  const db = process.env.DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
  if (!/127\.0\.0\.1|localhost/.test(db)) throw new Error("E2E tests must run against a local database.");
  return execSync(`psql "${db}" -X -q -tA -c "${query.replace(/"/g, '\\"')}"`).toString().trim().split("\n")[0] ?? "";
}
