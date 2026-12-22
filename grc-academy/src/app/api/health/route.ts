import { connection, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";

/**
 * Liveness and readiness for load balancers and uptime monitors.
 * Unauthenticated, so it reports only "ok" or "unavailable": no versions,
 * hosts, error text or counts. The database check reads one public column
 * with the publishable key, so it also proves RLS-scoped API access works.
 */
export async function GET() {
  await connection(); // always run at request time, never prerendered
  const started = Date.now();
  let database: "ok" | "unavailable" = "unavailable";
  try {
    const env = publicEnv();
    const supabase = createClient(env.supabaseUrl, env.supabasePublishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { error } = await supabase.from("platform_settings").select("registration_open").limit(1).abortSignal(AbortSignal.timeout(3000));
    if (!error) database = "ok";
  } catch {
    database = "unavailable";
  }
  const ok = database === "ok";
  return NextResponse.json(
    { status: ok ? "ok" : "unavailable", database, responseMs: Date.now() - started },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
