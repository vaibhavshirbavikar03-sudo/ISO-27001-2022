import type { Metadata } from "next";
import Link from "next/link";
import { FrameworkForm } from "@/components/frameworks/framework-form";
import { Alert, Card, CardBody, PageHeader } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "New framework" };

export default async function NewFrameworkPage() {
  await requireSuperAdmin();
  const supabase = await createClient();
  const { data: categories } = await supabase.from("framework_categories").select("id, name").order("sort_order").order("name");

  return (
    <>
      <PageHeader
        title="New framework"
        description="New frameworks start as drafts. Add and publish a version before publishing the framework."
        actions={<Link href="/admin/frameworks" className="text-sm font-medium text-brand hover:underline">Back to library</Link>}
      />
      <Card className="max-w-3xl">
        <CardBody className="space-y-4">
          {categories?.length ? (
            <FrameworkForm categories={categories.map((c) => ({ value: c.id, label: c.name }))} />
          ) : (
            <Alert tone="warning">
              Create a <Link href="/admin/frameworks/categories" className="font-medium underline">category</Link> first.
            </Alert>
          )}
        </CardBody>
      </Card>
    </>
  );
}
