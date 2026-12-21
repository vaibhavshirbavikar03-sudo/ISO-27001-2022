// @vitest-environment node
import { describe, expect, it } from "vitest";
import { checkEnvironment } from "@/lib/env-check";

const jwt = (role: string) => `x.${Buffer.from(JSON.stringify({ role })).toString("base64url")}.y`;

const good = {
  NODE_ENV: "production",
  NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_abc",
  NEXT_PUBLIC_APP_URL: "https://academy.example.test",
  SUPABASE_SECRET_KEY: "sb_secret_abc",
};

const fatalVars = (env: Record<string, string | undefined>) => checkEnvironment(env).filter((p) => p.fatal).map((p) => p.variable);

describe("checkEnvironment", () => {
  it("accepts a correct production configuration", () => {
    expect(checkEnvironment(good)).toEqual([]);
  });

  it("accepts legacy JWT keys with the right roles", () => {
    expect(checkEnvironment({ ...good, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: jwt("anon"), SUPABASE_SECRET_KEY: jwt("service_role") })).toEqual([]);
  });

  it("refuses a secret key in a public variable", () => {
    expect(fatalVars({ ...good, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_secret_abc" })).toContain("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
    expect(fatalVars({ ...good, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: jwt("service_role") })).toContain("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
    expect(fatalVars({ ...good, NEXT_PUBLIC_SERVICE_KEY: "sb_secret_abc" })).toEqual(["NEXT_PUBLIC_SERVICE_KEY"]);
  });

  it("refuses missing or wrong server secrets", () => {
    expect(fatalVars({ ...good, SUPABASE_SECRET_KEY: undefined })).toEqual(["SUPABASE_SECRET_KEY"]);
    expect(fatalVars({ ...good, SUPABASE_SECRET_KEY: "sb_publishable_abc" })).toEqual(["SUPABASE_SECRET_KEY"]);
  });

  it("requires https in production except on localhost", () => {
    expect(fatalVars({ ...good, NEXT_PUBLIC_APP_URL: "http://academy.example.test" })).toEqual(["NEXT_PUBLIC_APP_URL"]);
    expect(fatalVars({ ...good, NEXT_PUBLIC_SUPABASE_URL: "http://db.example.test" })).toEqual(["NEXT_PUBLIC_SUPABASE_URL"]);
    expect(checkEnvironment({ ...good, NEXT_PUBLIC_APP_URL: "http://localhost:3000", NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321" })).toEqual([]);
    expect(checkEnvironment({ ...good, NODE_ENV: "development", NEXT_PUBLIC_APP_URL: "http://dev.example.test" })).toEqual([]);
  });

  it("requires the app URL in production but only warns in development", () => {
    expect(fatalVars({ ...good, NEXT_PUBLIC_APP_URL: undefined })).toEqual(["NEXT_PUBLIC_APP_URL"]);
    const dev = checkEnvironment({ ...good, NODE_ENV: "development", NEXT_PUBLIC_APP_URL: undefined });
    expect(dev).toHaveLength(1);
    expect(dev[0].fatal).toBe(false);
  });

  it("rejects malformed URLs", () => {
    expect(fatalVars({ ...good, NEXT_PUBLIC_SUPABASE_URL: "not a url" })).toEqual(["NEXT_PUBLIC_SUPABASE_URL"]);
    expect(fatalVars({ ...good, NEXT_PUBLIC_APP_URL: "javascript:alert(1)" })).toEqual(["NEXT_PUBLIC_APP_URL"]);
  });
});

describe("checkEnvironment at build time", () => {
  it("does not require the server secret, but still refuses secrets in public variables", () => {
    expect(checkEnvironment({ ...good, SUPABASE_SECRET_KEY: undefined }, { scope: "build" })).toEqual([]);
    expect(fatalVars({ ...good, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_secret_abc" })).toContain("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
    expect(checkEnvironment({ ...good, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_secret_abc", SUPABASE_SECRET_KEY: undefined }, { scope: "build" }).map((p) => p.variable)).toEqual([
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    ]);
  });
});
