import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/organization";

/**
 * Serve a training file. The lookup runs as the signed-in user, so RLS decides
 * whether this person may see the file (published content of their own
 * organization or the platform, or content they manage). Only then is a
 * short-lived signed URL to the private object issued.
 *
 * Video gets a longer lifetime because players re-request byte ranges while
 * playing; everything else expires after five minutes.
 */
const TTL_SECONDS = { video: 3 * 60 * 60, default: 5 * 60 };

const notFound = () => new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "private, no-store" } });

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/assets/[id]">) {
  const id = uuidSchema.safeParse((await ctx.params).id);
  if (!id.success) return notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return notFound();

  const { data: asset } = await supabase.from("training_assets").select("storage_path, kind, file_name").eq("id", id.data).maybeSingle();
  if (!asset) return notFound();

  const inline = asset.kind === "pdf" || asset.kind === "video" || asset.kind === "image";
  const { data, error } = await createAdminClient()
    .storage.from("training-content")
    .createSignedUrl(asset.storage_path, asset.kind === "video" ? TTL_SECONDS.video : TTL_SECONDS.default, inline ? undefined : { download: asset.file_name });
  if (error || !data) {
    console.error("[assets] signing failed", error?.message);
    return notFound();
  }
  return NextResponse.redirect(data.signedUrl, { status: 307, headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
}
