import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { makeVersionCurrent, moveModule, setFrameworkStatus, setVersionStatus } from "@/actions/frameworks";
import { ConfirmActionButton } from "@/components/forms/confirm-action-button";
import { FrameworkForm } from "@/components/frameworks/framework-form";
import { ModuleForm } from "@/components/frameworks/module-form";
import { VersionForm } from "@/components/frameworks/version-form";
import { Alert, Badge, buttonClasses, Card, CardBody, CardHeader, ContentStatusBadge, EmptyState, PageHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/auth/guards";
import { formatDate, stringParam } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { uuidSchema } from "@/lib/validation/organization";

export const metadata: Metadata = { title: "Framework" };

export default async function FrameworkDetailPage({ params, searchParams }: PageProps<"/admin/frameworks/[id]">) {
  await requireSuperAdmin();
  const id = uuidSchema.safeParse((await params).id);
  if (!id.success) notFound();
  const sp = await searchParams;

  const supabase = await createClient();
  const [{ data: fw }, { data: categories }] = await Promise.all([
    supabase
      .from("frameworks")
      .select(
        "id, code, name, short_name, category_id, issuing_body, description, status, published_at, versions:framework_versions(id, version_label, published_on, notes, status, is_current, created_at), organization_frameworks(count)",
      )
      .eq("id", id.data)
      .maybeSingle(),
    supabase.from("framework_categories").select("id, name").order("sort_order").order("name"),
  ]);
  if (!fw) notFound();

  const versions = [...fw.versions].sort((a, b) => Number(b.is_current) - Number(a.is_current) || b.created_at.localeCompare(a.created_at));
  const requested = uuidSchema.safeParse(stringParam(sp.version));
  const selected = versions.find((v) => requested.success && v.id === requested.data) ?? versions.find((v) => v.is_current) ?? versions[0];

  const { data: modules } = selected
    ? await supabase
        .from("training_modules")
        .select("id, title, summary, learning_objectives, estimated_minutes, sort_order, status, ai_assisted, training_lessons(count)")
        .eq("framework_version_id", selected.id)
        .is("organization_id", null)
        .order("sort_order")
        .order("created_at")
    : { data: [] };

  const hasCurrent = versions.some((v) => v.is_current);

  return (
    <>
      <PageHeader
        title={fw.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span>{fw.code}</span>
            <ContentStatusBadge status={fw.status} />
            <span>· {fw.organization_frameworks[0]?.count ?? 0} organization(s) using it</span>
          </span>
        }
        actions={
          <>
            <Link href="/admin/frameworks" className={buttonClasses("secondary")}>Back to library</Link>
            {fw.status === "published" ? (
              <ConfirmActionButton
                action={setFrameworkStatus}
                fields={{ id: fw.id, status: "archived" }}
                label="Archive framework"
                confirm={`Archive ${fw.name}? Organizations will no longer see it in the catalog.`}
              />
            ) : (
              <ConfirmActionButton
                action={setFrameworkStatus}
                fields={{ id: fw.id, status: "published" }}
                label="Publish framework"
                variant="primary"
                confirm={`Publish ${fw.name}? It will be visible to all active organizations.`}
              />
            )}
          </>
        }
      />

      {stringParam(sp.created) && <Alert tone="success" className="mb-4">Framework created as a draft. Add a version next.</Alert>}
      {!hasCurrent && (
        <Alert tone="warning" className="mb-4">
          This framework has no current version. Publish a version and make it current before publishing the framework.
        </Alert>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader title="Versions" description="One published version is current; organizations select frameworks at that version." />
            {versions.length > 0 ? (
              <Table caption="Versions">
                <THead>
                  <TR>
                    <TH>Version</TH>
                    <TH>Issued</TH>
                    <TH>Status</TH>
                    <TH className="text-right">Actions</TH>
                  </TR>
                </THead>
                <TBody>
                  {versions.map((v) => (
                    <TR key={v.id} className={cn(selected?.id === v.id && "bg-slate-50")}>
                      <TD className="whitespace-normal">
                        <Link href={`/admin/frameworks/${fw.id}?version=${v.id}`} className="font-medium text-brand hover:underline">
                          {v.version_label}
                        </Link>
                        {v.is_current && <Badge tone="info" className="ml-2">Current</Badge>}
                        {v.notes && <p className="text-xs text-muted">{v.notes}</p>}
                      </TD>
                      <TD>{v.published_on ? formatDate(v.published_on) : "—"}</TD>
                      <TD><ContentStatusBadge status={v.status} /></TD>
                      <TD>
                        <div className="flex flex-wrap items-start justify-end gap-2">
                          {v.status !== "published" && (
                            <ConfirmActionButton action={setVersionStatus} fields={{ id: v.id, status: "published" }} label="Publish" />
                          )}
                          {v.status === "published" && !v.is_current && (
                            <>
                              <ConfirmActionButton
                                action={makeVersionCurrent}
                                fields={{ id: v.id }}
                                label="Make current"
                                variant="primary"
                                confirm={`Make ${v.version_label} the current version? New selections will use it.`}
                              />
                              <ConfirmActionButton action={setVersionStatus} fields={{ id: v.id, status: "archived" }} label="Archive" variant="ghost" />
                            </>
                          )}
                        </div>
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            ) : (
              <EmptyState title="No versions yet" description="Add the first version using the form." />
            )}
          </Card>

          {selected && (
            <Card>
              <CardHeader
                title={`Training modules — version ${selected.version_label}`}
                description="Open a module to write lessons, attach files and take it through review."
              />
              {modules && modules.length > 0 ? (
                <ol className="divide-y divide-border">
                  {modules.map((m, i) => (
                    <li key={m.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 font-medium text-ink">
                          <span className="text-muted tabular-nums">{i + 1}.</span>
                          <Link href={`/admin/content/${m.id}`} className="text-brand hover:underline">
                            {m.title}
                          </Link>
                          <ContentStatusBadge status={m.status} />
                        </p>
                        {m.summary && <p className="mt-1 text-sm text-muted">{m.summary}</p>}
                        <p className="mt-1 text-xs text-muted">
                          {m.training_lessons[0]?.count ?? 0} lesson(s) · {m.learning_objectives.length} objective(s)
                          {m.estimated_minutes ? ` · ${m.estimated_minutes} min` : ""}
                          {m.ai_assisted ? " · AI-assisted" : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-start gap-2 sm:justify-end">
                        {i > 0 && <ConfirmActionButton action={moveModule} fields={{ id: m.id, direction: "up" }} label="Move up" variant="ghost" />}
                        {i < modules.length - 1 && (
                          <ConfirmActionButton action={moveModule} fields={{ id: m.id, direction: "down" }} label="Move down" variant="ghost" />
                        )}
                        <Link href={`/admin/content/${m.id}`} className={buttonClasses("secondary", "sm")}>
                          {m.status === "draft" ? "Edit" : m.status === "in_review" ? "Review" : "Open"}
                        </Link>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <EmptyState title="No modules for this version" description="Add a module outline using the form." />
              )}
            </Card>
          )}
        </div>

        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader title="Details" />
            <CardBody>
              <FrameworkForm
                categories={(categories ?? []).map((c) => ({ value: c.id, label: c.name }))}
                defaults={{
                  id: fw.id,
                  code: fw.code,
                  name: fw.name,
                  shortName: fw.short_name,
                  categoryId: fw.category_id,
                  issuingBody: fw.issuing_body,
                  description: fw.description,
                }}
              />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Add version" description="New versions start as drafts." />
            <CardBody>
              <VersionForm frameworkId={fw.id} />
            </CardBody>
          </Card>
          {selected && (
            <Card>
              <CardHeader title="Add module" description={`To version ${selected.version_label}. New modules start as drafts; add lessons, then submit them for review.`} />
              <CardBody>
                <ModuleForm frameworkVersionId={selected.id} />
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
