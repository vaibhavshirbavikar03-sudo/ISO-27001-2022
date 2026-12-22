import "server-only";
import { checkRateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

export interface VerifiedCertificate {
  certificateNo: string;
  holderName: string;
  trainingTitle: string;
  frameworkName: string | null;
  frameworkVersion: string | null;
  organizationName: string;
  completedAt: string;
  issuedAt: string;
  status: "valid" | "revoked";
  revokedAt: string | null;
}

export type VerifyOutcome =
  | { kind: "found"; certificate: VerifiedCertificate }
  | { kind: "not_found" }
  | { kind: "invalid" }
  | { kind: "rate_limited" };

/** Normalised reference: letters and digits only, upper case. */
export function normaliseReference(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Public certificate lookup (rate-limited per IP). Returns only the fields needed to confirm authenticity. */
export async function verifyReference(input: string): Promise<VerifyOutcome> {
  const ref = normaliseReference(input.slice(0, 64));
  if (!/^GRC\d{4}[2-9A-HJ-NP-Z]{10}$/.test(ref)) return { kind: "invalid" };
  if (!(await checkRateLimit(RATE_LIMITS.verify))) return { kind: "rate_limited" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("verify_certificate", { p_reference: ref });
  if (error) throw new Error("Verification is unavailable");
  const r = data?.[0];
  if (!r) return { kind: "not_found" };
  return {
    kind: "found",
    certificate: {
      certificateNo: r.certificate_no,
      holderName: r.holder_name,
      trainingTitle: r.training_title,
      frameworkName: r.framework_name,
      frameworkVersion: r.framework_version,
      organizationName: r.organization_name,
      completedAt: r.completed_at,
      issuedAt: r.issued_at,
      status: r.status,
      revokedAt: r.revoked_at,
    },
  };
}
