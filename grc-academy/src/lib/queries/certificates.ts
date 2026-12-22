import "server-only";
import { fetchRows } from "@/lib/supabase/paginate";
import { createClient } from "@/lib/supabase/server";

const COLUMNS =
  "id, organization_id, user_assignment_id, assignment_id, member_id, user_id, certificate_no, holder_name, organization_name, training_title, framework_name, framework_version, module_titles, score_percent, pass_percentage, completed_at, issued_at, status, revoked_at, revoke_reason";

export interface Certificate {
  id: string;
  organizationId: string;
  assignmentId: string;
  memberId: string;
  userId: string;
  certificateNo: string;
  holderName: string;
  organizationName: string;
  trainingTitle: string;
  frameworkName: string | null;
  frameworkVersion: string | null;
  moduleTitles: string[];
  scorePercent: number | null;
  passPercentage: number | null;
  completedAt: string;
  issuedAt: string;
  status: "valid" | "revoked";
  revokedAt: string | null;
  revokeReason: string | null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toCertificate(r: any): Certificate {
  return {
    id: r.id,
    organizationId: r.organization_id,
    assignmentId: r.assignment_id,
    memberId: r.member_id,
    userId: r.user_id,
    certificateNo: r.certificate_no,
    holderName: r.holder_name,
    organizationName: r.organization_name,
    trainingTitle: r.training_title,
    frameworkName: r.framework_name,
    frameworkVersion: r.framework_version,
    moduleTitles: r.module_titles ?? [],
    scorePercent: r.score_percent === null ? null : Number(r.score_percent),
    passPercentage: r.pass_percentage,
    completedAt: r.completed_at,
    issuedAt: r.issued_at,
    status: r.status,
    revokedAt: r.revoked_at,
    revokeReason: r.revoke_reason,
  };
}

/** One certificate, if RLS lets the caller see it (holder, org admin, coordinator). */
export async function certificateById(id: string): Promise<Certificate | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("certificates").select(COLUMNS).eq("id", id).maybeSingle();
  return data ? toCertificate(data) : null;
}

export async function myCertificates(userId: string): Promise<Certificate[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("certificates").select(COLUMNS).eq("user_id", userId).order("issued_at", { ascending: false });
  if (error) throw new Error("Failed to load your certificates");
  return (data ?? []).map(toCertificate);
}

export interface RegisterFilters {
  from?: string;
  to?: string;
  framework?: string;
  status?: "valid" | "revoked";
  q?: string;
}

/** The organization's certificate register (RLS: org admin or coordinator scope). */
export async function certificateRegister(organizationId: string, f: RegisterFilters, limit = 5000): Promise<Certificate[]> {
  const supabase = await createClient();
  const { data, error } = await fetchRows((from, to) => {
  let q = supabase.from("certificates").select(COLUMNS).eq("organization_id", organizationId).order("issued_at", { ascending: false }).order("id").range(from, to);
  if (f.from) q = q.gte("issued_at", `${f.from}T00:00:00Z`);
  if (f.to) q = q.lte("issued_at", `${f.to}T23:59:59.999Z`);
  if (f.framework) q = q.eq("framework_name", f.framework);
  if (f.status) q = q.eq("status", f.status);
  if (f.q) {
    // Holder name or reference; strip characters with meaning in PostgREST filters.
    const term = f.q.replace(/[^\p{L}\p{N} .'-]/gu, "").trim().slice(0, 80);
    if (term) q = q.or(`holder_name.ilike.%${term}%,certificate_no.ilike.%${term}%`);
  }
  return q;
  }, limit);
  if (error) throw new Error("Failed to load certificates");
  return (data ?? []).map(toCertificate);
}
