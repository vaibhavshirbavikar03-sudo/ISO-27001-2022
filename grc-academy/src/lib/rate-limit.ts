import "server-only";
import { createHash } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { requestMeta } from "@/lib/request";

export interface RateLimitRule {
  /** Logical bucket, e.g. "login". */
  bucket: string;
  max: number;
  windowSeconds: number;
}

export const RATE_LIMITS = {
  login: { bucket: "login", max: 10, windowSeconds: 15 * 60 },
  register: { bucket: "register", max: 5, windowSeconds: 60 * 60 },
  passwordReset: { bucket: "password_reset", max: 5, windowSeconds: 60 * 60 },
  invite: { bucket: "invite", max: 100, windowSeconds: 60 * 60 },
  upload: { bucket: "upload", max: 60, windowSeconds: 60 * 60 },
  verify: { bucket: "verify", max: 30, windowSeconds: 15 * 60 },
} satisfies Record<string, RateLimitRule>;

/**
 * Returns true if the request is allowed. Keys combine the client IP with an
 * optional discriminator (e.g. the email), hashed so no raw PII is stored.
 * Fails open on infrastructure errors (logged) to avoid locking out users;
 * Supabase Auth applies its own limits as a second layer.
 */
export async function checkRateLimit(rule: RateLimitRule, discriminator = ""): Promise<boolean> {
  const { ip } = await requestMeta();
  const key = `${rule.bucket}:${createHash("sha256").update(`${ip ?? "unknown"}|${discriminator.toLowerCase()}`).digest("hex")}`;
  const { data, error } = await createAdminClient().rpc("rate_limit_hit", {
    p_key: key,
    p_max: rule.max,
    p_window_seconds: rule.windowSeconds,
  });
  if (error) {
    console.error("[rate-limit] check failed", rule.bucket, error.message);
    return true;
  }
  return data === true;
}
