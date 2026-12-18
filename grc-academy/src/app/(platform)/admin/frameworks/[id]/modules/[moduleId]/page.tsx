import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ModuleForm } from "@/components/frameworks/module-form";
import { Alert, Card, CardBody, ContentStatusBadge, PageHeader } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/auth/guards";
import { formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/organization";

export const metadata: Metadata = { title: "Edit module" };

export default async function EditModulePage({
  params,
}: PageProps<"/admin/frameworks/[id]/modules/[moduleId]">) {
  await requireSuperAdmin();
  const p = await params;
  const fwId = uuidSchema.safeParse(p.id);
  const moduleId = uuidSchema.safeParse(p.moduleId);
  if (!fwId.success || !moduleId.success) notFound();

  const supabase = await createClient();
  const { data: m } = await supabase
    .from("training_modules")
    .select(
      "id, title, summary, learning_objectives, estimated_minutes, status, published_at, version:framework_versions!inner(id, version_label, framework_id, framework:frameworks!inner(name))",
    )
    .eq("id", moduleId.data)
    .is("organization_id", null)
    .maybeSingle();
  if (!m || m.version.framework_id !== fwId.data) notFound();

  const back = `/admin/frameworks/${fwId.data}?version=${m.version.id}`;
  return (
    <>
      <PageHeader
        title={m.status === "published" || m.status === "archived" ? "Module" : "Edit module"}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {m.version.framework.name} · version {m.version.version_label}{" "}
            <ContentStatusBadge status={m.status} />
            {m.published_at && <span>· published {formatDateTime(m.published_at)}</span>}
          </span>
        }
        actions={
          <Link href={back} className="text-sm font-medium text-brand hover:underline">
            Back to framework
          </Link>
        }
      />
      {m.status === "published" || m.status === "archived" ? (
        <Card className="max-w-3xl">
          <CardBody className="space-y-4 text-sm text-slate-700">
            <Alert tone="info">
              {m.status === "published" ? "Published" : "Archived"} modules are read-only so that
              live content always matches what was reviewed. To revise this module,{" "}
              {m.status === "published"
                ? "archive it, then restore it as a draft"
                : "restore it as a draft"}{" "}
              from the framework page, edit it and submit it for review again.
            </Alert>
            <div>
              <h2 className="font-semibold text-ink">{m.title}</h2>
              {m.summary && <p className="mt-1 text-muted">{m.summary}</p>}
            </div>
            {m.learning_objectives.length > 0 && (
              <ul className="list-disc space-y-0.5 pl-5">
                {m.learning_objectives.map((o) => (
                  <li key={o}>{o}</li>
                ))}
              </ul>
            )}
            {m.estimated_minutes && (
              <p className="text-xs text-muted">Estimated {m.estimated_minutes} minutes.</p>
            )}
          </CardBody>
        </Card>
      ) : (
        <Card className="max-w-3xl">
          <CardBody>
            <ModuleForm
              defaults={{
                id: m.id,
                title: m.title,
                summary: m.summary,
                learningObjectives: m.learning_objectives,
                estimatedMinutes: m.estimated_minutes,
              }}
            />
          </CardBody>
        </Card>
      )}
    </>
  );
}
