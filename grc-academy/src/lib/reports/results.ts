import { z } from "zod";

/** Assessment results filters (page and export). Invalid values are dropped. */
export const RESULT_OUTCOMES = { passed: "Passed", failed: "Failed", in_progress: "In progress" } as const;
export type ResultOutcome = keyof typeof RESULT_OUTCOMES;

const schema = z.object({
  assignment: z.uuid().optional().catch(undefined),
  outcome: z.enum(Object.keys(RESULT_OUTCOMES) as [ResultOutcome, ...ResultOutcome[]]).optional().catch(undefined),
});
export type ResultsFilters = z.infer<typeof schema>;

export function parseResultsFilters(params: Record<string, string | string[] | undefined>): ResultsFilters {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
  return schema.parse({ assignment: one(params.assignment), outcome: one(params.outcome) });
}

export function resultsQuery(f: ResultsFilters): string {
  const p = new URLSearchParams();
  if (f.assignment) p.set("assignment", f.assignment);
  if (f.outcome) p.set("outcome", f.outcome);
  return p.toString();
}

export function describeResultsFilters(f: ResultsFilters, assignmentTitle?: string): string {
  const parts: string[] = [];
  if (f.assignment) parts.push(`Training: ${assignmentTitle ?? "selected"}`);
  if (f.outcome) parts.push(`Outcome: ${RESULT_OUTCOMES[f.outcome]}`);
  return parts.length ? parts.join(" · ") : "All attempts";
}
