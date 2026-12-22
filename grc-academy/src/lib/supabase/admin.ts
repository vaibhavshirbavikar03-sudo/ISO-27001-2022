import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";
import type { Database } from "@/types/database";

/**
 * Service-role client. BYPASSES Row-Level Security.
 *
 * Use only after a server-side authorization guard, and only for operations
 * that cannot run as the user: auth admin (invitations, bans), registration,
 * audit writes, rate limiting and storage signing
 * (signed URLs are issued only after the caller's access was checked under RLS). Never import from client components —
 * the `server-only` import makes that a build error.
 */
let adminClient: ReturnType<typeof createClient<Database>> | null = null;

export function createAdminClient() {
  if (adminClient) return adminClient;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("Missing required environment variable SUPABASE_SECRET_KEY.");
  adminClient = createClient<Database>(publicEnv().supabaseUrl, secret, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return adminClient;
}
