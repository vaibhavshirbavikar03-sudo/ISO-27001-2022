import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { platformSettings } from "@/lib/queries/settings";
import { AssignmentForm, type ModuleOption } from "@/components/assignments/assignment-form";
import { Alert, PageHeader } from "@/components/ui";
import { requireOrgRole } from "@/lib/auth/guards";
import { stringParam } from "@/lib/format";
import { assignableMembers } from "@/lib/queries/assignment-options";
import { createClient } from "@/lib/supabase/server";
import { todayUtc } from "@/lib/validation/assignments";

export const metadata: Metadata = { title: "New assignment" };

export default async function NewAssignmentPage({ searchParams }: PageProps<"/org/assignments/new">) {
  const ctx = await requireOrgRole(["org_admin"]);
  const sp = await searchParams;
  const supabase = await createClient();

  const [{ data: selections }, { data: ownModules }, { data: departments }, members] = await Promise.all([
    supabase
      .from("organization_frameworks")
      .select("framework_id, framework_version_id, framework:frameworks!inner(name)")
      .eq("organization_id", ctx.organizationId),
    supabase
      .from("training_modules")
      .select("id, title, module_type, estimated_minutes")
      .eq("organization_id", ctx.organizationId)
      .eq("status", "published")
      .order("title"),
    supabase
      .from("departments")
      .select("id, name, organization_members!organization_members_department_fkey(count)")
      .eq("organization_id", ctx.organizationId)
      .order("name"),
    assignableMembers(ctx.organizationId),
  ]);

  const versionIds = (selections ?? []).map((s) => s.framework_version_id);
  const { data: platformModules } = versionIds.length
    ? await supabase
        .from("training_modules")
        .select("id, title, module_type, estimated_minutes, framework_version_id")
        .is("organization_id", null)
        .eq("status", "published")
        .in("framework_version_id", versionIds)
        .order("sort_order")
    : { data: [] };

  const frameworks = (selections ?? []).map((s) => ({ id: s.framework_id, name: s.framework.name })).sort((a, b) => a.name.localeCompare(b.name));
  const versionToFramework = new Map((selections ?? []).map((s) => [s.framework_version_id, { id: s.framework_id, name: s.framework.name }]));
  const modules: ModuleOption[] = [
    ...(platformModules ?? []).map((m) => {
      const fw = versionToFramework.get(m.framework_version_id as string);
      return { id: m.id, title: m.title, frameworkId: fw?.id ?? null, frameworkName: fw?.name ?? null, type: m.module_type, minutes: m.estimated_minutes };
    }),
    ...(ownModules ?? []).map((m) => ({ id: m.id, title: m.title, frameworkId: null, frameworkName: null, type: m.module_type, minutes: m.estimated_minutes })),
  ];

  const today = todayUtc();
  const due = new Date(`${today}T00:00:00Z`);
  const settings = await platformSettings();
  due.setUTCDate(due.getUTCDate() + settings.defaultDueDays);
  const initialFramework = frameworks.some((f) => f.id === stringParam(sp.framework)) ? stringParam(sp.framework) : "";

  return (
    <>
      <Link href="/org/assignments" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" /> Assignments
      </Link>
      <PageHeader title="New assignment" description="Assign published training modules with a deadline and passing criteria." />
      {frameworks.length === 0 && (
        <Alert tone="info" className="mb-4">
          Your organization has not selected any frameworks yet. <Link href="/org/frameworks" className="font-medium underline">Select frameworks</Link> to assign their training, or assign your own published modules.
        </Alert>
      )}
      <AssignmentForm
        frameworks={frameworks}
        modules={modules}
        departments={(departments ?? []).map((d) => ({ id: d.id, name: d.name, members: d.organization_members[0]?.count ?? 0 }))}
        members={members}
        today={today}
        defaultDue={due.toISOString().slice(0, 10)}
        initialFramework={initialFramework}
        defaultPassPercentage={settings.defaultPassPercentage}
        defaultMaxAttempts={settings.defaultMaxAttempts}
      />
    </>
  );
}
