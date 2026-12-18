import type { PostgrestError } from "@supabase/supabase-js";

/**
 * Turn a database error into a user-facing message. Business-rule errors raised
 * by our own triggers (SQLSTATE 23514 with a plain-language message) are shown
 * as-is; anything else (constraint names, internals) gets the fallback.
 */
export function dbMessage(error: Pick<PostgrestError, "code" | "message"> | null | undefined, fallback: string): string {
  if (!error) return fallback;
  if (error.code === "23514" && !/violates|constraint|relation/i.test(error.message)) return error.message;
  return fallback;
}
