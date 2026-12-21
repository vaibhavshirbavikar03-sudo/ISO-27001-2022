import "server-only";
import { recordAudit } from "@/lib/audit";
import { chunk } from "@/lib/supabase/paginate";
import { createAdminClient } from "@/lib/supabase/admin";

const BUCKET = "training-content";
/** Uploads younger than this may still be finalizing. */
export const ABANDONED_AFTER_HOURS = 24;

export interface AbandonedSummary {
  count: number;
  bytes: number;
}

/** Abandoned uploads waiting for clean-up (service role; call only after an authorization check). */
export async function abandonedUploads(limit = 10000): Promise<{ path: string; size_bytes: number }[]> {
  const { data, error } = await createAdminClient().rpc("abandoned_uploads", { p_min_age_hours: ABANDONED_AFTER_HOURS, p_limit: limit });
  if (error) throw new Error("Failed to list abandoned uploads");
  return data ?? [];
}

export async function abandonedSummary(): Promise<AbandonedSummary> {
  const rows = await abandonedUploads();
  return { count: rows.length, bytes: rows.reduce((a, r) => a + Number(r.size_bytes), 0) };
}

/**
 * Remove uploads that were never finalized. Only objects with no training_assets
 * row and older than the grace period are touched, so live content is never
 * deleted. Audited with the count and size.
 */
export async function removeAbandonedUploads(actor: { userId: string | null; trigger: "manual" | "scheduled" }): Promise<AbandonedSummary> {
  const rows = await abandonedUploads();
  const storage = createAdminClient().storage.from(BUCKET);
  let count = 0;
  let bytes = 0;
  for (const part of chunk(rows, 100)) {
    const { data, error } = await storage.remove(part.map((r) => r.path));
    if (error) {
      console.error("[storage-cleanup] remove failed", error.message);
      continue;
    }
    const removed = new Set((data ?? []).map((o) => o.name));
    for (const r of part) {
      if (removed.has(r.path)) {
        count += 1;
        bytes += Number(r.size_bytes);
      }
    }
  }
  if (count > 0 || actor.trigger === "manual") {
    await recordAudit({
      action: "storage.abandoned_removed",
      entityType: "storage",
      actorUserId: actor.userId,
      metadata: { count, bytes, trigger: actor.trigger, older_than_hours: ABANDONED_AFTER_HOURS },
    });
  }
  return { count, bytes };
}
