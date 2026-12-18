import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DepartmentForm } from "@/components/org/department-form";
import { Card, CardBody, PageHeader } from "@/components/ui";
import { requireOrgRole } from "@/lib/auth/guards";
import { coordinatorOptions } from "@/lib/queries/organization";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/organization";

export const metadata: Metadata = { title: "Edit department" };

export default async function EditDepartmentPage({ params }: PageProps<"/org/departments/[id]">) {
  const ctx = await requireOrgRole(["org_admin"]);
  const id = uuidSchema.safeParse((await params).id);
  if (!id.success) notFound();

  const supabase = await createClient();
  const [{ data: dept }, coordinators] = await Promise.all([
    supabase.from("departments").select("id, name, description, coordinator_member_id").eq("id", id.data).eq("organization_id", ctx.organizationId).maybeSingle(),
    coordinatorOptions(ctx.organizationId),
  ]);
  if (!dept) notFound();

  return (
    <>
      <PageHeader
        title={`Edit ${dept.name}`}
        actions={<Link href="/org/departments" className="text-sm font-medium text-brand hover:underline">Back to departments</Link>}
      />
      <Card className="max-w-2xl">
        <CardBody>
          <DepartmentForm
            coordinators={coordinators}
            defaults={{ id: dept.id, name: dept.name, description: dept.description, coordinatorMemberId: dept.coordinator_member_id }}
          />
        </CardBody>
      </Card>
    </>
  );
}
