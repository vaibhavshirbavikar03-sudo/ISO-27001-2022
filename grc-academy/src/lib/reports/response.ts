import "server-only";
import { NextResponse } from "next/server";
import { todayUtc } from "@/lib/validation/assignments";

const TYPES = {
  pdf: "application/pdf",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
} as const;

/** ASCII-only, filesystem-safe download name. */
export function exportFileName(kind: string, organization: string, format: keyof typeof TYPES): string {
  const slug = organization
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .toLowerCase()
    .slice(0, 40);
  return `${kind}${slug ? `-${slug}` : ""}-${todayUtc()}.${format}`;
}

export function fileResponse(body: Uint8Array | Buffer, format: keyof typeof TYPES, fileName: string) {
  return new NextResponse(Buffer.from(body), {
    headers: {
      "Content-Type": TYPES[format],
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
