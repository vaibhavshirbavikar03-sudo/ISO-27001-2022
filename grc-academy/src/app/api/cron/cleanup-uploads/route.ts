import { timingSafeEqual } from "node:crypto";
import { connection, NextResponse } from "next/server";
import { removeAbandonedUploads } from "@/lib/services/storage-cleanup";

/**
 * Scheduled clean-up of abandoned uploads (Vercel Cron: see vercel.json; or any
 * scheduler). Disabled unless CRON_SECRET is set; the caller must send
 * `Authorization: Bearer <CRON_SECRET>`, which Vercel Cron does automatically.
 */
function authorized(header: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32 || !header) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export async function GET(request: Request) {
  await connection();
  if (!authorized(request.headers.get("authorization"))) {
    return new NextResponse("Not found", { status: 404 });
  }
  try {
    const result = await removeAbandonedUploads({ userId: null, trigger: "scheduled" });
    return NextResponse.json({ removed: result.count, bytes: result.bytes }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[cron] storage clean-up failed", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "clean-up failed" }, { status: 500 });
  }
}
