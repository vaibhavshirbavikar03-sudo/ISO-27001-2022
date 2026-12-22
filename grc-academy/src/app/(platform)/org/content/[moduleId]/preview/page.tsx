import type { Metadata } from "next";
import { ModulePreview } from "@/components/content/module-preview";
import { requireOrgRole } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Preview" };

/** Org Admins preview their own modules (any status) and published platform modules (RLS decides). */
export default async function Page({ params, searchParams }: PageProps<"/org/content/[moduleId]/preview">) {
  await requireOrgRole(["org_admin"]);
  const [{ moduleId }, sp] = await Promise.all([params, searchParams]);
  const id = (v: unknown) => (typeof v === "string" && /^[0-9a-f-]{36}$/.test(v) ? v : null);
  const from = id(sp.from);
  const assignment = id(sp.assignment);
  return (
    <ModulePreview
      moduleId={moduleId}
      backHref={assignment ? `/org/assignments/${assignment}` : from ? `/org/frameworks/${from}` : `/org/content/${moduleId}`}
      backLabel={assignment ? "Back to assignment" : from ? "Back to framework" : "Back to module"}
    />
  );
}
