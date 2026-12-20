import { NextResponse, type NextRequest } from "next/server";
import { publicEnv } from "@/lib/env";
import { certificatePdf } from "@/lib/pdf/certificate";
import { certificateById } from "@/lib/queries/certificates";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/organization";

/**
 * Download a certificate as PDF. The lookup runs as the signed-in user, so RLS
 * decides: the holder, their Org Admin, or their department coordinator.
 * Anyone else gets 404. The PDF is generated from the stored snapshot.
 */
const notFound = () => new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "private, no-store" } });

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/certificates/[id]">) {
  const id = uuidSchema.safeParse((await ctx.params).id);
  if (!id.success) return notFound();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return notFound();

  const cert = await certificateById(id.data);
  if (!cert) return notFound();

  const pdf = await certificatePdf(cert, publicEnv().appUrl);
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="certificate-${cert.certificateNo}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
