import { execSync } from "node:child_process";

/**
 * Clear rate-limit counters. Runs before the suite and before each spec file
 * (the suite signs the same sample accounts in more often than the production
 * login limit allows). Only ever against a local database.
 */
export function resetRateLimits() {
  const db = process.env.DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
  if (!/127\.0\.0\.1|localhost/.test(db)) throw new Error("E2E tests must run against a local database.");
  execSync(`psql "${db}" -X -q -c "truncate private.rate_limits"`, { stdio: "inherit" });
}

export default function globalSetup() {
  resetRateLimits();
}
