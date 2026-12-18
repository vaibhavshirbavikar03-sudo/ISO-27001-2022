import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { removeFramework, selectFramework } from "@/actions/organization-frameworks";
import { ConfirmActionButton } from "@/components/forms/confirm-action-button";
import { Alert, Badge, Card, CardBody, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { requireOrgRole } from "@/lib/auth/guards";
import { formatDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/organization";

export const metadata: Metadata = { title: "Framework" };

export default async function OrgFrameworkDetailPage({ params }: PageProps<"/org/frameworks/[id]">) {
  const ctx = await requireOrgRole(["org_admin"]);
  const id = uuidSchema.safeParse((await params).id);
  if (!id.success) notFound();

  const supabase = await createClient();
  const [{ data: fw }, { data: sel }] = await Promise.all([
    supabase
      .from("frameworks")
      .select("id, name, short_name, issuing_body, description, category:framework_categories!inner(name), versions:framework_versions(id, version_label, published_on, is_current)")
      .eq("id", id.data)
      .maybeSingle(),
    supabase
      .from("organization_frameworks")
      .select("framework_version_id")
      .eq("organization_id", ctx.organizationId)
      .eq("framework_id", id.data)
      .maybeSingle(),
  ]);
  if (!fw) notFound();

  const version = fw.versions.find((v) => v.id === sel?.framework_version_id) ?? fw.versions.find((v) => v.is_current);
  const { data: modules } = version
    ? await supabase
        .from("training_modules")
        .select("id, title, summary, learning_objectives, estimated_minutes")
        .eq("framework_version_id", version.id)
        .is("organization_id", null)
        .order("sort_order")
    : { data: [] };

  return (
    <>
      <PageHeader
        title={fw.name}
        description={[fw.category.name, fw.issuing_body, version && `Version ${version.version_label}`].filter(Boolean).join(" · ")}
        actions={
          <>
            <Link href="/org/frameworks" className="self-center text-sm font-medium text-brand hover:underline">Back to frameworks</Link>
            {sel ? (
              <ConfirmActionButton action={removeFramework} fields={{ frameworkId: fw.id }} label="Remove" confirm={`Remove ${fw.short_name} from your organization?`} />
            ) : (
              <ConfirmActionButton action={selectFramework} fields={{ frameworkId: fw.id }} label="Select framework" variant="primary" />
            )}
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader title="Training modules" description="Published platform modules for this version. Open one to preview its lessons." />
          {modules && modules.length > 0 ? (
            <ol className="divide-y divide-border">
              {modules.map((m, i) => (
                <li key={m.id} className="px-5 py-4">
                  <p className="font-medium text-ink">
                    {i + 1}.{" "}
                    <Link href={`/org/content/${m.id}/preview?from=${fw.id}`} className="text-brand hover:underline">
                      {m.title}
                    </Link>
                    {m.estimated_minutes && <span className="ml-2 text-xs font-normal text-muted">{m.estimated_minutes} min</span>}
                  </p>
                  {m.summary && <p className="mt-1 text-sm text-muted">{m.summary}</p>}
                  {m.learning_objectives.length > 0 && (
                    <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-slate-700">
                      {m.learning_objectives.map((o) => (
                        <li key={o}>{o}</li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ol>
          ) : (
            <EmptyState title="No published modules yet" description="Modules for this framework will appear here once the platform team publishes them." />
          )}
        </Card>
        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader title="About" action={sel ? <Badge tone="success">Selected</Badge> : undefined} />
            <CardBody className="space-y-3 text-sm text-slate-700">
              <p className="whitespace-pre-line">{fw.description}</p>
              {version?.published_on && <p className="text-xs text-muted">Version {version.version_label} issued {formatDate(version.published_on)}.</p>}
            </CardBody>
          </Card>
          <Alert tone="info">Awareness material only — not an official interpretation of the framework or legal advice.</Alert>
        </div>
      </div>
    </>
  );
}
