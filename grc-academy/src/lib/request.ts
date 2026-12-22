import "server-only";
import { headers } from "next/headers";

/** Client IP and user agent for audit and rate limiting. */
export async function requestMeta(): Promise<{ ip: string | null; userAgent: string | null }> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || h.get("x-real-ip") || null;
  return { ip: ip && isIp(ip) ? ip : null, userAgent: h.get("user-agent")?.slice(0, 500) ?? null };
}

function isIp(value: string): boolean {
  return /^(\d{1,3}\.){3}\d{1,3}$/.test(value) || /^[0-9a-f:]+$/i.test(value);
}
