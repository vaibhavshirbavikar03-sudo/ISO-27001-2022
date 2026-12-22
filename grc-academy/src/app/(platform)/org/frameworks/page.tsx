import type { Metadata } from "next";
import Link from "next/link";
import { removeFramework, selectFramework } from "@/actions/organization-frameworks";
import { ConfirmActionButton } from "@/components/forms/confirm-action-button";
import { Alert, Badge, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { requireOrgRole } from "@/lib/auth/guards";
import { formatDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Frameworks" };

export default async function OrgFrameworksPage() {
  const ctx = await requireOrgRole(["org_admin"]);
  const supabase = await createClient();
  // RLS limits this to published frameworks and versions.
  const [{ data: frameworks, error }, { data: selections }] = await Promise.all([
    supabase
      .from("frameworks")
      .select("id, code, name, short_name, issuing_body, description, category:framework_categories!inner(id, name, sort_order), versions:framework_versions(id, version_label, is_current)")
      .order("name"),
    supabase
      .from("organization_frameworks")
      .select("framework_id, selected_at, version:framework_versions!inner(id, version_label, is_current)")
      .eq("organization_id", ctx.organizationId),
  ]);
  if (error) throw new Error("Failed to load frameworks");

  const selected = new Map((selections ?? []).map((s) => [s.framework_id, s]));
  const groups = new Map<string, { name: string; order: number; items: NonNullable<typeof frameworks> }>();
  for (const f of frameworks ?? []) {
    const g = groups.get(f.category.id) ?? { name: f.category.name, order: f.category.sort_order, items: [] };
    g.items.push(f);
    groups.set(f.category.id, g);
  }
  const sorted = [...groups.values()].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));

  return (
    <>
      <PageHeader
        title="Frameworks"
        description={`Select the frameworks that apply to your organization. ${selected.size} selected.`}
      />
      <Alert tone="info" className="mb-6">
        Framework overviews and training are awareness material. They are not an official interpretation of any standard or law, or legal advice.
      </Alert>

      {sorted.length === 0 ? (
        <Card>
          <EmptyState title="No frameworks available" description="The platform team has not published any frameworks yet." />
        </Card>
      ) : (
        <div className="space-y-6">
          {sorted.map((g) => (
            <Card key={g.name}>
              <CardHeader title={g.name} />
              <ul className="divide-y divide-border">
                {g.items.map((f) => {
                  const sel = selected.get(f.id);
                  const current = f.versions.find((v) => v.is_current);
                  return (
                    <li key={f.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2">
                          <Link href={`/org/frameworks/${f.id}`} className="font-medium text-brand hover:underline">
                            {f.name}
                          </Link>
                          {sel && <Badge tone="success">Selected</Badge>}
                          {sel && !sel.version.is_current && <Badge tone="warning">Newer version available</Badge>}
                        </p>
                        <p className="mt-0.5 text-xs text-muted">
                          {[f.issuing_body, sel ? `Version ${sel.version.version_label} · selected ${formatDate(sel.selected_at)}` : current && `Current version ${current.version_label}`]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                        <p className="mt-1 line-clamp-2 text-sm text-muted">{f.description}</p>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        {sel ? (
                          <>
                            {!sel.version.is_current && current && (
                              <ConfirmActionButton
                                action={selectFramework}
                                fields={{ frameworkId: f.id }}
                                label={`Update to ${current.version_label}`}
                                confirm={`Switch ${f.short_name} to version ${current.version_label}?`}
                              />
                            )}
                            <ConfirmActionButton
                              action={removeFramework}
                              fields={{ frameworkId: f.id }}
                              label="Remove"
                              variant="ghost"
                              confirm={`Remove ${f.short_name} from your organization?`}
                            />
                          </>
                        ) : (
                          <ConfirmActionButton action={selectFramework} fields={{ frameworkId: f.id }} label="Select" variant="primary" />
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
