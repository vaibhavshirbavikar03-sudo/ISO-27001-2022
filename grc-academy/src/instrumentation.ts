import { checkEnvironment } from "@/lib/env-check";

/**
 * Runs once when a server instance starts. With a fatal configuration problem
 * a production server serves no requests (each fails with 500 and the log names
 * the problem, so /api/health is unhealthy) instead of running half-configured.
 */
export function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // NEXT_PUBLIC_* values are inlined at build time and may be absent from the
  // runtime environment (standalone/Docker), so read each one by name.
  const problems = checkEnvironment({
    ...process.env,
    NODE_ENV: process.env.NODE_ENV,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
  });
  if (!problems.length) return;
  const lines = problems.map((p) => `  - ${p.variable} ${p.message}`).join("\n");
  const fatal = problems.some((p) => p.fatal);
  if (process.env.NODE_ENV === "production" && fatal) {
    throw new Error(`GRC Academy configuration is invalid:\n${lines}\nSee .env.example and docs/DEPLOYMENT.md.`);
  }
  console.warn(`GRC Academy configuration warnings:\n${lines}`);
}
