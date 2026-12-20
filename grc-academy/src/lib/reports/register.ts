import { z } from "zod";

/** Certificate register filters from search params; invalid values are dropped. */
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => !Number.isNaN(Date.parse(s)));
export const registerFiltersSchema = z.object({
  from: isoDate.optional().catch(undefined),
  to: isoDate.optional().catch(undefined),
  framework: z.string().trim().min(1).max(200).optional().catch(undefined),
  status: z.enum(["valid", "revoked"]).optional().catch(undefined),
  q: z.string().trim().min(1).max(80).optional().catch(undefined),
});
export type RegisterFilterValues = z.infer<typeof registerFiltersSchema>;

export function parseRegisterFilters(params: Record<string, string | string[] | undefined>): RegisterFilterValues {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
  return registerFiltersSchema.parse({ from: one(params.from), to: one(params.to), framework: one(params.framework), status: one(params.status), q: one(params.q) });
}

export function registerQuery(f: RegisterFilterValues): string {
  const p = new URLSearchParams();
  for (const k of ["from", "to", "framework", "status", "q"] as const) if (f[k]) p.set(k, f[k]!);
  return p.toString();
}

export function describeRegisterFilters(f: RegisterFilterValues): string {
  const parts: string[] = [];
  if (f.from || f.to) parts.push(`Issued ${f.from ?? "any date"} to ${f.to ?? "today"}`);
  if (f.framework) parts.push(`Framework: ${f.framework}`);
  if (f.status) parts.push(f.status === "valid" ? "Valid only" : "Revoked only");
  if (f.q) parts.push(`Search: "${f.q}"`);
  return parts.length ? parts.join(" · ") : "All certificates";
}
