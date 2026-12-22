import type { Metadata } from "next";
import { ContentTable, StatusFilter } from "@/components/content/content-list";
import { ModuleDetailsForm } from "@/components/content/module-details-form";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui";
import { requireOrgRole } from "@/lib/auth/guards";
import { stringParam } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { CONTENT_STATUSES, type ContentStatus } from "@/lib/validation/framework";

export const metadata: Metadata = { title: "Custom content" };

export default async function OrgContentPage({ searchParams }: PageProps<"/org/content">) {
  const ctx = await requireOrgRole(["org_admin"]);
  const sp = await searchParams;
  const status = (CONTENT_STATUSES as readonly string[]).includes(stringParam(sp.status)) ? (stringParam(sp.status) as ContentStatus) : "";

  const supabase = await createClient();
  const [{ data, error }, { data: selections }] = await Promise.all([
    supabase
      .from("training_modules")
      .select("id, title, status, module_type, ai_assisted, updated_at, training_lessons(count), version:framework_versions(framework:frameworks(short_name))")
      .eq("organization_id", ctx.organizationId)
      .order("updated_at", { ascending: false }),
    supabase.from("organization_frameworks").select("framework_id, framework:frameworks!inner(name)").eq("organization_id", ctx.organizationId),
  ]);
  if (error) throw new Error("Failed to load content");

  const all = data ?? [];
  const counts = all.reduce<Record<string, number>>((acc, m) => ({ ...acc, [m.status]: (acc[m.status] ?? 0) + 1 }), {});
  const rows = all
    .filter((m) => !status || m.status === status)
    .map((m) => ({ ...m, lessons: m.training_lessons[0]?.count ?? 0, context: m.version?.framework.short_name ?? null }));

  return (
    <>
      <PageHeader
        title="Custom content"
        description="Training and policies written for your organization. Only your organization's users can see them, and only after an Org Admin approves them."
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <StatusFilter basePath="/org/content" status={status} counts={counts} />
          <ContentTable rows={rows} basePath="/org/content" contextLabel="Framework" empty="Create your first module or policy using the form." />
        </div>
        <Card className="self-start">
          <CardHeader title="New module" description="Starts as a draft. Add lessons and files next." />
          <CardBody>
            <ModuleDetailsForm frameworks={(selections ?? []).map((s) => ({ value: s.framework_id, label: s.framework.name }))} />
          </CardBody>
        </Card>
      </div>
    </>
  );
}
