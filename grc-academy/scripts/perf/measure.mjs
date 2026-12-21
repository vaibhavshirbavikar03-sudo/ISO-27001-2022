// Page and export timings for the performance organization (LOCAL ONLY).
// Prerequisites: scripts/perf/seed.sql loaded, a production build running
// (npm run build && npm run start), and `truncate private.rate_limits` if the
// login limit was reached. Usage: BASE_URL=http://localhost:3000 node scripts/perf/measure.mjs
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const PASSWORD = "SamplePass123"; // sample-only account created by seed.sql

const plans = [
  {
    email: "perf-admin@perf.example.test",
    pages: ["/org", "/org/employees", "/org/assignments", "/org/assignments/e5000000-0000-4000-a000-000000000001", "/org/assignments/new", "/org/reports", "/org/certificates", "/org/results"],
    exports: ["/api/reports/export?format=xlsx", "/api/reports/export?format=pdf", "/api/reports/export?format=xlsx&status=overdue", "/api/certificates/export?format=xlsx", "/api/results/export?format=xlsx"],
  },
  { email: "perf-coordinator@perf.example.test", pages: ["/coordinator", "/coordinator/reports"], exports: ["/api/reports/export?format=xlsx"] },
];

const browser = await chromium.launch();
const rows = [];
for (const plan of plans) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Email").fill(plan.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 });
  const who = plan.email.split("@")[0];
  for (const path of plan.pages) {
    const runs = [];
    for (let i = 0; i < 3; i++) {
      const t = performance.now();
      const res = await page.goto(BASE + path, { waitUntil: "load" });
      await page.locator("main").waitFor();
      runs.push(Math.round(performance.now() - t));
      if (res && !res.ok()) runs.push(`HTTP ${res.status()}`);
    }
    rows.push({ who, path, result: runs.join(" / ") + " ms" });
  }
  for (const path of plan.exports) {
    const t = performance.now();
    const res = await context.request.get(BASE + path, { timeout: 180000 });
    const size = (await res.body()).length;
    rows.push({ who, path, result: `${Math.round(performance.now() - t)} ms, HTTP ${res.status()}, ${Math.round(size / 1024)} KB` });
  }
  await context.close();
}
await browser.close();
console.table(rows);
