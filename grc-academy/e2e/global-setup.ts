import { execSync } from "node:child_process";

/** Clear rate-limit counters so repeated local runs start clean. Never point this at production. */
export default function globalSetup() {
  const db = process.env.DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
  if (!/127\.0\.0\.1|localhost/.test(db)) throw new Error("E2E tests must run against a local database.");
  execSync(`psql "${db}" -X -q -c "truncate private.rate_limits"`, { stdio: "inherit" });
}
