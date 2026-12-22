import type { CookieOptionsWithName } from "@supabase/ssr";

/**
 * Session cookie hardening. The browser never reads the session (all data
 * access goes through the server; uploads use a signed token), so the cookies
 * are HttpOnly and cannot be stolen by script. SameSite=Lax blocks cross-site
 * POSTs carrying the session; Secure is set whenever the app is served over HTTPS.
 */
export function sessionCookieOptions(): CookieOptionsWithName {
  return {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: (process.env.NEXT_PUBLIC_APP_URL ?? "").startsWith("https://"),
  };
}
