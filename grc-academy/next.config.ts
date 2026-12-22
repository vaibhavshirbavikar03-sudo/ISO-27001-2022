import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

import { checkEnvironment } from "./src/lib/env-check";
import { securityHeaders } from "./src/lib/security/headers";

/** Security headers including the Content-Security-Policy (see src/lib/security/headers.ts). */
const headers = securityHeaders({
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "",
  dev: process.env.NODE_ENV === "development",
  production: process.env.NODE_ENV === "production",
});

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // Docker builds set NEXT_OUTPUT=standalone (see Dockerfile); Vercel and
  // `next start` use the default output.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  // PDF routes read the embedded fonts from disk at runtime.
  outputFileTracingIncludes: {
    "/api/certificates/*": ["./assets/fonts/*.ttf"],
    "/api/reports/*": ["./assets/fonts/*.ttf"],
    "/api/results/*": ["./assets/fonts/*.ttf"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers }];
  },
};

export default function config(phase: string): NextConfig {
  if (phase === PHASE_PRODUCTION_BUILD) {
    // Fail the build before a secret in a NEXT_PUBLIC_ variable is compiled into
    // the browser bundle (server secrets are checked again at start-up).
    const fatal = checkEnvironment(process.env, { scope: "build" }).filter((p) => p.fatal);
    if (fatal.length) {
      throw new Error(`Build refused, configuration is invalid:\n${fatal.map((p) => `  - ${p.variable} ${p.message}`).join("\n")}`);
    }
  }
  return nextConfig;
}
