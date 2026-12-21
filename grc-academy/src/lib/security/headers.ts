/**
 * HTTP security headers, shared by next.config.ts and the tests.
 *
 * The Content-Security-Policy is static (set in next.config.ts) because the
 * app uses Partial Prerendering: per-request nonces cannot reach prerendered
 * shells. Scripts therefore need 'unsafe-inline' for Next.js's inline RSC
 * payload; XSS defence rests on React's escaping (no raw HTML is ever
 * rendered) while the policy blocks every other origin, plugins, framing,
 * <base> hijacking and form posts elsewhere. Supabase is the only external
 * origin: the browser uploads to storage with a signed token and loads
 * training files through short-lived signed URLs.
 */
export interface CspOptions {
  supabaseUrl: string;
  appUrl: string;
  dev: boolean;
}

function origin(url: string): string | null {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

export function contentSecurityPolicy({ supabaseUrl, appUrl, dev }: CspOptions): string {
  const supabase = origin(supabaseUrl);
  const external = supabase ? ` ${supabase}` : "";
  const https = appUrl.startsWith("https://");
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${external}`,
    `media-src 'self'${external}`,
    `connect-src 'self'${external}`,
    "font-src 'self'",
    "object-src 'none'",
    "frame-src 'none'",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(https ? ["upgrade-insecure-requests"] : []),
  ];
  return directives.join("; ");
}

export function securityHeaders(options: CspOptions & { production: boolean }) {
  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy(options) },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    ...(options.production && options.appUrl.startsWith("https://")
      ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]
      : []),
  ];
}
