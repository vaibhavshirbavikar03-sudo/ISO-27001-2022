import type { Metadata } from "next";
import Link from "next/link";
import { ContentTable, StatusFilter } from "@/components/content/content-list";
import { Alert, buttonClasses, PageHeader } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/auth/guards";
import { stringParam } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { CONTENT_STATUSES, type ContentStatus } from "@/lib/validation/framework";

export const metadata: Metadata = { title: "Training content" };

export default async function PlatformContentPage({ searchParams }: PageProps<"/admin/content">) {
  await requireSuperAdmin();
  const sp = await searchParams;
  const status = (CONTENT_STATUSES as readonly string[]).includes(stringParam(sp.status)) ? (stringParam(sp.status) as ContentStatus) : "";

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("training_modules")
    .select("id, title, status, module_type, ai_assisted, updated_at, training_lessons(count), version:framework_versions(version_label, framework:frameworks(short_name))")
    .is("organization_id", null)
    .order("updated_at", { ascending: false });
  if (error) throw new Error("Failed to load content");

  const all = data ?? [];
  const counts = all.reduce<Record<string, number>>((acc, m) => ({ ...acc, [m.status]: (acc[m.status] ?? 0) + 1 }), {});
  const rows = all
    .filter((m) => !status || m.status === status)
    .map((m) => ({
      ...m,
      lessons: m.training_lessons[0]?.count ?? 0,
      context: m.version ? `${m.version.framework.short_name} · ${m.version.version_label}` : null,
    }));

  return (
    <>
      <PageHeader
        title="Training content"
        description="Pre-built platform modules: write lessons, attach materials, review and publish."
        actions={<Link href="/admin/frameworks" className={buttonClasses("secondary")}>Add modules from the framework library</Link>}
      />
      {(counts.in_review ?? 0) > 0 && status !== "in_review" && (
        <Alert tone="info" className="mb-4">
          {counts.in_review} module(s) awaiting review.{" "}
          <Link href="/admin/content?status=in_review" className="font-medium underline">
            Open the review queue
          </Link>
        </Alert>
      )}
      <StatusFilter basePath="/admin/content" status={status} counts={counts} />
      <ContentTable rows={rows} basePath="/admin/content" contextLabel="Framework" empty="Modules are created from a framework version in the framework library." />
    </>
  );
}
