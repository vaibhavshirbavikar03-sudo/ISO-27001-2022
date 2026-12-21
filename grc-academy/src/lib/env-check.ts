/**
 * Start-up configuration checks (run from src/instrumentation.ts).
 *
 * The most important check catches a server secret placed in a NEXT_PUBLIC_
 * variable, which would ship it to every browser and bypass Row-Level Security.
 * Kept free of Next.js imports so it can be unit tested.
 */

export interface EnvProblem {
  variable: string;
  message: string;
  /** Fatal problems stop a production server from starting. */
  fatal: boolean;
}

type Env = Record<string, string | undefined>;

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

function parseUrl(value: string | undefined): URL | null {
  if (!value) return null;
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

/** Role claim of a legacy Supabase JWT key, if the value is one. */
function jwtRole(value: string): string | null {
  const parts = value.split(".");
  if (parts.length !== 3) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as { role?: unknown };
    return typeof payload.role === "string" ? payload.role : null;
  } catch {
    return null;
  }
}

function isSecretKey(value: string): boolean {
  return value.startsWith("sb_secret_") || jwtRole(value) === "service_role";
}

/**
 * `scope: "build"` checks only what is compiled into the bundle (the public
 * variables), since server secrets are supplied at run time, not at build time.
 */
export function checkEnvironment(env: Env, { scope = "runtime" }: { scope?: "build" | "runtime" } = {}): EnvProblem[] {
  const production = env.NODE_ENV === "production";
  const problems: EnvProblem[] = [];
  const add = (variable: string, message: string, fatal = true) => problems.push({ variable, message, fatal });

  const supabaseUrl = parseUrl(env.NEXT_PUBLIC_SUPABASE_URL);
  if (!env.NEXT_PUBLIC_SUPABASE_URL) add("NEXT_PUBLIC_SUPABASE_URL", "is not set.");
  else if (!supabaseUrl || !/^https?:$/.test(supabaseUrl.protocol)) add("NEXT_PUBLIC_SUPABASE_URL", "is not a valid http(s) URL.");

  const publishable = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!publishable) add("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "is not set.");
  else if (isSecretKey(publishable)) {
    add("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "holds a secret (service role) key. It would be sent to every browser. Use the publishable key and rotate the exposed secret.");
  }

  // A secret must never be in any NEXT_PUBLIC_ variable.
  for (const [name, value] of Object.entries(env)) {
    if (name.startsWith("NEXT_PUBLIC_") && name !== "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" && value && isSecretKey(value)) {
      add(name, "holds a secret (service role) key. NEXT_PUBLIC_ values are sent to the browser. Remove it and rotate the key.");
    }
  }

  const secret = env.SUPABASE_SECRET_KEY;
  if (scope === "build") {
    if (secret && secret === publishable) add("SUPABASE_SECRET_KEY", "is the same as the publishable key.");
  } else if (!secret) add("SUPABASE_SECRET_KEY", "is not set. Invitations, registration, audit logging and file access need it.");
  else if (!isSecretKey(secret)) add("SUPABASE_SECRET_KEY", "does not look like a Supabase secret (service role) key.");
  else if (secret === publishable) add("SUPABASE_SECRET_KEY", "is the same as the publishable key.");

  const appUrl = parseUrl(env.NEXT_PUBLIC_APP_URL);
  if (!env.NEXT_PUBLIC_APP_URL) {
    add("NEXT_PUBLIC_APP_URL", "is not set. Email links and certificate verification URLs need the public address.", production);
  } else if (!appUrl || !/^https?:$/.test(appUrl.protocol)) {
    add("NEXT_PUBLIC_APP_URL", "is not a valid http(s) URL.");
  } else if (production && appUrl.protocol !== "https:" && !LOCAL_HOSTS.has(appUrl.hostname)) {
    add("NEXT_PUBLIC_APP_URL", "must use https in production. Session cookies are marked Secure and HSTS is sent only over https.");
  }

  if (production && supabaseUrl && supabaseUrl.protocol !== "https:" && !LOCAL_HOSTS.has(supabaseUrl.hostname)) {
    add("NEXT_PUBLIC_SUPABASE_URL", "must use https in production.");
  }

  return problems;
}
