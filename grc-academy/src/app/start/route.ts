import { NextResponse, type NextRequest } from "next/server";
import { homePathFor } from "@/lib/auth/access";
import { getSession } from "@/lib/auth/session";

/** Sends a signed-in user to the right place for their role and status. */
export async function GET(request: NextRequest) {
  const session = await getSession();
  const path = session ? homePathFor(session.access) : "/login";
  return NextResponse.redirect(new URL(path, request.nextUrl.origin));
}
