import { expect } from "@playwright/test";
import { SAMPLE_PASSWORD } from "./helpers";

/** Direct Supabase REST calls with a signed-in user's token (what a browser console could do). */
export const API = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
export const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

export async function tokenFor(email: string) {
  const res = await fetch(`${API}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: SAMPLE_PASSWORD }),
  });
  expect(res.ok).toBe(true);
  return ((await res.json()) as { access_token: string }).access_token;
}

export function rest(token: string | null, path: string, init: RequestInit = {}) {
  return fetch(`${API}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: KEY, ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json", Prefer: "return=representation", ...init.headers },
  });
}

